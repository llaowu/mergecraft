import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { worksApi } from '@api/index'
import type { GameWork } from '@/types'
import { Search, Heart, TrendingUp, Play, Sparkles, ChevronRight } from 'lucide-react'
import { formatNumber, formatDate } from '@utils/index'

export function WorksPage() {
  const [search, setSearch] = useState('')
  const [params, setParams] = useSearchParams()
  const [featured, setFeatured] = useState<GameWork[]>([])
  const [items, setItems] = useState<GameWork[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const q = params.get('search') || ''
    if (q) setSearch(q)
    ;(async () => {
      setLoading(true)
      const [ftr, list] = await Promise.all([
        worksApi.featured(),
        worksApi.list({ search: q, pageSize: 24 }),
      ])
      if (ftr.success && ftr.data) setFeatured(ftr.data)
      if (list.success && list.data) setItems(list.data.items)
      setLoading(false)
    })()
  }, [params])

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setParams({ search })
  }

  const renderCard = (w: GameWork, featured?: boolean) => (
    <Link
      key={w.id}
      to={`/play/${w.id}`}
      className={
        'card group overflow-hidden hover:shadow-lg transition-all hover:-translate-y-0.5 ' +
        (featured ? 'ring-1 ring-amber-200' : '')
      }
    >
      <div className="aspect-[16/10] bg-gradient-to-br from-primary-100 via-accent-100 to-surface-100 relative overflow-hidden">
        {w.thumbnailUrl ? (
          <img src={w.thumbnailUrl} alt={w.title} className="w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-6xl opacity-70">
            🎮
          </div>
        )}
        {featured && (
          <span className="absolute top-2 left-2 badge bg-gradient-to-r from-amber-400 to-amber-500 text-white shadow">
            <Sparkles className="w-3 h-3" /> 编辑精选
          </span>
        )}
        <button
          type="button"
          className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-colors opacity-0 group-hover:opacity-100"
        >
          <span className="bg-white/95 text-surface-900 font-semibold rounded-full px-4 py-2 flex items-center gap-2 shadow-lg">
            <Play className="w-4 h-4 fill-current" /> 开始游玩
          </span>
        </button>
      </div>
      <div className="p-4">
        <h3 className="font-semibold text-surface-900 line-clamp-1 group-hover:text-primary-600 transition-colors">
          {w.title}
        </h3>
        {w.description && (
          <p className="text-xs text-surface-500 line-clamp-2 mt-1.5 leading-relaxed">
            {w.description}
          </p>
        )}
        <div className="flex items-center justify-between mt-3 text-xs text-surface-500">
          <span className="flex items-center gap-1">
            <TrendingUp className="w-3 h-3" /> {formatNumber(w.playCount)} 次游玩
          </span>
          <span className="flex items-center gap-1">
            <Heart className="w-3 h-3" /> {formatNumber(w.likeCount)}
          </span>
        </div>
        {w.authorName && (
          <div className="mt-2 text-xs text-surface-400">
            by {w.authorName} · {formatDate(w.createdAt)}
          </div>
        )}
      </div>
    </Link>
  )

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-surface-900">作品广场</h1>
          <p className="text-surface-500 mt-1">发现并游玩社区创作者的合成游戏作品</p>
        </div>
        <form className="flex gap-2 w-full sm:w-auto" onSubmit={submitSearch}>
          <div className="relative flex-1 sm:flex-initial sm:min-w-[280px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
            <input
              className="input !pl-9"
              placeholder="搜索作品标题..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </form>
      </div>

      {featured.length > 0 && (
        <section>
          <h2 className="text-xl font-bold text-surface-900 mb-4 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" /> 编辑精选
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {featured.slice(0, 6).map((w) => renderCard(w, true))}
          </div>
        </section>
      )}

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-surface-900">最新作品</h2>
          <Link to="/editor" className="btn-outline text-sm">
            发布作品 <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="card aspect-[16/10] animate-pulse bg-surface-100 border-0" />
            ))}
          </div>
        ) : items.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {items.map((w) => renderCard(w))}
          </div>
        ) : (
          <div className="card p-16 text-center">
            <div className="text-5xl mb-4">🕹️</div>
            <h3 className="text-lg font-semibold text-surface-900">暂无作品</h3>
            <p className="text-sm text-surface-500 mt-1">
              来创作中心发布第一个作品吧！
            </p>
            <Link to="/editor" className="btn-primary mt-5">
              发布作品
            </Link>
          </div>
        )}
      </section>
    </div>
  )
}
