import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MaterialEditor } from '@components/MaterialEditor'
import { GameCanvas } from '@components/GameCanvas'
import { useEditorStore } from '@stores/editorStore'
import { useAuthStore } from '@stores/authStore'
import { materialsApi, worksApi } from '@api/index'
import { DEFAULT_CONFIG } from '@game/types'
import type { GameConfig, MaterialLevel } from '@/types'
import {
  Save,
  Upload as UploadIcon,
  Eye,
  Sliders,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  LogIn,
} from 'lucide-react'
import { cn } from '@utils/index'

type Tab = 'materials' | 'config' | 'preview' | 'publish'

export function EditorPage() {
  const isAuth = useAuthStore((s) => s.isAuthenticated)
  const user = useAuthStore((s) => s.user)
  const currentPack = useEditorStore((s) => s.currentPack)
  const resetEditor = useEditorStore((s) => s.reset)

  const [tab, setTab] = useState<Tab>('materials')
  const [config, setConfig] = useState<GameConfig>({ ...DEFAULT_CONFIG })
  const [saving, setSaving] = useState<'material' | 'work' | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null)
  const [workTitle, setWorkTitle] = useState('')
  const [workDesc, setWorkDesc] = useState('')
  const [showLoginOpen, setShowLoginOpen] = useState(false)

  const tabs: { id: Tab; label: string; icon: React.ComponentType<any> }[] = [
    { id: 'materials', label: '素材编辑', icon: Sparkles },
    { id: 'config', label: '游戏参数', icon: Sliders },
    { id: 'preview', label: '实时预览', icon: Eye },
    { id: 'publish', label: '发布', icon: UploadIcon },
  ]

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg })
    setTimeout(() => setToast(null), 3000)
  }

  const levels: MaterialLevel[] | undefined = currentPack.levels

  const canSave =
    !!currentPack.name && !!currentPack.levels && currentPack.levels.length >= 2

  const saveMaterial = async (publish: boolean) => {
    if (!isAuth) {
      setShowLoginOpen(true)
      return
    }
    if (!canSave) {
      showToast('error', '请先填写素材包名称并配置至少 2 个等级')
      return
    }
    setSaving('material')
    try {
      const res = await materialsApi.create({
        name: currentPack.name,
        description: currentPack.description,
        levels: currentPack.levels,
        thumbnailUrl: currentPack.thumbnailUrl,
        tags: currentPack.tags,
        isPublic: publish,
      })
      if (res.success) {
        showToast('success', publish ? '素材包已公开发布！' : '素材包已保存为草稿')
      } else {
        showToast('error', res.message || res.error || '保存失败')
      }
    } finally {
      setSaving(null)
    }
  }

  const publishWork = async (isPublic: boolean) => {
    if (!isAuth) {
      setShowLoginOpen(true)
      return
    }
    if (!workTitle.trim()) {
      showToast('error', '请填写作品标题')
      return
    }
    if (!canSave) {
      showToast('error', '请先完成素材包配置')
      return
    }
    setSaving('work')
    materialsApi
      .create({
        name: currentPack.name || workTitle + '-素材',
        description: currentPack.description,
        levels: currentPack.levels,
        thumbnailUrl: currentPack.thumbnailUrl,
        tags: currentPack.tags,
        isPublic: true,
      })
      .then((matRes) => {
        if (!matRes.success || !matRes.data) {
          showToast('error', matRes.message || '素材保存失败')
          return Promise.reject()
        }
        return worksApi.create({
          title: workTitle,
          description: workDesc,
          materialPackId: matRes.data.id,
          config,
          thumbnailUrl: currentPack.thumbnailUrl,
          isPublic,
        })
      })
      .then((workRes) => {
        if (!workRes.success) throw new Error()
        showToast('success', isPublic ? '作品已公开发布！' : '作品已保存')
      })
      .catch(() => {
        if (!toast?.msg) showToast('error', '发布失败，请重试')
      })
      .finally(() => setSaving(null))
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
          <h1 className="text-3xl font-bold text-surface-900">创作中心</h1>
          <p className="text-surface-500 mt-1">
            编辑素材 · 调整参数 · 实时预览 · 一键发布
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {!isAuth ? (
            <div className="card px-4 py-2 flex items-center gap-2 text-sm text-amber-700 bg-amber-50 border-amber-100">
              <AlertCircle className="w-4 h-4" />
              登录后即可保存发布
              <button
                type="button"
                className="btn-primary !py-1 !px-3 text-xs ml-1"
                onClick={() => setShowLoginOpen(true)}
              >
                <LogIn className="w-3 h-3" /> 登录
              </button>
            </div>
          ) : (
            <span className="text-sm text-surface-500">
              以 <span className="font-semibold text-surface-800">{user?.username}</span> 身份发布
            </span>
          )}
          <button
            type="button"
            className="btn-outline text-sm"
            onClick={() => {
              if (confirm('确认清空当前编辑内容？')) resetEditor()
            }}
          >
            清空
          </button>
          <button
            type="button"
            className="btn-secondary text-sm disabled:opacity-60"
            onClick={() => saveMaterial(false)}
            disabled={!canSave || !!saving}
          >
            <Save className="w-4 h-4" />
            {saving === 'material' ? '保存中...' : '保存素材包'}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 p-1 card">
        {tabs.map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              className={cn(
                'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                active
                  ? 'bg-primary-50 text-primary-700 shadow-sm'
                  : 'text-surface-600 hover:bg-surface-100'
              )}
              onClick={() => setTab(t.id)}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          )
        })}
      </div>

      <div className="min-h-[600px]">
        {tab === 'materials' && <MaterialEditor />}

        {tab === 'config' && (
          <div className="card p-6 max-w-2xl mx-auto space-y-6">
            <h2 className="text-xl font-bold text-surface-900">游戏参数设置</h2>
            <p className="text-sm text-surface-500 -mt-3">
              调整这些参数可以显著影响游戏手感，推荐先使用默认值
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="label flex items-center justify-between">
                  重力系数 <span className="tabular-nums text-primary-600">{config.gravity.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0.2}
                  max={3}
                  step={0.05}
                  value={config.gravity}
                  onChange={(e) => setConfig({ ...config, gravity: parseFloat(e.target.value) })}
                  className="w-full"
                />
                <div className="text-xs text-surface-400 mt-1">越大下落越快，堆叠越紧</div>
              </div>
              <div>
                <label className="label flex items-center justify-between">
                  墙壁弹性 <span className="tabular-nums text-primary-600">{config.wallBounciness.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={0.8}
                  step={0.05}
                  value={config.wallBounciness}
                  onChange={(e) => setConfig({ ...config, wallBounciness: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <label className="label flex items-center justify-between">
                  摩擦系数 <span className="tabular-nums text-primary-600">{config.friction.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={config.friction}
                  onChange={(e) => setConfig({ ...config, friction: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <label className="label flex items-center justify-between">
                  警戒线高度 <span className="tabular-nums text-primary-600">{config.deadLineY}px</span>
                </label>
                <input
                  type="range"
                  min={50}
                  max={250}
                  step={5}
                  value={config.deadLineY}
                  onChange={(e) => setConfig({ ...config, deadLineY: parseInt(e.target.value, 10) })}
                  className="w-full"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-surface-200 flex items-center justify-between">
              <button
                type="button"
                className="btn-outline text-sm"
                onClick={() => setConfig({ ...DEFAULT_CONFIG })}
              >
                恢复默认
              </button>
              <button
                type="button"
                className="btn-primary text-sm"
                onClick={() => setTab('preview')}
              >
                <Eye className="w-4 h-4" /> 前往预览体验
              </button>
            </div>
          </div>
        )}

        {tab === 'preview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-6">
              <h3 className="font-semibold text-surface-900 mb-4">游戏预览</h3>
              <GameCanvas
                levels={levels}
                config={config}
                showHUD={true}
              />
            </div>
            <div className="space-y-5">
              <div className="card p-6">
              <h3 className="font-semibold text-surface-900 mb-3">合成路径预览</h3>
                <div className="flex flex-wrap items-end gap-3">
                  {(levels || []).map((lvl, i) => (
                    <div key={i} className="flex flex-col items-center gap-1">
                      <div
                        className="rounded-full flex items-center justify-center text-white font-bold shadow-inner"
                        style={{
                          width: lvl.radius * 1.4,
                          height: lvl.radius * 1.4,
                          background: lvl.color || '#94a3b8',
                          fontSize: Math.max(10, lvl.radius * 0.5),
                        }}
                      >
                        {lvl.imageUrl ? (
                          <img
                            src={lvl.imageUrl}
                            alt={lvl.name}
                            className="w-full h-full rounded-full object-cover"
                          />
                        ) : (
                          lvl.name?.[0] || '?'
                        )}
                      </div>
                      <div className="text-xs font-medium text-surface-700">{lvl.name}</div>
                      <div className="text-[10px] text-surface-500 tabular-nums">
                        Lv.{lvl.level} · {lvl.score} 分
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card p-6">
                <h3 className="font-semibold text-surface-900 mb-3">当前参数</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="flex justify-between py-1 border-b border-surface-100">
                    <span className="text-surface-500">重力</span>
                    <span className="font-medium tabular-nums">{config.gravity.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-surface-100">
                    <span className="text-surface-500">弹性</span>
                    <span className="font-medium tabular-nums">{config.wallBounciness.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-surface-100">
                    <span className="text-surface-500">摩擦</span>
                    <span className="font-medium tabular-nums">{config.friction.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-surface-100">
                    <span className="text-surface-500">警戒线</span>
                    <span className="font-medium tabular-nums">{config.deadLineY} px</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'publish' && (
          <div className="card p-6 max-w-2xl mx-auto space-y-6">
            <h2 className="text-xl font-bold text-surface-900">发布作品</h2>
            <p className="text-sm text-surface-500 -mt-3">
              填写作品信息，其他玩家就可以在广场看到并游玩你的合成游戏
            </p>

            <div className="space-y-4">
              <div>
                <label className="label">作品标题 *</label>
                <input
                  className="input"
                  placeholder="如：可爱水果大作战"
                  value={workTitle}
                  onChange={(e) => setWorkTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="label">作品介绍</label>
                <textarea
                  className="input min-h-[100px] resize-y"
                  placeholder="介绍一下你的游戏玩法、主题、亮点..."
                  value={workDesc}
                  onChange={(e) => setWorkDesc(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="card p-4 border-dashed">
                  <div className="text-surface-700 font-medium mb-2">素材包信息</div>
                  <div className="text-surface-500 space-y-1">
                    <div>名称：{currentPack.name || <span className="text-red-500">未填写</span>}</div>
                    <div>等级数：{levels?.length || 0}</div>
                    <div>标签：{(currentPack.tags || []).join(', ') || '无'}</div>
                  </div>
                </div>
                <div className="card p-4 border-dashed">
                  <div className="text-surface-700 font-medium mb-2">游戏参数</div>
                  <div className="text-surface-500 space-y-1">
                    <div>重力：{config.gravity.toFixed(2)}</div>
                    <div>弹性：{config.wallBounciness.toFixed(2)}</div>
                    <div>摩擦：{config.friction.toFixed(2)}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-surface-200 flex items-center justify-between">
              <div className="text-xs text-surface-500">
                {isAuth ? '将以你的账号发布' : '请先登录后发布'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary text-sm"
                  disabled={!!saving || !isAuth}
                  onClick={() => publishWork(false)}
                >
                  <Save className="w-4 h-4" /> 仅保存草稿
                </button>
                <button
                  type="button"
                  className="btn-primary text-sm"
                  disabled={!!saving || !isAuth}
                  onClick={() => publishWork(true)}
                >
                  <UploadIcon className="w-4 h-4" />
                  {saving === 'work' ? '发布中...' : '公开发布'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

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

      {showLoginOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="card p-8 max-w-sm w-full animate-pop">
            <h3 className="text-xl font-bold mb-2">需要登录</h3>
            <p className="text-sm text-surface-500 mb-5">
              保存和发布素材 / 作品需要登录账号
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                className="btn-outline"
                onClick={() => setShowLoginOpen(false)}
              >
                取消
              </button>
              <Link
                to="/"
                className="btn-primary"
                onClick={() => setShowLoginOpen(false)}
              >
                <LogIn className="w-4 h-4" /> 去登录
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
