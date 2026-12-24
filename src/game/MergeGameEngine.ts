import type { MaterialLevel, GameConfig } from '@/types'
import { DEFAULT_CONFIG, DEFAULT_LEVELS, type FruitBody, type GameState, type GameCallbacks } from './types'

// ==================== 物理常量（参考合成中科大） ====================
const WORLD_WIDTH = 400
const WORLD_HEIGHT = 620
const LEFT_WALL = 0
const RIGHT_WALL = WORLD_WIDTH
const FLOOR = WORLD_HEIGHT

const FIXED_STEP = 1 / 120
const MAX_STEPS = 8
const GRAVITY = 1480
const SOLVER_ITERATIONS = 7
const AIR_DAMPING = 0.998
const GROUND_DRAG = 4.4
const CIRCLE_RESTITUTION = 0.06
const WALL_RESTITUTION = 0.035
const FRICTION = 0.13
const MAX_SPEED = 1700

const WORLD_REST_DELAY = 0.9
const WORLD_REST_SPEED = 0.25
const WORLD_REST_POSITION_DRIFT = 0.06
const WORLD_REST_POSITION_DRIFT_SQUARED = WORLD_REST_POSITION_DRIFT * WORLD_REST_POSITION_DRIFT

// ==================== 类型定义 ====================
interface Contact {
  // 碰撞法线，方向由 a 指向 b
  nx: number
  ny: number
  penetration: number
  // 世界坐标下的接触点，用于计算冲量力臂（力矩 = r × J）
  px: number
  py: number
}

interface MergeCandidate {
  firstId: number
  secondId: number
  depth: number
}

interface Vec {
  x: number
  y: number
}

interface LevelShape {
  // 归一化凸包顶点，重心已归零；null 表示该等级按圆形处理
  hull: Vec[] | null
  // 凸包最远顶点到重心的距离（归一化），用于边界判定与粗筛
  boundRadius: number
  // 归一化转动惯量系数 k，满足 I = mass * radius^2 * k；圆盘为 0.5
  inertiaFactor: number
  // 轮廓重心在图片坐标系中的位置（归一化）。
  // 碰撞轮廓已按重心归零，而图片仍以原点为中心绘制，
  // 绘制时需反向平移该偏移，否则旋转后图像与碰撞体脱节。
  centroid: Vec
}

// ==================== 工具函数 ====================
function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}

// ==================== 多边形几何（纯函数） ====================

// 多边形面积重心（退化图形返回原点）
function polygonCentroid(points: Vec[]): Vec {
  let areaSum = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    const cross = a.x * b.y - b.x * a.y
    areaSum += cross
    cx += (a.x + b.x) * cross
    cy += (a.y + b.y) * cross
  }
  if (Math.abs(areaSum) < 1e-9) {
    return { x: 0, y: 0 }
  }
  return { x: cx / (3 * areaSum), y: cy / (3 * areaSum) }
}

// 顶点平均值（用于判定法线朝向，无需精确重心）
function averagePoint(points: Vec[]): Vec {
  let x = 0
  let y = 0
  for (const p of points) {
    x += p.x
    y += p.y
  }
  return { x: x / points.length, y: y / points.length }
}

// 多边形相对重心的归一化转动惯量系数 k，满足 I = mass * r^2 * k
// 推导：I = ρ·Iz，m = ρ·A，故 I/m = Iz/A；顶点已归一化到单位半径，故再乘 r^2 得世界惯量
function polygonInertiaFactor(poly: Vec[]): number {
  let area = 0
  let secondMoment = 0

  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const cross = p.x * q.y - q.x * p.y
    area += cross
    const px = p.x * p.x + p.x * q.x + q.x * q.x
    const py = p.y * p.y + p.y * q.y + q.y * q.y
    secondMoment += cross * (px + py)
  }

  if (Math.abs(area) < 1e-9) {
    return 0.5
  }

  const factor = secondMoment / (6 * area)
  // 退化数据（自交或近似零面积）会给出非物理结果，兜底为圆盘值并夹在合理区间
  if (!Number.isFinite(factor) || factor <= 0) {
    return 0.5
  }
  return Math.min(Math.max(factor, 0.05), 2)
}

// 取多边形沿给定方向最深入的顶点，作为近似接触点
function deepestVertex(poly: Vec[], nx: number, ny: number): Vec {
  let best = poly[0]
  let bestProjection = Infinity
  for (const p of poly) {
    const projection = p.x * nx + p.y * ny
    if (projection < bestProjection) {
      bestProjection = projection
      best = p
    }
  }
  return best
}

// Andrew's monotone chain，返回逆时针凸包
function convexHull(points: Vec[]): Vec[] {
  if (points.length < 3) {
    return points.map((p) => ({ x: p.x, y: p.y }))
  }
  const cross = (o: Vec, a: Vec, b: Vec) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const pts = points.slice().sort((a, b) => a.x - b.x || a.y - b.y)

  const lower: Vec[] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop()
    }
    lower.push(p)
  }

  const upper: Vec[] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop()
    }
    upper.push(p)
  }

  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

// ==================== 游戏引擎 ====================
export class MergeGameEngine {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private levels: MaterialLevel[]
  private config: GameConfig
  private dangerLine: number
  private spawnY: number

  private fruits: FruitBody[] = []
  private nextItemId = 1

  private animationFrameId: number | null = null
  private gameState: GameState
  private callbacks: GameCallbacks

  private canDrop = true
  private dropCooldown = 0
  private readyToDrop = true

  private previewX: number = WORLD_WIDTH / 2
  private canvasW: number = 0
  private canvasH: number = 0
  private dpr: number = 1
  private scaleX: number = 1
  private scaleY: number = 1

  private loadedImages: Map<string, HTMLImageElement> = new Map()

  // 各等级的碰撞形状缓存（归一化凸包，构造时一次性构建）
  private levelShapes: Map<number, LevelShape> = new Map()
  // 调试开关：绘制碰撞轮廓，用于核对轮廓与素材是否一致（按 D 键切换）
  private debugOutline = false
  private debugKeyHandler: ((e: KeyboardEvent) => void) | null = null

