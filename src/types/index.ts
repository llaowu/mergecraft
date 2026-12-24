export interface User {
  id: string
  username: string
  email: string
  avatarUrl?: string
  bio?: string
  createdAt: string
  updatedAt: string
  tutorialCompleted: boolean
  tutorialVersion: number
}

export interface Session {
  id: string
  userId: string
  expiresAt: string
  createdAt: string
}

export interface MaterialLevel {
  level: number
  name: string
  imageUrl: string
  radius: number
  score: number
  color?: string
  // 自定义物理轮廓顶点（归一化坐标，范围 -1 ~ 1，相对于中心）
  // 为空时使用圆形碰撞体；有值时使用多边形碰撞体
  // 顶点按顺时针或逆时针顺序排列
  vertices?: Array<{ x: number; y: number }>
  // 图片自身预旋转角度（度），仅旋转精灵、不影响碰撞体朝向。
  // 用于让"直立绘制"的素材（如草莓）也能以躺平姿态参与物理。
  imageAngle?: number
}

export interface MaterialPack {
  id: string
  name: string
  description: string
  authorId: string
  authorName?: string
  levels: MaterialLevel[]
  thumbnailUrl: string
  isOfficial: boolean
  isPublic: boolean
  playCount: number
  likeCount: number
  createdAt: string
  updatedAt: string
  tags: string[]
}

export interface GameWork {
  id: string
  title: string
  description: string
  authorId: string
  authorName?: string
  materialPackId: string
  materialPack?: MaterialPack
  config: GameConfig
  thumbnailUrl: string
  isPublic: boolean
  isFeatured: boolean
  playCount: number
  likeCount: number
  createdAt: string
  updatedAt: string
}

export interface GameConfig {
  gravity: number
  wallBounciness: number
  friction: number
  deadLineY: number
  maxLevel: number
  allowLevelSkip: boolean
  customRules?: Record<string, unknown>
}

export interface ScoreRecord {
  id: string
  userId: string
  username?: string
  workId: string
  score: number
  maxLevelReached: number
  timePlayed: number
  createdAt: string
}

export interface Tournament {
  id: string
  title: string
  description: string
  workId: string
  startAt: string
  endAt: string
  status: 'upcoming' | 'ongoing' | 'ended'
  participants: number
  prizePool?: string
  rules?: string
}

export interface TournamentRank {
  rank: number
  userId: string
  username: string
  avatarUrl?: string
  score: number
  maxLevel: number
  timePlayed: number
}

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export interface UploadResponse {
  url: string
  key: string
  width: number
  height: number
}

export type GameMode = 'classic' | 'challenge' | 'endless'
