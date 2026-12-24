// 用 puppeteer-core + 本机 Edge 自动加载离线 HTML、投放几个球、截图存到 screenshots/
// 用法：node scripts/snapshot-offline.mjs [offline-html-path]
// 默认：.workbuddy/offline-classic-fruits.html
import puppeteer from 'puppeteer-core'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { mkdirSync } from 'node:fs'

const HTML = path.resolve(process.argv[2] || '.workbuddy/offline-classic-fruits.html')
if (!existsSync(HTML)) {
  console.error(`HTML 不存在: ${HTML}`)
  process.exit(1)
}
const SHOTS_DIR = 'screenshots'
mkdirSync(SHOTS_DIR, { recursive: true })

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
if (!existsSync(EDGE)) {
  console.error(`Edge 不存在: ${EDGE}`)
  process.exit(1)
}

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  defaultViewport: { width: 400, height: 800, deviceScaleFactor: 2 },
})

try {
  const page = await browser.newPage()
  // 捕获 console 错误（用户也能看到物理引擎/图片加载报错）
  page.on('pageerror', (err) => console.log('  [pageerror]', err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      console.log(`  [${msg.type()}]`, msg.text())
    }
  })

  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/')
  console.log(`打开: ${fileUrl}`)
  await page.goto(fileUrl, { waitUntil: 'networkidle0', timeout: 30000 })
  // 等图片/物理引擎稳定
  await new Promise((r) => setTimeout(r, 1500))

  // 截图 1：初始状态（只有 ghost 球预览）
  const snap1 = `${SHOTS_DIR}/offline-1-initial.png`
  await page.screenshot({ path: snap1, fullPage: false })
  console.log(`✅ 截图 1 (初始): ${snap1}`)

  // 自动投放 4 个球（不同 x 位置），间隔 600ms
  const canvasBox = await page.evaluate(() => {
    const c = document.getElementById('game')
    const r = c.getBoundingClientRect()
    return { x: r.left, y: r.top, w: r.width, h: r.height }
  })
  console.log(`画布: x=${canvasBox.x}, y=${canvasBox.y}, ${canvasBox.w}x${canvasBox.h}`)

  for (let i = 0; i < 4; i++) {
    const x = canvasBox.x + canvasBox.w * (0.2 + i * 0.2)
    const y = canvasBox.y + 80 // dangerLine 上方一点
    await page.mouse.click(x, y)
    await new Promise((r) => setTimeout(r, 600))
  }
  // 等球稳定
  await new Promise((r) => setTimeout(r, 2500))

  const snap2 = `${SHOTS_DIR}/offline-2-after-drops.png`
  await page.screenshot({ path: snap2, fullPage: false })
  console.log(`✅ 截图 2 (投放 4 球后): ${snap2}`)

  // 抓 canvas 数据 + 物理引擎状态做硬断言
  const stats = await page.evaluate(() => {
    const c = document.getElementById('game')
    if (!c) return null
    // 离线版 Matter 是 window.Matter (全局)，找 world
    // 但 offlineExport 没暴露 world 到 window，只能从 canvas 像素判断
    // 简化：返回 canvas 尺寸 + 是否包含非背景色像素
    const ctx = c.getContext('2d')
    const img = ctx.getImageData(0, 0, c.width, c.height)
    let nonBg = 0
    for (let i = 0; i < img.data.length; i += 4) {
      const r = img.data[i], g = img.data[i+1], b = img.data[i+2]
      // 背景色 #fafafa (250, 250, 250) 或透明
      if (!(r > 240 && g > 240 && b > 240) && !(r === 0 && g === 0 && b === 0)) nonBg++
    }
    return {
      canvasW: c.width,
      canvasH: c.height,
      nonBgPixels: nonBg,
      // 检查是否还有"占位文字"——通过 image 是否加载：traverse window.images object
      imagesLoaded: window.images ? Object.keys(window.images).length : 'unknown',
    }
  })
  console.log('canvas 统计:', stats)
} finally {
  await browser.close()
}