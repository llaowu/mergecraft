// 验证"下载离线版"生成的 HTML 是否真正自包含（无 CDN、matter 内联、图片内联）。
// 用 esbuild 把 offlineExport.ts 打包成 node 可加载的模块，并模拟运行时调用。
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const rawPlugin = {
  name: 'raw',
  setup(b) {
    b.onResolve({ filter: /\?raw$/ }, async (args) => {
      const resolved = await b.resolve(args.path.replace(/\?raw$/, ''), {
        resolveDir: args.resolveDir,
        kind: args.kind,
      })
      return { path: resolved.path, namespace: 'raw' }
    })
    b.onLoad({ filter: /.*/, namespace: 'raw' }, (args) => ({
      contents: readFileSync(args.path, 'utf8'),
      loader: 'text',
    }))
  },
}

const out = await build({
  entryPoints: ['src/game/offlineExport.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  plugins: [rawPlugin],
})

const tmpDir = '.tmp-offline'
mkdirSync(tmpDir, { recursive: true })
const outPath = path.join(tmpDir, 'offlineExport.mjs')
writeFileSync(outPath, out.outputFiles[0].text)

const { buildOfflineGame } = await import(pathToFileURL(outPath).href + `?t=${Date.now()}`)

const b64 = readFileSync('public/materials/world-universities/sysu.png').toString('base64')
const dataUri = 'data:image/png;base64,' + b64

const html = buildOfflineGame({
  title: '测试离线版',
  levels: [
    { level: 1, name: '中山', radius: 85, score: 100, color: '#006633', imageUrl: dataUri },
    { level: 2, name: '北大', radius: 91, score: 110, color: '#8B0000', imageUrl: undefined },
  ],
  config: {},
  authorName: 'llaowu',
})

writeFileSync(path.join(tmpDir, 'test.html'), html)

const checks = {
  noCdn: !html.includes('cdn.jsdelivr.net'),
  matterInlined: html.includes('Engine.create') && html.includes('Matter'),
  placeholderReplaced: !html.includes('/*__MATTER_JS__*/'),
  imageInlined: html.includes(dataUri),
  noExternalScriptSrc: !/<script\s+src=["']https?:/.test(html),
}

console.log('离线 HTML 校验结果:')
for (const [k, v] of Object.entries(checks)) {
  console.log(`  ${v ? '✅' : '❌'} ${k}`)
}
const allPass = Object.values(checks).every(Boolean)
console.log(allPass ? '\n✅ 全部通过：生成的 HTML 已自包含，可离线运行' : '\n❌ 有项目未通过')
process.exit(allPass ? 0 : 1)
