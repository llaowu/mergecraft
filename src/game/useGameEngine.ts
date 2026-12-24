import { useEffect, useRef, useState, useCallback } from 'react'
import type { MaterialLevel, GameConfig } from '@/types'
import type { GameState } from '@game/types'
import { MergeGameEngine } from './MergeGameEngine'

interface UseGameEngineOptions {
  levels?: MaterialLevel[]
  config?: Partial<GameConfig>
  onScoreChange?: (score: number, delta: number) => void
  onMerge?: (level: number, newLevel: number) => void
  onGameOver?: (finalScore: number, maxLevel: number) => void
}

export function useGameEngine(canvasRef: React.RefObject<HTMLCanvasElement>, options: UseGameEngineOptions = {}) {
  const engineRef = useRef<MergeGameEngine | null>(null)
  const [gameState, setGameState] = useState<GameState | null>(null)

  useEffect(() => {
    if (!canvasRef.current) return

    const engine = new MergeGameEngine(
      canvasRef.current,
      options.levels,
      options.config,
      {
        ...options,
        onStateChange: (state) => setGameState(state),
      }
    )

    engineRef.current = engine
    setGameState(engine.getState())
    engine.start()

    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [canvasRef, options.levels])

  const setPreviewPosition = useCallback((x: number) => {
    engineRef.current?.setPreviewPosition(x)
  }, [])

  const dropFruit = useCallback(() => {
    engineRef.current?.dropFruit()
  }, [])

  const pause = useCallback(() => engineRef.current?.pause(), [])
  const resume = useCallback(() => engineRef.current?.resume(), [])
  const reset = useCallback(() => engineRef.current?.reset(), [])

  const getLevels = useCallback(() => engineRef.current?.getLevels() || [], [])

  return {
    gameState,
    setPreviewPosition,
    dropFruit,
    pause,
    resume,
    reset,
    getLevels,
  }
}
