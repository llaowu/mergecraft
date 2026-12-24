// 物理引擎直测：用 matter-js 在 Node 里跑墙+球，验证 buildWalls() 是否能挡住下落球
import Matter from 'matter-js'

const { Engine, Bodies, World, Body } = Matter
const engine = Engine.create({ gravity: { x: 0, y: 1.2 }, enableSleeping: true })
const world = engine.world

const canvasW = 360
const canvasH = 640

// 模拟 buildWalls() —— 与 offlineExport.ts 完全一致
const fw = Math.max(canvasW * 2, 2000)
const fh = Math.max(canvasH * 2, 2000)
const floor = Bodies.rectangle(canvasW / 2, canvasH + 10, fw, 20, { isStatic: true, restitution: 0.1, friction: 0.5 })
const wallL = Bodies.rectangle(-10, canvasH / 2, 20, fh, { isStatic: true, restitution: 0.1, friction: 0.5 })
const wallR = Bodies.rectangle(canvasW + 10, canvasH / 2, 20, fh, { isStatic: true, restitution: 0.1, friction: 0.5 })
World.add(world, [floor, wallL, wallR])

// 在画布中段投放一个半径 85 的圆球（参考"中山"关卡）
const ball = Bodies.circle(canvasW / 2, 100, 85, {
  restitution: 0.2, friction: 0.5, frictionAir: 0.005,
  density: 0.002, label: 'fruit', slop: 0.02
})
World.add(world, ball)

console.log('初始:')
console.log('  floor', { x: floor.position.x, y: floor.position.y, w: fw, h: 20 })
console.log('  ball ', { x: ball.position.x, y: ball.position.y, r: 85 })
console.log('  画布底部 y =', canvasH)
console.log('')

// 模拟 5 秒（每帧 16.67ms ≈ 300 帧）
const start = ball.position.y
let bottomY = start
for (let i = 0; i < 300; i++) {
  Engine.update(engine, 1000 / 60)
  bottomY = Math.max(bottomY, ball.position.y)
}
const finalY = ball.position.y
const settled = Math.abs(ball.velocity.y) < 0.05

console.log('5 秒后:')
console.log('  球位置 y =', finalY.toFixed(1))
console.log('  球最低 y =', bottomY.toFixed(1))
console.log('  球速度 vy =', ball.velocity.y.toFixed(3))
console.log('  球已停下？', settled)
console.log('')

// 地板在 canvasH + 10 = 650，半高 10，球半径 85
// 球中心 y 落到地板顶部 = 650 - 10 - 85 = 555
const expectedFloorY = (canvasH + 10) - 10 - 85
console.log('理论停下 y =', expectedFloorY, '(地板位置 - 半高 - 球半径)')
console.log('实际 y 是否接近理论？', Math.abs(finalY - expectedFloorY) < 5)