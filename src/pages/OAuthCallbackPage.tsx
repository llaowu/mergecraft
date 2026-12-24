import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '@stores/authStore'
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react'

type Status = 'loading' | 'success' | 'error'

export function OAuthCallbackPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const setUser = useAuthStore((s) => s.setUser)
  const setToken = useAuthStore((s) => s.setToken)

  const [status, setStatus] = useState<Status>('loading')
  const [message, setMessage] = useState('正在处理登录...')
  const [isNewUser, setIsNewUser] = useState(false)

  useEffect(() => {
    const processCallback = async () => {
      try {
        const token = searchParams.get('token')
        const userStr = searchParams.get('user')
        const isNew = searchParams.get('isNew') === 'true'
        const provider = searchParams.get('provider')
        const error = searchParams.get('error')

        // 绑定模式的回调
        const bindResult = searchParams.get('bind')
        if (bindResult) {
          if (bindResult === 'success') {
            setStatus('success')
            setMessage(`绑定成功！已关联 ${getProviderName(provider || '')} 账号`)
            setTimeout(() => navigate('/u/' + (useAuthStore.getState().user?.username || '')), 1500)
          } else {
            setStatus('error')
            setMessage(`绑定失败：${error || '未知错误'}`)
          }
          return
        }

        // 清除 localStorage 中的 oauth state
        try {
          localStorage.removeItem('mergecraft_oauth_state')
          localStorage.removeItem('mergecraft_oauth_provider')
        } catch { /* ignore */ }

        if (error) {
          setStatus('error')
          setMessage(`登录失败：${error}`)
          return
        }

        if (!token || !userStr) {
          setStatus('error')
          setMessage('登录失败：未收到有效的登录信息')
          return
        }

        const user = JSON.parse(decodeURIComponent(userStr))

        // 保存登录状态
        setToken(token)
        setUser(user)
        setIsNewUser(isNew)

        setStatus('success')
        setMessage(
          isNew
            ? `注册成功！欢迎加入 MergeCraft${provider ? `（通过 ${getProviderName(provider)}）` : ''}`
            : `登录成功！正在跳转...`
        )

        // 延迟跳转
        setTimeout(() => {
          navigate('/')
        }, isNewUser ? 2000 : 1200)
      } catch (e) {
        setStatus('error')
        setMessage(`登录处理失败：${e instanceof Error ? e.message : '未知错误'}`)
      }
    }

    processCallback()
  }, [searchParams, navigate, setToken, setUser])

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="text-center max-w-sm">
        {status === 'loading' && (
          <>
            <Loader2 className="w-16 h-16 mx-auto text-primary-500 animate-spin mb-4" />
            <h2 className="text-xl font-bold text-surface-900 mb-2">请稍候</h2>
            <p className="text-surface-600">{message}</p>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle2 className="w-16 h-16 mx-auto text-green-500 mb-4" />
            <h2 className="text-xl font-bold text-surface-900 mb-2">
              {isNewUser ? '注册成功' : '登录成功'}
            </h2>
            <p className="text-surface-600 mb-6">{message}</p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate('/')}
            >
              立即进入
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle className="w-16 h-16 mx-auto text-red-500 mb-4" />
            <h2 className="text-xl font-bold text-surface-900 mb-2">登录失败</h2>
            <p className="text-surface-600 mb-6">{message}</p>
            <div className="flex gap-3 justify-center">
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate('/')}
              >
                返回首页
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => navigate(-1)}
              >
                重新尝试
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function getProviderName(provider: string): string {
  const names: Record<string, string> = {
    wechat: '微信',
    wechat_mp: '微信公众号',
    wechat_miniprogram: '微信小程序',
    qq: 'QQ',
    github: 'GitHub',
    google: 'Google',
    weibo: '微博',
    douyin: '抖音',
  }
  return names[provider] || provider
}
