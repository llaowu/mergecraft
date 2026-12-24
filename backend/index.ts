import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { drizzle } from 'drizzle-orm/d1'
import { and, eq, desc, asc, count, ilike, sql, or } from 'drizzle-orm'
import {
  users,
  sessions,
  materialPacks,
  materialLikes,
  gameWorks,
  workLikes,
  scoreRecords,
  tournaments,
  tournamentParticipants,
} from './schema'
import {
  getProviderConfig,
  getAuthUrl,
  exchangeCode,
  findOrCreateUser,
  bindToUser,
  unbindFromUser,
  getUserBindings,
  getAvailableProviders,
  wechatMiniprogramLogin,
  generateState,
  generateBindState,
  verifyBindState,
  type OAuthProvider,
} from './oauth'
import type {
  User,
  MaterialPack,
  MaterialLevel,
  GameWork,
  GameConfig,
  ScoreRecord,
  Tournament,
  TournamentRank,
  ApiResponse,
  PaginatedResponse,
} from '../src/types'

type Bindings = {
  DB: D1Database
  ASSET_BUCKET: R2Bucket
  ENVIRONMENT?: string
  APP_NAME?: string
  JWT_SECRET?: string
  // OAuth - 微信开放平台（网站扫码登录）
  WECHAT_APP_ID?: string
  WECHAT_APP_SECRET?: string
  // OAuth - 微信公众号（网页授权）
  WECHAT_MP_APP_ID?: string
  WECHAT_MP_APP_SECRET?: string
  // OAuth - 微信小程序
  WECHAT_MINIPROGRAM_APP_ID?: string
  WECHAT_MINIPROGRAM_APP_SECRET?: string
  // OAuth - QQ互联
  QQ_APP_ID?: string
  QQ_APP_SECRET?: string
  // OAuth - GitHub
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  // OAuth - Google
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  // OAuth - 微博
  WEIBO_CLIENT_ID?: string
  WEIBO_CLIENT_SECRET?: string
  // OAuth - 抖音
  DOUYIN_CLIENT_KEY?: string
  DOUYIN_CLIENT_SECRET?: string
  // OAuth - 回调基础URL（如 https://your-domain.com）
  OAUTH_REDIRECT_BASE?: string
  // OAuth - 前端回调页面路径（默认 /oauth-callback）
  FRONTEND_CALLBACK_PATH?: string
}

type Env = {
  Bindings: Bindings
  Variables: {
    userId?: string
    user?: User
  }
}

const TOKEN_EXPIRE_MS = 7 * 24 * 60 * 60 * 1000
const CURRENT_TUTORIAL_VERSION = 1

function ok<T>(data: T, message?: string): ApiResponse<T> {
  return { success: true, data, message }
}

function fail(error: string, message?: string): ApiResponse<null> {
  return { success: false, error, message }
}

async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(password + ':mergecraft-salt-v1')
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function generateToken(): Promise<string> {
  const bytes = new Uint8Array(48)
  crypto.getRandomValues(bytes)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function stripUser(u: typeof users.$inferSelect): User {
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    avatarUrl: u.avatarUrl ?? undefined,
    bio: u.bio ?? undefined,
    createdAt: new Date(u.createdAt).toISOString(),
    updatedAt: new Date(u.updatedAt).toISOString(),
    tutorialCompleted: u.tutorialCompleted,
    tutorialVersion: u.tutorialVersion,
  }
}

function materialFromRow(
  row: typeof materialPacks.$inferSelect,
  authorName?: string
): MaterialPack {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    authorId: row.authorId,
    authorName,
    levels: typeof row.levelsData === 'string' ? JSON.parse(row.levelsData) : (row.levelsData as MaterialLevel[]) || [],
    thumbnailUrl: row.thumbnailUrl ?? '',
    isOfficial: row.isOfficial,
    isPublic: row.isPublic,
    playCount: row.playCount,
    likeCount: row.likeCount,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
    tags: typeof row.tags === 'string' ? JSON.parse(row.tags) : (row.tags as string[]) || [],
  }
}

function workFromRow(
  row: typeof gameWorks.$inferSelect,
  authorName?: string,
  pack?: MaterialPack
): GameWork {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    authorId: row.authorId,
    authorName,
    materialPackId: row.materialPackId,
    materialPack: pack,
    config: typeof row.configData === 'string' ? JSON.parse(row.configData) : (row.configData as GameConfig) || ({} as GameConfig),
    thumbnailUrl: row.thumbnailUrl ?? '',
    isPublic: row.isPublic,
    isFeatured: row.isFeatured,
    playCount: row.playCount,
    likeCount: row.likeCount,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  }
}

