/**
 * 探针：用真实关卡数据掉落草莓/柠檬，量化它们是否会旋转、最终停在哪个角度。
 * 目的：确证"近圆形碰撞体 → 转不动也躺不下"的诊断，并在修改形状后复测。
 *
 * 运行：node scripts/probe-orient.cjs
 */
const fs = require('fs')
const path = require('path')
const { MergeGameEngine } = require(path.join(__dirname, '..', '.tmp-test/engine.cjs'))

function loadLevels(file) {
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src/data/material-packs', file), 'utf-8'))
  // 兼容 {levels:[...]} 或直接是数组
  if (Array.isArray(d)) return d
  if (Array.isArray(d.levels)) return d.levels
  for (const v of Object.values(d)) if (Array.isArray(v)) return v
  throw new Error('找不到 levels 数组')
}

function createEngine(levels) {
  const engine = Object.create(MergeGameEngine.prototype)
  engine.levels = levels
  engine.levelShapes = new Map()
  engine.buildShapes()
  return engine
}

// 复刻 physicsStep 核心循环（与 verify-dynamics.cjs 一致）
const GRAVITY = 1480
const AIR_DAMPING = 0.998
const SOLVER_ITERATIONS = 7
const GROUND_DRAG = 4.4
const LEFT_WALL = 0
const RIGHT_WALL = 400
const FLOOR_Y = 620

function simulate(engine, bodies, steps, dt) {
  const grounded = new Set()
  let maxOmega = 0
  for (let step = 0; step < steps; step++) {
    const damping = Math.pow(AIR_DAMPING, dt * 60)
    for (const b of bodies) {
      b.vy += GRAVITY * dt
      b.vx *= damping
      if (!b.fixedRotation) b.angularVelocity *= Math.pow(0.995, dt * 60)
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (!b.fixedRotation) b.angle += b.angularVelocity * dt
      maxOmega = Math.max(maxOmega, Math.abs(b.angularVelocity))
    }
    grounded.clear()
    for (let it = 0; it < SOLVER_ITERATIONS; it++) {
      for (const b of bodies) engine.solveBounds(b, grounded)
      for (let i = 0; i < bodies.length; i++)
        for (let j = i + 1; j < bodies.length; j++) {
          const c = engine.getContact(bodies[i], bodies[j], 0)
          engine.solveCircleCollision(bodies[i], bodies[j], c)
        }
      for (const b of bodies) engine.solveBounds(b, grounded)
    }
    const gf = Math.exp(-GROUND_DRAG * dt)
    for (const b of bodies) {
      if (grounded.has(b.id)) {
        b.vx *= gf
        if (Math.abs(b.vy) < 9) b.vy = 0
        b.angularVelocity *= gf
      }
    }
  }
  return { maxOmega, grounded }
}

function normAngle(a) {
  a = a % (Math.PI * 2)
  if (a > Math.PI) a -= Math.PI * 2
  if (a < -Math.PI) a += Math.PI * 2
  return a
}

const levels = loadLevels('classic-fruits.json')
const engine = createEngine(levels)

function dropAndReport(name, levelIdx, x, initAngleDeg = 0, vx = 0) {
  const b = engine.makeItem(levelIdx, x, 120, vx, 0, 'drop', (initAngleDeg * Math.PI) / 180)
  const initAngle = b.angle
  const { maxOmega } = simulate(engine, [b], 1000, 1 / 120)
  const finalAngle = normAngle(b.angle)
  // 宽椭圆的稳定态是长轴水平 → 最终角应接近 0（或 π）。用"是否躺平"衡量：
  const lyingErr = Math.min(Math.abs(finalAngle), Math.abs(Math.abs(finalAngle) - Math.PI))
  const shape = engine.levelShapes.get(levelIdx)
  let bbox = '?'
  if (shape && shape.hull) {
    const xs = shape.hull.map(v => v.x), ys = shape.hull.map(v => v.y)
    bbox = `w=${(Math.max(...xs) - Math.min(...xs)).toFixed(2)} h=${(Math.max(...ys) - Math.min(...ys)).toFixed(2)}`
  }
  const lying = lyingErr < 0.35
  console.log(
    `${name.padEnd(4)} 初始${(initAngleDeg).toFixed(0)}°→最终${(finalAngle*180/Math.PI).toFixed(1)}° ` +
    `|ω|峰=${maxOmega.toFixed(3)} bbox=${bbox} ${maxOmega>0.05?'✅有旋转':'❌没转'} ` +
    `${lying?'✅已躺平':'⚠️未躺平(竖着)'}`
  )
}

console.log('=== 当前关卡数据（宽椭圆草莓/柠檬）：竖直下落 ===')
dropAndReport('草莓', 1, 150)
dropAndReport('柠檬', 4, 250)
console.log('=== 倾斜 35° 下落（应翻倒并躺平）===')
dropAndReport('草莓', 1, 150, 35, 60)
dropAndReport('柠檬', 4, 250, 35, 60)
console.log('=== 竖直站立(90°)下落（应倒下躺平）===')
dropAndReport('草莓', 1, 150, 90, 0)
dropAndReport('柠檬', 4, 250, 90, 0)
