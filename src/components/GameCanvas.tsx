import { useRef, useCallback, useEffect } from 'react'
import type { MaterialLevel, GameConfig } from '@/types'
import { useGameEngine } from '@game/useGameEngine'
import { Pause, Play, RotateCcw, Trophy } from 'lucide-react'
import { cn } from '@utils/index'

interface GameCanvasProps {
  levels?: MaterialLevel[]
  config?: Partial<GameConfig>
  onScoreChange?: (score: number, delta: number) => void
  onMerge?: (level: number, newLevel: number) => void
  onGameOver?: (finalScore: number, maxLevel: number) => void
  className?: string
  showHUD?: boolean
}

export function GameCanvas({
  levels,
  config,
  onScoreChange,
  onMerge,
  onGameOver,
  className,
  showHUD = true,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const {
    gameState,
    setPreviewPosition,
    dropFruit,
    pause,
    resume,
    reset,
  } = useGameEngine(canvasRef, { levels, config, onScoreChange, onMerge, onGameOver })

  const getCanvasX = useCallback((clientX: number) => {
    const canvas = canvasRef.current
    if (!canvas) return 0
    const rect = canvas.getBoundingClientRect()
    return clientX - rect.left
  }, [])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      setPreviewPosition(getCanvasX(e.clientX))
    },
    [setPreviewPosition, getCanvasX]
  )

  const handleClick = useCallback(() => {
    dropFruit()
  }, [dropFruit])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowDown') {
        e.preventDefault()
        dropFruit()
      }
      if (e.code === 'ArrowLeft') {
        const canvas = canvasRef.current
        if (canvas) {
          const rect = canvas.getBoundingClientRect()
          setPreviewPosition(getCanvasX(rect.left + rect.width / 2) - 30)
        }
      }
      if (e.code === 'ArrowRight') {
        const canvas = canvasRef.current
        if (canvas) {
          const rect = canvas.getBoundingClientRect()
          setPreviewPosition(getCanvasX(rect.left + rect.width / 2) + 30)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dropFruit, setPreviewPosition, getCanvasX])

  return (
    <div className={cn('relative flex flex-col items-center', className)}>
      {showHUD && gameState && (
        <div className="w-full flex items-center justify-between mb-3 px-1">
          <div className="flex items-center gap-4">
            <div>
              <div className="text-xs text-surface-500">分数</div>
              <div className="text-2xl font-bold text-primary-600 tabular-nums">
                {gameState.score.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-xs text-surface-500 flex items-center gap-1">
                <Trophy className="w-3 h-3" /> 最高分
              </div>
              <div className="text-lg font-semibold text-amber-600 tabular-nums">
                {gameState.highScore.toLocaleString()}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {levels && gameState.nextFruitIndex !== undefined && levels[gameState.nextFruitIndex] && (
              <div className="card px-3 py-2 flex items-center gap-2">
              <span className="text-xs text-surface-500">下一个:</span>
              <div
                className="w-10 h-10 flex items-center justify-center"
              >
                {levels[gameState.nextFruitIndex].imageUrl ? (
                  <img
                    src={levels[gameState.nextFruitIndex].imageUrl}
                    alt={levels[gameState.nextFruitIndex].name}
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <span className="text-sm font-medium text-white">
                    {levels[gameState.nextFruitIndex].name?.[0] || '?'}
                  </span>
                )}
              </div>
            </div>
          )}
            <button
              type="button"
              className="btn-ghost !p-2"
              onClick={() => (gameState.isPaused ? resume() : pause())}
              title={gameState.isPaused ? '继续' : '暂停'}
            >
              {gameState.isPaused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
            </button>
            <button
              type="button"
              className="btn-ghost !p-2"
              onClick={reset}
              title="重新开始"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      <div className="relative w-full max-w-md aspect-[3/5] bg-white rounded-2xl border border-surface-200 shadow-lg overflow-hidden">
        <canvas
          ref={canvasRef}
          className="w-full h-full touch-none cursor-crosshair"
          onPointerMove={handlePointerMove}
          onPointerDown={handleClick}
        />

        {gameState?.isPaused && !gameState?.isGameOver && (
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center">
            <div className="text-white text-2xl font-bold">已暂停</div>
          </div>
        )}

        {gameState?.isGameOver && (
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex flex-col items-center justify-center gap-4 animate-fade-in">
            <div className="card p-6 text-center max-w-[85%] animate-pop">
              <div className="text-3xl mb-2">🎮</div>
              <h3 className="text-xl font-bold text-surface-900 mb-2">游戏结束</h3>
              <div className="text-surface-600 mb-1">最终得分</div>
              <div className="text-4xl font-bold text-primary-600 mb-1 tabular-nums">
                {gameState.score.toLocaleString()}
              </div>
              {gameState.highScore > 0 && gameState.score >= gameState.highScore && (
                <div className="badge bg-amber-100 text-amber-700 mb-3">
                  <Trophy className="w-3 h-3" /> 新纪录！
                </div>
              )}
              <button type="button" className="btn-primary w-full mt-3" onClick={reset}>
                <RotateCcw className="w-4 h-4" /> 再玩一次
              </button>
            </div>
          </div>
        )}
      </div>

      {showHUD && (
        <div className="mt-3 text-xs text-surface-400 text-center">
          点击/空格投放 · ← → 调整位置
        </div>
      )}
    </div>
  )
}
