import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { tournamentsApi } from '@api/index'
import type { Tournament, TournamentRank } from '@/types'
import { useAuthStore } from '@stores/authStore'
import {
  Trophy,
  Swords,
  Clock,
  Calendar,
  Users,
  Gift,
  ChevronRight,
  Crown,
  Medal,
  Award,
  LogIn,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { cn, formatDate, formatNumber, formatDuration } from '@utils/index'

function statusBadge(status: Tournament['status']) {
  const map = {
    upcoming: { label: '即将开始', cls: 'bg-blue-100 text-blue-700 border-blue-200' },
    ongoing: { label: '进行中', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    ended: { label: '已结束', cls: 'bg-surface-100 text-surface-600 border-surface-200' },
  }
  return map[status]
}

export function TournamentsPage() {
  const [list, setList] = useState<Tournament[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Tournament | null>(null)
  const [ranks, setRanks] = useState<TournamentRank[]>([])
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set())
  const isAuth = useAuthStore((s) => s.isAuthenticated)
  const userId = useAuthStore((s) => s.user?.id)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null)

  useEffect(() => {
    ;(async () => {
      setLoading(true)
      const res = await tournamentsApi.list()
      if (res.success && res.data) setList(res.data)
      setLoading(false)
    })()
  }, [])

  useEffect(() => {
    if (!selected) return
    ;(async () => {
      const r = await tournamentsApi.ranks(selected.id)
      if (r.success && r.data) setRanks(r.data)
    })()
  }, [selected])

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg })
    setTimeout(() => setToast(null), 3000)
  }

  const join = async (t: Tournament) => {
    if (!isAuth) {
      showToast('error', '请先登录后报名')
      return
    }
    const res = await tournamentsApi.join(t.id)
    if (res.success) {
      setJoinedIds(new Set(joinedIds).add(t.id))
      setList((prev) =>
        prev.map((p) => (p.id === t.id ? { ...p, participants: p.participants + 1 } : p))
      )
      showToast('success', '报名成功！去游玩指定作品即可参与排名')
    } else {
      showToast('error', res.message || res.error || '报名失败')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold text-surface-900 flex items-center gap-2">
            <Trophy className="w-8 h-8 text-amber-500" /> 公开赛
          </h1>
          <p className="text-surface-500 mt-1">
            参与官方或社区赛事，和全球玩家同台竞技争夺荣誉
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card animate-pulse aspect-[4/3] bg-surface-100 border-0" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-6">
          <div className="space-y-4">
            {list.length === 0 ? (
              <div className="card p-16 text-center">
                <div className="text-5xl mb-4">🏆</div>
                <h3 className="text-lg font-semibold">暂无公开赛</h3>
                <p className="text-sm text-surface-500 mt-1">
                  关注后续会有更多精彩比赛，敬请期待！
                </p>
              </div>
            ) : (
              list.map((t) => {
                const s = statusBadge(t.status)
                const isJoined = joinedIds.has(t.id)
                return (
                  <div
                    key={t.id}
                    className={cn(
                      'card p-5 transition-all',
                      selected?.id === t.id && 'ring-2 ring-primary-500'
                    )}
                  >
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="text-lg font-bold text-surface-900 flex items-center gap-2">
                            <Swords className="w-5 h-5 text-primary-500" />
                            {t.title}
                          </h3>
                          <span className={cn('badge border', s.cls)}>{s.label}</span>
                        </div>
                        {t.description && (
                          <p className="text-sm text-surface-600 mt-1">{t.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 text-sm">
                      <div className="flex items-center gap-2 text-surface-600">
                        <Calendar className="w-4 h-4 text-surface-400" />
                        <span>开始 {formatDate(t.startAt)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-surface-600">
                        <Clock className="w-4 h-4 text-surface-400" />
                        <span>结束 {formatDate(t.endAt)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-surface-600">
                        <Users className="w-4 h-4 text-surface-400" />
                        <span>{formatNumber(t.participants)} 人报名</span>
                      </div>
                      {t.prizePool && (
                        <div className="flex items-center gap-2 text-amber-700">
                          <Gift className="w-4 h-4" />
                          <span className="truncate">{t.prizePool}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <button
                        type="button"
                        className="btn-outline text-sm"
                        onClick={() => setSelected(t)}
                      >
                        {selected?.id === t.id ? '查看中...' : '查看榜单'}
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <div className="flex items-center gap-2">
                        <Link to={"/play/" + t.workId} className="btn-secondary text-sm">
                          <Trophy className="w-4 h-4" /> 去挑战
                        </Link>
                        {t.status !== 'ended' && (
                          <button
                            type="button"
                            className={cn(
                              'btn-primary text-sm',
                              isJoined && 'bg-emerald-500 hover:bg-emerald-600'
                            )}
                            onClick={() => join(t)}
                            disabled={isJoined}
                          >
                            {isJoined ? (
                              <>
                                <CheckCircle2 className="w-4 h-4" /> 已报名
                              </>
                            ) : (
                              <>
                                <LogIn className="w-4 h-4" /> 立即报名
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-20 self-start">
            {selected ? (
              <div className="card overflow-hidden">
                <div className="p-5 border-b border-surface-200 bg-gradient-to-br from-amber-50 to-orange-50">
                  <h3 className="font-bold text-surface-900 flex items-center gap-2">
                    <Crown className="w-5 h-5 text-amber-500" /> 实时榜单
                  </h3>
                  <div className="text-sm text-surface-600 mt-0.5">{selected.title}</div>
                </div>
                <div className="divide-y divide-surface-100 max-h-[540px] overflow-y-auto">
                  {ranks.length === 0 ? (
                    <div className="p-12 text-center text-surface-500 text-sm">
                      <Trophy className="w-10 h-10 mx-auto mb-3 opacity-40" />
                      暂无成绩，成为第一个吧！
                    </div>
                  ) : (
                    ranks.map((r) => (
                    <div
                      key={r.rank}
                      className={cn(
                        'flex items-center gap-3 px-4 py-3 text-sm',
                        r.userId === userId && 'bg-primary-50/50'
                      )}
                    >
                      <span
                        className={cn(
                          'w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm flex-shrink-0',
                          r.rank === 1 &&
                            'bg-gradient-to-br from-amber-400 to-amber-500 text-white shadow-md',
                          r.rank === 2 &&
                            'bg-gradient-to-br from-surface-300 to-surface-400 text-white',
                          r.rank === 3 &&
                            'bg-gradient-to-br from-orange-300 to-orange-400 text-white',
                          r.rank > 3 && 'bg-surface-100 text-surface-500'
                        )}
                      >
                        {r.rank === 1 ? <Medal className="w-5 h-5" /> : r.rank}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-surface-900 truncate flex items-center gap-1">
                          {r.username}
                          {r.userId === userId && (
                            <span className="badge bg-primary-100 text-primary-700 text-[10px]">
                              我
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-surface-500 flex items-center gap-2">
                          <Award className="w-3 h-3" /> Lv.{r.maxLevel} ·{' '}
                          {formatDuration(r.timePlayed)}
                        </div>
                      </div>
                      <div className="text-lg font-bold text-primary-600 tabular-nums">
                        {formatNumber(r.score)}
                      </div>
                    </div>
                  ))
                )}
                </div>
              </div>
            ) : (
              <div className="card p-8 text-center">
                <div className="text-5xl mb-3 opacity-60">🏅</div>
                <h4 className="font-semibold text-surface-900">比赛排行榜</h4>
                <p className="text-sm text-surface-500 mt-1">
                  选择左侧一场比赛查看实时排名
                </p>
              </div>
            )}

            <div className="card p-5 bg-gradient-to-br from-primary-500 to-accent-500 text-white">
              <h4 className="font-bold flex items-center gap-2 mb-2">
                <Gift className="w-5 h-5" /> 比赛奖励示例
              </h4>
              <ul className="text-sm opacity-90 space-y-1.5">
                <li className="flex items-center gap-2">🥇 第一名：头像框 + 专属徽章</li>
                <li className="flex items-center gap-2">🥈 第二名：专属徽章</li>
                <li className="flex items-center gap-2">🥉 第三名：专属徽章</li>
                <li className="flex items-center gap-2">🏅 前 10 名：限时称号</li>
              </ul>
            </div>
          </aside>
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
