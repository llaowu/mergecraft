import { useEffect, useState } from 'react'
import { Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Home,
  Palette,
  Gamepad2,
  Trophy,
  Upload,
  Settings,
  LogOut,
  BookOpen,
  Menu,
  X,
  User,
  Search,
  Pencil,
} from 'lucide-react'
import { cn } from '@utils/index'
import { useAuthStore } from '@stores/authStore'
import { AuthModal } from '@components/AuthModal'
import { TutorialOverlay, TutorialStep } from '@components/TutorialOverlay'
import { authApi } from '@api/index'
import { HomePage } from './pages/HomePage'
import { MaterialsPage } from './pages/MaterialsPage'
import { WorksPage } from './pages/WorksPage'
import { EditorPage } from './pages/EditorPage'
import { PlayPage } from './pages/PlayPage'
import { TournamentsPage } from './pages/TournamentsPage'
import { ProfilePage } from './pages/ProfilePage'
import { OAuthCallbackPage } from './pages/OAuthCallbackPage'

const TUTORIAL_VERSION = 1

const navItems = [
  { to: '/', label: '首页', icon: Home },
  { to: '/materials', label: '素材库', icon: Palette },
  { to: '/works', label: '作品广场', icon: Gamepad2 },
  { to: '/tournaments', label: '公开赛', icon: Trophy },
  { to: '/editor', label: '创作', icon: Pencil },
]

function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const isAuth = useAuthStore((s) => s.isAuthenticated)
  const logout = useAuthStore((s) => s.logout)
  const setUser = useAuthStore((s) => s.setUser)

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  useEffect(() => {
    const token = useAuthStore.getState().token
    if (token) {
      authApi.me().then((res) => {
        if (res.success && res.data) {
          setUser(res.data)
          if (!res.data.tutorialCompleted) {
            setTimeout(() => setTutorialOpen(true), 500)
          }
        }
      })
    }
  }, [setUser])

  const handleLogout = () => {
    authApi.logout()
    logout()
    setUserMenuOpen(false)
    navigate('/')
  }

  const reRunTutorial = () => {
    setTutorialOpen(true)
    setUserMenuOpen(false)
  }

  const completeTutorial = async () => {
    if (isAuth) {
      await authApi.updateTutorial(TUTORIAL_VERSION)
      const auth = useAuthStore.getState()
      if (auth.user) {
        setUser({
          ...auth.user,
          tutorialCompleted: true,
          tutorialVersion: TUTORIAL_VERSION,
        })
      }
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface-50">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-surface-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2 font-semibold text-lg text-surface-900">
            <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center text-white">
              M
            </div>
            <span>MergeCraft</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 ml-6">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = location.pathname === item.to
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                    active
                      ? 'bg-surface-100 text-surface-900'
                      : 'text-surface-600 hover:text-surface-900 hover:bg-surface-100'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <div className="flex-1" />

          <div className="hidden sm:flex items-center">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
              <input
                className="input !pl-9 !w-48 lg:!w-64 !py-1.5 text-sm"
                placeholder="搜索作品、素材..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const v = (e.target as HTMLInputElement).value
                    navigate(`/works?search=${encodeURIComponent(v)}`)
                  }
                }}
              />
            </div>
          </div>

          {isAuth && user ? (
            <div className="relative">
              <button
                type="button"
                className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-surface-100 transition-colors"
                onClick={() => setUserMenuOpen((o) => !o)}
              >
                <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center text-white text-sm font-semibold">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.username}
                      className="w-full h-full object-cover rounded-lg"
                    />
                  ) : (
                    user.username[0].toUpperCase()
                  )}
                </div>
                <span className="hidden lg:inline text-sm font-medium text-surface-700">
                  {user.username}
                </span>
              </button>
              {userMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-56 card py-2 shadow-xl z-50 animate-fade-in"
                  onMouseLeave={() => setUserMenuOpen(false)}
                >
                  <Link
                    to={`/u/${user.username}`}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-surface-700 hover:bg-surface-50"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <User className="w-4 h-4" /> 个人中心
                  </Link>
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-surface-700 hover:bg-surface-50"
                    onClick={reRunTutorial}
                  >
                    <BookOpen className="w-4 h-4" /> 复习新手引导
                  </button>
                  <Link
                    to="/editor"
                    className="flex items-center gap-2 px-4 py-2 text-sm text-surface-700 hover:bg-surface-50"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <Upload className="w-4 h-4" /> 我的作品 / 素材
                  </Link>
                  <div className="h-px bg-surface-200 my-1" />
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                    onClick={handleLogout}
                  >
                    <LogOut className="w-4 h-4" /> 退出登录
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-ghost text-sm hidden sm:inline-flex"
                onClick={() => setAuthOpen(true)}
              >
                登录
              </button>
              <button
                type="button"
                className="btn-primary text-sm"
                onClick={() => {
                  setAuthOpen(true)
                }}
              >
                {authOpen ? '' : '立即注册'}
              </button>
            </div>
          )}

          <button
            type="button"
            className="btn-ghost !p-2 md:hidden"
            onClick={() => setMobileMenuOpen((o) => !o)}
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-surface-200 px-4 py-3 space-y-1 bg-white">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = location.pathname === item.to
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium',
                    active
                      ? 'bg-surface-100 text-surface-900'
                      : 'text-surface-700 hover:bg-surface-100'
                  )}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              )
            })}
          </div>
        )}
      </header>

      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:py-8">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/materials" element={<MaterialsPage />} />
            <Route path="/works" element={<WorksPage />} />
            <Route path="/editor" element={<EditorPage />} />
            <Route path="/play/:workId" element={<PlayPage />} />
            <Route path="/play" element={<PlayPage />} />
            <Route path="/tournaments" element={<TournamentsPage />} />
            <Route path="/u/:username" element={<ProfilePage />} />
            <Route path="/oauth-callback" element={<OAuthCallbackPage />} />
            <Route
              path="*"
              element={
                <div className="text-center py-24">
                  <div className="text-5xl font-semibold text-surface-300 mb-4">404</div>
                  <h1 className="text-2xl font-bold mb-4">页面不存在</h1>
                  <Link to="/" className="btn-primary">
                    返回首页
                  </Link>
                </div>
              }
            />
          </Routes>
        </div>
      </main>

      <footer className="border-t border-surface-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 py-6 text-sm text-surface-500 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>© {new Date().getFullYear()} MergeCraft</div>
          <div className="flex items-center gap-4">
            <Link to="/tournaments" className="hover:text-primary-600">
              公开赛
            </Link>
            <button
              type="button"
              className="hover:text-primary-600 flex items-center gap-1"
              onClick={() => setTutorialOpen(true)}
            >
              <Settings className="w-3.5 h-3.5" /> 新手引导
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        initialMode="login"
      />

      <TutorialOverlay
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onComplete={completeTutorial}
      />
    </div>
  )
}

export default function App() {
  return <AppLayout />
}

export type { TutorialStep }
