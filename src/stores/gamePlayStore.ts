import { create } from 'zustand'
import type { GameWork, MaterialPack } from '@/types'

interface GamePlayState {
  currentWork: GameWork | null
  currentPack: MaterialPack | null
  isPlaying: boolean

  setWork: (work: GameWork | null) => void
  setPack: (pack: MaterialPack | null) => void
  setPlaying: (playing: boolean) => void
}

export const useGamePlayStore = create<GamePlayState>((set) => ({
  currentWork: null,
  currentPack: null,
  isPlaying: false,

  setWork: (currentWork) => set({ currentWork }),
  setPack: (currentPack) => set({ currentPack }),
  setPlaying: (isPlaying) => set({ isPlaying }),
}))
