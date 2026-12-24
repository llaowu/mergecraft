import { Link } from 'react-router-dom'
import { GameCanvas } from '@components/GameCanvas'
import { DEFAULT_LEVELS } from '@game/types'

export function HomePage() {
  return (
    <div className="max-w-3xl mx-auto">
      <section className="py-6 sm:py-10">
        <h1 className="text-3xl font-semibold tracking-tight text-surface-900">MergeCraft</h1>
        <p className="mt-3 max-w-xl text-surface-600 leading-relaxed">
          一个合成类小游戏平台。可以直接玩现成的素材包，也可以上传自己的图片做一款新游戏。
          作品支持导出成单个 HTML 文件，断网也能打开。
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to="/play" className="btn-primary">
            开始游戏
          </Link>
          <Link to="/editor" className="btn-outline">
            做一个自己的
          </Link>
          <Link to="/works" className="btn-ghost">
            作品广场
          </Link>
        </div>
      </section>

      <section className="border-t border-surface-200 pt-8">
        <div className="max-w-sm">
          <h2 className="text-base font-medium text-surface-900">试玩</h2>
          <p className="mt-1 mb-4 text-sm text-surface-500">经典水果，点击画面或按空格投放。</p>
          <GameCanvas levels={DEFAULT_LEVELS} showHUD />
        </div>
      </section>
    </div>
  )
}
