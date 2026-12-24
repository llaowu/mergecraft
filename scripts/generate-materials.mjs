/**
 * MergeCraft 素材包生成脚本
 * 生成三个素材包：经典水果、经典商品、高校校徽
 * 水果和商品使用 twemoji (CC BY 4.0) 的 SVG
 * 校徽使用手写 SVG 圆形徽章
 */

import fs from 'fs'
import path from 'path'
import https from 'https'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = path.resolve(__dirname, '..')
const OUTPUT_DIR = path.join(PROJECT_ROOT, 'public', 'materials')
const PACKS_DIR = path.join(PROJECT_ROOT, 'src', 'data', 'material-packs')

// twemoji SVG CDN
const TWEMOJI_BASE = 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/'

// ==================== 素材定义 ====================

// 正圆 12 顶点（从顶部开始顺时针，归一化坐标）
const CIRCLE12 = [
  {x: 0, y: -1}, {x: 0.5, y: -0.866}, {x: 0.866, y: -0.5}, {x: 1, y: 0},
  {x: 0.866, y: 0.5}, {x: 0.5, y: 0.866}, {x: 0, y: 1}, {x: -0.5, y: 0.866},
  {x: -0.866, y: 0.5}, {x: -1, y: 0}, {x: -0.866, y: -0.5}, {x: -0.5, y: -0.866}
]

// 椭圆 12 顶点（x 方向压缩）
function ellipse12(scaleX) {
  return CIRCLE12.map(v => ({ x: v.x * scaleX, y: v.y }))
}

// 经典水果（11级，从小到大）
const FRUITS = [
  // 樱桃：近似圆形（twemoji 是双樱桃带柄，物理轮廓用圆形）
  { level: 1, name: '樱桃', emoji: '1f352', radius: 14, score: 1, color: '#E74040', vertices: [...CIRCLE12] },
  // 草莓：心形，顶部宽底部尖
  { level: 2, name: '草莓', emoji: '1f353', radius: 19, score: 3, color: '#FF4757',
    vertices: [
      {x: 0, y: -0.7}, {x: 0.5, y: -0.8}, {x: 0.85, y: -0.4}, {x: 0.9, y: 0.2},
      {x: 0.6, y: 0.6}, {x: 0.2, y: 0.9}, {x: 0, y: 1}, {x: -0.2, y: 0.9},
      {x: -0.6, y: 0.6}, {x: -0.9, y: 0.2}, {x: -0.85, y: -0.4}, {x: -0.5, y: -0.8}
    ]
  },
  // 葡萄：正圆
  { level: 3, name: '葡萄', emoji: '1f347', radius: 26, score: 6, color: '#8E44AD', vertices: [...CIRCLE12] },
  // 橙子：正圆
  { level: 4, name: '橙子', emoji: '1f34a', radius: 34, score: 10, color: '#FF7F50', vertices: [...CIRCLE12] },
  // 柠檬：椭圆形（两端略尖）
  { level: 5, name: '柠檬', emoji: '1f34b', radius: 42, score: 15, color: '#F1C40F', vertices: ellipse12(0.78) },
  // 猕猴桃：椭圆形
  { level: 6, name: '猕猴桃', emoji: '1f95d', radius: 50, score: 21, color: '#27AE60', vertices: ellipse12(0.88) },
  // 桃子：圆形带尖顶
  { level: 7, name: '桃子', emoji: '1f351', radius: 58, score: 28, color: '#FFB6C1',
    vertices: [
      {x: 0, y: -1.1}, {x: 0.5, y: -0.85}, {x: 0.85, y: -0.5}, {x: 0.95, y: 0},
      {x: 0.85, y: 0.5}, {x: 0.5, y: 0.85}, {x: 0, y: 0.95}, {x: -0.5, y: 0.85},
      {x: -0.85, y: 0.5}, {x: -0.95, y: 0}, {x: -0.85, y: -0.5}, {x: -0.5, y: -0.85}
    ]
  },
  // 菠萝：椭圆身体 + 顶部叶冠（尖顶）
  { level: 8, name: '菠萝', emoji: '1f34d', radius: 66, score: 36, color: '#F39C12',
    vertices: [
      {x: 0, y: -1}, {x: 0.3, y: -0.75}, {x: 0.6, y: -0.5}, {x: 0.75, y: 0},
      {x: 0.65, y: 0.5}, {x: 0.35, y: 0.85}, {x: 0, y: 1}, {x: -0.35, y: 0.85},
      {x: -0.65, y: 0.5}, {x: -0.75, y: 0}, {x: -0.6, y: -0.5}, {x: -0.3, y: -0.75}
    ]
  },
  // 椰子：正圆
  { level: 9, name: '椰子', emoji: '1f965', radius: 74, score: 45, color: '#8B4513', vertices: [...CIRCLE12] },
  // 西瓜：正圆
  { level: 10, name: '西瓜', emoji: '1f349', radius: 84, score: 55, color: '#2ECC71', vertices: [...CIRCLE12] },
  // 哈密瓜：椭圆形
  { level: 11, name: '哈密瓜', emoji: '1f348', radius: 96, score: 66, color: '#A8E6CF', vertices: ellipse12(0.9) },
]

