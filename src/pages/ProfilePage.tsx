import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { worksApi, materialsApi, oauthApi, type OAuthProvider } from '@api/index'
import type { GameWork, MaterialPack } from '@/types'
import { useAuthStore } from '@stores/authStore'
import {
  Gamepad2,
  Palette,
  Calendar,
  Heart,
  TrendingUp,
  Settings,
  Edit,
  Award,
  Sparkles,
  Link2,
  Unlink,
  Loader2,
  CheckCircle2,
} from 'lucide-react'
import { cn, formatDate, formatNumber } from '@utils/index'

export function ProfilePage() {
  const { username } = useParams<{ username: string }>()
  const currentUser = useAuthStore((s) => s.user)
  const isOwn = currentUser?.username === username

  const [works, setWorks] = useState<GameWork[]>([])
  const [materials, setMaterials] = useState<MaterialPack[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'works' | 'materials' | 'achievements' | 'bindings'>('works')

  // 账号绑定相关状态
  const [bindings, setBindings] = useState<Array<{ provider: string; providerUsername?: string; providerAvatar?: string; createdAt: string }>>([])
  const [availableProviders, setAvailableProviders] = useState<Array<{ provider: OAuthProvider; name: string; enabled: boolean }>>([])
  const [bindingsLoading, setBindingsLoading] = useState(false)
  const [bindingAction, setBindingAction] = useState<OAuthProvider | null>(null)

  useEffect(() => {
    if (!username) return
    ;(async () => {
      setLoading(true)
      const [wRes, mRes] = await Promise.all([
        worksApi.list({ authorId: username, pageSize: 50 }),
        materialsApi.list({ pageSize: 50 }),
      ])
      if (wRes.success && wRes.data) setWorks(wRes.data.items)
      if (mRes.success && mRes.data) {
        const mine = mRes.data.items.filter(
          (m) => m.authorName === username || (currentUser && m.authorId === currentUser.id)
        )
        setMaterials(mine)
      }
      setLoading(false)
    })()
  }, [username])

  // 加载账号绑定信息（仅自己的页面）
  useEffect(() => {
    if (!isOwn) return
    ;(async () => {
      setBindingsLoading(true)
      const [bRes, pRes] = await Promise.all([
        oauthApi.getBindings(),
        oauthApi.getProviders(),
      ])
      if (bRes.success && bRes.data) setBindings(bRes.data)
      if (pRes.success && pRes.data) setAvailableProviders(pRes.data.filter((p) => p.enabled))
      setBindingsLoading(false)
    })()
  }, [isOwn])

  // 绑定第三方账号
  const handleBind = async (provider: OAuthProvider) => {
    setBindingAction(provider)
    try {
      const res = await oauthApi.getAuthUrl(provider, 'bind')
      if (res.success && res.data) {
        try {
          localStorage.setItem('mergecraft_oauth_state', res.data.state)
          localStorage.setItem('mergecraft_oauth_provider', provider)
        } catch { /* ignore */ }
        window.location.href = res.data.url
      } else {
        alert(res.message || res.error || '获取授权地址失败')
      }
    } finally {
      setBindingAction(null)
    }
  }

  // 解绑第三方账号
  const handleUnbind = async (provider: string) => {
    if (!confirm(`确定要解绑 ${getProviderName(provider)} 账号吗？`)) return
    setBindingAction(provider as OAuthProvider)
    try {
      const res = await oauthApi.unbind(provider as OAuthProvider)
      if (res.success) {
        setBindings((prev) => prev.filter((b) => b.provider !== provider))
      } else {
        alert(res.message || res.error || '解绑失败')
      }
    } finally {
      setBindingAction(null)
    }
  }

  const totalPlays = works.reduce((s, w) => s + w.playCount, 0)
  const totalLikes = works.reduce((s, w) => s + w.likeCount, 0) + materials.reduce((s, m) => s + m.likeCount, 0)

  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        <div className="h-32 bg-gradient-to-r from-primary-500 via-accent-500 to-primary-500 relative">
          <div className="absolute inset-0 opacity-20" style={{
            backgroundImage: 'radial-gradient(circle at 20% 80%, white 2px, transparent 2px), radial-gradient(circle at 80% 20%, white 1.5px, transparent 1.5px)',
            backgroundSize: '40px 40px'
          }} />
        </div>
        <div className="px-6 pb-6 -mt-12">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div className="flex items-end gap-4">
              <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-primary-400 to-accent-400 border-4 border-white shadow-lg flex items-center justify-center text-4xl font-bold text-white">
                {username?.[0]?.toUpperCase() || '?'}
              </div>
              <div className="pb-2">
                <h1 className="text-2xl font-bold text-surface-900 flex items-center gap-2">
                  {username}
                  {isOwn && <span className="badge bg-primary-100 text-primary-700">我</span>}
                </h1>
                <div className="text-sm text-surface-500 mt-1 flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> 加入于 {currentUser?.createdAt ? formatDate(currentUser.createdAt) : '—'}
                  </span>
                </div>
              </div>
            </div>
            {isOwn && (
              <div className="flex items-center gap-2">
                <button className="btn-outline text-sm">
                  <Settings className="w-4 h-4" /> 账号设置
                </button>
                <Link to="/editor" className="btn-primary text-sm">
                  <Edit className="w-4 h-4" /> 创作中心
                </Link>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
            {[
              { label: '发布作品', value: works.length, icon: Gamepad2, color: 'text-primary-500' },
              { label: '素材包', value: materials.length, icon: Palette, color: 'text-accent-500' },
              { label: '总游玩量', value: formatNumber(totalPlays), icon: TrendingUp, color: 'text-emerald-500' },
              { label: '被点赞', value: formatNumber(totalLikes), icon: Heart, color: 'text-rose-500' },
            ].map((s) => (
              <div key={s.label} className="card p-4">
                <div className="flex items-center gap-2 mb-1">
                  <s.icon className={cn('w-4 h-4', s.color)} />
                  <span className="text-xs text-surface-500">{s.label}</span>
                </div>
                <div className="text-2xl font-bold text-surface-900 tabular-nums">
                  {s.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 p-1 card inline-flex flex-wrap">
        {[
          { id: 'works', label: isOwn ? '我的作品' : 'TA 的作品', icon: Gamepad2 },
          { id: 'materials', label: isOwn ? '我的素材' : 'TA 的素材', icon: Palette },
          { id: 'achievements', label: '成就', icon: Award },
          ...(isOwn ? [{ id: 'bindings', label: '账号绑定', icon: Link2 }] : []),
        ].map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              className={cn(
                'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                active ? 'bg-primary-50 text-primary-700 shadow-sm' : 'text-surface-600 hover:bg-surface-100'
              )}
              onClick={() => setTab(t.id as any)}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          )
        })}
      </div>

      {tab === 'works' && (
        <div>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: works.length || 4 }).map((_, i) => (
                <div key={i} className="card aspect-[16/10] animate-pulse bg-surface-100 border-0" />
              ))}
            </div>
          ) : works.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {works.map((w) => (
                <Link key={w.id} to={`/play/${w.id}`} className="card group overflow-hidden hover:shadow-lg transition-all hover:-translate-y-0.5">
                  <div className="aspect-[16/10] bg-gradient-to-br from-primary-100 via-accent-100 to-surface-100 relative overflow-hidden">
                    {w.thumbnailUrl ? (
                      <img src={w.thumbnailUrl} alt={w.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-5xl opacity-70">🎮</div>
                    )}
                    {w.isFeatured && (
                      <span className="absolute top-2 left-2 badge bg-gradient-to-r from-amber-400 to-amber-500 text-white shadow">
                        <Sparkles className="w-3 h-3" /> 精选
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="font-semibold text-surface-900 line-clamp-1 group-hover:text-primary-600 transition-colors">
                      {w.title}
                    </h3>
                    <div className="flex items-center justify-between mt-2 text-xs text-surface-500">
                      <span className="flex items-center gap-1"><TrendingUp className="w-3 h-3" /> {formatNumber(w.playCount)}</span>
                      <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {formatNumber(w.likeCount)}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="card p-16 text-center">
              <div className="text-5xl mb-4">🕹️</div>
              <h3 className="text-lg font-semibold text-surface-900">
                {isOwn ? '还没有发布作品' : 'TA 还没有发布作品'}
              </h3>
              <p className="text-sm text-surface-500 mt-1">
                {isOwn ? '前往创作中心发布第一个作品吧！' : '敬请期待 TA 的作品~'}
              </p>
              {isOwn && (
                <Link to="/editor" className="btn-primary mt-5">
                  <Edit className="w-4 h-4" /> 立即创作
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'materials' && (
        <div>
          {materials.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {materials.map((m) => (
                <Link
                  key={m.id}
                  to={`/play?material=${m.id}`}
                  className="card group overflow-hidden hover:shadow-lg transition-all hover:-translate-y-0.5"
                >
                  <div className="aspect-[4/3] bg-gradient-to-br from-surface-100 to-surface-200 relative overflow-hidden">
                    {m.thumbnailUrl ? (
                      <img src={m.thumbnailUrl} alt={m.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-5xl opacity-70">🎨</div>
                    )}
                    {m.isOfficial && (
                      <span className="absolute top-2 left-2 badge bg-amber-100 text-amber-700">⭐ 官方</span>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="font-semibold text-surface-900 line-clamp-1 group-hover:text-primary-600 transition-colors">{m.name}</h3>
                    {m.description && (
                      <p className="text-xs text-surface-500 line-clamp-2 mt-1.5">{m.description}</p>
                    )}
                    <div className="flex items-center justify-between mt-3 text-xs text-surface-500">
                      <span className="flex items-center gap-1"><TrendingUp className="w-3 h-3" /> {formatNumber(m.playCount)}</span>
                      <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {formatNumber(m.likeCount)}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="card p-16 text-center">
              <div className="text-5xl mb-4">🎨</div>
              <h3 className="text-lg font-semibold text-surface-900">
                {isOwn ? '还没有素材包' : 'TA 还没有素材包'}
              </h3>
              <p className="text-sm text-surface-500 mt-1">
                {isOwn ? '上传自定义图像，打造独特的合成主题！' : '稍后再来看看吧'}
              </p>
              {isOwn && (
                <Link to="/editor" className="btn-primary mt-5">
                  <Palette className="w-4 h-4" /> 去制作
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'achievements' && (
        <div className="card p-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {[
              { name: '初出茅庐', desc: '发布第一个作品', icon: '🌱', done: works.length >= 1 },
              { name: '小有成就', desc: '作品累计 100 次游玩', icon: '🌟', done: totalPlays >= 100 },
              { name: '广受欢迎', desc: '获得 50 个点赞', icon: '💖', done: totalLikes >= 50 },
              { name: '创意达人', desc: '发布 5 个素材包', icon: '🎨', done: materials.length >= 5 },
              { name: '游戏大师', desc: '发布 10 个作品', icon: '🏆', done: works.length >= 10 },
              { name: '精选推荐', desc: '有作品被编辑精选', icon: '✨', done: works.some(w => w.isFeatured) },
              { name: '万次游玩', desc: '累计 10000 次游玩', icon: '🔥', done: totalPlays >= 10000 },
              { name: '公开赛冠军', desc: '赢得一场公开赛', icon: '👑', done: false },
            ].map((a) => (
              <div
                key={a.name}
                className={cn(
                  'p-5 rounded-2xl text-center border transition-all',
                  a.done
                    ? 'bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200'
                    : 'bg-surface-50 border-surface-200 opacity-60'
                )}
              >
                <div className={cn('text-4xl mb-2', !a.done && 'grayscale opacity-60')}>
                  {a.icon}
                </div>
                <div className="font-bold text-surface-900">{a.name}</div>
                <div className="text-xs text-surface-500 mt-1">{a.desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'bindings' && isOwn && (
        <div className="card p-6">
          <div className="mb-6">
            <h3 className="text-lg font-bold text-surface-900 flex items-center gap-2">
              <Link2 className="w-5 h-5 text-primary-500" /> 第三方账号绑定
            </h3>
            <p className="text-sm text-surface-500 mt-1">
              绑定第三方账号后，可以使用该账号快速登录，无需记住密码。
            </p>
          </div>

          {bindingsLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
            </div>
          ) : (
            <div className="space-y-3">
              {availableProviders.length === 0 ? (
                <div className="text-center py-12 text-surface-500">
                  暂未配置任何第三方登录方式
                </div>
              ) : (
                availableProviders.map((p) => {
                  const bound = bindings.find((b) => b.provider === p.provider)
                  const cfg = getProviderDisplay(p.provider)
                  return (
                    <div
                      key={p.provider}
                      className="flex items-center justify-between p-4 rounded-xl border border-surface-200 hover:border-surface-300 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                          style={{ backgroundColor: cfg.color }}
                        >
                          {cfg.icon}
                        </div>
                        <div>
                          <div className="font-semibold text-surface-900 flex items-center gap-2">
                            {cfg.name}
                            {bound && (
                              <span className="inline-flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                                <CheckCircle2 className="w-3 h-3" /> 已绑定
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-surface-500">
                            {bound
                              ? bound.providerUsername
                                ? `绑定账号：${bound.providerUsername}`
                                : '已绑定该平台账号'
                              : `使用${cfg.name}账号快速登录`}
                          </div>
                        </div>
                      </div>
                      <div>
                        {bound ? (
                          <button
                            type="button"
                            className="btn-outline text-sm text-red-600 border-red-200 hover:bg-red-50"
                            onClick={() => handleUnbind(p.provider)}
                            disabled={bindingAction !== null}
                          >
                            {bindingAction === p.provider ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Unlink className="w-4 h-4" />
                            )}
                            解绑
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-primary text-sm"
                            onClick={() => handleBind(p.provider)}
                            disabled={bindingAction !== null}
                          >
                            {bindingAction === p.provider ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Link2 className="w-4 h-4" />
                            )}
                            绑定
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}

          <div className="mt-6 p-4 bg-surface-50 rounded-xl text-xs text-surface-500">
            <p className="font-medium text-surface-700 mb-1">💡 提示</p>
            <ul className="list-disc list-inside space-y-1">
              <li>绑定后，在登录页面可以直接使用该第三方账号登录</li>
              <li>解绑前请确保至少保留一种登录方式（邮箱密码或其他第三方账号）</li>
              <li>微信小程序登录需要在小程序端单独完成，此处仅管理网页端绑定</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

// 第三方平台显示配置
function getProviderDisplay(provider: string): { name: string; color: string; icon: React.ReactNode } {
  const configs: Record<string, { name: string; color: string; icon: React.ReactNode }> = {
    wechat: {
      name: '微信',
      color: '#07C160',
      icon: (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348z" />
        </svg>
      ),
    },
    wechat_mp: { name: '微信公众号', color: '#07C160', icon: <span className="text-lg">📱</span> },
    wechat_miniprogram: { name: '微信小程序', color: '#07C160', icon: <span className="text-lg">🔗</span> },
    qq: {
      name: 'QQ',
      color: '#12B7F5',
      icon: (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M12.003 0C5.376 0 0 5.376 0 12.003c0 6.627 5.376 12.003 12.003 12.003 6.627 0 12.003-5.376 12.003-12.003C24.006 5.376 18.63 0 12.003 0zm5.4 16.5c-.3.6-.9.9-1.5.9-.6 0-1.2-.3-1.5-.9l-.3-.6h-3.6l-.3.6c-.3.6-.9.9-1.5.9-.6 0-1.2-.3-1.5-.9-.3-.6-.3-1.2 0-1.8.3-.6.9-.9 1.5-.9h.3v-1.2c0-1.5.3-2.7.9-3.6.6-.9 1.5-1.5 2.7-1.8.6-.3 1.2-.3 1.8 0 1.2.3 2.1.9 2.7 1.8.6.9.9 2.1.9 3.6v1.2h.3c.6 0 1.2.3 1.5.9.3.6.3 1.2 0 1.8z" />
        </svg>
      ),
    },
    github: { name: 'GitHub', color: '#24292e', icon: <span className="text-lg">🐙</span> },
    google: { name: 'Google', color: '#4285F4', icon: <span className="text-lg">🔍</span> },
    weibo: { name: '微博', color: '#E6162D', icon: <span className="text-lg">📢</span> },
    douyin: { name: '抖音', color: '#000000', icon: <span className="text-lg">🎵</span> },
  }
  return configs[provider] || { name: provider, color: '#666', icon: <span className="text-lg">🔗</span> }
}

function getProviderName(provider: string): string {
  return getProviderDisplay(provider).name
}
