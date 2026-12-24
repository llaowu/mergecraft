import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { materialsApi } from '@api/index'
import type { MaterialPack } from '@/types'
import { Search, Heart, TrendingUp, Grid3x3, Filter, Play, ChevronRight } from 'lucide-react'
import { formatNumber, formatDate } from '@utils/index'
import { DEFAULT_LEVELS } from '@game/types'

export function MaterialsPage() {
  const [search, setSearch] = useState('')
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState<MaterialPack[]>([])
  const [official, setOfficial] = useState<MaterialPack[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const q = params.get('search') || ''
    if (q) setSearch(q)
    ;(async () => {
      setLoading(true)
      const [listRes, offRes] = await Promise.all([
        materialsApi.list({ search: q, pageSize: 24 }),
        materialsApi.official(),
      ])
      if (listRes.success && listRes.data) setItems(listRes.data.items)
      if (offRes.success && offRes.data) setOfficial(offRes.data)
      setLoading(false)
    })()
  }, [params])

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setParams({ search })
  }

  const renderCard = (m: MaterialPack) => {
    const levels = m.levels?.length ? m.levels : DEFAULT_LEVELS
    return (
      <Link
        key={m.id}
        to={`/play?material=${m.id}`}
        className="card group overflow-hidden hover:shadow-lg transition-all hover:-translate-y-0.5"
      >
        <div className="aspect-[4/3] bg-white relative overflow-hidden flex items-center justify-center p-4">
          {m.thumbnailUrl ? (
            <img
              src={m.thumbnailUrl}
              alt={m.name}
              className="max-w-full max-h-full object-contain"
            />
          ) : (
            <div className="absolute inset-0 flex flex-wrap items-end justify-center gap-1 p-3">
              {levels.slice(0, 8).map((lvl, i) => (
                lvl.imageUrl ? (
                  <img
                    key={i}
                    src={lvl.imageUrl}
                    alt={lvl.name}
                    className="object-contain"
                    style={{
                      width: Math.max(20, lvl.radius * 1.2),
                      height: Math.max(20, lvl.radius * 1.2),
                    }}
                  />
                ) : (
                  <div
                    key={i}
                    className="rounded-full flex items-center justify-center text-white text-[10px] font-bold shadow-inner"
                    style={{
                      width: Math.max(14, lvl.radius * 0.7),
                      height: Math.max(14, lvl.radius * 0.7),
                      background: lvl.color || '#94a3b8',
                    }}
                  />
                )
              ))}
            </div>
          )}
          {m.isOfficial && (
            <span className="absolute top-2 left-2 badge bg-amber-100 text-amber-700">
              ⭐ 官方
            </span>
          )}
          <button
            type="button"
            className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-colors opacity-0 group-hover:opacity-100"
          >
            <span className="bg-white/95 text-surface-900 font-semibold rounded-full px-4 py-2 flex items-center gap-2 shadow-lg">
              <Play className="w-4 h-4 fill-current" /> 使用此素材游玩
            </span>
          </button>
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-surface-900 line-clamp-1 group-hover:text-primary-600 transition-colors">
              {m.name}
            </h3>
          </div>
          {m.description && (
            <p className="text-xs text-surface-500 line-clamp-2 mt-1.5 leading-relaxed">
              {m.description}
            </p>
          )}
          <div className="flex items-center justify-between mt-3 text-xs text-surface-500">
            <span className="flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> {formatNumber(m.playCount)} 次使用
            </span>
            <span className="flex items-center gap-1">
              <Heart className="w-3 h-3" /> {formatNumber(m.likeCount)}
            </span>
          </div>
          {m.authorName && (
            <div className="mt-2 text-xs text-surface-400">
              by {m.authorName} · {formatDate(m.createdAt)}
            </div>
          )}
          {m.tags?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {m.tags.slice(0, 3).map((t) => (
                <span
                  key={t}
                  className="px-2 py-0.5 bg-surface-100 text-surface-600 text-[10px] rounded-full"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>
      </Link>
    )
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-surface-900">素材库</h1>
          <p className="text-surface-500 mt-1">
            选择官方或社区素材包，也可以在创作中心上传你的图像
          </p>
        </div>
        <form
          className="flex gap-2 w-full sm:w-auto"
          onSubmit={submitSearch}
        >
          <div className="relative flex-1 sm:flex-initial sm:min-w-[280px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
            <input
              className="input !pl-9"
              placeholder="搜索素材名或标签..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="button" className="btn-outline">
            <Filter className="w-4 h-4" /> 筛选
          </button>
        </form>
      </div>

      {official.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold text-surface-900 flex items-center gap-2">
                <Grid3x3 className="w-5 h-5 text-amber-500" /> 官方精选
              </h2>
              <p className="text-sm text-surface-500 mt-0.5">
                经过精心设计，平衡可玩性与视觉表现
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {official.map(renderCard)}
            {official.length === 0 &&
              [1, 2, 3, 4].map((i) => (
                <div key={i} className="card aspect-[4/3] animate-pulse bg-surface-100 border-0" />
              ))}
          </div>
        </section>
      )}

      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold text-surface-900">全部素材</h2>
            <p className="text-sm text-surface-500 mt-0.5">
              社区玩家分享的创意素材包
            </p>
          </div>
          <Link to="/editor" className="btn-outline text-sm">
            上传我的素材 <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="card aspect-[4/3] animate-pulse bg-surface-100 border-0" />
            ))}
          </div>
        ) : items.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {items.map(renderCard)}
          </div>
        ) : (
          <div className="card p-16 text-center">
            <div className="text-5xl mb-4">🎨</div>
            <h3 className="text-lg font-semibold text-surface-900">暂无匹配素材</h3>
            <p className="text-sm text-surface-500 mt-1">
              试试其他关键词，或前往创作中心上传你自己的素材包
            </p>
            <Link to="/editor" className="btn-primary mt-5">
              去创作
            </Link>
          </div>
        )}
      </section>
    </div>
  )
}