function paginated<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number
): PaginatedResponse<T> {
  return {
    items,
    total,
    page,
    pageSize,
    hasMore: page * pageSize < total,
  }
}

const app = new Hono<Env>()

app.use('*', cors({ origin: (o) => o, credentials: true }))

function createAuthMiddleware() {
  return async (c: any, next: () => Promise<void>) => {
    const header = c.req.header('Authorization') || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    if (!token) {
      return c.json(fail('Unauthorized', '请先登录'), 401)
    }
    try {
      const tokenHash = await hashPassword(token + ':session')
      const db = drizzle(c.env.DB)
      const session = await db
        .select()
        .from(sessions)
        .where(eq(sessions.tokenHash, tokenHash))
        .get()
      if (!session || session.expiresAt < Date.now()) {
        return c.json(fail('Session expired', '登录已过期，请重新登录'), 401)
      }
      const userRow = await db
        .select()
        .from(users)
        .where(eq(users.id, session.userId))
        .get()
      if (!userRow) {
        return c.json(fail('User not found'), 401)
      }
      c.set('userId', userRow.id)
      c.set('user', stripUser(userRow))
      await next()
    } catch (e) {
      return c.json(fail('Auth error', (e as Error).message), 401)
    }
  }
}

const requireAuth = createAuthMiddleware()

// ---- Auth routes ----
const auth = new Hono<Env>()

auth.post('/register', async (c) => {
  try {
    const { username, email, password } = (await c.req.json()) as {
      username: string
      email: string
      password: string
    }
    if (!username || !email || !password) {
      return c.json(fail('Missing fields', '请填写完整信息'), 400)
    }
    if (password.length < 6) {
      return c.json(fail('Password too short', '密码至少 6 位'), 400)
    }
    const db = drizzle(c.env.DB)
    const existing = await db
      .select()
      .from(users)
      .where(or(eq(users.email, email), eq(users.username, username)))
      .all()
    if (existing.some((u) => u.email === email)) {
      return c.json(fail('Email exists', '邮箱已被注册'), 409)
    }
    if (existing.some((u) => u.username === username)) {
      return c.json(fail('Username exists', '用户名已被使用'), 409)
    }
    const passwordHash = await hashPassword(password)
    const result = await db
      .insert(users)
      .values({ username, email, passwordHash })
      .returning()
    const userRow = result[0]
    const token = await generateToken()
    const tokenHash = await hashPassword(token + ':session')
    await db.insert(sessions).values({
      userId: userRow.id,
      tokenHash,
      expiresAt: Date.now() + TOKEN_EXPIRE_MS,
    })
    return c.json(ok({ user: stripUser(userRow), token }, '注册成功'))
  } catch (e) {
    return c.json(fail('Register failed', (e as Error).message), 500)
  }
})

auth.post('/login', async (c) => {
  try {
    const { email, password } = (await c.req.json()) as {
      email: string
      password: string
    }
    if (!email || !password) {
      return c.json(fail('Missing fields'), 400)
    }
    const db = drizzle(c.env.DB)
    const userRow = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .get()
    if (!userRow) return c.json(fail('Invalid credentials', '邮箱或密码错误'), 401)
    const hash = await hashPassword(password)
    if (hash !== userRow.passwordHash) {
      return c.json(fail('Invalid credentials', '邮箱或密码错误'), 401)
    }
    const token = await generateToken()
    const tokenHash = await hashPassword(token + ':session')
    await db.insert(sessions).values({
      userId: userRow.id,
      tokenHash,
      expiresAt: Date.now() + TOKEN_EXPIRE_MS,
    })
    return c.json(ok({ user: stripUser(userRow), token }, '登录成功'))
  } catch (e) {
    return c.json(fail('Login failed', (e as Error).message), 500)
  }
})

auth.post('/logout', requireAuth, async (c) => {
  const header = c.req.header('Authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (token) {
    const db = drizzle(c.env.DB)
    const tokenHash = await hashPassword(token + ':session')
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash))
  }
  return c.json(ok(null, '已登出'))
})

auth.get('/me', requireAuth, async (c) => {
  return c.json(ok(c.get('user') as User))
})