// 经典商品（11级，按价值从小到大）
// 每个商品带有自定义物理轮廓顶点（归一化坐标 -1~1，中心为原点）
const GOODS = [
  {
    level: 1, name: '钥匙', emoji: '1f511', radius: 14, score: 1, color: '#F4D03F',
    vertices: [
      {x: -0.45, y: -0.7}, {x: -0.5, y: -0.4}, {x: -0.45, y: -0.1},
      {x: -0.12, y: -0.1}, {x: -0.12, y: 0.9}, {x: 0.12, y: 0.9},
      {x: 0.12, y: -0.1}, {x: 0.45, y: -0.1}, {x: 0.5, y: -0.4}, {x: 0.45, y: -0.7}
    ]
  },
  {
    level: 2, name: '铅笔', emoji: '270f', radius: 19, score: 3, color: '#F39C12',
    vertices: [
      {x: -0.15, y: -0.9}, {x: 0, y: -1}, {x: 0.15, y: -0.9},
      {x: 0.15, y: 0.8}, {x: 0.1, y: 1}, {x: -0.1, y: 1}, {x: -0.15, y: 0.8}
    ]
  },
  {
    level: 3, name: '书本', emoji: '1f4d5', radius: 26, score: 6, color: '#C0392B',
    vertices: [
      {x: -0.7, y: -0.85}, {x: -0.6, y: -0.95}, {x: 0.6, y: -0.95},
      {x: 0.7, y: -0.85}, {x: 0.7, y: 0.85}, {x: 0.6, y: 0.95},
      {x: -0.6, y: 0.95}, {x: -0.7, y: 0.85}
    ]
  },
  {
    level: 4, name: '灯泡', emoji: '1f4a1', radius: 34, score: 10, color: '#F1C40F',
    vertices: [
      {x: -0.5, y: -0.6}, {x: -0.6, y: -0.3}, {x: -0.6, y: 0.2},
      {x: -0.5, y: 0.5}, {x: -0.25, y: 0.6}, {x: -0.25, y: 0.9},
      {x: 0.25, y: 0.9}, {x: 0.25, y: 0.6}, {x: 0.5, y: 0.5},
      {x: 0.6, y: 0.2}, {x: 0.6, y: -0.3}, {x: 0.5, y: -0.6}
    ]
  },
  {
    level: 5, name: '耳机', emoji: '1f3a7', radius: 42, score: 15, color: '#34495E',
    vertices: [
      {x: -0.7, y: -0.2}, {x: -0.75, y: 0.1}, {x: -0.6, y: 0.4},
      {x: -0.4, y: 0.5}, {x: -0.3, y: 0.3}, {x: -0.3, y: -0.1},
      {x: -0.2, y: -0.5}, {x: 0, y: -0.7}, {x: 0.2, y: -0.5},
      {x: 0.3, y: -0.1}, {x: 0.3, y: 0.3}, {x: 0.4, y: 0.5},
      {x: 0.6, y: 0.4}, {x: 0.75, y: 0.1}, {x: 0.7, y: -0.2}
    ]
  },
  {
    level: 6, name: '相机', emoji: '1f4f7', radius: 50, score: 21, color: '#2C3E50',
    vertices: [
      {x: -0.7, y: -0.5}, {x: -0.6, y: -0.6}, {x: -0.2, y: -0.6},
      {x: -0.1, y: -0.7}, {x: 0.1, y: -0.7}, {x: 0.2, y: -0.6},
      {x: 0.6, y: -0.6}, {x: 0.7, y: -0.5}, {x: 0.7, y: 0.5},
      {x: 0.6, y: 0.6}, {x: -0.6, y: 0.6}, {x: -0.7, y: 0.5}
    ]
  },
  {
    level: 7, name: '游戏机', emoji: '1f3ae', radius: 58, score: 28, color: '#E74C3C',
    vertices: [
      {x: -0.8, y: -0.4}, {x: -0.85, y: -0.2}, {x: -0.85, y: 0.3},
      {x: -0.8, y: 0.5}, {x: -0.5, y: 0.5}, {x: -0.5, y: 0.6},
      {x: 0.5, y: 0.6}, {x: 0.5, y: 0.5}, {x: 0.8, y: 0.5},
      {x: 0.85, y: 0.3}, {x: 0.85, y: -0.2}, {x: 0.8, y: -0.4},
      {x: 0.5, y: -0.4}, {x: 0.5, y: -0.5}, {x: -0.5, y: -0.5},
      {x: -0.5, y: -0.4}
    ]
  },
  {
    level: 8, name: '手表', emoji: '231a', radius: 66, score: 36, color: '#7F8C8D',
    vertices: [
      {x: -0.2, y: -0.9}, {x: 0.2, y: -0.9}, {x: 0.2, y: -0.5},
      {x: 0.4, y: -0.3}, {x: 0.5, y: 0}, {x: 0.4, y: 0.3},
      {x: 0.2, y: 0.5}, {x: 0.2, y: 0.9}, {x: -0.2, y: 0.9},
      {x: -0.2, y: 0.5}, {x: -0.4, y: 0.3}, {x: -0.5, y: 0},
      {x: -0.4, y: -0.3}, {x: -0.2, y: -0.5}
    ]
  },
  {
    level: 9, name: '手机', emoji: '1f4f1', radius: 74, score: 45, color: '#3498DB',
    vertices: [
      {x: -0.4, y: -0.85}, {x: -0.35, y: -0.9}, {x: 0.35, y: -0.9},
      {x: 0.4, y: -0.85}, {x: 0.4, y: 0.85}, {x: 0.35, y: 0.9},
      {x: -0.35, y: 0.9}, {x: -0.4, y: 0.85}
    ]
  },
  {
    level: 10, name: '笔记本', emoji: '1f4bb', radius: 84, score: 55, color: '#95A5A6',
    vertices: [
      {x: -0.7, y: -0.7}, {x: -0.65, y: -0.75}, {x: 0.65, y: -0.75},
      {x: 0.7, y: -0.7}, {x: 0.7, y: 0.3}, {x: 0.65, y: 0.35},
      {x: 0.9, y: 0.4}, {x: 0.95, y: 0.5}, {x: 0.95, y: 0.6},
      {x: 0.9, y: 0.65}, {x: -0.9, y: 0.65}, {x: -0.95, y: 0.6},
      {x: -0.95, y: 0.5}, {x: -0.9, y: 0.4}, {x: -0.65, y: 0.35},
      {x: -0.7, y: 0.3}
    ]
  },
  {
    level: 11, name: '汽车', emoji: '1f697', radius: 96, score: 66, color: '#E74C3C',
    vertices: [
      {x: -0.8, y: 0.1}, {x: -0.75, y: -0.1}, {x: -0.5, y: -0.3},
      {x: -0.3, y: -0.5}, {x: 0.2, y: -0.5}, {x: 0.4, y: -0.3},
      {x: 0.7, y: -0.2}, {x: 0.8, y: 0}, {x: 0.8, y: 0.3},
      {x: 0.6, y: 0.4}, {x: 0.5, y: 0.6}, {x: 0.3, y: 0.6},
      {x: 0.2, y: 0.4}, {x: -0.2, y: 0.4}, {x: -0.3, y: 0.6},
      {x: -0.5, y: 0.6}, {x: -0.6, y: 0.4}, {x: -0.8, y: 0.3}
    ]
  },
]

