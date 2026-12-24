// 用真实关卡数据生成"经典水果 / 经典商品"离线版 HTML，完全模拟 PlayPage 下载逻辑
// 用法：node scripts/gen-classic-goods-offline.mjs [pack-id] [输出名]
// 默认：classic-fruits
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PACK_ID = process.argv[2] || 'classic-fruits'
const OUT_NAME = process.argv[3] || PACK_ID

const rawPlugin = {
  name: 'raw',
  setup(b) {
    b.onResolve({ filter: /\?raw$/ }, async (args) => {
      const resolved = await b.resolve(args.path.replace(/\?raw$/, ''), {
        resolveDir: args.resolveDir, kind: args.kind,
      })
      return { path: resolved.path, namespace: 'raw' }
    })
    b.onLoad({ filter: /.*/, namespace: 'raw' }, (args) => ({
      contents: readFileSync(args.path, 'utf8'), loader: 'text',
    }))
  },
}

const out = await build({
  entryPoints: ['src/game/offlineExport.ts'],
  bundle: true, format: 'esm', platform: 'node', write: false,
  plugins: [rawPlugin],
})
const tmpDir = '.tmp-offline'
mkdirSync(tmpDir, { recursive: true })
const outPath = path.join(tmpDir, 'offlineExport.mjs')
writeFileSync(outPath, out.outputFiles[0].text)
const { buildOfflineGame } = await import(pathToFileURL(outPath).href + `?t=${Date.now()}`)

// 1) 拿线上 pack 的真实关卡数据
const apiRes = await fetch(`https://mergecraft-ewh.pages.dev/api/materials/${PACK_ID}`)
const apiJson = await apiRes.json()
const levels = apiJson.data.levels
console.log(`[${PACK_ID}] 关卡数: ${levels.length}`)

// 2) 把每张图 fetch 转 base64（SVG 注入 width）
const toBase64 = (s) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}
const fetchAsDataUri = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`fetch ${url} 失败`)
  const ct = res.headers.get('content-type') || ''
  if (ct.includes('svg') || /\.svg(\?|#|$)/i.test(url)) {
    let text = await res.text()
    if (!/<svg[^>]*\bwidth=/i.test(text)) {
      text = text
        .replace(/<svg(\s)/i, '<svg width="128" height="128"$1')
        .replace(/<svg>/i, '<svg width="128" height="128">')
    }
    return `data:image/svg+xml;base64,${toBase64(text)}`
  }
  const buf = Buffer.from(await res.arrayBuffer())
  return `data:${ct || 'image/png'};base64,${buf.toString('base64')}`
}

const levelsWithImages = await Promise.all(levels.map(async (lvl) => {
  const absUrl = 'https://mergecraft-ewh.pages.dev' + lvl.imageUrl
  const dataUri = await fetchAsDataUri(absUrl)
  return { ...lvl, imageUrl: dataUri }
}))

// 3) 生成离线 HTML
const html = buildOfflineGame({
  title: apiJson.data.name || PACK_ID,
  levels: levelsWithImages,
  config: {},
  authorName: apiJson.data.authorName || '官方',
})

// 4) 保存
const destPath = path.join(tmpDir, `${OUT_NAME}-offline.html`)
writeFileSync(destPath, html)
console.log(`✅ 已生成 ${destPath} (${(html.length / 1024).toFixed(1)} KB)`)

// 5) 校验
const checks = {
  noCdn: !html.includes('cdn.jsdelivr.net'),
  noCdnCdnjs: !html.includes('cdnjs.cloudflare.com'),
  matterInlined: html.includes('Engine.create') && html.includes('Matter'),
  placeholderReplaced: !html.includes('/*__MATTER_JS__*/'),
  imageInlined: levelsWithImages.every(l => html.includes(l.imageUrl.slice(0, 40))),
  noExternalScriptSrc: !/<script\s+src=["']https?:/.test(html),
  drawNoClip: !html.includes('ctx.clip()'), // 不再调用 ctx.clip
  drawContainFit: html.includes('fitScale'), // contain 模式缩放
  drawCentroidAlign: html.includes('reduce((s, v)'), // centroid 反向平移
}
console.log('离线 HTML 校验:')
for (const [k, v] of Object.entries(checks)) console.log(`  ${v ? '✅' : '❌'} ${k}`)
console.log(Object.values(checks).every(Boolean) ? '\n✅ 全部通过' : '\n❌ 有问题')