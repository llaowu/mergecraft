import type {
  User,
  MaterialPack,
  GameWork,
  ScoreRecord,
  Tournament,
  TournamentRank,
  ApiResponse,
  PaginatedResponse,
  UploadResponse,
  PaginatedResponse as _PaginatedResponse,
} from '@/types'
import { useAuthStore } from '@stores/authStore'

const BASE_URL = '/api'

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = useAuthStore.getState().token
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers,
    })
    const data = await res.json()
    return data as ApiResponse<T>
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : 'Network error',
    }
  }
}

export const authApi = {
  register: (data: { username: string; email: string; password: string }) =>
    request<{ user: User; token: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    request<{ user: User; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: () =>
    request<void>('/auth/logout', { method: 'POST' }),

  me: () => request<User>('/auth/me'),

  updateTutorial: (version: number) =>
    request<User>('/auth/tutorial', {
      method: 'PATCH',
      body: JSON.stringify({ tutorialVersion: version }),
    }),
}

export const materialsApi = {
  list: (params?: { page?: number; pageSize?: number; search?: string; tag?: string }) => {
    const qp = new URLSearchParams()
    if (params?.page) qp.set('page', String(params.page))
    if (params?.pageSize) qp.set('pageSize', String(params.pageSize))
    if (params?.search) qp.set('search', params.search)
    if (params?.tag) qp.set('tag', params.tag)
    return request<PaginatedResponse<MaterialPack>>(`/materials?${qp.toString()}`)
  },

  official: () =>
    request<MaterialPack[]>('/materials/official'),

  get: (id: string) =>
    request<MaterialPack>(`/materials/${id}`),

  my: () =>
    request<MaterialPack[]>('/materials/mine'),

  create: (data: Partial<MaterialPack>) =>
    request<MaterialPack>('/materials', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<MaterialPack>) =>
    request<MaterialPack>(`/materials/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    request<void>(`/materials/${id}`, { method: 'DELETE' }),

  like: (id: string) =>
    request<void>(`/materials/${id}/like`, { method: 'POST' }),
}

export const worksApi = {
  list: (params?: { page?: number; pageSize?: number; search?: string; authorId?: string }) => {
    const qp = new URLSearchParams()
    if (params?.page) qp.set('page', String(params.page))
    if (params?.pageSize) qp.set('pageSize', String(params.pageSize))
    if (params?.search) qp.set('search', params.search)
    if (params?.authorId) qp.set('authorId', params.authorId)
    return request<PaginatedResponse<GameWork>>(`/works?${qp.toString()}`)
  },

  featured: () =>
    request<GameWork[]>('/works/featured'),

  get: (id: string) =>
    request<GameWork>(`/works/${id}`),

  my: () =>
    request<GameWork[]>('/works/mine'),

  create: (data: Partial<GameWork>) =>
    request<GameWork>('/works', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<GameWork>) =>
    request<GameWork>(`/works/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    request<void>(`/works/${id}`, { method: 'DELETE' }),

  like: (id: string) =>
    request<void>(`/works/${id}/like`, { method: 'POST' }),
}

export const scoresApi = {
  submit: (workId: string, data: { score: number; maxLevel: number; timePlayed: number }) =>
    request<ScoreRecord>(`/scores/${workId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  leaderboard: (workId: string, params?: { page?: number; pageSize?: number }) => {
    const qp = new URLSearchParams()
    if (params?.page) qp.set('page', String(params.page))
    if (params?.pageSize) qp.set('pageSize', String(params.pageSize))
    return request<PaginatedResponse<ScoreRecord>>(`/scores/${workId}/leaderboard?${qp.toString()}`)
  },

  myBest: (workId: string) =>
    request<ScoreRecord | null>(`/scores/${workId}/my-best`),
}

export const tournamentsApi = {
  list: () =>
    request<Tournament[]>('/tournaments'),

  get: (id: string) =>
    request<Tournament>(`/tournaments/${id}`),

  ranks: (id: string) =>
    request<TournamentRank[]>(`/tournaments/${id}/ranks`),

  join: (id: string) =>
    request<void>(`/tournaments/${id}/join`, { method: 'POST' }),
}

export const uploadApi = {
  uploadImage: async (file: File): Promise<ApiResponse<UploadResponse>> => {
    const formData = new FormData()
    formData.append('file', file)
    const token = useAuthStore.getState().token

    try {
      const res = await fetch('/assets-upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      })
      return await res.json()
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : 'Upload failed',
      }
    }
  },
}

// ==================== OAuth 第三方登录 ====================

export type OAuthProvider =
  | 'wechat'
  | 'wechat_mp'
  | 'wechat_miniprogram'
  | 'qq'
  | 'github'
  | 'google'
  | 'weibo'
  | 'douyin'

export interface OAuthProviderInfo {
  provider: OAuthProvider
  name: string
  enabled: boolean
}

export interface OAuthBinding {
  provider: string
  providerUsername?: string
  providerAvatar?: string
  createdAt: string
}

export const oauthApi = {
  // 获取可用的第三方登录平台列表
  getProviders: () =>
    request<OAuthProviderInfo[]>('/auth/oauth/providers'),

  // 获取授权跳转URL
  getAuthUrl: (provider: OAuthProvider, action: 'login' | 'bind' = 'login') =>
    request<{ url: string; state: string }>(`/auth/oauth/${provider}/url?action=${action}`),

  // 获取当前用户已绑定的第三方账号
  getBindings: () =>
    request<OAuthBinding[]>('/auth/oauth/bindings'),

  // 绑定第三方账号到当前用户
  bind: (provider: OAuthProvider, code: string) =>
    request<void>(`/auth/oauth/${provider}/bind`, {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  // 解绑第三方账号
  unbind: (provider: OAuthProvider) =>
    request<void>(`/auth/oauth/${provider}/unbind`, {
      method: 'DELETE',
    }),

  // 微信小程序登录
  wechatMiniprogramLogin: (code: string) =>
    request<{ user: User; token: string; isNew: boolean }>(
      '/auth/oauth/wechat-miniprogram/login',
      {
        method: 'POST',
        body: JSON.stringify({ code }),
      }
    ),
}