// 高校校徽（11级，按建校时间从早到晚）
const UNIVERSITIES = [
  { level: 1, name: '武大', fullName: '武汉大学', year: 1893, radius: 20, score: 1, color: '#1A5276', bgColor: '#EBF5FB' },
  { level: 2, name: '交大', fullName: '上海交通大学', year: 1896, radius: 28, score: 3, color: '#C0392B', bgColor: '#FDEDEC' },
  { level: 3, name: '浙大', fullName: '浙江大学', year: 1897, radius: 36, score: 6, color: '#0066CC', bgColor: '#E8F4FD' },
  { level: 4, name: '北大', fullName: '北京大学', year: 1898, radius: 44, score: 10, color: '#8B0000', bgColor: '#FFF0F0' },
  { level: 5, name: '复旦', fullName: '复旦大学', year: 1905, radius: 52, score: 15, color: '#003366', bgColor: '#E8F0F8' },
  { level: 6, name: '南大', fullName: '南京大学', year: 1902, radius: 60, score: 21, color: '#4A235A', bgColor: '#F4ECF7' },
  { level: 7, name: '清华', fullName: '清华大学', year: 1911, radius: 68, score: 28, color: '#6A1B9A', bgColor: '#F3E5F5' },
  { level: 8, name: '哈工大', fullName: '哈尔滨工业大学', year: 1920, radius: 76, score: 36, color: '#1565C0', bgColor: '#E3F2FD' },
  { level: 9, name: '中山', fullName: '中山大学', year: 1924, radius: 84, score: 45, color: '#006400', bgColor: '#E8F5E9' },
  { level: 10, name: '中科大', fullName: '中国科学技术大学', year: 1958, radius: 92, score: 55, color: '#0D47A1', bgColor: '#E8EAF6' },
  { level: 11, name: '西交', fullName: '西安交通大学', year: 1896, radius: 100, score: 66, color: '#B71C1C', bgColor: '#FFEBEE' },
]

