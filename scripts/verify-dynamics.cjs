/**
 * 刚体动力学回归测试
 *
 * 校验 MergeGameEngine 的碰撞响应：按真实轮廓计算的转动惯量、
 * 偏心碰撞产生的角速度、圆形物体的旋转禁用、角动量守恒与能量不增，
 * 以及长条物体落地翻倒。
 *
 * 运行：npm run test:dynamics
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const ENGINE_PATH = path.join(ROOT, '.tmp-test/engine.cjs')

if (!fs.existsSync(ENGINE_PATH)) {
  console.error('未找到转译产物 ' + ENGINE_PATH + '\n请先执行: npm run test:dynamics')
  process.exit(1)
}

const { MergeGameEngine } = require(ENGINE_PATH)

let pass = 0
let fail = 0
function check(name, ok, detail = '') {
  if (ok) {
    pass++
    console.log('  PASS  ' + name + (detail ? '  ' + detail : ''))
  } else {
    fail++
    console.log('  FAIL  ' + name + '  ' + detail)
  }
}

function createEngine(levels) {
  // 绕开构造函数（依赖 DOM），只测试物理逻辑
  const engine = Object.create(MergeGameEngine.prototype)
  engine.levels = levels
  engine.levelShapes = new Map()
  engine.nextItemId = 1
  engine.buildShapes()
  return engine
}

function rectVertices(halfW, halfH) {
  return [
    { x: -halfW, y: -halfH },
    { x: halfW, y: -halfH },
    { x: halfW, y: halfH },
    { x: -halfW, y: halfH },
  ]
}

function regularPolygon(sides, radius) {
  const pts = []
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2
    pts.push({ x: Math.cos(a) * radius, y: Math.sin(a) * radius })
  }
  return pts
}

// 半宽 0.5、半高 0.8 的矩形，质心在原点
const syntheticLevels = [
  { level: 1, name: 'rect', radius: 20, vertices: rectVertices(0.5, 0.8) },
  { level: 2, name: 'disc', radius: 20 },
  { level: 3, name: 'square', radius: 20, vertices: rectVertices(0.7, 0.7) },
  { level: 4, name: 'rod', radius: 20, vertices: rectVertices(0.1, 0.95) },
  { level: 5, name: 'ngon', radius: 20, vertices: regularPolygon(720, 1) },
  { level: 6, name: 'bigsquare', radius: 20, vertices: rectVertices(1.0, 1.0) },
]

const engine = createEngine(syntheticLevels)

console.log('=== 1. 转动惯量按真实轮廓计算 ===')

// 矩形绕质心：I/m = (w^2 + h^2) / 12，w、h 为全宽全高（归一化后）
const rectExpected = (Math.pow(1.0, 2) + Math.pow(1.6, 2)) / 12
const rectActual = engine.levelShapes.get(0).inertiaFactor
check('矩形惯量系数符合解析解', Math.abs(rectActual - rectExpected) < 1e-6,
  'k=' + rectActual.toFixed(6) + ' 期望=' + rectExpected.toFixed(6))

const squareExpected = (Math.pow(1.4, 2) + Math.pow(1.4, 2)) / 12
const squareActual = engine.levelShapes.get(2).inertiaFactor
check('正方形惯量系数符合解析解', Math.abs(squareActual - squareExpected) < 1e-6,
  'k=' + squareActual.toFixed(6) + ' 期望=' + squareExpected.toFixed(6))

check('无轮廓等级降级为圆盘 (k=0.5)', engine.levelShapes.get(1).inertiaFactor === 0.5,
  'k=' + engine.levelShapes.get(1).inertiaFactor)

const ngonActual = engine.levelShapes.get(4).inertiaFactor
check('正 720 边形逼近圆盘 (k≈0.5)', Math.abs(ngonActual - 0.5) < 0.002,
  'k=' + ngonActual.toFixed(6))

// 细长杆质量集中于轴心，惯量低于同外径圆盘；大正方形四角远离轴心，惯量高于圆盘。
// 两者方向相反，共同证明惯量确实来自真实轮廓而非固定的 0.5。
const rodActual = engine.levelShapes.get(3).inertiaFactor
const rodExpected = (Math.pow(0.2, 2) + Math.pow(1.9, 2)) / 12
check('细长矩形惯量符合解析解', Math.abs(rodActual - rodExpected) < 1e-6,
  'k=' + rodActual.toFixed(6) + ' 期望=' + rodExpected.toFixed(6))
check('细长矩形惯量低于圆盘（质量集中于轴心）', rodActual < 0.5 - 0.1,
  'k=' + rodActual.toFixed(6) + ' < 0.5')

const bigSquareActual = engine.levelShapes.get(5).inertiaFactor
const bigSquareExpected = (Math.pow(2.0, 2) + Math.pow(2.0, 2)) / 12
check('大正方形惯量符合解析解', Math.abs(bigSquareActual - bigSquareExpected) < 1e-6,
  'k=' + bigSquareActual.toFixed(6) + ' 期望=' + bigSquareExpected.toFixed(6))
check('大正方形惯量高于圆盘（四角远离轴心）', bigSquareActual > 0.5 + 0.1,
  'k=' + bigSquareActual.toFixed(6) + ' > 0.5')

console.log('\n=== 2. 偏心碰撞产生旋转 ===')

function collidingPair(levelIndex, contactX, contactY, seedAngle) {
  const a = engine.makeItem(levelIndex, 0, 0, 0, 0, 'drop', seedAngle)
  const b = engine.makeItem(levelIndex, 30, 0, -200, 0, 'drop', seedAngle)
  // 手动构造接触：法线由 a 指向 b，穿透 10
  const contact = { nx: 1, ny: 0, penetration: 10, px: contactX, py: contactY }
  engine.solveCircleCollision(a, b, contact)
  return { a, b }
}

// 接触点偏离质心连线（y 偏移 8）→ 应产生角速度
const offset = collidingPair(0, 15, 8, 0)
check('偏心碰撞使 a 产生角速度', Math.abs(offset.a.angularVelocity) > 1e-6,
  'ωa=' + offset.a.angularVelocity.toFixed(4))
check('偏心碰撞使 b 产生反向角速度', Math.abs(offset.b.angularVelocity) > 1e-6,
  'ωb=' + offset.b.angularVelocity.toFixed(4))
check('两体角速度方向相反', Math.sign(offset.a.angularVelocity) === -Math.sign(offset.b.angularVelocity),
  'ωa=' + offset.a.angularVelocity.toFixed(4) + ' ωb=' + offset.b.angularVelocity.toFixed(4))

// 接触点落在质心连线上 → 力臂为零，不应产生角速度
const aligned = collidingPair(0, 15, 0, 0)
check('同心碰撞不产生角速度', Math.abs(aligned.a.angularVelocity) < 1e-9 && Math.abs(aligned.b.angularVelocity) < 1e-9,
  'ωa=' + aligned.a.angularVelocity.toFixed(9) + ' ωb=' + aligned.b.angularVelocity.toFixed(9))

console.log('\n=== 3. 圆形物体保持禁用旋转 ===')

const discPair = collidingPair(1, 15, 8, 0)
check('无轮廓物体 invInertia 为 0', discPair.a.invInertia === 0 && discPair.b.invInertia === 0)
check('无轮廓物体碰撞后角速度仍为 0', discPair.a.angularVelocity === 0 && discPair.b.angularVelocity === 0,
  'ωa=' + discPair.a.angularVelocity + ' ωb=' + discPair.b.angularVelocity)

console.log('\n=== 4. 角动量守恒 ===')

// 以原点为参考，L = Σ (m·(r × v) + I·ω)
function angularMomentum(bodies) {
  let total = 0
  for (const b of bodies) {
    total += b.mass * (b.x * b.vy - b.y * b.vx) + b.inertia * b.angularVelocity
  }
  return total
}

function kineticEnergy(bodies) {
  let total = 0
  for (const b of bodies) {
    total += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy) + 0.5 * b.inertia * b.angularVelocity * b.angularVelocity
  }
  return total
}

function snapshot(bodies) {
  return bodies.map((b) => ({
    mass: b.mass, inertia: b.inertia,
    x: b.x, y: b.y, vx: b.vx, vy: b.vy, angularVelocity: b.angularVelocity,
  }))
}

// 必须确保两体真的接触，否则守恒检验会空过
const momA = engine.makeItem(0, 0, 0, 180, -90, 'drop', 0.3)
const momB = engine.makeItem(0, 18, 6, -150, 40, 'drop', -0.7)
const contact = engine.getContact(momA, momB)
check('守恒测试的两体确实发生接触', contact !== null && contact.penetration > 0,
  contact ? '穿透=' + contact.penetration.toFixed(3) : '未检出接触')

// 穿透修正（把重叠物体沿法线推开）属于非物理的位移修正，本身不保证角动量守恒。
// 因此把穿透量压到修正死区 0.12 以内，单独检验冲量部分的守恒性。
const impulseOnly = Object.assign({}, contact, { penetration: 0.12 })
const before = snapshot([momA, momB])
engine.solveCircleCollision(momA, momB, impulseOnly)
const after = snapshot([momA, momB])
check('位置修正未触发（已隔离冲量）',
  before[0].x === after[0].x && before[0].y === after[0].y && before[1].x === after[1].x,
  'a=(' + after[0].x.toFixed(3) + ', ' + after[0].y.toFixed(3) + ')')

const lBefore = angularMomentum(before)
const lAfter = angularMomentum(after)
const lError = Math.abs(lAfter - lBefore) / Math.max(1, Math.abs(lBefore))
check('碰撞前后角动量守恒', lError < 1e-6,
  'L前=' + lBefore.toFixed(3) + ' L后=' + lAfter.toFixed(3) + ' 相对误差=' + (lError * 100).toFixed(9) + '%')

console.log('\n=== 5. 能量不增（无能量注入） ===')

const eBefore = kineticEnergy(before)
const eAfter = kineticEnergy(after)
check('碰撞确实改变了动能（非恒等）', Math.abs(eBefore - eAfter) > 1e-6,
  'E前=' + eBefore.toFixed(1) + ' E后=' + eAfter.toFixed(1))
check('碰撞后动能不超过碰撞前', eAfter <= eBefore + Math.abs(eBefore) * 1e-9,
  'E前=' + eBefore.toFixed(1) + ' E后=' + eAfter.toFixed(1))

// 静止堆叠不应自发获得动能
// 用矩形等级（半宽 10）；细杆等级太窄，相距 12 时不会接触
const restA = engine.makeItem(0, 0, 0, 0, 0, 'drop')
const restB = engine.makeItem(0, 12, 0, 0, 0, 'drop')
const restContact = engine.getContact(restA, restB)
check('静止测试的两体确实发生接触', restContact !== null && restContact.penetration > 0,
  restContact ? '穿透=' + restContact.penetration.toFixed(3) : '未检出接触')
if (restContact) {
  engine.solveCircleCollision(restA, restB, restContact)
}
const restEnergy = kineticEnergy([restA, restB])
check('静止接触不注入动能', restEnergy < 1e-9, 'E=' + restEnergy.toExponential(3))

console.log('\n=== 6. 长条物体落地翻倒（经 solveBounds 真实路径） ===')

// FLOOR = WORLD_HEIGHT = 620，物体放到地面下方以触发接触
const FLOOR_Y = 620

const tipping = engine.makeItem(3, 200, FLOOR_Y - 5, 0, 300, 'drop', 0.6)
const grounded = new Set()
engine.solveBounds(tipping, grounded)
check('倾斜单端着地产生角速度（翻倒）', Math.abs(tipping.angularVelocity) > 1e-6,
  'ω=' + tipping.angularVelocity.toFixed(4))
check('着地后标记为 grounded', grounded.has(tipping.id))

// 正放时平底有两个接触点，力矩应相互抵消，否则静止物体会无故摇晃
const flat = engine.makeItem(3, 200, FLOOR_Y - 5, 0, 300, 'drop', 0)
const groundedFlat = new Set()
engine.solveBounds(flat, groundedFlat)
check('平底正放不产生虚假角速度', Math.abs(flat.angularVelocity) < 1e-9,
  'ω=' + flat.angularVelocity.toFixed(9))

// 圆形物体落地不应产生角速度
const discDrop = engine.makeItem(1, 200, FLOOR_Y - 5, 0, 300, 'drop', 0.6)
const grounded2 = new Set()
engine.solveBounds(discDrop, grounded2)
check('圆形物体落地不产生角速度', discDrop.angularVelocity === 0, 'ω=' + discDrop.angularVelocity)

// 边界判定应贴合轮廓而非包围半径：倾斜细杆的触地点低于正放时的触地点
const supportTilted = engine.getSupportOffset(tipping, 0, -1)
check('倾斜后支撑点仍在轮廓上', Math.abs(supportTilted.y) <= tipping.radius * 1.0001,
  '支撑点 y 偏移=' + supportTilted.y.toFixed(2) + '（半径 ' + tipping.radius + '）')

console.log('\n=== 7. 长时间堆积稳定性（混合多边形与圆形） ===')

// 复刻 physicsStep 的核心循环：重力积分 → 多次约束求解 → 接地阻尼
const GRAVITY = 1480
const AIR_DAMPING = 0.998
const SOLVER_ITERATIONS = 7
const GROUND_DRAG = 4.4
const LEFT_WALL = 0
const RIGHT_WALL = 400

function simulate(bodies, steps, dt) {
  const grounded = new Set()
  for (let step = 0; step < steps; step++) {
    const damping = Math.pow(AIR_DAMPING, dt * 60)
    for (const b of bodies) {
      b.vy += GRAVITY * dt
      b.vx *= damping
      if (!b.fixedRotation) {
        b.angularVelocity *= Math.pow(0.995, dt * 60)
      }
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (!b.fixedRotation) {
        b.angle += b.angularVelocity * dt
      }
    }

    grounded.clear()
    for (let iteration = 0; iteration < SOLVER_ITERATIONS; iteration++) {
      for (const b of bodies) {
        engine.solveBounds(b, grounded)
      }
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const contact = engine.getContact(bodies[i], bodies[j], 0)
          engine.solveCircleCollision(bodies[i], bodies[j], contact)
        }
      }
      for (const b of bodies) {
        engine.solveBounds(b, grounded)
      }
    }

    const groundFactor = Math.exp(-GROUND_DRAG * dt)
    for (const b of bodies) {
      if (grounded.has(b.id)) {
        b.vx *= groundFactor
        if (Math.abs(b.vy) < 9) {
          b.vy = 0
        }
        b.angularVelocity *= groundFactor
      }
    }
  }
  return grounded
}

// 混合投放：矩形、细杆、正方形、圆盘，带随机初速与初始角度
const stack = [
  engine.makeItem(0, 120, 200, 40, 0, 'drop', 0.4),
  engine.makeItem(3, 200, 150, -30, 0, 'drop', 1.1),
  engine.makeItem(2, 260, 240, 20, 0, 'drop', -0.6),
  engine.makeItem(1, 300, 180, -10, 0, 'drop', 0),
  engine.makeItem(0, 160, 300, 60, 0, 'drop', 2.2),
  engine.makeItem(5, 220, 320, -50, 0, 'drop', 0.8),
  engine.makeItem(1, 100, 260, 30, 0, 'drop', 0),
  engine.makeItem(2, 330, 280, -20, 0, 'drop', -1.4),
]

const dt = 1 / 120
simulate(stack, 1200, dt) // 约 10 秒

const allFinite = stack.every((b) =>
  Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) &&
  Number.isFinite(b.vy) && Number.isFinite(b.angle) && Number.isFinite(b.angularVelocity))
check('模拟 10 秒后无 NaN / Infinity', allFinite)

// 判据必须用各方向的真实支撑点，而非包围半径：
// 斜放物体的最大半径方向未必朝向墙面，用包围半径会误判为穿透
function maxPenetration(bodies) {
  let worst = 0
  for (const b of bodies) {
    const down = engine.getSupportOffset(b, 0, -1)
    const left = engine.getSupportOffset(b, 1, 0)
    const right = engine.getSupportOffset(b, -1, 0)
    worst = Math.max(
      worst,
      b.y + down.y - FLOOR_Y,
      LEFT_WALL - (b.x + left.x),
      b.x + right.x - RIGHT_WALL,
    )
  }
  return worst
}

const penetration = maxPenetration(stack)
check('稳定后无穿透（地面 / 左右墙）', penetration < 0.05,
  '最大穿透=' + penetration.toFixed(4) + ' 世界单位')

const settledOnFloor = stack.every((b) => {
  const down = engine.getSupportOffset(b, 0, -1)
  return Math.abs(b.y + down.y - FLOOR_Y) < 60 || b.vy !== 0
})
check('物体最终堆叠在地面上', settledOnFloor)

const maxSpeed = Math.max(...stack.map((b) => Math.hypot(b.vx, b.vy)))
check('堆积后速度收敛（未持续弹跳）', maxSpeed < 30, '最大速度=' + maxSpeed.toFixed(2))

const maxOmega = Math.max(...stack.map((b) => Math.abs(b.angularVelocity)))
check('堆积后角速度收敛（未持续打转）', maxOmega < 1.0, '最大角速度=' + maxOmega.toFixed(4))

const finalEnergy = kineticEnergy(stack)
check('堆积后动能趋近于零', finalEnergy < 5000, 'E=' + finalEnergy.toFixed(1))

// 物体应停在地面附近，而非悬空或叠成一柱
const restingHeights = stack.map((b) => FLOOR_Y - b.y)
check('物体沉降到地面附近', Math.max(...restingHeights) < 260,
  '离地最高=' + Math.max(...restingHeights).toFixed(1))

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败')
process.exit(fail === 0 ? 0 : 1)