auth.patch('/tutorial', requireAuth, async (c) => {
  const { tutorialVersion } = (await c.req.json()) as { tutorialVersion?: number }
  const db = drizzle(c.env.DB)
  const version = tutorialVersion ?? CURRENT_TUTORIAL_VERSION
  const userId = c.get('userId') as string
  const [updated] = await db
    .update(users)
    .set({
      tutorialCompleted: true,
      tutorialVersion: version,
      updatedAt: Date.now(),
    })
    .where(eq(users.id, userId))
    .returning()
  return c.json(ok(stripUser(updated)))
})

app.route('/auth', auth)

// ---- OAuth 第三方登录 ----
const oauth = new Hono<Env>()

// 获取已配置可用的第三方登录平台列表
oauth.get('/providers', async (c) => {
  const providers = getAvailableProviders(c.env as any)
  return c.json(ok(providers))
})

// 获取授权跳转URL（前端用，避免暴露client_secret）
oauth.get('/:provider/url', async (c) => {
  const provider = c.req.param('provider') as OAuthProvider
  const action = c.req.query('action') || 'login'
  const config = getProviderConfig(provider, c.env as any)
  if (!config) {
    return c.json(fail('Provider not configured', `未配置 ${provider} 登录`), 400)
  }

  let state: string
  if (action === 'bind') {
    // 绑定模式：需要已登录，生成带签名的state
    const header = c.req.header('Authorization') || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    if (!token) {
      return c.json(fail('Unauthorized', '绑定需要先登录'), 401)
    }
    const tokenHash = await hashPassword(token + ':session')
    const db = drizzle(c.env.DB)
    const session = await db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash)).get()
    if (!session || session.expiresAt < Date.now()) {
      return c.json(fail('Session expired', '登录已过期'), 401)
    }
    const secret = c.env.JWT_SECRET
    if (!secret) {
      return c.json(fail('Server misconfigured', '服务端未配置 JWT_SECRET'), 500)
    }
    state = await generateBindState(session.userId, secret)
  } else {
    state = generateState()
  }

  const url = getAuthUrl(provider, config, state)
  return c.json(ok({ url, state }))
})

// OAuth 回调处理（第三方平台重定向到这里）
oauth.get('/callback/:provider', async (c) => {
  const provider = c.req.param('provider') as OAuthProvider
  const code = c.req.query('code') || ''
  const state = c.req.query('state') || ''

  if (!code) {
    return c.json(fail('Missing code', '授权失败：未收到授权码'), 400)
  }

  const config = getProviderConfig(provider, c.env as any)
  if (!config) {
    return c.json(fail('Provider not configured', `未配置 ${provider} 登录`), 400)
  }

  // 用 code 换取用户信息
  const userInfo = await exchangeCode(provider, code, config)
  if (!userInfo) {
    return c.json(fail('OAuth failed', '获取第三方用户信息失败'), 400)
  }

  const db = drizzle(c.env.DB)
  const frontendBase = c.env.OAUTH_REDIRECT_BASE || ''
  const secret = c.env.JWT_SECRET

  // 检查是否是绑定模式（state 带签名）；未配置 JWT_SECRET 时不接受绑定状态
  const bindUserId = secret ? await verifyBindState(state, secret) : null

  if (bindUserId) {
    // ===== 绑定模式 =====
    try {
      const result = await bindToUser(
        bindUserId,
        provider,
        userInfo.providerUserId,
        { username: userInfo.username, avatarUrl: userInfo.avatarUrl },
        db,
        {
          accessToken: userInfo.accessToken,
          refreshToken: userInfo.refreshToken,
          expiresAt: userInfo.expiresAt,
        }
      )

      const callbackPath = c.env.FRONTEND_CALLBACK_PATH || '/oauth-callback'
      if (result.success) {
        return c.redirect(`${frontendBase}${callbackPath}?bind=success&provider=${provider}`)
      } else {
        return c.redirect(`${frontendBase}${callbackPath}?bind=error&provider=${provider}&error=${encodeURIComponent(result.error || '绑定失败')}`)
      }
    } catch (e) {
      const callbackPath = c.env.FRONTEND_CALLBACK_PATH || '/oauth-callback'
      return c.redirect(`${frontendBase}${callbackPath}?bind=error&provider=${provider}&error=${encodeURIComponent((e as Error).message)}`)
    }
  }

  // ===== 正常登录/注册模式 =====
  try {
    const result = await findOrCreateUser(
      provider,
      userInfo.providerUserId,
      {
        username: userInfo.username,
        avatarUrl: userInfo.avatarUrl,
        email: userInfo.email,
      },
      db,
      {
        accessToken: userInfo.accessToken,
        refreshToken: userInfo.refreshToken,
        expiresAt: userInfo.expiresAt,
      }
    )

    // 重定向回前端，带上 token 和用户信息（通过 URL 参数）
    const callbackPath = c.env.FRONTEND_CALLBACK_PATH || '/oauth-callback'
    const redirectUrl = `${frontendBase}${callbackPath}?token=${encodeURIComponent(result.token)}&user=${encodeURIComponent(JSON.stringify(result.user))}&isNew=${result.isNew}&provider=${provider}`

    return c.redirect(redirectUrl)
  } catch (e) {
    return c.json(fail('Login failed', (e as Error).message), 500)
  }
})

