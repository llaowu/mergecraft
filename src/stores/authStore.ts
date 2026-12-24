import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/types'

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean

  setUser: (user: User | null) => void
  setToken: (token: string | null) => void
  setLoading: (loading: boolean) => void
  logout: () => void
  updateTutorialCompleted: (version: number) => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,

      setUser: (user) =>
        set({
          user,
          isAuthenticated: !!user,
        }),
      setToken: (token) => set({ token }),
      setLoading: (isLoading) => set({ isLoading }),
      logout: () =>
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        }),
      updateTutorialCompleted: (version) =>
        set((state) =>
          state.user
            ? {
                user: {
                  ...state.user,
                  tutorialCompleted: true,
                  tutorialVersion: version,
                },
              }
            : state
        ),
    }),
    {
      name: 'mergecraft-auth',
      partialize: (state) => ({ user: state.user, token: state.token }),
    }
  )
)