  // 物理循环状态
  private lastFrameTime = 0
  private accumulator = 0
  private worldAtRest = false
  private worldRestTimer = 0

  private isRunning = false

  constructor(
    canvas: HTMLCanvasElement,
    levels?: MaterialLevel[],
    config?: Partial<GameConfig>,
    callbacks?: GameCallbacks
  ) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.levels = levels && levels.length > 0 ? levels : DEFAULT_LEVELS
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.callbacks = callbacks || {}
    this.dangerLine = this.config.deadLineY || 90
    this.spawnY = this.dangerLine / 2

    this.gameState = {
      score: 0,
      highScore: this.loadHighScore(),
      currentFruitIndex: this.getRandomStartIndex(),
      nextFruitIndex: this.getRandomStartIndex(),
      isGameOver: false,
      isPaused: false,
      fruits: [],
      maxLevelReached: 0,
      merges: 0,
    }

    this.setupCanvasResize()
    this.buildShapes()
    this.preloadImages()

    // 按 D 键切换碰撞轮廓可视化，便于核对多边形轮廓与素材贴合度
    this.debugKeyHandler = (e: KeyboardEvent) => {
      if (e.key === 'd' || e.key === 'D') {
        this.setDebugOutline(!this.debugOutline)
      }
    }
    window.addEventListener('keydown', this.debugKeyHandler)
  }

  // ==================== 碰撞形状构建 ====================
  private buildShapes(): void {
    this.levelShapes.clear()
    this.levels.forEach((level, index) => {
      const raw = (level as { vertices?: Vec[] }).vertices
      if (!raw || raw.length < 3) {
        // 无轮廓：按圆盘处理，惯量系数取 0.5
        this.levelShapes.set(index, { hull: null, boundRadius: 1, inertiaFactor: 0.5, centroid: { x: 0, y: 0 } })
        return
      }

      // 先把重心归零，使物体绕自身重心旋转（与 Matter.js fromVertices 行为一致）
      const centroid = polygonCentroid(raw)
      const centered = raw.map((v) => ({ x: v.x - centroid.x, y: v.y - centroid.y }))
      const hull = convexHull(centered)

      if (hull.length < 3) {
        this.levelShapes.set(index, { hull: null, boundRadius: 1, inertiaFactor: 0.5, centroid: { x: 0, y: 0 } })
        return
      }

      let boundRadius = 0
      for (const v of hull) {
        const distance = Math.hypot(v.x, v.y)
        if (distance > boundRadius) {
          boundRadius = distance
        }
      }

      this.levelShapes.set(index, {
        hull,
        boundRadius: Math.max(boundRadius, 0.2),
        inertiaFactor: polygonInertiaFactor(hull),
        centroid,
      })
    })
  }

  // 取物体在世界坐标下的碰撞轮廓；inflate 为外扩距离（用于合成容差）
  private getWorldHull(body: FruitBody, inflate: number = 0): Vec[] | null {
    const shape = this.levelShapes.get(body.fruitIndex)
    if (!shape || !shape.hull) {
      return null
    }

    const cos = Math.cos(body.angle)
    const sin = Math.sin(body.angle)
    const radius = body.radius
    const result: Vec[] = []

    for (const v of shape.hull) {
      let x = v.x
      let y = v.y
      if (inflate !== 0) {
        const length = Math.hypot(x, y)
        if (length > 1e-6) {
          // 沿重心到顶点方向外扩，近似 Minkowski 膨胀
          x += (x / length) * (inflate / radius)
          y += (y / length) * (inflate / radius)
        }
      }
      result.push({
        x: body.x + (x * cos - y * sin) * radius,
        y: body.y + (x * sin + y * cos) * radius,
      })
    }

    return result
  }

  // 物体的边界半径（多边形取最远顶点，圆形取自身半径）
  private getBoundRadius(body: FruitBody): number {
    const shape = this.levelShapes.get(body.fruitIndex)
    if (shape && shape.hull) {
      return body.radius * shape.boundRadius
    }
    return body.radius
  }

  // 物体沿墙面法线反向的最远点相对质心的偏移，即真实接触点
  // nx/ny 为墙面法线（由墙指向场内），故最远点取 -n 方向上的支撑点。
  // 倾斜的长条物体其触地点会偏离质心，这正是落地翻倒的力矩来源。
  private getSupportOffset(body: FruitBody, nx: number, ny: number): Vec {
    const shape = this.levelShapes.get(body.fruitIndex)
    const bounds = this.getBoundRadius(body)
    if (!shape || !shape.hull) {
      return { x: -nx * bounds, y: -ny * bounds }
    }

    const cos = Math.cos(body.angle)
    const sin = Math.sin(body.angle)
    let bestProjection = Infinity

    for (const v of shape.hull) {
      const wx = (v.x * cos - v.y * sin) * body.radius
      const wy = (v.x * sin + v.y * cos) * body.radius
      const projection = wx * nx + wy * ny
      if (projection < bestProjection) {
        bestProjection = projection
      }
    }

    // 对并列最远点取平均：平底物体实际有两个接触点，合力矩应相互抵消，
    // 只取其中一点会让静止的物体被虚假力矩推得来回摇晃
    const tolerance = 1e-3 * body.radius
    let sumX = 0
    let sumY = 0
    let count = 0

    for (const v of shape.hull) {
      const wx = (v.x * cos - v.y * sin) * body.radius
      const wy = (v.x * sin + v.y * cos) * body.radius
      const projection = wx * nx + wy * ny
      if (projection <= bestProjection + tolerance) {
        sumX += wx
        sumY += wy
        count++
      }
    }

    if (count === 0) {
      return { x: -nx * bounds, y: -ny * bounds }
    }

    return { x: sumX / count, y: sumY / count }
  }

  // ==================== 存档 ====================
  private loadHighScore(): number {
    try {
      return parseInt(localStorage.getItem('mergecraft_highscore') || '0', 10)
    } catch {
      return 0
    }
  }

  private saveHighScore(score: number): void {
    try {
      localStorage.setItem('mergecraft_highscore', String(score))
    } catch {
      /* ignore */
    }
  }

  private getRandomStartIndex(): number {
    const maxSpawn = Math.min(4, this.levels.length - 1)
    return Math.floor(Math.random() * (maxSpawn + 1))
  }

  // ==================== 画布适配 ====================
  private setupCanvasResize(): void {
    const resize = () => {
      const rect = this.canvas.getBoundingClientRect()
      this.canvasW = rect.width
      this.canvasH = rect.height
      this.dpr = clamp(window.devicePixelRatio || 1, 1, 2)
      this.canvas.width = Math.round(this.canvasW * this.dpr)
      this.canvas.height = Math.round(this.canvasH * this.dpr)
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      this.scaleX = this.canvasW / WORLD_WIDTH
      this.scaleY = this.canvasH / WORLD_HEIGHT
    }
    resize()
    window.addEventListener('resize', resize)
  }

  private async preloadImages(): Promise<void> {
    for (const level of this.levels) {
      if (level.imageUrl && !this.loadedImages.has(level.imageUrl)) {
        const img = new Image()
        img.src = level.imageUrl
        // broken image 也从缓存里清掉，避免 drawImage 抛错时仍然命中缓存
        // 注意：onload 里 naturalWidth 可能还是 0（SVG 异步解码），但 complete 已是 true
        img.onerror = () => {
          console.warn('[MergeCraft] 图片加载失败:', level.imageUrl, level.name)
          this.loadedImages.delete(level.imageUrl)
        }
        this.loadedImages.set(level.imageUrl, img)
      }
    }
  }

  // ==================== 分数与状态 ====================
  private addScore(delta: number): void {
    this.gameState.score += delta
    if (this.gameState.score > this.gameState.highScore) {
      this.gameState.highScore = this.gameState.score
      this.saveHighScore(this.gameState.score)
    }
    this.callbacks.onScoreChange?.(this.gameState.score, delta)
  }

  private emitStateChange(): void {
    this.callbacks.onStateChange?.({ ...this.gameState, fruits: [...this.fruits] })
  }

  // ==================== 物理引擎核心 ====================
  private makeItem(level: number, x: number, y: number, vx: number, vy: number, source: 'drop' | 'merge', initialAngle?: number, initialAngularVelocity?: number): FruitBody {
    const radius = this.levels[level].radius
    const mass = radius * radius
    const levelConfig = this.levels[level] as any
    // 有多边形顶点的物体启用旋转，圆形物体默认禁用旋转
    const hasVertices = levelConfig.vertices && levelConfig.vertices.length > 0
    const fixedRotation = !hasVertices
    // 有轮廓时按真实形状算惯量，否则沿用圆盘 I = 0.5 * m * r^2
    const inertiaFactor = this.levelShapes.get(level)?.inertiaFactor ?? 0.5
    const inertia = inertiaFactor * mass * radius * radius
    return {
      id: this.nextItemId++,
      fruitIndex: level,
      radius,
      mass,
      invMass: 1 / mass,
      x,
      y,
      vx: vx || 0,
      vy: vy || 0,
      // 旋转相关属性（仅对非圆形物体有意义）
      angle: initialAngle !== undefined ? initialAngle : 0,
      angularVelocity: initialAngularVelocity !== undefined ? initialAngularVelocity : 0,
      inertia,
      // 禁用旋转的物体令 invInertia 为 0，等效无穷大惯量，冲量不会产生角速度
      invInertia: fixedRotation ? 0 : 1 / inertia,
      // 圆形物体默认禁用旋转
      fixedRotation,
      // 多边形顶点（从素材配置中获取）
      vertices: levelConfig.vertices || undefined,
      restAnchorX: x,
      restAnchorY: y,
      age: 0,
      dangerGrace: source === 'drop' ? 0.72 : 0.16,
      popTime: source === 'merge' ? 0.18 : 0,
      released: source === 'drop',
      merging: false,
    }
  }

  private getContact(a: FruitBody, b: FruitBody, extra: number = 0): Contact | null {
    // 双方或单方存在多边形轮廓时走 SAT，否则沿用圆-圆判定
    const hullA = this.getWorldHull(a, extra / 2)
    const hullB = this.getWorldHull(b, extra / 2)

    if (hullA && hullB) {
      return this.satPolygons(hullA, hullB)
    }
    if (hullA) {
      return this.polygonCircle(hullA, b.x, b.y, b.radius)
    }
    if (hullB) {
      const contact = this.polygonCircle(hullB, a.x, a.y, a.radius)
      if (contact) {
        // polygonCircle 的法线由多边形指向圆心，此处需反向为 a 指向 b
        contact.nx = -contact.nx
        contact.ny = -contact.ny
      }
      return contact
    }
    return this.getCircleContact(a, b, extra)
  }

  private getCircleContact(a: FruitBody, b: FruitBody, extra: number = 0): Contact | null {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const limit = a.radius + b.radius + extra
    const distanceSquared = dx * dx + dy * dy

    if (distanceSquared > limit * limit) {
      return null
    }

    let distance: number
    let nx: number
    let ny: number
    if (distanceSquared < 0.000001) {
      nx = a.id < b.id ? 1 : -1
      ny = 0
      distance = 0.001
    } else {
      distance = Math.sqrt(distanceSquared)
      nx = dx / distance
      ny = dy / distance
    }

    return {
      nx,
      ny,
      penetration: a.radius + b.radius - distance,
      // 接触点取两心连线上、距 a 心一个半径处
      px: a.x + nx * a.radius,
      py: a.y + ny * a.radius,
    }
  }

  // SAT：凸多边形 - 凸多边形
  private satPolygons(a: Vec[], b: Vec[]): Contact | null {
    let minOverlap = Infinity
    let normalX = 0
    let normalY = 0

    for (let side = 0; side < 2; side++) {
      const poly = side === 0 ? a : b
      const other = side === 0 ? b : a

      for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i]
        const p2 = poly[(i + 1) % poly.length]
        const ex = p2.x - p1.x
        const ey = p2.y - p1.y
        const length = Math.hypot(ex, ey)
        if (length < 1e-9) {
          continue
        }
        // 逆时针多边形的外法线
        const nx = ey / length
        const ny = -ex / length

        let minP = Infinity
        let maxP = -Infinity
        for (const p of poly) {
          const projection = p.x * nx + p.y * ny
          if (projection < minP) minP = projection
          if (projection > maxP) maxP = projection
        }
        let minOther = Infinity
        let maxOther = -Infinity
        for (const p of other) {
          const projection = p.x * nx + p.y * ny
          if (projection < minOther) minOther = projection
          if (projection > maxOther) maxOther = projection
        }

        const overlap = Math.min(maxP, maxOther) - Math.max(minP, minOther)
        // 存在分离轴，两多边形不相交
        if (overlap <= 0) {
          return null
        }
        if (overlap < minOverlap) {
          minOverlap = overlap
          normalX = nx
          normalY = ny
        }
      }
    }

    // 法线统一为从 a 指向 b
    const centerA = averagePoint(a)
    const centerB = averagePoint(b)
    if ((centerB.x - centerA.x) * normalX + (centerB.y - centerA.y) * normalY < 0) {
      normalX = -normalX
      normalY = -normalY
    }

    // 接触点取 b 上沿法线反向最深入的顶点
    const contactPoint = deepestVertex(b, normalX, normalY)
    return { nx: normalX, ny: normalY, penetration: minOverlap, px: contactPoint.x, py: contactPoint.y }
  }

  // SAT：凸多边形 - 圆
  private polygonCircle(poly: Vec[], cx: number, cy: number, r: number): Contact | null {
    let minOverlap = Infinity
    let normalX = 0
    let normalY = 0

    const axes: Vec[] = []
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i]
      const p2 = poly[(i + 1) % poly.length]
      const ex = p2.x - p1.x
      const ey = p2.y - p1.y
      const length = Math.hypot(ex, ey)
      if (length > 1e-9) {
        axes.push({ x: ey / length, y: -ex / length })
      }
    }

    // 圆心到最近顶点的轴，处理顶点接触情形
    let nearest = poly[0]
    let nearestDistanceSq = Infinity
    for (const p of poly) {
      const d = (p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy)
      if (d < nearestDistanceSq) {
        nearestDistanceSq = d
        nearest = p
      }
    }
    const vx = cx - nearest.x
    const vy = cy - nearest.y
    const vLength = Math.hypot(vx, vy)
    if (vLength > 1e-9) {
      axes.push({ x: vx / vLength, y: vy / vLength })
    }

    for (const axis of axes) {
      let minP = Infinity
      let maxP = -Infinity
      for (const p of poly) {
        const projection = p.x * axis.x + p.y * axis.y
        if (projection < minP) minP = projection
        if (projection > maxP) maxP = projection
      }
      const centerProjection = cx * axis.x + cy * axis.y
      const minC = centerProjection - r
      const maxC = centerProjection + r

      const overlap = Math.min(maxP, maxC) - Math.max(minP, minC)
      if (overlap <= 0) {
        return null
      }
      if (overlap < minOverlap) {
        minOverlap = overlap
        normalX = axis.x
        normalY = axis.y
      }
    }

    // 法线统一为从多边形指向圆心
    const center = averagePoint(poly)
    if ((cx - center.x) * normalX + (cy - center.y) * normalY < 0) {
      normalX = -normalX
      normalY = -normalY
    }

    // 圆与多边形接触时，接触点恰在圆心沿法线反向一个半径处
    return {
      nx: normalX,
      ny: normalY,
      penetration: minOverlap,
      px: cx - normalX * r,
      py: cy - normalY * r,
    }
  }

  private projectBoundary(body: FruitBody, nx: number, ny: number, penetration: number, grounded: Set<number>, support: Vec): void {
    body.x += nx * penetration
    body.y += ny * penetration

    // 接触点由轮廓支撑点给出；倾斜长条物体的触地点偏离质心，这正是翻倒的力矩来源
    const rx = support.x
    const ry = support.y

    const normalVelocity = body.vx * nx + body.vy * ny
    if (normalVelocity < 0) {
      const restitution = -normalVelocity < 70 ? 0 : WALL_RESTITUTION
      const magnitude = -(1 + restitution) * normalVelocity
      body.vx += magnitude * nx
      body.vy += magnitude * ny
      // 法向冲量按力臂产生力矩，使长条物体单端着地时自然翻倒
      body.angularVelocity += body.invInertia * (rx * magnitude * ny - ry * magnitude * nx)
    }

    if (ny < 0) {
      grounded.add(body.id)
    }
  }

  private solveBounds(body: FruitBody, grounded: Set<number>): void {
    // 按轮廓支撑点判定边界：比用包围半径更精确，也让接触点落在真实触地位置
    let support = this.getSupportOffset(body, 1, 0)
    if (body.x + support.x < LEFT_WALL) {
      this.projectBoundary(body, 1, 0, LEFT_WALL - (body.x + support.x), grounded, support)
    }

    support = this.getSupportOffset(body, -1, 0)
    if (body.x + support.x > RIGHT_WALL) {
      this.projectBoundary(body, -1, 0, body.x + support.x - RIGHT_WALL, grounded, support)
    }

    support = this.getSupportOffset(body, 0, -1)
    if (body.y + support.y > FLOOR) {
      this.projectBoundary(body, 0, -1, body.y + support.y - FLOOR, grounded, support)
    }
  }

  private solveCircleCollision(a: FruitBody, b: FruitBody, contact: Contact | null): void {
    if (!contact || contact.penetration <= 0) {
      return
    }

    // 接触点相对两体重心的力臂，先于位置修正计算
    const arX = contact.px - a.x
    const arY = contact.py - a.y
    const brX = contact.px - b.x
    const brY = contact.py - b.y
    const nx = contact.nx
    const ny = contact.ny

    const inverseMassSum = a.invMass + b.invMass
    const correctionDepth = Math.max(contact.penetration - 0.12, 0)
    const correction = (correctionDepth * 0.72) / inverseMassSum

    a.x -= nx * correction * a.invMass
    a.y -= ny * correction * a.invMass
    b.x += nx * correction * b.invMass
    b.y += ny * correction * b.invMass

    // 接触点速度 = 质心速度 + ω × r，二维下 ω × r = (-ω·ry, ω·rx)
    const relativeX = b.vx - b.angularVelocity * brY - (a.vx - a.angularVelocity * arY)
    const relativeY = b.vy + b.angularVelocity * brX - (a.vy + a.angularVelocity * arX)
    const normalSpeed = relativeX * nx + relativeY * ny
    if (normalSpeed >= 0) {
      return
    }

    // 法向有效质量需计入转动贡献 invI·(r × n)^2，否则偏心碰撞不会转化出旋转
    const arCrossN = arX * ny - arY * nx
    const brCrossN = brX * ny - brY * nx
    const normalMass = inverseMassSum + a.invInertia * arCrossN * arCrossN + b.invInertia * brCrossN * brCrossN

    const restitution = -normalSpeed < 70 ? 0 : CIRCLE_RESTITUTION
    const impulse = (-(1 + restitution) * normalSpeed) / normalMass
    const impulseX = nx * impulse
    const impulseY = ny * impulse

    a.vx -= impulseX * a.invMass
    a.vy -= impulseY * a.invMass
    b.vx += impulseX * b.invMass
    b.vy += impulseY * b.invMass
    // a 受 -J、b 受 +J，故角冲量符号相反
    a.angularVelocity -= a.invInertia * (arX * impulseY - arY * impulseX)
    b.angularVelocity += b.invInertia * (brX * impulseY - brY * impulseX)

    // 切向摩擦冲量，同样按力臂产生力矩
    const relAfterX = b.vx - b.angularVelocity * brY - (a.vx - a.angularVelocity * arY)
    const relAfterY = b.vy + b.angularVelocity * brX - (a.vy + a.angularVelocity * arX)
    const dot = relAfterX * nx + relAfterY * ny
    let tangentX = relAfterX - dot * nx
    let tangentY = relAfterY - dot * ny
    const tangentLength = Math.hypot(tangentX, tangentY)

    if (tangentLength > 0.000001) {
      tangentX /= tangentLength
      tangentY /= tangentLength

      const arCrossT = arX * tangentY - arY * tangentX
      const brCrossT = brX * tangentY - brY * tangentX
      const tangentMass = inverseMassSum + a.invInertia * arCrossT * arCrossT + b.invInertia * brCrossT * brCrossT

      let frictionImpulse = -(relAfterX * tangentX + relAfterY * tangentY) / tangentMass
      const frictionLimit = FRICTION * Math.abs(impulse)
      frictionImpulse = clamp(frictionImpulse, -frictionLimit, frictionLimit)

      const frictionX = tangentX * frictionImpulse
      const frictionY = tangentY * frictionImpulse

      a.vx -= frictionX * a.invMass
      a.vy -= frictionY * a.invMass
      b.vx += frictionX * b.invMass
      b.vy += frictionY * b.invMass
      a.angularVelocity -= a.invInertia * (arX * frictionY - arY * frictionX)
      b.angularVelocity += b.invInertia * (brX * frictionY - brY * frictionX)
    }
  }

  private collectMergeCandidate(a: FruitBody, b: FruitBody, candidates: Map<string, MergeCandidate>, contact: Contact | null, extraTolerance: number = 0.5): void {
    if (a.fruitIndex !== b.fruitIndex) {
      return
    }
    if (a.fruitIndex === this.levels.length - 1) {
      return
    }

    // 用更大的容差检测接触，确保侧碰和轻碰也能触发合成
    contact = contact || this.getContact(a, b, extraTolerance)
    if (!contact) {
      return
    }

    const firstId = Math.min(a.id, b.id)
    const secondId = Math.max(a.id, b.id)
    const key = firstId + ':' + secondId
    const depth = contact.penetration
    const existing = candidates.get(key)

    if (!existing || depth > existing.depth) {
      candidates.set(key, { firstId, secondId, depth })
    }
  }

  private applyMerges(candidates: Map<string, MergeCandidate>): void {
    if (candidates.size === 0) {
      return
    }

    const orderedCandidates = Array.from(candidates.values())
    orderedCandidates.sort((a, b) => {
      return b.depth - a.depth || a.firstId - b.firstId || a.secondId - b.secondId
    })

    const byId = new Map<number, FruitBody>()
    const consumed = new Set<number>()
    const created: FruitBody[] = []

    this.fruits.forEach((body) => {
      byId.set(body.id, body)
    })

    orderedCandidates.forEach((candidate) => {
      const a = byId.get(candidate.firstId)
      const b = byId.get(candidate.secondId)
      if (!a || !b || consumed.has(a.id) || consumed.has(b.id) || a.fruitIndex !== b.fruitIndex) {
        return
      }

      consumed.add(a.id)
      consumed.add(b.id)

      const totalMass = a.mass + b.mass
      let x = (a.x * a.mass + b.x * b.mass) / totalMass
      let y = (a.y * a.mass + b.y * b.mass) / totalMass
      const vx = (a.vx * a.mass + b.vx * b.mass) / totalMass
      const vy = (a.vy * a.mass + b.vy * b.mass) / totalMass
      const newLevel = a.fruitIndex + 1

      this.addScore(this.levels[a.fruitIndex].score)
      this.gameState.merges++
      this.callbacks.onMerge?.(a.fruitIndex, newLevel)

      if (newLevel < this.levels.length) {
        const radius = this.levels[newLevel].radius
        x = clamp(x, LEFT_WALL + radius, RIGHT_WALL - radius)
        y = Math.min(y, FLOOR - radius)
        // 角动量守恒：合并后的角速度 = (I1*ω1 + I2*ω2) / (I1 + I2)
        const mergedAngle = (a.angle + b.angle) / 2
        const totalInertia = a.inertia + b.inertia
        const mergedAngularVelocity = totalInertia > 0 ? (a.angularVelocity * a.inertia + b.angularVelocity * b.inertia) / totalInertia : 0
        const mergedBody = this.makeItem(newLevel, x, y, vx, vy, 'merge', mergedAngle, mergedAngularVelocity)
        created.push(mergedBody)
        if (newLevel > this.gameState.maxLevelReached) {
          this.gameState.maxLevelReached = newLevel
        }
      }
    })

    if (consumed.size > 0) {
      this.fruits = this.fruits.filter((body) => !consumed.has(body.id))
      this.fruits.push(...created)
    }
  }

  private updateWorldRestState(dt: number): void {
    let canRest = this.fruits.length > 0 && this.readyToDrop
    let maxSpeed = 0
    let maxDriftSquared = 0
    let maxAngularSpeed = 0

    for (const body of this.fruits) {
      const speed = Math.hypot(body.vx, body.vy)
      if (speed > maxSpeed) {
        maxSpeed = speed
      }
      if (Math.abs(body.angularVelocity) > maxAngularSpeed) {
        maxAngularSpeed = Math.abs(body.angularVelocity)
      }
      const dx = body.x - body.restAnchorX
      const dy = body.y - body.restAnchorY
      const driftSquared = dx * dx + dy * dy
      if (driftSquared > maxDriftSquared) {
        maxDriftSquared = driftSquared
      }
      if (speed > WORLD_REST_SPEED || driftSquared > WORLD_REST_POSITION_DRIFT_SQUARED || Math.abs(body.angularVelocity) > 0.5) {
        canRest = false
      }
    }

    if (!canRest) {
      this.worldRestTimer = 0
      this.worldAtRest = false
      return
    }

    this.worldRestTimer += dt
    if (this.worldRestTimer >= WORLD_REST_DELAY) {
      this.worldAtRest = true
    }
  }

  private wakeWorld(): void {
    this.worldRestTimer = 0
    this.worldAtRest = false
  }

  private physicsStep(dt: number): void {
    if (this.gameState.isGameOver) {
      return
    }

    if (!this.readyToDrop) {
      this.dropCooldown -= dt
      if (this.dropCooldown <= 0) {
        this.prepareNextItem()
      }
    }

    const damping = Math.pow(AIR_DAMPING, dt * 60)
    this.fruits.forEach((body) => {
      body.age += dt
      body.popTime = Math.max(0, body.popTime - dt)
      if (body.dangerGrace > 0) {
        body.dangerGrace -= dt
      }
      body.vy += GRAVITY * dt
      body.vx *= damping

      // 仅对非固定旋转的物体更新角速度
      if (!body.fixedRotation) {
        // 形状构建时已将重心归零，均布重力对重心不产生力矩，故此处无需重力矩
        // 角速度阻尼
        body.angularVelocity *= Math.pow(0.995, dt * 60)
      }

      const speed = Math.hypot(body.vx, body.vy)
      if (speed > MAX_SPEED) {
        const factor = MAX_SPEED / speed
        body.vx *= factor
        body.vy *= factor
      }

      body.x += body.vx * dt
      body.y += body.vy * dt
      // 仅对非固定旋转的物体更新角度
      if (!body.fixedRotation) {
        body.angle += body.angularVelocity * dt
      }
    })

    const candidates = new Map<string, MergeCandidate>()
    const grounded = new Set<number>()

    for (let iteration = 0; iteration < SOLVER_ITERATIONS; iteration++) {
      this.fruits.forEach((body) => {
        this.solveBounds(body, grounded)
      })

      for (let i = 0; i < this.fruits.length; i++) {
        for (let j = i + 1; j < this.fruits.length; j++) {
          const a = this.fruits[i]
          const b = this.fruits[j]
          // 新合成的水果在弹出期间用更大的容差检测接触
          const mergeTolerance = (a.popTime > 0 || b.popTime > 0) ? 4.0 : 0.5
          const contact = this.getContact(a, b, 0)
          this.collectMergeCandidate(a, b, candidates, contact, mergeTolerance)
          this.solveCircleCollision(a, b, contact)
        }
      }

      this.fruits.forEach((body) => {
        this.solveBounds(body, grounded)
      })
    }

    // 额外收集一次合成候选（确保静止接触和新合成的水果也能合成）
    for (let first = 0; first < this.fruits.length; first++) {
      for (let second = first + 1; second < this.fruits.length; second++) {
        const a = this.fruits[first]
        const b = this.fruits[second]
        const extraTolerance = (a.popTime > 0 || b.popTime > 0) ? 5.0 : 2.0
        this.collectMergeCandidate(a, b, candidates, null, extraTolerance)
      }
    }

    const groundFactor = Math.exp(-GROUND_DRAG * dt)
    this.fruits.forEach((body) => {
      if (grounded.has(body.id)) {
        body.vx *= groundFactor
        if (Math.abs(body.vy) < 9) {
          body.vy = 0
        }
        // 落地物体的角速度额外衰减，避免长条形状在地面上持续打转
        body.angularVelocity *= groundFactor
      }
      // 更新静止锚点
      body.restAnchorX = body.x
      body.restAnchorY = body.y
    })

    this.applyMerges(candidates)
    this.updateWorldRestState(dt)
    this.checkGameOver()
  }

  // ==================== 游戏控制 ====================
  public setPreviewPosition(x: number): void {
    // 将画布坐标转换为世界坐标
    this.previewX = clamp(x / this.scaleX, this.levels[this.gameState.currentFruitIndex].radius, WORLD_WIDTH - this.levels[this.gameState.currentFruitIndex].radius)
  }

  // 开启后绘制碰撞轮廓，用于核对轮廓与素材是否一致
  public setDebugOutline(enabled: boolean): void {
    this.debugOutline = enabled
  }

  public dropFruit(): void {
    if (!this.canDrop || !this.readyToDrop || this.gameState.isGameOver || this.gameState.isPaused) {
      return
    }

    const index = this.gameState.currentFruitIndex
    const level = this.levels[index]
    if (!level) {
      // 防御性检查：index无效时重置
      this.gameState.currentFruitIndex = this.getRandomStartIndex()
      this.gameState.nextFruitIndex = this.getRandomStartIndex()
      return
    }
    const radius = level.radius
    const x = clamp(this.previewX, LEFT_WALL + radius, RIGHT_WALL - radius)
    const y = this.spawnY

    const newFruit = this.makeItem(index, x, y, 0, 20, 'drop')
    this.fruits.push(newFruit)

    this.gameState.currentFruitIndex = this.gameState.nextFruitIndex
    this.gameState.nextFruitIndex = this.getRandomStartIndex()

    this.canDrop = false
    this.readyToDrop = false
    this.dropCooldown = 0.42
    this.wakeWorld()

    this.callbacks.onFruitDropped?.(index)
    this.emitStateChange()
  }

  private prepareNextItem(): void {
    this.readyToDrop = true
    this.canDrop = true
  }

  private checkGameOver(): void {
    if (this.gameState.isGameOver) return

    for (const fruit of this.fruits) {
      if (!fruit.released) continue
      if (fruit.dangerGrace > 0) continue
      if (fruit.age < 0.5) continue

      const topY = fruit.y - fruit.radius
      if (topY < this.dangerLine) {
        this.endGame()
        return
      }
    }
  }

  private endGame(): void {
    this.gameState.isGameOver = true
    this.callbacks.onGameOver?.(this.gameState.score, this.gameState.maxLevelReached)
    this.emitStateChange()
  }

  // ==================== 游戏循环 ====================
  private gameLoop = (timestamp: number): void => {
    if (!this.isRunning) return

    if (this.lastFrameTime === 0) {
      this.lastFrameTime = timestamp
    }

    let frameTime = (timestamp - this.lastFrameTime) / 1000
    this.lastFrameTime = timestamp
    frameTime = Math.min(frameTime, 0.25)

    try {
      if (!this.gameState.isPaused && !this.gameState.isGameOver) {
        this.accumulator += frameTime
        let steps = 0
        while (this.accumulator >= FIXED_STEP && steps < MAX_STEPS && !this.worldAtRest) {
          this.physicsStep(FIXED_STEP)
          this.accumulator -= FIXED_STEP
          steps++
        }
        if (this.worldAtRest) {
          this.accumulator = 0
        }
      }

      this.render()
    } catch (e) {
      console.error('[MergeCraft] 游戏循环错误:', e)
    }

    this.animationFrameId = requestAnimationFrame(this.gameLoop)
  }

  // ==================== 渲染 ====================
  private render(): void {
    const ctx = this.ctx
    ctx.clearRect(0, 0, this.canvasW, this.canvasH)

    ctx.save()
    ctx.scale(this.scaleX, this.scaleY)

    this.drawDeadLine()

    // 绘制所有水果
    for (const fruit of this.fruits) {
      this.drawFruit(fruit)
    }

    // 绘制预览水果
    if (this.readyToDrop && !this.gameState.isGameOver && !this.gameState.isPaused) {
      this.drawPreview()
    }

    ctx.restore()
  }

  private drawDeadLine(): void {
    const ctx = this.ctx
    ctx.save()
    ctx.strokeStyle = 'rgba(220, 63, 76, 0.5)'
    ctx.lineWidth = 2 / this.scaleX
    ctx.setLineDash([10 / this.scaleX, 7 / this.scaleX])
    ctx.beginPath()
    ctx.moveTo(LEFT_WALL, this.dangerLine)
    ctx.lineTo(RIGHT_WALL, this.dangerLine)
    ctx.stroke()
    ctx.restore()
  }

  private drawPreview(): void {
    const ctx = this.ctx
    const index = this.gameState.currentFruitIndex
    const level = this.levels[index]
    
    // 防御性检查
    if (!level) return
    
    const x = this.previewX
    const y = this.spawnY

    ctx.save()
    ctx.globalAlpha = 0.6
    this.drawFruitShape(x, y, level.radius, index)
    ctx.restore()

    // 瞄准线
    ctx.save()
    ctx.strokeStyle = 'rgba(111, 85, 198, 0.3)'
    ctx.lineWidth = 1.5 / this.scaleX
    ctx.setLineDash([4 / this.scaleX, 8 / this.scaleX])
    ctx.beginPath()
    ctx.moveTo(x, y + level.radius + 5)
    ctx.lineTo(x, FLOOR - 5)
    ctx.stroke()
    ctx.restore()
  }

  private drawFruit(fruit: FruitBody): void {
    const popScale = fruit.popTime > 0 ? 1 + fruit.popTime * 1.5 : 1
    const radius = fruit.radius * popScale

    this.drawFruitShape(fruit.x, fruit.y, radius, fruit.fruitIndex, fruit.angle)

    // 旋转指示：本地 +x 轴短刻度，随 body 角度旋转
    // 让"力矩是否生效"在静态截图里也看得出来：
    // 一旦物体因碰撞力矩转过角度，这条线就会绕中心明显偏转
    if (this.levelShapes.get(fruit.fruitIndex)?.hull) {
      const ctx = this.ctx
      ctx.save()
      ctx.translate(fruit.x, fruit.y)
      ctx.rotate(fruit.angle)
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)'
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(radius * 0.45, 0)
      ctx.lineTo(radius * 0.78, 0)
      ctx.stroke()
      ctx.restore()
    }

    if (this.debugOutline) {
      this.drawCollisionOutline(fruit)
    }
  }

  // 绘制实际参与碰撞的轮廓，用于核对轮廓与素材是否一致
  private drawCollisionOutline(fruit: FruitBody): void {
    const ctx = this.ctx
    const hull = this.getWorldHull(fruit)

    ctx.save()
    ctx.strokeStyle = '#00E5FF'
    ctx.lineWidth = 1.5

    if (hull && hull.length >= 3) {
      ctx.beginPath()
      ctx.moveTo(hull[0].x, hull[0].y)
      for (let i = 1; i < hull.length; i++) {
        ctx.lineTo(hull[i].x, hull[i].y)
      }
      ctx.closePath()
      ctx.stroke()
    } else {
      ctx.beginPath()
      ctx.arc(fruit.x, fruit.y, fruit.radius, 0, Math.PI * 2)
      ctx.stroke()
    }

    ctx.restore()
  }

  private drawFruitShape(x: number, y: number, radius: number, index: number, angle: number = 0): void {
    const ctx = this.ctx
    const level = this.levels[index]
    
    // 防御性检查：index超出范围时显示灰色圆形
    if (!level) {
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fillStyle = '#ccc'
      ctx.fill()
      return
    }

    ctx.save()
    ctx.translate(x, y)
    // 应用旋转
    ctx.rotate(angle)
    // 碰撞轮廓已按重心归零，图片却以原点为中心；反向平移以对齐二者，
    // 否则旋转后图像会绕错误的中心转，与碰撞体脱节
    const centroid = this.levelShapes.get(index)?.centroid
    if (centroid && (centroid.x !== 0 || centroid.y !== 0)) {
      ctx.translate(-centroid.x * radius, -centroid.y * radius)
    }

    // 图片自身预旋转（可选）：让直立绘制的素材也能以躺平姿态显示，
    // 仅旋转精灵本身、不影响碰撞体朝向
    if (level.imageAngle) {
      ctx.rotate((level.imageAngle * Math.PI) / 180)
    }

    // 图片（contain模式，保持宽高比，完整显示，不裁剪不拉伸）
    // naturalWidth > 0 是图片真正可绘制的标志，broken SVG 的 naturalWidth 也是 0
    // 不能因为扩展名是 .svg 就认为它可用，否则 drawImage 会抛 InvalidStateError
    const img = level.imageUrl ? this.loadedImages.get(level.imageUrl) : null

    const isLoaded =
      img &&
      img.complete &&
      img.naturalWidth > 0 &&
      // 防御 broken image：DOM 上 .complete 仍可能为 true，但解码失败
      // 没有任何暴露标志，只能靠 naturalWidth>0 + try/catch 兜底
      typeof img.naturalWidth === 'number'

    if (isLoaded && img) {
      const imgWidth = img.naturalWidth > 0 ? img.naturalWidth : 512
      const imgHeight = img.naturalHeight > 0 ? img.naturalHeight : 512

      const box = radius * 2
      const fitScale = Math.min(box / imgWidth, box / imgHeight)
      const width = imgWidth * fitScale
      const height = imgHeight * fitScale

      try {
        ctx.drawImage(img, -width / 2, -height / 2, width, height)
      } catch (err) {
        // drawImage 仍可能因 broken image 抛 InvalidStateError
        // 失败则回退到背景圆 + 名称，绝不让 render 整帧崩掉
        console.warn('[MergeCraft] drawImage 失败，降级到 fallback:', level.imageUrl, level.name, err)
        this.drawFallbackFruit(0, 0, radius, level)
      }
    } else {
      // 图片未加载/失败时显示背景圆+名称文字（兜底）
      this.drawFallbackFruit(0, 0, radius, level)
    }

    ctx.restore()
  }

  // ==================== 公共方法 ====================
  public start(): void {
    if (this.isRunning) return
    this.isRunning = true
    this.lastFrameTime = 0
    this.accumulator = 0
    this.animationFrameId = requestAnimationFrame(this.gameLoop)
  }

  public pause(): void {
    this.gameState.isPaused = true
    this.emitStateChange()
  }

  public resume(): void {
    this.gameState.isPaused = false
    this.lastFrameTime = 0
    this.emitStateChange()
  }

  public reset(): void {
    this.fruits = []
    this.nextItemId = 1
    this.gameState = {
      score: 0,
      highScore: this.loadHighScore(),
      currentFruitIndex: this.getRandomStartIndex(),
      nextFruitIndex: this.getRandomStartIndex(),
      isGameOver: false,
      isPaused: false,
      fruits: [],
      maxLevelReached: 0,
      merges: 0,
    }
    this.canDrop = true
    this.readyToDrop = true
    this.dropCooldown = 0
    this.worldAtRest = false
    this.worldRestTimer = 0
    this.accumulator = 0
    this.lastFrameTime = 0
    this.previewX = WORLD_WIDTH / 2
    this.emitStateChange()
  }

  public getState(): GameState {
    return { ...this.gameState, fruits: [...this.fruits] }
  }

  public getLevels(): MaterialLevel[] {
    return this.levels
  }

  public destroy(): void {
    this.isRunning = false
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId)
      this.animationFrameId = null
    }
    if (this.debugKeyHandler) {
      window.removeEventListener('keydown', this.debugKeyHandler)
      this.debugKeyHandler = null
    }
  }

  // 兜底绘制：图片加载失败/不存在/抛错时使用，纯色圆 + 名称首字
  // 调用者须保证 ctx 已 translate 到水果中心、rotate 到目标角度
  private drawFallbackFruit(x: number, y: number, radius: number, level: MaterialLevel): void {
    const ctx = this.ctx
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = level.color || '#ccc'
    ctx.fill()

    if (level.name) {
      ctx.fillStyle = '#fff'
      ctx.font = `bold ${Math.max(10, radius * 0.35)}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(level.name, x, y)
    }
  }
}
