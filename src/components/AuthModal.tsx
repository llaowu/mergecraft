import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi, oauthApi, type OAuthProvider } from '@api/index'
import { useAuthStore } from '@stores/authStore'
import { X, Chrome, Github, Loader2 } from 'lucide-react'

type Mode = 'login' | 'register'

// 各平台的显示配置
const PROVIDER_CONFIG: Record<OAuthProvider, {
  name: string
  color: string
  bgColor: string
  icon: React.ReactNode
}> = {
  wechat: {
    name: '微信',
    color: '#07C160',
    bgColor: '#07C160',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.032zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z"/>
      </svg>
    ),
  },
  wechat_mp: {
    name: '微信公众号',
    color: '#07C160',
    bgColor: '#07C160',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348z"/>
      </svg>
    ),
  },
  wechat_miniprogram: {
    name: '微信小程序',
    color: '#07C160',
    bgColor: '#07C160',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
      </svg>
    ),
  },
  qq: {
    name: 'QQ',
    color: '#12B7F5',
    bgColor: '#12B7F5',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M12.003 0C5.376 0 0 5.376 0 12.003c0 6.627 5.376 12.003 12.003 12.003 6.627 0 12.003-5.376 12.003-12.003C24.006 5.376 18.63 0 12.003 0zm5.4 16.5c-.3.6-.9.9-1.5.9-.6 0-1.2-.3-1.5-.9l-.3-.6h-3.6l-.3.6c-.3.6-.9.9-1.5.9-.6 0-1.2-.3-1.5-.9-.3-.6-.3-1.2 0-1.8.3-.6.9-.9 1.5-.9h.3v-1.2c0-1.5.3-2.7.9-3.6.6-.9 1.5-1.5 2.7-1.8.6-.3 1.2-.3 1.8 0 1.2.3 2.1.9 2.7 1.8.6.9.9 2.1.9 3.6v1.2h.3c.6 0 1.2.3 1.5.9.3.6.3 1.2 0 1.8z"/>
      </svg>
    ),
  },
  github: {
    name: 'GitHub',
    color: '#24292e',
    bgColor: '#24292e',
    icon: <Github className="w-4 h-4" />,
  },
  google: {
    name: 'Google',
    color: '#4285F4',
    bgColor: '#fff',
    icon: <Chrome className="w-4 h-4" />,
  },
  weibo: {
    name: '微博',
    color: '#E6162D',
    bgColor: '#E6162D',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M10.098 20.323c-3.977.391-7.414-1.406-7.672-4.02-.259-2.609 2.759-5.047 6.74-5.441 3.979-.394 7.413 1.404 7.671 4.018.259 2.6-2.759 5.049-6.737 5.439l-.002.004zM9.05 17.219c-.384.616-1.208.884-1.829.602-.612-.279-.793-.991-.406-1.593.379-.595 1.176-.861 1.793-.601.622.263.82.972.442 1.592zm1.27-1.627c-.141.237-.449.353-.689.253-.236-.09-.313-.36-.177-.586.138-.227.436-.346.672-.24.239.09.315.36.18.573h.014zm.176-2.719c-1.893-.493-4.033.45-4.857 2.118-.836 1.704-.026 3.591 1.886 4.21 1.983.64 4.318-.341 5.132-2.179.8-1.793-.201-3.642-2.161-4.149zm7.563-1.224c-.346-.105-.579-.18-.401-.649.386-1.015.426-1.891.003-2.512-.793-1.166-2.956-1.103-5.438-.033 0 0-.772.338-.575-.271.378-1.207.318-2.215-.271-2.801-1.344-1.33-4.909.051-7.961 3.09C1.815 7.962 0 10.732 0 13.058c0 4.517 5.792 7.324 11.517 7.324 7.457 0 12.483-4.29 12.483-7.698 0-2.064-1.736-3.237-2.935-3.635v.003h.001z"/>
      </svg>
    ),
  },
  douyin: {
    name: '抖音',
    color: '#000000',
    bgColor: '#000000',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/>
      </svg>
    ),
  },
}