// 微信小程序专用登录（code2session）
oauth.post('/wechat-miniprogram/login', async (c) => {
  const { code } = (await c.req.json()) as { code: string }
  if (!code) {
    return c.json(fail('Missing code', '缺少 code'), 400)
  }
  const db = drizzle(c.env.DB)
  const result = await wechatMiniprogramLogin(code, c.env as any, db)
  if (!result) {
    return c.json(fail('Login failed', '微信小程序登录失败'), 400)
  }
  return c.json(ok(result, '登录成功'))
})

// 获取当前用户已绑定的第三方账号
oauth.get('/bindings', requireAuth, async (c) => {
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  const bindings = await getUserBindings(userId, db)
  return c.json(ok(bindings))
})

// 绑定第三方账号到当前已登录用户
// 流程：前端先获取授权URL并跳转，回调时如果检测到已登录则调用此接口
// 简化方案：前端拿到 code 后直接调这个接口
oauth.post('/:provider/bind', requireAuth, async (c) => {
  const provider = c.req.param('provider') as OAuthProvider
  const userId = c.get('userId') as string
  const { code } = (await c.req.json()) as { code: string }

  if (!code) {
    return c.json(fail('Missing code', '缺少授权码'), 400)
  }

  const config = getProviderConfig(provider, c.env as any)
  if (!config) {
    return c.json(fail('Provider not configured', `未配置 ${provider}`), 400)
  }

  const userInfo = await exchangeCode(provider, code, config)
  if (!userInfo) {
    return c.json(fail('OAuth failed', '获取第三方信息失败'), 400)
  }

  const db = drizzle(c.env.DB)
  const result = await bindToUser(
    userId,
    provider,
    userInfo.providerUserId,
    { username: userInfo.username, avatarUrl: userInfo.avatarUrl },
    db,
    {
      accessToken: userInfo.accessToken,
      refreshToken: userInfo.refreshToken,
      expiresAt: userInfo.expiresAt,
    }
  )

  if (!result.success) {
    return c.json(fail('Bind failed', result.error || '绑定失败'), 400)
  }
  return c.json(ok(null, '绑定成功'))
})

// 解绑第三方账号
oauth.delete('/:provider/unbind', requireAuth, async (c) => {
  const provider = c.req.param('provider') as OAuthProvider
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  const result = await unbindFromUser(userId, provider, db)
  if (!result.success) {
    return c.json(fail('Unbind failed', result.error || '解绑失败'), 400)
  }
  return c.json(ok(null, '已解绑'))
})

app.route('/auth/oauth', oauth)

// ---- Materials ----
const materials = new Hono<Env>()

