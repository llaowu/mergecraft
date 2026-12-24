/**
 * 连续合成跳线探针：追踪每次合并产生的 fruit 的 y - radius (topY)，
 * 看是否存在「合并结果的高点低于 dangerLine，且不是投掷/刚生成豁免」的异常。
 *
 * 运行：npm run test:build && node scripts/probe-stuck.cjs
 */
const fs = require('fs')
const path = require('path')
const { MergeGameEngine } = require(path.join(__dirname, '..', '.tmp-test/engine.cjs'))

function loadLevels(file) {
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src/data/material-packs', file), 'utf-8'))
  if (Array.isArray(d)) return d
  if (Array.isArray(d.levels)) return d.levels
  for (const v of Object.values(d)) if (Array.isArray(v)) return v
  throw new Error('no levels')
}

function createEngine(levels, dangerLine = 90) {
  const engine = Object.create(MergeGameEngine.prototype)
  engine.levels = levels
  engine.levelShapes = new Map()
  engine.dangerLine = dangerLine
  engine.spawnY = dangerLine / 2
  engine.buildShapes()
  engine.gameState = { isPaused: false, isGameOver: false, score: 0 }
  engine.callbacks = {}
  engine.fruits = []
  engine.nextItemId = 1
  engine.worldAtRest = false
  engine.worldRestTimer = 0
  return engine
}

function trackGame(packFile, drops, dangerLine, spawnMinLvl) {
  const levels = loadLevels(packFile)
  const engine = createEngine(levels, dangerLine)
  const mergedEvents = [] // 合并结果
  const overLine = []     // 静止后仍高于线且非豁免

  // 包装 applyMerges：记录每个被创建(merge源)的水果初始 topY
  const origApply = engine.applyMerges.bind(engine)
  // 直接 hook makeItem 的 'merge' 源位置记录
  const origMake = engine.makeItem.bind(engine)
  engine.makeItem = (level, x, y, vx, vy, source, angle, w) => {
    const body = origMake(level, x, y, vx, vy, source, angle, w)
    if (source === 'merge') {
      const lvl = levels[level]
      mergedEvents.push({
        newLvl: level + 1, name: lvl.name, r: lvl.radius,
        topY: (y - lvl.radius).toFixed(0), y: y.toFixed(0),
        dangerLine,
        aboveLine: y - lvl.radius < dangerLine,
        vx: vx.toFixed(1), vy: vy.toFixed(1),
      })
    }
    return body
  }
  engine.makeItem.__wrapped = true

  for (let d = 0; d < drops; d++) {
    engine.fruits.push(engine.makeItem(spawnMinLvl, dangerLine + Math.random() * 220, engine.spawnY, 0, 20, 'drop', 0, 0))
    for (let t = 0; t < 380 && !engine.gameState.isGameOver; t++) engine.physicsStep(1 / 120)
  }
  return { engine, mergedEvents, overLine }
}

console.log('========== 追踪合并结果是否落在线下 (china-universities, 投 50 个 L1 武大) ==========')
{
  const { engine, mergedEvents } = trackGame('china-universities.json', 50, 90, 0)
  const above = mergedEvents.filter(e => e.aboveLine)
  console.log(`合并总次数: ${mergedEvents.length}, 其中合并结果高点低于 dangerLine: ${above.length}`)
  if (above.length) {
    console.log('异常合并（新球出生即越过红线）:')
    above.forEach(e => console.log('  ', JSON.stringify(e)))
  }
  // 现在看看游戏结束时是不是 game over
  console.log('isGameOver:', engine.gameState.isGameOver)
  console.log('最终存活:', engine.fruits.map(f => `L${f.fruitIndex+1}@y${f.y.toFixed(0)}`).join(' '))
}

console.log('\n========== 只投中等球 L4(北大 r=44)，最容易堆高的场景 ==========')
{
  const levels = loadLevels('china-universities.json')
  const engine = createEngine(levels, 90)
  let events = []
  const origMake = engine.makeItem.bind(engine)
  engine.makeItem = (lv,x,y,vx,vy,src,a,w) => {
    const b = origMake(lv,x,y,vx,vy,src,a,w)
    if (src==='merge') { const l=levels[lv]; events.push({newLvl:lv+1,name:l.name,r:l.radius,topY:(y-l.radius).toFixed(0),above:y-l.radius<90}) }
    return b
  }
  for (let d=0; d<25; d++) {
    engine.fruits.push(engine.makeItem(3, 100+Math.random()*200, engine.spawnY, 0,20,'drop',0,0))
    for(let t=0;t<380 && !engine.gameState.isGameOver;t++) engine.physicsStep(1/120)
    if (engine.gameState.isGameOver) { console.log(`  第${d+1}次投后 game over`); break }
  }
  const above = events.filter(e=>e.above)
  console.log(`合并 ${events.length} 次, 其中 topY<90 的 ${above.length} 次:`)
  above.forEach(e=>console.log('  ',JSON.stringify(e)))
}
