import React, { useRef, useState, useCallback, useEffect } from 'react'

export interface Vertex {
  x: number
  y: number
}

interface ShapeEditorProps {
  imageUrl?: string
  vertices: Vertex[]
  onChange: (vertices: Vertex[]) => void
  radius?: number
  height?: number
}

// 生成圆形顶点（默认轮廓）
export function generateCircleVertices(count = 12): Vertex[] {
  const verts: Vertex[] = []
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2
    verts.push({ x: Math.cos(angle), y: Math.sin(angle) })
  }
  return verts
}

// 归一化坐标转 SVG 坐标（viewBox: -100~100）
const toSvg = (v: Vertex) => ({ x: v.x * 100, y: v.y * 100 })
// SVG 坐标转归一化坐标
const toNorm = (x: number, y: number) => ({ x: x / 100, y: y / 100 })

export const ShapeEditor: React.FC<ShapeEditorProps> = ({
  imageUrl,
  vertices,
  onChange,
  height = 320,
}) => {
  const svgRef = useRef<SVGSVGElement>(null)
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [showImage, setShowImage] = useState(true)
  const [showCircleGuide, setShowCircleGuide] = useState(true)
  const [extracting, setExtracting] = useState(false)
  const [extractError, setExtractError] = useState<string | null>(null)

  // 获取 SVG 中的归一化坐标
  const getNormCoords = useCallback((e: React.MouseEvent | MouseEvent): Vertex => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const rect = svg.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 200 - 100
    const y = ((e.clientY - rect.top) / rect.height) * 200 - 100
    return toNorm(x, y)
  }, [])

  // 拖拽顶点
  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (draggingIndex === null) return
      const pos = getNormCoords(e)
      // 限制在 -1.2 ~ 1.2 范围内，允许略微超出
      const clamped = {
        x: Math.max(-1.2, Math.min(1.2, pos.x)),
        y: Math.max(-1.2, Math.min(1.2, pos.y)),
      }
      const newVerts = [...vertices]
      newVerts[draggingIndex] = clamped
      onChange(newVerts)
    },
    [draggingIndex, vertices, onChange, getNormCoords]
  )

  const handleMouseUp = useCallback(() => {
    setDraggingIndex(null)
  }, [])

  useEffect(() => {
    if (draggingIndex !== null) {
      window.addEventListener('mousemove', handleMouseMove)
      window.addEventListener('mouseup', handleMouseUp)
      return () => {
        window.removeEventListener('mousemove', handleMouseMove)
        window.removeEventListener('mouseup', handleMouseUp)
      }
    }
  }, [draggingIndex, handleMouseMove, handleMouseUp])

  // 点击空白处：在最近的边上插入顶点
  const handleSvgClick = (e: React.MouseEvent) => {
    if (vertices.length < 3) return
    const pos = getNormCoords(e)
    const svgPos = toSvg(pos)

    // 找到最近的边
    let minDist = Infinity
    let insertIndex = -1
    for (let i = 0; i < vertices.length; i++) {
      const a = toSvg(vertices[i])
      const b = toSvg(vertices[(i + 1) % vertices.length])
      const dist = pointToSegmentDistance(svgPos, a, b)
      if (dist < minDist) {
        minDist = dist
        insertIndex = i + 1
      }
    }

    // 只有点击位置离边足够近（<15 SVG单位）才插入
    if (minDist < 15 && insertIndex >= 0) {
      const newVerts = [...vertices]
      newVerts.splice(insertIndex, 0, pos)
      onChange(newVerts)
    }
  }

  // 删除顶点（右键或双击）
  const handleVertexContextMenu = (e: React.MouseEvent, index: number) => {
    e.preventDefault()
    if (vertices.length <= 3) return
    const newVerts = vertices.filter((_, i) => i !== index)
    onChange(newVerts)
  }

  const handleVertexDoubleClick = (index: number) => {
    if (vertices.length <= 3) return
    const newVerts = vertices.filter((_, i) => i !== index)
    onChange(newVerts)
  }

  // 自动提取轮廓（径向采样算法）
  const autoExtract = useCallback(async () => {
    if (!imageUrl) {
      setExtractError('请先上传图片')
      return
    }
    setExtracting(true)
    setExtractError(null)
    try {
      // 加载图片
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = imageUrl
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('图片加载失败'))
      })

      // 绘制到离屏 canvas（固定尺寸保证性能）
      const size = 200
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('无法创建 Canvas 上下文')

      // 等比缩放绘制，居中
      const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight)
      const w = img.naturalWidth * scale
      const h = img.naturalHeight * scale
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)

      const imageData = ctx.getImageData(0, 0, size, size)
      const data = imageData.data

      // 检测背景：取四角平均颜色
      const corners = [
        [2, 2], [size - 3, 2], [2, size - 3], [size - 3, size - 3],
      ]
      let bgR = 0, bgG = 0, bgB = 0, bgA = 0
      for (const [cx, cy] of corners) {
        const idx = (cy * size + cx) * 4
        bgR += data[idx]
        bgG += data[idx + 1]
        bgB += data[idx + 2]
        bgA += data[idx + 3]
      }
      bgR /= 4; bgG /= 4; bgB /= 4; bgA /= 4
      const hasTransparentBg = bgA < 250

      // 判断像素是否为背景
      const isBg = (x: number, y: number): boolean => {
        if (x < 0 || x >= size || y < 0 || y >= size) return true
        const idx = (y * size + x) * 4
        if (hasTransparentBg) {
          return data[idx + 3] < 128
        }
        const dr = data[idx] - bgR
        const dg = data[idx + 1] - bgG
        const db = data[idx + 2] - bgB
        return Math.sqrt(dr * dr + dg * dg + db * db) < 35
      }

      // 找到物体边界框
      let minX = size, minY = size, maxX = 0, maxY = 0
      let found = false
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (!isBg(x, y)) {
            found = true
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
          }
        }
      }

      if (!found) {
        throw new Error('未能检测到物体主体，请确保图片有明确的前景物体')
      }

      const centerX = (minX + maxX) / 2
      const centerY = (minY + maxY) / 2
      const maxHalf = Math.max((maxX - minX) / 2, (maxY - minY) / 2)

      // 径向采样：16 个方向找边界
      const numAngles = 16
      const rawVerts: Vertex[] = []
      for (let i = 0; i < numAngles; i++) {
        const angle = (i / numAngles) * Math.PI * 2 - Math.PI / 2
        const dx = Math.cos(angle)
        const dy = Math.sin(angle)

        // 从中心向外走，找到最后一个非背景像素
        let lastX = centerX
        let lastY = centerY
        for (let r = 0; r < size; r += 1) {
          const px = Math.round(centerX + dx * r)
          const py = Math.round(centerY + dy * r)
          if (isBg(px, py)) break
          lastX = px
          lastY = py
        }

        // 归一化到 -1~1
        rawVerts.push({
          x: (lastX - centerX) / maxHalf,
          y: (lastY - centerY) / maxHalf,
        })
      }

      // 简化到 12 个顶点（均匀采样）
      const simplified: Vertex[] = []
      for (let i = 0; i < 12; i++) {
        const idx = Math.round((i / 12) * rawVerts.length) % rawVerts.length
        simplified.push(rawVerts[idx])
      }

      onChange(simplified)
    } catch (err) {
      const msg = err instanceof Error ? err.message : '提取失败'
      setExtractError(
        msg.includes('crossOrigin') || msg.includes('tainted')
          ? '图片跨域受限：请使用本地上传的图片，或配置图片服务器 CORS'
          : `自动提取失败：${msg}`
      )
    } finally {
      setExtracting(false)
    }
  }, [imageUrl, onChange])

  // 重置为圆形
  const handleResetCircle = () => {
    onChange(generateCircleVertices(12))
  }

  // 清除自定义轮廓（回退到圆形碰撞体）
  const handleClear = () => {
    onChange([])
  }

  // 生成多边形路径
  const polygonPath = () => {
    if (vertices.length < 3) return ''
    const pts = vertices.map((v) => {
      const p = toSvg(v)
      return `${p.x},${p.y}`
    })
    return pts.join(' ')
  }

  const isCustomShape = vertices.length >= 3

  return (
    <div className="w-full">
      {/* 工具栏 */}
      <div className="flex items-center justify-between mb-2 px-1">
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <span>
            顶点数: <strong className="text-gray-700">{vertices.length}</strong>
          </span>
          <span className="text-gray-300">|</span>
          <span>{isCustomShape ? '自定义多边形' : '圆形（默认）'}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={autoExtract}
            disabled={extracting || !imageUrl}
            className={`px-2 py-1 text-xs rounded transition-colors flex items-center gap-1 ${
              extracting
                ? 'bg-blue-100 text-blue-400 cursor-wait'
                : imageUrl
                ? 'bg-blue-500 text-white hover:bg-blue-600'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
            title="自动检测图片边缘生成轮廓"
          >
            {extracting ? '提取中...' : '✨ 自动提取'}
          </button>
          <button
            onClick={() => setShowImage(!showImage)}
            className={`px-2 py-1 text-xs rounded transition-colors ${
              showImage ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
            }`}
          >
            图片
          </button>
          <button
            onClick={() => setShowCircleGuide(!showCircleGuide)}
            className={`px-2 py-1 text-xs rounded transition-colors ${
              showCircleGuide ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
            }`}
          >
            参考圆
          </button>
          <button
            onClick={handleResetCircle}
            className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
          >
            重置圆形
          </button>
          {isCustomShape && (
            <button
              onClick={handleClear}
              className="px-2 py-1 text-xs rounded bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
            >
              清除
            </button>
          )}
        </div>
      </div>

      {/* 编辑区域 */}
      <div
        className="relative w-full rounded-lg border-2 border-dashed border-gray-200 bg-gray-50 overflow-hidden"
        style={{ height }}
      >
        <svg
          ref={svgRef}
          viewBox="-100 -100 200 200"
          className="w-full h-full cursor-crosshair"
          onClick={handleSvgClick}
          preserveAspectRatio="xMidYMid meet"
        >
          {/* 背景图片 */}
          {imageUrl && showImage && (
            <image
              href={imageUrl}
              x="-95"
              y="-95"
              width="190"
              height="190"
              opacity="0.6"
              preserveAspectRatio="xMidYMid meet"
              style={{ pointerEvents: 'none' }}
            />
          )}

          {/* 参考圆 */}
          {showCircleGuide && (
            <circle
              cx="0"
              cy="0"
              r="100"
              fill="none"
              stroke="#cbd5e1"
              strokeWidth="0.5"
              strokeDasharray="4 3"
              style={{ pointerEvents: 'none' }}
            />
          )}

          {/* 多边形填充 */}
          {isCustomShape && (
            <polygon
              points={polygonPath()}
              fill="rgba(59, 130, 246, 0.12)"
              stroke="rgba(59, 130, 246, 0.5)"
              strokeWidth="1"
              style={{ pointerEvents: 'none' }}
            />
          )}

          {/* 边 */}
          {isCustomShape &&
            vertices.map((v, i) => {
              const next = vertices[(i + 1) % vertices.length]
              const a = toSvg(v)
              const b = toSvg(next)
              return (
                <line
                  key={`edge-${i}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="#3b82f6"
                  strokeWidth="1.5"
                  style={{ pointerEvents: 'none' }}
                />
              )
            })}

          {/* 顶点 */}
          {isCustomShape &&
            vertices.map((v, i) => {
              const p = toSvg(v)
              const isActive = draggingIndex === i || hoverIndex === i
              return (
                <g key={`vertex-${i}`}>
                  {/* 可点击区域（更大） */}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="8"
                    fill="transparent"
                    style={{ cursor: 'grab' }}
                    onMouseDown={(e) => {
                      e.stopPropagation()
                      setDraggingIndex(i)
                    }}
                    onMouseEnter={() => setHoverIndex(i)}
                    onMouseLeave={() => setHoverIndex(null)}
                    onContextMenu={(e) => handleVertexContextMenu(e, i)}
                    onDoubleClick={() => handleVertexDoubleClick(i)}
                  />
                  {/* 可见顶点 */}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isActive ? 5 : 3.5}
                    fill={isActive ? '#2563eb' : '#3b82f6'}
                    stroke="white"
                    strokeWidth="1.5"
                    style={{ pointerEvents: 'none' }}
                  />
                  {/* 顶点序号 */}
                  {isActive && (
                    <text
                      x={p.x}
                      y={p.y - 10}
                      textAnchor="middle"
                      fontSize="8"
                      fill="#2563eb"
                      fontWeight="bold"
                      style={{ pointerEvents: 'none' }}
                    >
                      {i + 1}
                    </text>
                  )}
                </g>
              )
            })}

          {/* 无顶点时的提示 */}
          {!isCustomShape && (
            <text
              x="0"
              y="0"
              textAnchor="middle"
              fontSize="10"
              fill="#94a3b8"
              style={{ pointerEvents: 'none' }}
            >
              点击"重置圆形"开始编辑轮廓
            </text>
          )}
        </svg>

        {/* 错误提示 */}
        {extractError && (
          <div className="absolute top-2 left-2 right-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1.5 backdrop-blur-sm">
            ⚠️ {extractError}
          </div>
        )}

        {/* 操作提示 */}
        <div className="absolute bottom-2 left-2 right-2 text-[10px] text-gray-400 bg-white/80 rounded px-2 py-1 backdrop-blur-sm">
          拖拽圆点调整轮廓 · 点击边附近添加顶点 · 右键/双击删除顶点 · 自动提取可一键生成
        </div>
      </div>
    </div>
  )
}

// 点到线段的距离
function pointToSegmentDistance(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  const projX = a.x + t * dx
  const projY = a.y + t * dy
  return Math.hypot(p.x - projX, p.y - projY)
}

export default ShapeEditor
