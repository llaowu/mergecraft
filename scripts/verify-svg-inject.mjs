// 模拟 PlayPage.toDataUri 里的 SVG 宽高注入逻辑，验证它在真实 SVG 上能产出合法的 data URI
import { readFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'

const files = [
  'public/materials/classic-goods/4.svg',   // 灯（之前 bug 2 出现的"文字占位"）
  'public/materials/classic-goods/1.svg',   // 随机抽几个一起验
  'public/materials/classic-goods/2.svg',   // 铅笔：<svg xmlns=...> 紧跟属性，旧正则匹配失败导致占位
  'public/materials/world-universities/sysu.png', // PNG 路径，确认走 PNG 分支不会错
  'public/materials/world-universities/xjtu.svg',  // SVG（已有 width 的）
]

const toBase64 = (s) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return Buffer.from(bin, 'binary').toString('base64')
}

let pass = 0, fail = 0
for (const f of files) {
  const text = readFileSync(f, 'utf8')
  const isSvg = /\.svg(\?|#|$)/i.test(f)
  let hasWidth = false
  let out
  if (isSvg) {
    hasWidth = /<svg[^>]*\bwidth=/i.test(text)
    const sized = hasWidth
      ? text
      : text.replace(/<svg\b/i, '<svg width="128" height="128" ')
    out = 'data:image/svg+xml;base64,' + toBase64(sized)
  } else {
    const b64 = readFileSync(f).toString('base64')
    out = 'data:;base64,' + b64
  }

  const ok = out.startsWith('data:image/svg+xml;base64,') || out.startsWith('data:;base64,')
  if (isSvg) {
    const back = Buffer.from(out.split(',')[1], 'base64').toString('utf8')
    const has128 = /width="128"/.test(back) && /height="128"/.test(back)
    const wellFormed = (back.startsWith('<svg') || back.startsWith('<?xml')) && back.includes('</svg>')
    const spaceOk = /height="128"\s+xmlns/.test(back) || /xmlns[^>]*\bwidth=/.test(back) || hasWidth
    // 判定：原本就有 width→保留即可；原本没 width→必须注入 128。两者都要 well-formed
    const sizedOk = hasWidth || has128
    const allOk = ok && sizedOk && wellFormed && spaceOk
    console.log(`${allOk ? '✅' : '❌'} ${f}  originHasWidth=${hasWidth} sized128=${has128} wellFormed=${wellFormed} spaceKept=${spaceOk}`)
    allOk ? pass++ : fail++
  } else {
    console.log(`✅ ${f} (PNG 分支占位)`)
    pass++
  }
}
console.log(`\n结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)