materials.get('/', async (c) => {
  const page = parseInt(c.req.query('page') || '1', 10)
  const pageSize = Math.min(50, parseInt(c.req.query('pageSize') || '20', 10))
  const search = c.req.query('search') || ''
  const db = drizzle(c.env.DB)
  const where = [eq(materialPacks.isPublic, true)]
  if (search) where.push(ilike(materialPacks.name, `%${search}%`))
  const [{ total }] = await db
    .select({ total: count() })
    .from(materialPacks)
    .where(and(...where))
  const rows = await db
    .select()
    .from(materialPacks)
    .leftJoin(users, eq(users.id, materialPacks.authorId))
    .where(and(...where))
    .orderBy(desc(materialPacks.isOfficial), desc(materialPacks.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  const items = rows.map(({ material_packs, users: u }) =>
    materialFromRow(material_packs, u?.username)
  )
  return c.json(ok(paginated(items, total, page, pageSize)))
})

materials.get('/official', async (c) => {
  try {
    const db = drizzle(c.env.DB)
    const rows = await db
      .select()
      .from(materialPacks)
      .where(and(eq(materialPacks.isOfficial, true), eq(materialPacks.isPublic, true)))
      .orderBy(asc(materialPacks.createdAt))
    return c.json(ok(rows.map((r) => materialFromRow(r))))
  } catch (e: any) {
    return c.json({ success: false, error: e.message, stack: e.stack }, 500)
  }
})

materials.get('/mine', requireAuth, async (c) => {
  const db = drizzle(c.env.DB)
  const userId = c.get('userId') as string
  const rows = await db
    .select()
    .from(materialPacks)
    .where(eq(materialPacks.authorId, userId))
    .orderBy(desc(materialPacks.updatedAt))
  return c.json(ok(rows.map((r) => materialFromRow(r))))
})

materials.get('/:id', async (c) => {
  const id = c.req.param('id')
  const db = drizzle(c.env.DB)
  const row = await db
    .select()
    .from(materialPacks)
    .leftJoin(users, eq(users.id, materialPacks.authorId))
    .where(eq(materialPacks.id, id))
    .get()
  if (!row) return c.json(fail('Not found'), 404)
  if (!row.material_packs.isPublic && row.material_packs.authorId !== (c.get('userId') || '')) {
    return c.json(fail('Forbidden'), 403)
  }
  return c.json(ok(materialFromRow(row.material_packs, row.users?.username)))
})

materials.post('/', requireAuth, async (c) => {
  const userId = c.get('userId') as string
  const body = (await c.req.json()) as Partial<MaterialPack>
  if (!body.name || !body.levels?.length) {
    return c.json(fail('Missing name or levels'), 400)
  }
  const db = drizzle(c.env.DB)
  const [ins] = await db
    .insert(materialPacks)
    .values({
      name: body.name,
      description: body.description,
      authorId: userId,
      levelsData: body.levels as unknown as any,
      thumbnailUrl: body.thumbnailUrl,
      isPublic: !!body.isPublic,
      tags: body.tags as unknown as any,
    })
    .returning()
  return c.json(ok(materialFromRow(ins), '素材包已创建'))
})

materials.patch('/:id', requireAuth, async (c) => {
  const id = c.req.param('id')
  const userId = c.get('userId') as string
  const body = (await c.req.json()) as Partial<MaterialPack>
  const db = drizzle(c.env.DB)
  const existing = await db
    .select()
    .from(materialPacks)
    .where(eq(materialPacks.id, id))
    .get()
  if (!existing) return c.json(fail('Not found'), 404)
  if (existing.authorId !== userId) return c.json(fail('Forbidden'), 403)
  const values: Partial<typeof materialPacks.$inferInsert> = {
    updatedAt: Date.now(),
  }
  if (body.name !== undefined) values.name = body.name
  if (body.description !== undefined) values.description = body.description
  if (body.levels) values.levelsData = body.levels as unknown as any
  if (body.thumbnailUrl !== undefined) values.thumbnailUrl = body.thumbnailUrl
  if (body.isPublic !== undefined) values.isPublic = body.isPublic
  if (body.tags) values.tags = body.tags as unknown as any
  const [upd] = await db
    .update(materialPacks)
    .set(values)
    .where(eq(materialPacks.id, id))
    .returning()
  return c.json(ok(materialFromRow(upd), '已保存'))
})

materials.delete('/:id', requireAuth, async (c) => {
  const id = c.req.param('id')
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  const existing = await db
    .select()
    .from(materialPacks)
    .where(eq(materialPacks.id, id))
    .get()
  if (!existing) return c.json(fail('Not found'), 404)
  if (existing.authorId !== userId) return c.json(fail('Forbidden'), 403)
  await db.delete(materialPacks).where(eq(materialPacks.id, id))
  return c.json(ok(null, '已删除'))
})

materials.post('/:id/like', requireAuth, async (c) => {
  const id = c.req.param('id')
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  try {
    await db.insert(materialLikes).values({ userId, materialId: id })
    await db
      .update(materialPacks)
      .set({ likeCount: sql`like_count + 1` })
      .where(eq(materialPacks.id, id))
  } catch {
    await db
      .delete(materialLikes)
      .where(and(eq(materialLikes.userId, userId), eq(materialLikes.materialId, id)))
    await db
      .update(materialPacks)
      .set({ likeCount: sql`max(like_count - 1, 0)` })
      .where(eq(materialPacks.id, id))
  }
  return c.json(ok(null))
})

app.route('/materials', materials)

// ---- Works ----
const works = new Hono<Env>()

works.get('/', async (c) => {
  const page = parseInt(c.req.query('page') || '1', 10)
  const pageSize = Math.min(50, parseInt(c.req.query('pageSize') || '20', 10))
  const search = c.req.query('search') || ''
  const authorId = c.req.query('authorId') || ''
  const db = drizzle(c.env.DB)
  const where = [eq(gameWorks.isPublic, true)]
  if (search) where.push(ilike(gameWorks.title, `%${search}%`))
  if (authorId) where.push(eq(gameWorks.authorId, authorId))
  const [{ total }] = await db
    .select({ total: count() })
    .from(gameWorks)
    .where(and(...where))
  const rows = await db
    .select()
    .from(gameWorks)
    .leftJoin(users, eq(users.id, gameWorks.authorId))
    .leftJoin(materialPacks, eq(materialPacks.id, gameWorks.materialPackId))
    .where(and(...where))
    .orderBy(desc(gameWorks.isFeatured), desc(gameWorks.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  const items = rows.map(({ game_works, users: u, material_packs: p }) =>
    workFromRow(
      game_works,
      u?.username,
      p ? materialFromRow(p) : undefined
    )
  )
  return c.json(ok(paginated(items, total, page, pageSize)))
})

works.get('/featured', async (c) => {
  const db = drizzle(c.env.DB)
  const rows = await db
    .select()
    .from(gameWorks)
    .leftJoin(users, eq(users.id, gameWorks.authorId))
    .leftJoin(materialPacks, eq(materialPacks.id, gameWorks.materialPackId))
    .where(and(eq(gameWorks.isFeatured, true), eq(gameWorks.isPublic, true)))
    .orderBy(desc(gameWorks.createdAt))
    .limit(12)
  const items = rows.map(({ game_works, users: u, material_packs: p }) =>
    workFromRow(game_works, u?.username, p ? materialFromRow(p) : undefined)
  )
  return c.json(ok(items))
})

works.get('/mine', requireAuth, async (c) => {
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  const rows = await db
    .select()
    .from(gameWorks)
    .leftJoin(materialPacks, eq(materialPacks.id, gameWorks.materialPackId))
    .where(eq(gameWorks.authorId, userId))
    .orderBy(desc(gameWorks.updatedAt))
  const items = rows.map(({ game_works, material_packs: p }) =>
    workFromRow(game_works, undefined, p ? materialFromRow(p) : undefined)
  )
  return c.json(ok(items))
})

works.get('/:id', async (c) => {
  const id = c.req.param('id')
  const db = drizzle(c.env.DB)
  const row = await db
    .select()
    .from(gameWorks)
    .leftJoin(users, eq(users.id, gameWorks.authorId))
    .leftJoin(materialPacks, eq(materialPacks.id, gameWorks.materialPackId))
    .where(eq(gameWorks.id, id))
    .get()
  if (!row) return c.json(fail('Not found'), 404)
  if (!row.game_works.isPublic && row.game_works.authorId !== (c.get('userId') || '')) {
    return c.json(fail('Forbidden'), 403)
  }
  const userId = c.get('userId') as string | undefined
  if (userId) {
    await db
      .update(gameWorks)
      .set({ playCount: sql`play_count + 1` })
      .where(eq(gameWorks.id, id))
    row.game_works.playCount += 1
  }
  return c.json(
    ok(
      workFromRow(
        row.game_works,
        row.users?.username,
        row.material_packs ? materialFromRow(row.material_packs) : undefined
      )
    )
  )
})

works.post('/', requireAuth, async (c) => {
  const userId = c.get('userId') as string
  const body = (await c.req.json()) as Partial<GameWork>
  if (!body.title || !body.materialPackId || !body.config) {
    return c.json(fail('Missing fields'), 400)
  }
  const db = drizzle(c.env.DB)
  const [ins] = await db
    .insert(gameWorks)
    .values({
      title: body.title,
      description: body.description,
      authorId: userId,
      materialPackId: body.materialPackId,
      configData: body.config as unknown as any,
      thumbnailUrl: body.thumbnailUrl,
      isPublic: !!body.isPublic,
    })
    .returning()
  return c.json(ok(workFromRow(ins), '作品已创建'))
})

works.patch('/:id', requireAuth, async (c) => {
  const id = c.req.param('id')
  const userId = c.get('userId') as string
  const body = (await c.req.json()) as Partial<GameWork>
  const db = drizzle(c.env.DB)
  const existing = await db
    .select()
    .from(gameWorks)
    .where(eq(gameWorks.id, id))
    .get()
  if (!existing) return c.json(fail('Not found'), 404)
  if (existing.authorId !== userId) return c.json(fail('Forbidden'), 403)
  const values: Partial<typeof gameWorks.$inferInsert> = { updatedAt: Date.now() }
  if (body.title !== undefined) values.title = body.title
  if (body.description !== undefined) values.description = body.description
  if (body.materialPackId) values.materialPackId = body.materialPackId
  if (body.config) values.configData = body.config as unknown as any
  if (body.thumbnailUrl !== undefined) values.thumbnailUrl = body.thumbnailUrl
  if (body.isPublic !== undefined) values.isPublic = body.isPublic
  if (body.isFeatured !== undefined) values.isFeatured = body.isFeatured
  const [upd] = await db
    .update(gameWorks)
    .set(values)
    .where(eq(gameWorks.id, id))
    .returning()
  return c.json(ok(workFromRow(upd), '已保存'))
})

works.delete('/:id', requireAuth, async (c) => {
  const id = c.req.param('id')
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  const existing = await db
    .select()
    .from(gameWorks)
    .where(eq(gameWorks.id, id))
    .get()
  if (!existing) return c.json(fail('Not found'), 404)
  if (existing.authorId !== userId) return c.json(fail('Forbidden'), 403)
  await db.delete(gameWorks).where(eq(gameWorks.id, id))
  return c.json(ok(null, '已删除'))
})

works.post('/:id/like', requireAuth, async (c) => {
  const id = c.req.param('id')
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  try {
    await db.insert(workLikes).values({ userId, workId: id })
    await db
      .update(gameWorks)
      .set({ likeCount: sql`like_count + 1` })
      .where(eq(gameWorks.id, id))
  } catch {
    await db
      .delete(workLikes)
      .where(and(eq(workLikes.userId, userId), eq(workLikes.workId, id)))
    await db
      .update(gameWorks)
      .set({ likeCount: sql`max(like_count - 1, 0)` })
      .where(eq(gameWorks.id, id))
  }
  return c.json(ok(null))
})

app.route('/works', works)

// ---- Scores ----
const scores = new Hono<Env>()

scores.post('/:workId', requireAuth, async (c) => {
  const workId = c.req.param('workId')
  const userId = c.get('userId') as string
  const body = (await c.req.json()) as {
    score: number
    maxLevel: number
    timePlayed: number
  }
  if (typeof body.score !== 'number') return c.json(fail('Invalid score'), 400)
  const db = drizzle(c.env.DB)
  const [ins] = await db
    .insert(scoreRecords)
    .values({
      userId,
      workId,
      score: body.score,
      maxLevelReached: body.maxLevel || 0,
      timePlayed: body.timePlayed || 0,
    })
    .returning()
  const rec: ScoreRecord = {
    id: ins.id,
    userId: ins.userId,
    workId: ins.workId,
    score: ins.score,
    maxLevelReached: ins.maxLevelReached,
    timePlayed: ins.timePlayed,
    createdAt: new Date(ins.createdAt).toISOString(),
  }
  return c.json(ok(rec))
})

scores.get('/:workId/leaderboard', async (c) => {
  const workId = c.req.param('workId')
  const page = parseInt(c.req.query('page') || '1', 10)
  const pageSize = Math.min(100, parseInt(c.req.query('pageSize') || '20', 10))
  const db = drizzle(c.env.DB)
  const [{ total }] = await db
    .select({ total: count() })
    .from(scoreRecords)
    .where(eq(scoreRecords.workId, workId))
  const rows = await db
    .select()
    .from(scoreRecords)
    .leftJoin(users, eq(users.id, scoreRecords.userId))
    .where(eq(scoreRecords.workId, workId))
    .orderBy(desc(scoreRecords.score))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  const items: ScoreRecord[] = rows.map(({ score_records, users: u }) => ({
    id: score_records.id,
    userId: score_records.userId,
    username: u?.username,
    avatarUrl: u?.avatarUrl ?? undefined,
    workId: score_records.workId,
    score: score_records.score,
    maxLevelReached: score_records.maxLevelReached,
    timePlayed: score_records.timePlayed,
    createdAt: new Date(score_records.createdAt).toISOString(),
  }))
  return c.json(ok(paginated(items, total, page, pageSize)))
})

scores.get('/:workId/my-best', requireAuth, async (c) => {
  const workId = c.req.param('workId')
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  const row = await db
    .select()
    .from(scoreRecords)
    .where(and(eq(scoreRecords.workId, workId), eq(scoreRecords.userId, userId)))
    .orderBy(desc(scoreRecords.score))
    .limit(1)
    .get()
  if (!row) return c.json(ok(null))
  return c.json(ok({
    id: row.id,
    userId: row.userId,
    workId: row.workId,
    score: row.score,
    maxLevelReached: row.maxLevelReached,
    timePlayed: row.timePlayed,
    createdAt: new Date(row.createdAt).toISOString(),
  }))
})

app.route('/scores', scores)

// ---- Tournaments ----
const tourneys = new Hono<Env>()

tourneys.get('/', async (c) => {
  const db = drizzle(c.env.DB)
  const now = Date.now()
  const rows = await db
    .select()
    .from(tournaments)
    .orderBy(desc(tournaments.startAt))
    .limit(50)
  const items: Tournament[] = rows.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description ?? '',
    workId: t.workId,
    startAt: new Date(t.startAt).toISOString(),
    endAt: new Date(t.endAt).toISOString(),
    status: now < t.startAt ? 'upcoming' : now > t.endAt ? 'ended' : 'ongoing',
    participants: t.participants,
    prizePool: t.prizePool ?? undefined,
    rules: t.rules ?? undefined,
  }))
  return c.json(ok(items))
})

tourneys.get('/:id', async (c) => {
  const id = c.req.param('id')
  const db = drizzle(c.env.DB)
  const t = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, id))
    .get()
  if (!t) return c.json(fail('Not found'), 404)
  const now = Date.now()
  return c.json(ok({
    id: t.id,
    title: t.title,
    description: t.description ?? '',
    workId: t.workId,
    startAt: new Date(t.startAt).toISOString(),
    endAt: new Date(t.endAt).toISOString(),
    status: now < t.startAt ? 'upcoming' : now > t.endAt ? 'ended' : 'ongoing',
    participants: t.participants,
    prizePool: t.prizePool ?? undefined,
    rules: t.rules ?? undefined,
  }))
})