export function AuthModal({
  open,
  onClose,
  initialMode = 'login',
}: {
  open: boolean
  onClose: () => void
  initialMode?: Mode
}) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [providers, setProviders] = useState<Array<{ provider: OAuthProvider; name: string; enabled: boolean }>>([])
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null)
  const navigate = useNavigate()
  const setUser = useAuthStore((s) => s.setUser)
  const setToken = useAuthStore((s) => s.setToken)

  // 加载可用的第三方登录平台
  useEffect(() => {
    if (open) {
      oauthApi.getProviders().then((res) => {
        if (res.success && res.data) {
          setProviders(res.data.filter((p) => p.enabled))
        }
      })
    }
  }, [open])

  if (!open) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res =
        mode === 'login'
          ? await authApi.login({ email, password })
          : await authApi.register({ username, email, password })
      if (res.success && res.data) {
        setUser(res.data.user)
        setToken(res.data.token)
        onClose()
        navigate('/')
      } else {
        setError(res.message || res.error || '操作失败')
      }
    } finally {
      setLoading(false)
    }
  }

  // 第三方登录：获取授权URL并跳转
  const handleOAuthLogin = async (provider: OAuthProvider) => {
    setOauthLoading(provider)
    setError(null)
    try {
      const res = await oauthApi.getAuthUrl(provider)
      if (res.success && res.data) {
        // 保存 state 到 localStorage，回调时验证
        try {
          localStorage.setItem('mergecraft_oauth_state', res.data.state)
          localStorage.setItem('mergecraft_oauth_provider', provider)
        } catch { /* ignore */ }
        // 跳转到第三方授权页面
        window.location.href = res.data.url
      } else {
        setError(res.message || res.error || '获取授权地址失败')
      }
    } finally {
      setOauthLoading(null)
    }
  }

  const switchMode = () => {
    setMode((m) => (m === 'login' ? 'register' : 'login'))
    setError(null)
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden animate-slide-up">
        <button
          type="button"
          className="absolute top-3 right-3 btn-ghost !p-2 text-surface-500 hover:text-surface-700"
          onClick={onClose}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8">
          <div className="mb-6 text-center">
            <div className="inline-flex w-14 h-14 rounded-2xl items-center justify-center bg-gradient-to-br from-primary-500 to-accent-500 mb-3 text-white text-2xl font-bold shadow-lg">
              M
            </div>
            <h2 className="text-2xl font-bold text-surface-900">
              {mode === 'login' ? '欢迎回来' : '创建账号'}
            </h2>
            <p className="text-sm text-surface-500 mt-1">
              {mode === 'login'
                ? '登录后即可发布作品、参与排行'
                : '仅需几秒，开启合成创作之旅'}
            </p>
          </div>

          {/* 第三方登录按钮 */}
          {providers.length > 0 && (
            <div className="space-y-3 mb-4">
              {providers.map((p) => {
                const cfg = PROVIDER_CONFIG[p.provider]
                if (!cfg) return null
                return (
                  <button
                    key={p.provider}
                    type="button"
                    className="btn-outline w-full text-sm flex items-center justify-center gap-2"
                    style={{
                      borderColor: p.provider === 'google' ? '#dadce0' : undefined,
                      color: p.provider === 'google' ? '#3c4043' : cfg.color,
                    }}
                    onClick={() => handleOAuthLogin(p.provider)}
                    disabled={oauthLoading !== null}
                  >
                    {oauthLoading === p.provider ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      cfg.icon
                    )}
                    使用 {cfg.name} 账号
                  </button>
                )
              })}
            </div>
          )}

          {providers.length > 0 && (
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-surface-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-surface-500">或使用邮箱</span>
              </div>
            </div>
          )}

          <form className="space-y-3" onSubmit={submit}>
            {mode === 'register' && (
              <div>
                <label className="label">用户名</label>
                <input
                  className="input"
                  placeholder="你的昵称"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={2}
                />
              </div>
            )}
            <div>
              <label className="label">邮箱</label>
              <input
                type="email"
                className="input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label">密码</label>
              <input
                type="password"
                className="input"
                placeholder="至少 6 位"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>

            {error && (
              <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn-primary w-full"
              disabled={loading || oauthLoading !== null}
            >
              {loading
                ? '处理中...'
                : mode === 'login'
                ? '登录'
                : '注册并登录'}
            </button>
          </form>

          <div className="mt-5 text-center text-sm text-surface-600">
            {mode === 'login' ? '还没有账号？' : '已经有账号？'}
            <button
              type="button"
              className="ml-1 text-primary-600 hover:text-primary-700 font-medium"
              onClick={switchMode}
            >
              {mode === 'login' ? '去注册' : '去登录'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
