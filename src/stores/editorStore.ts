import { create } from 'zustand'
import type { MaterialPack, MaterialLevel } from '@/types'

interface EditorState {
  currentPack: Partial<MaterialPack>
  selectedLevelIndex: number | null

  setPackName: (name: string) => void
  setPackDescription: (description: string) => void
  setLevels: (levels: MaterialLevel[]) => void
  updateLevel: (index: number, updates: Partial<MaterialLevel>) => void
  addLevel: () => void
  removeLevel: (index: number) => void
  swapLevels: (fromIndex: number, toIndex: number) => void
  setSelectedLevel: (index: number | null) => void
  setThumbnail: (url: string) => void
  setTags: (tags: string[]) => void
  reset: () => void
  loadPack: (pack: MaterialPack) => void
}

const emptyLevel = (level: number): MaterialLevel => ({
  level,
  name: `等级 ${level}`,
  imageUrl: '',
  radius: 10 + level * 7,
  score: level * (level + 1) / 2,
  color: `hsl(${(level * 35) % 360}, 70%, 60%)`,
})

const createDefaultPack = (): Partial<MaterialPack> => ({
  name: '',
  description: '',
  levels: Array.from({ length: 11 }, (_, i) => emptyLevel(i + 1)),
  thumbnailUrl: '',
  isPublic: false,
  tags: [],
})

export const useEditorStore = create<EditorState>((set) => ({
  currentPack: createDefaultPack(),
  selectedLevelIndex: null,

  setPackName: (name) =>
    set((s) => ({ currentPack: { ...s.currentPack, name } })),

  setPackDescription: (description) =>
    set((s) => ({ currentPack: { ...s.currentPack, description } })),

  setLevels: (levels) =>
    set((s) => ({ currentPack: { ...s.currentPack, levels } })),

  updateLevel: (index, updates) =>
    set((s) => {
      const levels = [...(s.currentPack.levels || [])]
      if (levels[index]) {
        levels[index] = { ...levels[index], ...updates }
      }
      return { currentPack: { ...s.currentPack, levels } }
    }),

  addLevel: () =>
    set((s) => {
      const levels = [...(s.currentPack.levels || [])]
      levels.push(emptyLevel(levels.length + 1))
      return { currentPack: { ...s.currentPack, levels } }
    }),

  removeLevel: (index) =>
    set((s) => {
      const levels = [...(s.currentPack.levels || [])]
      if (levels.length > 2) {
        levels.splice(index, 1)
        levels.forEach((l, i) => (l.level = i + 1))
      }
      return {
        currentPack: { ...s.currentPack, levels },
        selectedLevelIndex: null,
      }
    }),

  swapLevels: (fromIndex, toIndex) =>
    set((s) => {
      const levels = [...(s.currentPack.levels || [])]
      const [moved] = levels.splice(fromIndex, 1)
      levels.splice(toIndex, 0, moved)
      levels.forEach((l, i) => (l.level = i + 1))
      return { currentPack: { ...s.currentPack, levels } }
    }),

  setSelectedLevel: (index) => set({ selectedLevelIndex: index }),

  setThumbnail: (thumbnailUrl) =>
    set((s) => ({ currentPack: { ...s.currentPack, thumbnailUrl } })),

  setTags: (tags) =>
    set((s) => ({ currentPack: { ...s.currentPack, tags } })),

  reset: () =>
    set({
      currentPack: createDefaultPack(),
      selectedLevelIndex: null,
    }),

  loadPack: (pack: MaterialPack) =>
    set({
      currentPack: {
        name: pack.name,
        description: pack.description,
        levels: JSON.parse(JSON.stringify(pack.levels)),
        thumbnailUrl: pack.thumbnailUrl,
        isPublic: pack.isPublic,
        tags: [...pack.tags],
      },
      selectedLevelIndex: null,
    }),
}))
