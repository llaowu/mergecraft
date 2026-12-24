import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { GameCanvas } from '@components/GameCanvas'
import { worksApi, materialsApi, scoresApi } from '@api/index'
import type { GameWork, MaterialPack, MaterialLevel, ScoreRecord } from '@/types'
import { DEFAULT_LEVELS, DEFAULT_CONFIG } from '@game/types'
import { useAuthStore } from '@stores/authStore'
import {
  Download,
  Share2,
  Heart,
  Trophy,
  ArrowLeft,
  Play as PlayIcon,
  Crown,
  Clock,
  Gamepad2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'
import { cn, formatNumber, formatDuration, downloadBlob } from '@utils/index'
import { buildOfflineGame } from '../game/offlineExport'

export function PlayPage() {
  const { workId } = useParams<{ workId?: string }>()
  const [params] = useSearchParams()
  const materialId = params.get('material')
  const isAuth = useAuthStore((s) => s.isAuthenticated)
  const userId = useAuthStore((s) => s.user?.id)

  const [work, setWork] = useState<GameWork | null>(null)
  const [material, setMaterial] = useState<MaterialPack | null>(null)
  const [leaderboard, setLeaderboard] = useState<ScoreRecord[]>([])
  const [myBest, setMyBest] = useState<ScoreRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [liked, setLiked] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null)
  const [showLeaderboard, setShowLeaderboard] = useState(false)
  const gameStartTime = useRef<number>(Date.now())
  const scoreSubmitted = useRef(false)

  useEffect(() => {
    ;(async () => {
      setLoading(true)
      scoreSubmitted.current = false
      try {
        if (workId && workId !== 'demo') {
          const w = await worksApi.get(workId)
          if (w.success && w.data) {
            setWork(w.data)
            if (w.data.materialPack) setMaterial(w.data.materialPack)
            else if (w.data.materialPackId) {
              const m = await materialsApi.get(w.data.materialPackId)
              if (m.success && m.data) setMaterial(m.data)
            }
            const [lb, best] = await Promise.all([
              scoresApi.leaderboard(workId, { pageSize: 10 }),
              isAuth ? scoresApi.myBest(workId) : Promise.resolve({ success: true, data: null }),
            ])
            if (lb.success && lb.data) setLeaderboard(lb.data.items)
            if (best.success) setMyBest(best.data || null)
          }
        } else if (materialId) {
          const m = await materialsApi.get(materialId)
          if (m.success && m.data) setMaterial(m.data)
        }
      } finally {
        setLoading(false)
        gameStartTime.current = Date.now()
      }
    })()
  }, [workId, materialId, isAuth])

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg })
    setTimeout(() => setToast(null), 3000)
  }

  const levels: MaterialLevel[] = material?.levels || DEFAULT_LEVELS
  const config = work?.config || DEFAULT_CONFIG
  const title = work?.title || material?.name || (workId === 'demo' ? '经典合成模式' : '自由模式')

  const handleGameOver = async (finalScore: number, maxLevel: number) => {
    if (!workId || workId === 'demo' || scoreSubmitted.current) return
    scoreSubmitted.current = true
    if (isAuth) {
      const timePlayed = Math.max(1, Math.round((Date.now() - gameStartTime.current) / 1000))
      const res = await scoresApi.submit(workId, {
        score: finalScore,
        maxLevel,
        timePlayed,
      })
      if (res.success) {
        showToast('success', `得分已记录！${res.data?.score ? ' 排名计算中...' : ''}`)
        const lb = await scoresApi.leaderboard(workId, { pageSize: 10 })
        if (lb.success && lb.data) setLeaderboard(lb.data.items)
        const best = await scoresApi.myBest(workId)
        if (best.success) setMyBest(best.data || null)
      }
    }
  }

  const handleLike = async () => {
    if (!workId || workId === 'demo') return
    const res = await worksApi.like(workId)
    if (res.success) {
      setLiked((l) => !l)
      setWork((w) =>
        w ? { ...w, likeCount: w.likeCount + (liked ? -1 : 1) } : w
      )
    }
  }

  const handleDownload = async () => {
    try {
      // 把每张图片转成 base64 data URI，确保离线/本地双击也能显示校徽
      // SVG 特殊处理：抓文本后强制补 width/height；这些 SVG 只有 viewBox 没显式宽高，
      // 嵌入 <img> 时 naturalWidth 可能为 0 → 引擎误判"图没加载" → 降级出"灯"文字占位
      const toBase64 = (s: string) => {
        const bytes = new TextEncoder().encode(s)
        let bin = ''
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
        return btoa(bin)
      }
      const toDataUri = async (url?: string): Promise<string> => {
        if (!url || url.startsWith('data:')) return url ?? ''
        try {
          const res = await fetch(url)
          if (!res.ok) return url ?? ''
          const isSvg = /\.svg(\?|#|$)/i.test(url) ||
            (res.headers.get('content-type') || '').includes('svg')
          if (isSvg) {
            const text = await res.text()
            const hasWidth = /<svg[^>]*\bwidth=/i.test(text)
            const sized = hasWidth
              ? text
              : text.replace(/<svg\b/i, '<svg width="128" height="128" ')
            return `data:image/svg+xml;base64,${toBase64(sized)}`
          }
          const blob = await res.blob()
          return await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result as string)
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(blob)
          })
        } catch {
          return url ?? ''
        }
      }

      const levelsWithImages = await Promise.all(
        (levels || []).map(async (lvl) => ({
          ...lvl,
          imageUrl: await toDataUri(lvl.imageUrl),
        }))
      )

      const html = buildOfflineGame({
        title,
        levels: levelsWithImages,
        config,
        authorName: work?.authorName || material?.authorName,
      })
      const blob = new Blob([html], { type: 'text/html' })
      downloadBlob(blob, `${title || 'mergecraft'}-离线版.html`)
      showToast('success', '离线版已下载：双击文件即可游玩，无需联网！')
    } catch (e) {
      showToast('error', '导出失败：' + (e as Error).message)
    }
  }

  const handleShare = async () => {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      showToast('success', '链接已复制到剪贴板')
    } catch {
      showToast('error', '复制失败，请手动复制地址栏')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <Link to={workId ? '/works' : '/materials'} className="btn-ghost !p-2">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-surface-900 flex items-center gap-2">
              <Gamepad2 className="w-6 h-6 text-primary-500" /> {title}
            </h1>
            {(work?.authorName || material?.authorName) && (
              <div className="text-sm text-surface-500 mt-0.5">
                作者：{work?.authorName || material?.authorName}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {work && (
            <button
              type="button"
              className={cn(
                'btn-outline text-sm',
                liked && 'text-red-500 border-red-200 bg-red-50 hover:bg-red-100'
              )}
              onClick={handleLike}
            >
              <Heart className={cn('w-4 h-4', liked && 'fill-current')} />
              {formatNumber(work.likeCount)}
            </button>
          )}
          {work && (
            <button
              type="button"
              className="btn-outline text-sm"
              onClick={() => setShowLeaderboard(true)}
            >
              <Trophy className="w-4 h-4" /> 排行榜
            </button>
          )}
          <button type="button" className="btn-outline text-sm" onClick={handleShare}>
            <Share2 className="w-4 h-4" /> 分享
          </button>
          <button type="button" className="btn-secondary text-sm" onClick={handleDownload}>
            <Download className="w-4 h-4" /> 下载离线版
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-[auto_320px] gap-6 items-start">
          <div className="card aspect-[3/5] max-w-md mx-auto lg:mx-0 animate-pulse bg-surface-100 border-0" />
          <div className="hidden lg:block space-y-4">
            <div className="card h-64 animate-pulse bg-surface-100 border-0" />
            <div className="card h-48 animate-pulse bg-surface-100 border-0" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[auto_320px] gap-6 items-start">
          <div className="max-w-md mx-auto lg:mx-0 w-full">
            <GameCanvas
              levels={levels}
              config={config}
              showHUD={true}
              onGameOver={handleGameOver}
            />
          </div>

          <div className="space-y-4">
            <div className="card p-5">
              <h3 className="font-semibold text-surface-900 flex items-center gap-2 mb-3">
                <Crown className="w-4 h-4 text-amber-500" /> 我的最佳
              </h3>
              {myBest ? (
                <div className="space-y-2">
                  <div className="text-3xl font-bold text-primary-600 tabular-nums">
                    {myBest.score.toLocaleString()}
                  </div>
                  <div className="flex gap-4 text-xs text-surface-500">
                    <span className="flex items-center gap-1">
                      <Trophy className="w-3 h-3" /> 达到 Lv.{myBest.maxLevelReached}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {formatDuration(myBest.timePlayed)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-surface-500">
                  {isAuth ? '还没有记录，快来挑战吧！' : '登录后即可记录成绩'}
                </div>
              )}
            </div>

            {leaderboard.length > 0 && (
              <div className="card p-5">
                <h3 className="font-semibold text-surface-900 flex items-center gap-2 mb-3">
                  <Trophy className="w-4 h-4 text-amber-500" /> Top 10
                </h3>
                <div className="space-y-1.5">
                  {leaderboard.slice(0, 10).map((s, i) => (
                    <div
                      key={s.id}
                      className={cn(
                        'flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm',
                        s.userId === userId && 'bg-primary-50'
                      )}
                    >
                      <span
                        className={cn(
                          'w-6 text-center font-bold text-xs tabular-nums',
                          i === 0 && 'text-amber-500',
                          i === 1 && 'text-surface-400',
                          i === 2 && 'text-orange-400',
                          i > 2 && 'text-surface-500'
                        )}
                      >
                        {i + 1}
                      </span>
                      <span className="flex-1 truncate text-surface-700">
                        {s.username || '匿名玩家'}
                      </span>
                      <span className="font-semibold tabular-nums text-surface-900">
                        {formatNumber(s.score)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="card p-5">
              <h3 className="font-semibold text-surface-900 flex items-center gap-2 mb-3">
                <PlayIcon className="w-4 h-4 text-primary-500" /> 合成等级
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {levels.map((lvl, i) => (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-0.5"
                    title={`${lvl.name} · ${lvl.score} 分`}
                  >
                    <div
                      className="flex items-center justify-center"
                      style={{
                        width: 36,
                        height: 36,
                      }}
                    >
                      {lvl.imageUrl ? (
                        <img
                          src={lvl.imageUrl}
                          alt={lvl.name}
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] font-bold text-surface-600">
                          {lvl.name?.[0] || '?'}
                        </span>
                      )}
                    </div>
                    <span className="text-[9px] text-surface-400 tabular-nums">
                      L{lvl.level}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {(work?.description || material?.description) && (
              <div className="card p-5">
                <h3 className="font-semibold text-surface-900 text-sm mb-2">说明</h3>
                <p className="text-sm text-surface-600 leading-relaxed">
                  {work?.description || material?.description}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {showLeaderboard && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowLeaderboard(false)}
        >
          <div
            className="card w-full max-w-md overflow-hidden animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-surface-200 flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" /> 排行榜
              </h3>
              <button
                type="button"
                className="btn-ghost !p-2"
                onClick={() => setShowLeaderboard(false)}
              >
                ✕
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {leaderboard.length > 0 ? (
                <div className="p-2">
                  {leaderboard.map((s, i) => (
                    <div
                      key={s.id}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm',
                        s.userId === userId && 'bg-primary-50',
                        i < 3 && 'bg-amber-50/50'
                      )}
                    >
                      <span
                        className={cn(
                          'w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm tabular-nums',
                          i === 0 && 'bg-gradient-to-br from-amber-400 to-amber-500 text-white',
                          i === 1 && 'bg-gradient-to-br from-surface-300 to-surface-400 text-white',
                          i === 2 && 'bg-gradient-to-br from-orange-300 to-orange-400 text-white',
                          i > 2 && 'bg-surface-100 text-surface-500'
                        )}
                      >
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-surface-900 truncate">
                          {s.username || '匿名玩家'}
                        </div>
                        <div className="text-xs text-surface-500">
                          Lv.{s.maxLevelReached} · {formatDuration(s.timePlayed)}
                        </div>
                      </div>
                      <div className="text-xl font-bold text-primary-600 tabular-nums">
                        {formatNumber(s.score)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-16 text-center text-surface-500">
                  <Trophy className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  暂无成绩，成为第一名吧！
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 animate-slide-up">
          <div
            className={cn(
              'flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium',
              toast.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-red-50 text-red-800 border border-red-200'
            )}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  )
}
