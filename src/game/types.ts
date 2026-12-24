import { MaterialLevel, GameConfig } from '@/types'

export interface FruitBody {
  id: number
  fruitIndex: number
  radius: number
  mass: number
  invMass: number
  x: number
  y: number
  vx: number
  vy: number
  // 旋转相关属性（仅对非圆形物体启用）
  angle: number
  angularVelocity: number
  inertia: number
  invInertia: number
  // 是否固定旋转（圆形物体默认为true，禁用旋转）
  fixedRotation: boolean
  // 多边形顶点（可选，用于多边形碰撞；为空时使用圆形碰撞）
  vertices?: { x: number; y: number }[]
  restAnchorX: number
  restAnchorY: number
  age: number
  dangerGrace: number
  popTime: number
  released: boolean
  merging: boolean
}

export interface GameState {
  score: number
  highScore: number
  currentFruitIndex: number
  nextFruitIndex: number
  isGameOver: boolean
  isPaused: boolean
  fruits: FruitBody[]
  maxLevelReached: number
  merges: number
}

export interface GameCallbacks {
  onScoreChange?: (score: number, delta: number) => void
  onMerge?: (level: number, newLevel: number) => void
  onGameOver?: (finalScore: number, maxLevel: number) => void
  onFruitDropped?: (index: number) => void
  onStateChange?: (state: GameState) => void
}

export const DEFAULT_CONFIG: GameConfig = {
  gravity: 1.0,
  wallBounciness: 0.035,
  friction: 0.13,
  deadLineY: 100,
  maxLevel: 11,
  allowLevelSkip: false,
}

export const DEFAULT_LEVELS: MaterialLevel[] = [
  { level: 1, name: '樱桃', imageUrl: '/materials/classic-fruits/1.svg', radius: 12, score: 1, color: '#E74040' },
  { level: 2, name: '草莓', imageUrl: '/materials/classic-fruits/2.svg', radius: 17, score: 3, color: '#FF4757', imageAngle: 90, vertices: [ { x: 1, y: 0 }, { x: 0.866, y: 0.275 }, { x: 0.5, y: 0.476 }, { x: 0, y: 0.55 }, { x: -0.5, y: 0.476 }, { x: -0.866, y: 0.275 }, { x: -1, y: 0 }, { x: -0.866, y: -0.275 }, { x: -0.5, y: -0.476 }, { x: 0, y: -0.55 }, { x: 0.5, y: -0.476 }, { x: 0.866, y: -0.275 } ] },
  { level: 3, name: '葡萄', imageUrl: '/materials/classic-fruits/3.svg', radius: 24, score: 6, color: '#8E44AD' },
  { level: 4, name: '橙子', imageUrl: '/materials/classic-fruits/4.svg', radius: 32, score: 10, color: '#FF7F50' },
  { level: 5, name: '柠檬', imageUrl: '/materials/classic-fruits/5.svg', radius: 40, score: 15, color: '#F1C40F', vertices: [ { x: 1, y: 0 }, { x: 0.866, y: 0.275 }, { x: 0.5, y: 0.476 }, { x: 0, y: 0.55 }, { x: -0.5, y: 0.476 }, { x: -0.866, y: 0.275 }, { x: -1, y: 0 }, { x: -0.866, y: -0.275 }, { x: -0.5, y: -0.476 }, { x: 0, y: -0.55 }, { x: 0.5, y: -0.476 }, { x: 0.866, y: -0.275 } ] },
  { level: 6, name: '猕猴桃', imageUrl: '/materials/classic-fruits/6.svg', radius: 48, score: 21, color: '#27AE60' },
  { level: 7, name: '番茄', imageUrl: '/materials/classic-fruits/7.svg', radius: 56, score: 28, color: '#E74C3C' },
  { level: 8, name: '桃子', imageUrl: '/materials/classic-fruits/8.svg', radius: 64, score: 36, color: '#FFB6C1' },
  { level: 9, name: '菠萝', imageUrl: '/materials/classic-fruits/9.svg', radius: 72, score: 45, color: '#F39C12' },
  { level: 10, name: '椰子', imageUrl: '/materials/classic-fruits/10.svg', radius: 80, score: 55, color: '#8B4513' },
  { level: 11, name: '西瓜', imageUrl: '/materials/classic-fruits/11.svg', radius: 92, score: 66, color: '#2ECC71' },
]