// ==================== 工具函数 ====================

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath)
    https.get(url, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        // 重定向
        https.get(response.headers.location, (res2) => {
          res2.pipe(file)
          file.on('finish', () => {
            file.close()
            resolve()
          })
        }).on('error', reject)
      } else {
        response.pipe(file)
        file.on('finish', () => {
          file.close()
          resolve()
        })
      }
    }).on('error', (err) => {
      fs.unlink(destPath, () => {})
      reject(err)
    })
  })
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

// 生成高校校徽 SVG
function generateUniversitySVG(uni) {
  const size = 200
  const cx = size / 2
  const cy = size / 2
  const outerR = 90
  const innerR = 72
  const textSize = uni.name.length <= 2 ? 36 : uni.name.length === 3 ? 30 : 24

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <defs>
    <linearGradient id="bg-${uni.name}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:${uni.bgColor};stop-opacity:1" />
      <stop offset="100%" style="stop-color:white;stop-opacity:1" />
    </linearGradient>
  </defs>
  <!-- 外圈 -->
  <circle cx="${cx}" cy="${cy}" r="${outerR}" fill="${uni.color}" />
  <!-- 内圈背景 -->
  <circle cx="${cx}" cy="${cy}" r="${innerR}" fill="url(#bg-${uni.name})" />
  <!-- 内圈边框 -->
  <circle cx="${cx}" cy="${cy}" r="${innerR}" fill="none" stroke="${uni.color}" stroke-width="2" />
  <!-- 顶部年份 -->
  <text x="${cx}" y="${cy - 28}" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="bold" fill="${uni.color}">${uni.year}</text>
  <!-- 中央校名简称 -->
  <text x="${cx}" y="${cy + 8}" text-anchor="middle" font-family="'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="${textSize}" font-weight="bold" fill="${uni.color}">${uni.name}</text>
  <!-- 底部星星装饰 -->
  <text x="${cx}" y="${cy + 40}" text-anchor="middle" font-size="12" fill="${uni.color}">★ ★ ★</text>
</svg>`
}

// 生成素材包 JSON
function generatePackJSON(packId, name, description, items, imageBasePath) {
  const levels = items.map((item) => {
    const level = {
      level: item.level,
      name: item.name,
      imageUrl: `${imageBasePath}/${packId}/${item.level}.svg`,
      radius: item.radius,
      score: item.score,
      color: item.color,
    }
    // 包含自定义物理轮廓顶点（如果有）
    if (item.vertices && item.vertices.length >= 3) {
      level.vertices = item.vertices
    }
    return level
  })

  return {
    id: packId,
    name,
    description,
    authorId: 'official',
    authorName: '官方',
    levels,
    thumbnailUrl: `${imageBasePath}/${packId}/11.svg`,
    isOfficial: true,
    isPublic: true,
    playCount: 0,
    likeCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tags: ['官方', name.includes('水果') ? '水果' : name.includes('商品') ? '物品' : '高校'],
  }
}

// 生成种子数据 SQL
function generateSeedSQL(packs) {
  let sql = '-- MergeCraft 官方素材包种子数据\n'
  sql += '-- 生成时间: ' + new Date().toISOString() + '\n\n'

  packs.forEach((pack) => {
    const levelsJson = JSON.stringify(pack.levels).replace(/'/g, "''")
    const tagsJson = JSON.stringify(pack.tags).replace(/'/g, "''")
    sql += `INSERT OR IGNORE INTO material_packs (id, name, description, author_id, levels_data, thumbnail_url, is_official, is_public, tags) VALUES (`
    sql += `'${pack.id}', '${pack.name}', '${pack.description}', 'official', '${levelsJson}', '${pack.thumbnailUrl}', 1, 1, '${tagsJson}');\n`
  })

  return sql
}

// ==================== 主流程 ====================

async function main() {
  console.log('🚀 开始生成 MergeCraft 素材包...\n')

  // 1. 创建输出目录
  ensureDir(OUTPUT_DIR)
  ensureDir(PACKS_DIR)
  ensureDir(path.join(OUTPUT_DIR, 'classic-fruits'))
  ensureDir(path.join(OUTPUT_DIR, 'classic-goods'))
  ensureDir(path.join(OUTPUT_DIR, 'china-universities'))

  // 2. 下载水果 SVG
  console.log('🍎 下载水果素材 (twemoji)...')
  for (const fruit of FRUITS) {
    const url = `${TWEMOJI_BASE}${fruit.emoji}.svg`
    const dest = path.join(OUTPUT_DIR, 'classic-fruits', `${fruit.level}.svg`)
    try {
      await downloadFile(url, dest)
      console.log(`  ✓ ${fruit.name} (${fruit.emoji}.svg)`)
    } catch (err) {
      console.log(`  ✗ ${fruit.name} 下载失败: ${err.message}`)
    }
  }

  // 3. 下载商品 SVG
  console.log('\n📦 下载商品素材 (twemoji)...')
  for (const good of GOODS) {
    const url = `${TWEMOJI_BASE}${good.emoji}.svg`
    const dest = path.join(OUTPUT_DIR, 'classic-goods', `${good.level}.svg`)
    try {
      await downloadFile(url, dest)
      console.log(`  ✓ ${good.name} (${good.emoji}.svg)`)
    } catch (err) {
      console.log(`  ✗ ${good.name} 下载失败: ${err.message}`)
    }
  }

  // 4. 生成高校校徽 SVG
  console.log('\n🎓 生成高校校徽 SVG...')
  for (const uni of UNIVERSITIES) {
    const svg = generateUniversitySVG(uni)
    const dest = path.join(OUTPUT_DIR, 'china-universities', `${uni.level}.svg`)
    fs.writeFileSync(dest, svg, 'utf-8')
    console.log(`  ✓ ${uni.fullName} (${uni.name})`)
  }

  // 5. 生成素材包 JSON
  console.log('\n📄 生成素材包配置...')
  const imageBasePath = '/materials'

  const fruitsPack = generatePackJSON(
    'classic-fruits',
    '经典水果',
    '经典合成大西瓜水果主题，从樱桃到哈密瓜共11级。使用 twemoji 素材，CC BY 4.0 授权。',
    FRUITS,
    imageBasePath
  )

  const goodsPack = generatePackJSON(
    'classic-goods',
    '经典商品',
    '日常商品主题，从钥匙到汽车共11级，价值递增。使用 twemoji 素材，CC BY 4.0 授权。',
    GOODS,
    imageBasePath
  )

  const universitiesPack = generatePackJSON(
    'china-universities',
    '中国高校校徽',
    '中国知名高校校徽主题，共11所高校。合成升级感受名校进阶之路。',
    UNIVERSITIES,
    imageBasePath
  )

  // 写入 JSON 文件
  fs.writeFileSync(path.join(PACKS_DIR, 'classic-fruits.json'), JSON.stringify(fruitsPack, null, 2), 'utf-8')
  fs.writeFileSync(path.join(PACKS_DIR, 'classic-goods.json'), JSON.stringify(goodsPack, null, 2), 'utf-8')
  fs.writeFileSync(path.join(PACKS_DIR, 'china-universities.json'), JSON.stringify(universitiesPack, null, 2), 'utf-8')
  console.log('  ✓ 3 个素材包配置已生成')

  // 6. 生成种子数据 SQL
  console.log('\n💾 生成数据库种子数据...')
  const seedSQL = generateSeedSQL([fruitsPack, goodsPack, universitiesPack])
  const seedDir = path.join(PROJECT_ROOT, 'supabase', 'migrations')
  ensureDir(seedDir)
  fs.writeFileSync(path.join(seedDir, '0002_seed_official_materials.sql'), seedSQL, 'utf-8')
  console.log('  ✓ 0002_seed_official_materials.sql 已生成')

  // 7. 生成汇总索引
  console.log('\n📚 生成素材索引...')
  const index = {
    generatedAt: new Date().toISOString(),
    packs: [
      { id: 'classic-fruits', name: '经典水果', count: FRUITS.length, source: 'twemoji (CC BY 4.0)' },
      { id: 'classic-goods', name: '经典商品', count: GOODS.length, source: 'twemoji (CC BY 4.0)' },
      { id: 'china-universities', name: '中国高校校徽', count: UNIVERSITIES.length, source: '原创 SVG' },
    ],
  }
  fs.writeFileSync(path.join(PACKS_DIR, 'index.json'), JSON.stringify(index, null, 2), 'utf-8')
  console.log('  ✓ index.json 已生成')

  console.log('\n✅ 全部完成！')
  console.log(`\n📁 输出目录:`)
  console.log(`   SVG 素材: ${OUTPUT_DIR}`)
  console.log(`   素材包配置: ${PACKS_DIR}`)
  console.log(`   种子数据: ${path.join(seedDir, '0002_seed_official_materials.sql')}`)
  console.log(`\n📊 统计:`)
  console.log(`   水果: ${FRUITS.length} 级`)
  console.log(`   商品: ${GOODS.length} 级`)
  console.log(`   校徽: ${UNIVERSITIES.length} 级`)
  console.log(`   总计: ${FRUITS.length + GOODS.length + UNIVERSITIES.length} 张 SVG`)
}

main().catch(console.error)
