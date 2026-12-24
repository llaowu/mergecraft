import {
  sqliteTable,
  text,
  integer,
  blob,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    username: text('username', { length: 50 }).notNull(),
    email: text('email', { length: 255 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    avatarUrl: text('avatar_url'),
    bio: text('bio', { length: 500 }),
    tutorialCompleted: integer('tutorial_completed', { mode: 'boolean' })
      .notNull()
      .default(false),
    tutorialVersion: integer('tutorial_version').notNull().default(1),
    createdAt: integer('created_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    emailIdx: uniqueIndex('users_email_idx').on(t.email),
    usernameIdx: uniqueIndex('users_username_idx').on(t.username),
  })
)

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  expiresAt: integer('expires_at', { mode: 'number' }).notNull(),
  createdAt: integer('created_at', { mode: 'number' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

export const materialPacks = sqliteTable(
  'material_packs',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    name: text('name', { length: 100 }).notNull(),
    description: text('description', { length: 2000 }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    levelsData: blob('levels_data', { mode: 'json' }).notNull(),
    thumbnailUrl: text('thumbnail_url'),
    isOfficial: integer('is_official', { mode: 'boolean' }).notNull().default(false),
    isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
    playCount: integer('play_count').notNull().default(0),
    likeCount: integer('like_count').notNull().default(0),
    tags: blob('tags', { mode: 'json' }).$type<string[]>(),
    createdAt: integer('created_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    authorIdx: index('mp_author_idx').on(t.authorId),
    publicIdx: index('mp_public_idx').on(t.isPublic, t.isOfficial, t.createdAt),
  })
)

export const materialLikes = sqliteTable(
  'material_likes',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    materialId: text('material_id')
      .notNull()
      .references(() => materialPacks.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    uniqueLike: uniqueIndex('material_likes_unique').on(t.userId, t.materialId),
  })
)

export const gameWorks = sqliteTable(
  'game_works',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    title: text('title', { length: 100 }).notNull(),
    description: text('description', { length: 2000 }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    materialPackId: text('material_pack_id')
      .notNull()
      .references(() => materialPacks.id),
    configData: blob('config_data', { mode: 'json' }).notNull(),
    thumbnailUrl: text('thumbnail_url'),
    isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
    isFeatured: integer('is_featured', { mode: 'boolean' }).notNull().default(false),
    playCount: integer('play_count').notNull().default(0),
    likeCount: integer('like_count').notNull().default(0),
    createdAt: integer('created_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    authorIdx: index('gw_author_idx').on(t.authorId),
    featuredIdx: index('gw_featured_idx').on(t.isFeatured, t.createdAt),
  })
)

export const workLikes = sqliteTable(
  'work_likes',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workId: text('work_id')
      .notNull()
      .references(() => gameWorks.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    uniqueLike: uniqueIndex('work_likes_unique').on(t.userId, t.workId),
  })
)

export const scoreRecords = sqliteTable(
  'score_records',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workId: text('work_id')
      .notNull()
      .references(() => gameWorks.id, { onDelete: 'cascade' }),
    score: integer('score').notNull(),
    maxLevelReached: integer('max_level_reached').notNull(),
    timePlayed: integer('time_played').notNull(),
    createdAt: integer('created_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    workScoreIdx: index('sr_work_score_idx').on(t.workId, t.score),
    userWorkIdx: index('sr_user_work_idx').on(t.userId, t.workId),
  })
)

export const tournaments = sqliteTable('tournaments', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  title: text('title', { length: 100 }).notNull(),
  description: text('description', { length: 2000 }),
  workId: text('work_id')
    .notNull()
    .references(() => gameWorks.id),
  startAt: integer('start_at', { mode: 'number' }).notNull(),
  endAt: integer('end_at', { mode: 'number' }).notNull(),
  participants: integer('participants').notNull().default(0),
  prizePool: text('prize_pool', { length: 500 }),
  rules: text('rules', { length: 2000 }),
  createdAt: integer('created_at', { mode: 'number' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

export const tournamentParticipants = sqliteTable(
  'tournament_participants',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    tournamentId: text('tournament_id')
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bestScore: integer('best_score').notNull().default(0),
    bestMaxLevel: integer('best_max_level').notNull().default(0),
    bestTime: integer('best_time').notNull().default(0),
    joinedAt: integer('joined_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    uniqueJoin: uniqueIndex('tp_unique').on(t.tournamentId, t.userId),
    scoreIdx: index('tp_score_idx').on(t.tournamentId, t.bestScore),
  })
)

// 第三方账号绑定表
export const oauthAccounts = sqliteTable(
  'oauth_accounts',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // 平台标识: wechat / wechat_mp / wechat_miniprogram / qq / github / google / weibo / douyin
    provider: text('provider', { length: 32 }).notNull(),
    // 第三方平台的用户唯一ID
    providerUserId: text('provider_user_id', { length: 128 }).notNull(),
    // 第三方平台的用户名/昵称（快照）
    providerUsername: text('provider_username', { length: 100 }),
    // 第三方平台的头像（快照）
    providerAvatar: text('provider_avatar'),
    // access_token（加密存储，可选）
    accessToken: text('access_token'),
    // refresh_token（可选）
    refreshToken: text('refresh_token'),
    // token过期时间
    expiresAt: integer('expires_at', { mode: 'number' }),
    createdAt: integer('created_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'number' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    // 同一平台同一第三方用户只能绑定一个账号
    uniqueProvider: uniqueIndex('oauth_provider_unique').on(t.provider, t.providerUserId),
    userIdx: index('oauth_user_idx').on(t.userId),
  })
)
