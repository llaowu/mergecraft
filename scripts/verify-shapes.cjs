/**
 * 碰撞形状回归测试
 *
 * 校验 MergeGameEngine 的多边形碰撞几何：凸包构建、SAT 分离/相交判定、
 * 法线方向、旋转变换、多边形-圆混合场景，以及无轮廓素材的圆形降级路径。
 *
 * 运行：npm run test:shapes
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const ENGINE_PATH = path.join(ROOT, '.tmp-test/engine.cjs')

if (!fs.existsSync(ENGINE_PATH)) {
  console.error('未找到转译产物 ' + ENGINE_PATH + '\n请先执行: npm run test:shapes')
  process.exit(1)
}

const { MergeGameEngine } = require(ENGINE_PATH)

function loadPack(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/material-packs', file), 'utf-8'))
}

const goodsPack = loadPack('classic-goods.json')
const universityPack = loadPack('world-universities.json')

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
  // 绕开构造函数（依赖 DOM），只测试几何逻辑
  const engine = Object.create(MergeGameEngine.prototype)
  engine.levels = levels
  engine.levelShapes = new Map()
  engine.buildShapes()
  return engine
}

const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)

function signedArea(pts) {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

function makeBody(levelIdx, x, y, radius, angle = 0) {
  return {
    id: 1, fruitIndex: levelIdx, radius, mass: 1, invMass: 1, x, y, vx: 0, vy: 0,
    angle, angularVelocity: 0, inertia: 1, invInertia: 1, fixedRotation: false,
    restAnchorX: x, restAnchorY: y, age: 0, dangerGrace: 0, popTime: 0,
    released: true, merging: false,
  }
}

function aspectRatio(points) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  const w = maxX - minX
  const h = maxY - minY
  return { ratio: Math.max(w, h) / Math.min(w, h), w, h }
}

const engine = createEngine(goodsPack.levels)
const RADIUS = 40

console.log('\n=== 1. 凸包基本性质 ===')
let allConvex = true
let allCCW = true
for (let i = 0; i < goodsPack.levels.length; i++) {
  const shape = engine.levelShapes.get(i)
  if (!shape.hull) continue
  const hull = shape.hull
  if (signedArea(hull) <= 0) allCCW = false
  for (let k = 0; k < hull.length; k++) {
    if (cross(hull[k], hull[(k + 1) % hull.length], hull[(k + 2) % hull.length]) < -1e-9) {
      allConvex = false
    }
  }
}
check('所有凸包均为凸多边形', allConvex)
check('所有凸包均为逆时针（外法线方向正确）', allCCW)

console.log('\n=== 2. 轮廓是否真的"不是圆形" ===')
const keyHull = engine.getWorldHull(makeBody(0, 0, 0, RADIUS))
const keyBox = aspectRatio(keyHull)
console.log(`  钥匙(L1) 包围盒: ${keyBox.w.toFixed(1)} x ${keyBox.h.toFixed(1)}  长宽比=${keyBox.ratio.toFixed(2)}`)
check('钥匙轮廓不是圆形（长宽比显著 > 1）', keyBox.ratio > 1.3, `aspect=${keyBox.ratio.toFixed(2)}`)

const pencilBox = aspectRatio(engine.getWorldHull(makeBody(1, 0, 0, RADIUS)))
console.log(`  铅笔(L2) 长宽比=${pencilBox.ratio.toFixed(2)}`)
check('铅笔轮廓呈细长形（长宽比 > 3）', pencilBox.ratio > 3, `aspect=${pencilBox.ratio.toFixed(2)}`)

console.log('\n=== 3. SAT 分离/相交判定 ===')
const A = makeBody(0, 0, 0, RADIUS)
check('相距很远时返回 null', engine.getContact(A, makeBody(0, 10000, 10000, RADIUS), 0) === null)

const overlapped = engine.getContact(A, makeBody(0, 1, 0, RADIUS), 0)
check('几乎重合时检出接触', overlapped !== null && overlapped.penetration > 0,
  overlapped ? `穿透=${overlapped.penetration.toFixed(2)}` : 'null')

let lastHit = -1
for (let d = 0; d <= 400; d += 1) {
  if (engine.getContact(A, makeBody(0, d, 0, RADIUS), 0)) lastHit = d
}
console.log(`  沿 X 轴平移，最后检出接触的距离 = ${lastHit}`)
check('接触在有限距离内消失（无粘连）', lastHit > 0 && lastHit < 400)

console.log('\n=== 4. 法线方向与穿透深度 ===')
const contactAB = engine.getContact(A, makeBody(0, 30, 0, RADIUS), 0)
check('法线由 a 指向 b（nx > 0）', contactAB && contactAB.nx > 0.5,
  contactAB ? `n=(${contactAB.nx.toFixed(2)}, ${contactAB.ny.toFixed(2)})` : 'null')

const contactBA = engine.getContact(makeBody(0, 30, 0, RADIUS), A, 0)
check('互换顺序后法线反向（nx < 0）', contactBA && contactBA.nx < -0.5,
  contactBA ? `n=(${contactBA.nx.toFixed(2)}, ${contactBA.ny.toFixed(2)})` : 'null')

check('穿透深度不超过物体尺寸', contactAB && contactAB.penetration < RADIUS * 2 + 1,
  contactAB ? `穿透=${contactAB.penetration.toFixed(2)}` : 'null')

console.log('\n=== 5. 旋转变换 ===')
const before = engine.getWorldHull(makeBody(0, 0, 0, RADIUS, 0))
const after = engine.getWorldHull(makeBody(0, 0, 0, RADIUS, Math.PI / 2))
let moved = 0
for (let i = 0; i < before.length; i++) {
  if (Math.hypot(before[i].x - after[i].x, before[i].y - after[i].y) > 1) moved++
}
check('旋转后世界坐标发生改变', moved === before.length, `${moved}/${before.length} 个顶点移动`)

console.log('\n=== 6. 多边形 - 圆 混合场景 ===')
const polyBody = makeBody(0, 0, 0, RADIUS)
const mixed = engine.getContact(polyBody, makeBody(99, 20, 0, 20), 0)
check('多边形与圆可检出接触', mixed !== null, mixed ? `穿透=${mixed.penetration.toFixed(2)}` : 'null')
check('多边形与圆远离时返回 null', engine.getContact(polyBody, makeBody(99, 5000, 0, 20), 0) === null)

console.log('\n=== 7. 无轮廓素材降级为圆形（回归）===')
const uniEngine = createEngine(universityPack.levels)
check('名校包（无 vertices）降级为圆形', uniEngine.levelShapes.get(0).hull === null)

const uniContact = uniEngine.getContact(makeBody(0, 0, 0, 30), makeBody(0, 50, 0, 30), 0)
// 半径 30 + 30 = 60，中心距 50 -> 穿透应为 10
check('圆形判定结果不变', uniContact !== null && Math.abs(uniContact.penetration - 10) < 0.01,
  uniContact ? `穿透=${uniContact.penetration.toFixed(2)}（期望 10）` : 'null')

console.log(`\n结果: ${pass} 通过, ${fail} 失败\n`)
process.exit(fail === 0 ? 0 : 1)