tourneys.get('/:id/ranks', async (c) => {
  const id = c.req.param('id')
  const db = drizzle(c.env.DB)
  const rows = await db
    .select()
    .from(tournamentParticipants)
    .leftJoin(users, eq(users.id, tournamentParticipants.userId))
    .where(eq(tournamentParticipants.tournamentId, id))
    .orderBy(desc(tournamentParticipants.bestScore))
    .limit(100)
  const ranks: TournamentRank[] = rows.map((r, i) => ({
    rank: i + 1,
    userId: r.tournament_participants.userId,
    username: r.users?.username || '匿名用户',
    avatarUrl: r.users?.avatarUrl ?? undefined,
    score: r.tournament_participants.bestScore,
    maxLevel: r.tournament_participants.bestMaxLevel,
    timePlayed: r.tournament_participants.bestTime,
  }))
  return c.json(ok(ranks))
})

tourneys.post('/:id/join', requireAuth, async (c) => {
  const id = c.req.param('id')
  const userId = c.get('userId') as string
  const db = drizzle(c.env.DB)
  try {
    await db.insert(tournamentParticipants).values({
      tournamentId: id,
      userId,
    })
    await db
      .update(tournaments)
      .set({ participants: sql`participants + 1` })
      .where(eq(tournaments.id, id))
    return c.json(ok(null, '已报名'))
  } catch {
    return c.json(fail('Already joined', '已报名过本次比赛'))
  }
})

app.route('/tournaments', tourneys)

// ---- R2 image upload ----
app.post('/assets-upload', requireAuth, async (c) => {
  const form = await c.req.formData()
  const file = form.get('file') as File | null
  if (!file || !(file instanceof Blob)) {
    return c.json(fail('Missing file'), 400)
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const key = `${c.get('userId')}/${crypto.randomUUID()}-${file.name || 'upload'}`
  const contentType = file.type || 'application/octet-stream'
  await c.env.ASSET_BUCKET.put(key, bytes, { httpMetadata: { contentType } })
  const url = `/assets/${key}`
  return c.json(ok({ url, key, width: 0, height: 0 }))
})

app.get('/assets/*', async (c) => {
  const key = c.req.path.replace(/^\/assets\//, '')
  const obj = await c.env.ASSET_BUCKET.get(key)
  if (!obj) return c.json(fail('Not found'), 404)
  const headers = new Headers()
  obj.writeHttpMetadata(headers)
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  headers.set('Access-Control-Allow-Origin', '*')
  return new Response(obj.body, { headers })
})

app.get('/health', (c) => c.json(ok({ status: 'ok', time: Date.now() })))

export default app
