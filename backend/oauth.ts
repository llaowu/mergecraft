import { drizzle } from 'drizzle-orm/d1'
import { eq, and } from 'drizzle-orm'
import { users, sessions, oauthAccounts } from './schema'

// ==================== 类型定义 ====================

export type OAuthProvider =
  | 'wechat'           // 微信开放平台 - 网站扫码登录
  | 'wechat_mp'        // 微信公众号 - 网页授权
  | 'wechat_miniprogram' // 微信小程序 - code2session
  | 'qq'               // QQ互联
  | 'github'           // GitHub
  | 'google'           // Google
  | 'weibo'            // 微博
  | 'douyin'           // 抖音

export interface OAuthUserInfo {
  providerUserId: string
  username: string
  avatarUrl?: string
  email?: string
  accessToken?: string
  refreshToken?: string
  expiresAt?: number
}

export interface OAuthConfig {
  clientId: string
  clientSecret: string
  redirectUri: string
}

// OAuth 第三方接口响应类型（外部 API，结构宽松）
interface WechatTokenResp { errcode?: number; access_token?: string; openid?: string; refresh_token?: string; expires_in?: number }
interface WechatUserResp { errcode?: number; nickname?: string; headimgurl?: string }
interface QQUserResp { ret?: number; nickname?: string; figureurl_qq_1?: string; figureurl_qq_2?: string }
interface GithubTokenResp { access_token?: string; [key: string]: unknown }
interface GithubUserResp { id?: number | string; login?: string; name?: string; avatar_url?: string; email?: string }
interface GoogleTokenResp { access_token?: string; refresh_token?: string; expires_in?: number; [key: string]: unknown }
interface GoogleUserResp { id?: string; name?: string; email?: string; picture?: string }
interface WeiboTokenResp { access_token?: string; uid?: string; expires_in?: number }
interface WeiboUserResp { screen_name?: string; avatar_large?: string; profile_image_url?: string }
interface DouyinTokenResp { data?: { access_token?: string; open_id?: string; refresh_token?: string; expires_in?: number } }
interface DouyinUserResp { data?: { nickname?: string; avatar?: string } }
interface MiniprogramResp { errcode?: number; openid?: string; session_key?: string; unionid?: string }

// 类型安全的 JSON 解析（部分 lib 下 Response.json() 返回 unknown）
async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T
}

interface OAuthBindings {
  DB: D1Database
  // 微信开放平台
  WECHAT_APP_ID?: string
  WECHAT_APP_SECRET?: string
  // 微信公众号
  WECHAT_MP_APP_ID?: string
  WECHAT_MP_APP_SECRET?: string
  // 微信小程序
  WECHAT_MINIPROGRAM_APP_ID?: string
  WECHAT_MINIPROGRAM_APP_SECRET?: string
  // QQ
  QQ_APP_ID?: string
  QQ_APP_SECRET?: string
  // GitHub
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  // Google
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  // 微博
  WEIBO_CLIENT_ID?: string
  WEIBO_CLIENT_SECRET?: string
  // 抖音
  DOUYIN_CLIENT_KEY?: string
  DOUYIN_CLIENT_SECRET?: string
  // 回调基础URL
  OAUTH_REDIRECT_BASE?: string
  // 前端回调页面路径
  FRONTEND_CALLBACK_PATH?: string
}

// ==================== 工具函数 ====================

const TOKEN_EXPIRE_MS = 7 * 24 * 60 * 60 * 1000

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

export function generateState(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

// ==================== State 签名（用于绑定模式安全传递用户ID） ====================

async function signState(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload))
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

// 生成绑定模式的 state：base64(JSON) + 签名
export async function generateBindState(userId: string, secret: string): Promise<string> {
  const payload = JSON.stringify({
    action: 'bind',
    userId,
    nonce: generateState(),
    exp: Date.now() + 5 * 60 * 1000, // 5分钟有效
  })
  const encoded = btoa(payload)
  const sig = await signState(encoded, secret)
  return `${encoded}.${sig}`
}

// 验证绑定 state，返回 userId 或 null
export async function verifyBindState(state: string, secret: string): Promise<string | null> {
  try {
    const dotIndex = state.lastIndexOf('.')
    if (dotIndex < 0) return null
    const encoded = state.slice(0, dotIndex)
    const sig = state.slice(dotIndex + 1)
    const expectedSig = await signState(encoded, secret)
    if (sig !== expectedSig) return null

    const payload = JSON.parse(atob(encoded))
    if (payload.action !== 'bind') return null
    if (payload.exp < Date.now()) return null
    return payload.userId
  } catch {
    return null
  }
}

export function getProviderConfig(provider: OAuthProvider, env: OAuthBindings): OAuthConfig | null {
  const base = env.OAUTH_REDIRECT_BASE || ''
  const callbackPath = env.FRONTEND_CALLBACK_PATH || '/api/auth/oauth/callback'
  const redirectUri = `${base}${callbackPath}/${provider}`

  switch (provider) {
    case 'wechat':
      return env.WECHAT_APP_ID && env.WECHAT_APP_SECRET
        ? { clientId: env.WECHAT_APP_ID, clientSecret: env.WECHAT_APP_SECRET, redirectUri }
        : null
    case 'wechat_mp':
      return env.WECHAT_MP_APP_ID && env.WECHAT_MP_APP_SECRET
        ? { clientId: env.WECHAT_MP_APP_ID, clientSecret: env.WECHAT_MP_APP_SECRET, redirectUri }
        : null
    case 'qq':
      return env.QQ_APP_ID && env.QQ_APP_SECRET
        ? { clientId: env.QQ_APP_ID, clientSecret: env.QQ_APP_SECRET, redirectUri }
        : null
    case 'github':
      return env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
        ? { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET, redirectUri }
        : null
    case 'google':
      return env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, redirectUri }
        : null
    case 'weibo':
      return env.WEIBO_CLIENT_ID && env.WEIBO_CLIENT_SECRET
        ? { clientId: env.WEIBO_CLIENT_ID, clientSecret: env.WEIBO_CLIENT_SECRET, redirectUri }
        : null
    case 'douyin':
      return env.DOUYIN_CLIENT_KEY && env.DOUYIN_CLIENT_SECRET
        ? { clientId: env.DOUYIN_CLIENT_KEY, clientSecret: env.DOUYIN_CLIENT_SECRET, redirectUri }
        : null
    default:
      return null
  }
}

// ==================== 各平台授权URL生成 ====================

export function getAuthUrl(provider: OAuthProvider, config: OAuthConfig, state: string): string {
  const encodedRedirect = encodeURIComponent(config.redirectUri)

  switch (provider) {
    case 'wechat':
      return `https://open.weixin.qq.com/connect/qrconnect?appid=${config.clientId}&redirect_uri=${encodedRedirect}&response_type=code&scope=snsapi_login&state=${state}#wechat_redirect`

    case 'wechat_mp':
      return `https://open.weixin.qq.com/connect/oauth2/authorize?appid=${config.clientId}&redirect_uri=${encodedRedirect}&response_type=code&scope=snsapi_userinfo&state=${state}#wechat_redirect`

    case 'qq':
      return `https://graph.qq.com/oauth2.0/authorize?client_id=${config.clientId}&redirect_uri=${encodedRedirect}&response_type=code&scope=get_user_info&state=${state}`

    case 'github':
      return `https://github.com/login/oauth/authorize?client_id=${config.clientId}&redirect_uri=${encodedRedirect}&scope=read:user user:email&state=${state}`

    case 'google':
      return `https://accounts.google.com/o/oauth2/v2/auth?client_id=${config.clientId}&redirect_uri=${encodedRedirect}&response_type=code&scope=openid profile email&state=${state}&access_type=offline`

    case 'weibo':
      return `https://api.weibo.com/oauth2/authorize?client_id=${config.clientId}&redirect_uri=${encodedRedirect}&response_type=code&state=${state}`

    case 'douyin':
      return `https://open.douyin.com/platform/oauth/connect?client_key=${config.clientId}&response_type=code&scope=user_info&redirect_uri=${encodedRedirect}&state=${state}`

  default:
    return ''
  }
}

// ==================== 各平台用code换用户信息 ====================

export async function exchangeCode(
  provider: OAuthProvider,
  code: string,
  config: OAuthConfig
): Promise<OAuthUserInfo | null> {
  try {
    switch (provider) {
      case 'wechat':
      case 'wechat_mp':
        return await exchangeWechat(code, config)

      case 'qq':
        return await exchangeQQ(code, config)

      case 'github':
        return await exchangeGitHub(code, config)

      case 'google':
        return await exchangeGoogle(code, config)

      case 'weibo':
        return await exchangeWeibo(code, config)

      case 'douyin':
        return await exchangeDouyin(code, config)

      default:
        return null
    }
  } catch (e) {
    console.error(`OAuth exchange failed for ${provider}:`, e)
    return null
  }
}

async function exchangeWechat(
  code: string,
  config: OAuthConfig
): Promise<OAuthUserInfo | null> {
  // 1. 用 code 换 access_token + openid
  const tokenUrl = `https://api.weixin.qq.com/sns/oauth2/access_token?appid=${config.clientId}&secret=${config.clientSecret}&code=${code}&grant_type=authorization_code`
  const tokenRes = await fetch(tokenUrl)
  const tokenData = await json<WechatTokenResp>(tokenRes)
  if (tokenData.errcode) return null

  const { access_token, openid, refresh_token, expires_in } = tokenData
  if (!openid) return null

  // 2. 用 access_token + openid 拉用户信息
  const userUrl = `https://api.weixin.qq.com/sns/userinfo?access_token=${access_token}&openid=${openid}&lang=zh_CN`
  const userRes = await fetch(userUrl)
  const userData = await json<WechatUserResp>(userRes)
  if (userData.errcode) return null

  return {
    providerUserId: openid,
    username: userData.nickname || '微信用户',
    avatarUrl: userData.headimgurl,
    accessToken: access_token,
    refreshToken: refresh_token,
    expiresAt: Date.now() + (expires_in || 7200) * 1000,
  }
}

async function exchangeQQ(code: string, config: OAuthConfig): Promise<OAuthUserInfo | null> {
  // 1. 用 code 换 access_token
  const tokenUrl = `https://graph.qq.com/oauth2.0/token?grant_type=authorization_code&client_id=${config.clientId}&client_secret=${config.clientSecret}&code=${code}&redirect_uri=${encodeURIComponent(config.redirectUri)}`
  const tokenRes = await fetch(tokenUrl)
  const tokenText = await tokenRes.text()
  // QQ 返回的是 query string 格式: access_token=xxx&expires_in=xxx&refresh_token=xxx
  const tokenParams = new URLSearchParams(tokenText)
  const accessToken = tokenParams.get('access_token')
  if (!accessToken) return null

  // 2. 用 access_token 换 openid
  const meUrl = `https://graph.qq.com/oauth2.0/me?access_token=${accessToken}`
  const meRes = await fetch(meUrl)
  const meText = await meRes.text()
  // 返回 callback( {"client_id":"xxx","openid":"xxx"} );
  const meMatch = meText.match(/callback\((.*)\)/)
  if (!meMatch) return null
  const meData = JSON.parse(meMatch[1])
  const openid = meData.openid

  // 3. 用 access_token + openid + client_id 拉用户信息
  const userUrl = `https://graph.qq.com/user/get_user_info?access_token=${accessToken}&oauth_consumer_key=${config.clientId}&openid=${openid}`
  const userRes = await fetch(userUrl)
  const userData = await json<QQUserResp>(userRes)
  if (userData.ret !== 0) return null

  return {
    providerUserId: openid,
    username: userData.nickname || 'QQ用户',
    avatarUrl: userData.figureurl_qq_2 || userData.figureurl_qq_1,
    accessToken,
    refreshToken: tokenParams.get('refresh_token') || undefined,
    expiresAt: Date.now() + (parseInt(tokenParams.get('expires_in') || '7200') * 1000),
  }
}

async function exchangeGitHub(code: string, config: OAuthConfig): Promise<OAuthUserInfo | null> {
  // 1. 用 code 换 access_token
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
    }),
  })
  const tokenData = await json<GithubTokenResp>(tokenRes)
  if (!tokenData.access_token) return null

  // 2. 用 access_token 拉用户信息
  const userRes = await fetch('https://api.github.com/user', {
    headers: { Authorization: `token ${tokenData.access_token}` },
  })
  const userData = await json<GithubUserResp>(userRes)

  // 3. 拉邮箱（可能是私有）
  let email: string | undefined
  try {
    const emailRes = await fetch('https://api.github.com/user/emails', {
      headers: { Authorization: `token ${tokenData.access_token}` },
    })
    const emails = await json<Array<{ primary?: boolean; email?: string }>>(emailRes)
    const primary = emails.find((e: any) => e.primary)
    email = primary?.email
  } catch { /* ignore */ }

  return {
    providerUserId: String(userData.id),
    username: userData.login || userData.name || 'GitHub用户',
    avatarUrl: userData.avatar_url,
    email,
    accessToken: tokenData.access_token,
  }
}

async function exchangeGoogle(code: string, config: OAuthConfig): Promise<OAuthUserInfo | null> {
  // 1. 用 code 换 access_token + id_token
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
    }),
  })
  const tokenData = await json<GoogleTokenResp>(tokenRes)
  if (!tokenData.access_token) return null

  // 2. 用 access_token 拉用户信息
  const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  })
  const userData = await json<GoogleUserResp>(userRes)
  if (!userData.id) return null

  return {
    providerUserId: userData.id,
    username: userData.name || userData.email?.split('@')[0] || 'Google用户',
    avatarUrl: userData.picture,
    email: userData.email,
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
  }
}

async function exchangeWeibo(code: string, config: OAuthConfig): Promise<OAuthUserInfo | null> {
  // 1. 用 code 换 access_token
  const tokenRes = await fetch('https://api.weibo.com/oauth2/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirectUri,
    }),
  })
  const tokenData = await json<WeiboTokenResp>(tokenRes)
  if (!tokenData.access_token) return null

  // 2. 用 access_token + uid 拉用户信息
  const userUrl = `https://api.weibo.com/2/users/show.json?access_token=${tokenData.access_token}&uid=${tokenData.uid}`
  const userRes = await fetch(userUrl)
  const userData = await json<WeiboUserResp>(userRes)

  return {
    providerUserId: String(tokenData.uid),
    username: userData.screen_name || '微博用户',
    avatarUrl: userData.avatar_large || userData.profile_image_url,
    accessToken: tokenData.access_token,
    expiresAt: Date.now() + (tokenData.expires_in || 7200) * 1000,
  }
}

async function exchangeDouyin(code: string, config: OAuthConfig): Promise<OAuthUserInfo | null> {
  // 1. 用 code 换 access_token
  const tokenRes = await fetch('https://open.douyin.com/oauth/access_token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_key: config.clientId,
      client_secret: config.clientSecret,
      code,
      grant_type: 'authorization_code',
    }),
  })
  const tokenData = await json<DouyinTokenResp>(tokenRes)
  const data = tokenData.data
  if (!data?.access_token) return null
  if (!data?.open_id) return null

  // 2. 用 access_token + open_id 拉用户信息
  const userRes = await fetch('https://open.douyin.com/oauth/userinfo/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      access_token: data.access_token,
      open_id: data.open_id,
    }),
  })
  const userData = await json<DouyinUserResp>(userRes)
  const userInfo = userData.data

  return {
    providerUserId: data.open_id,
    username: userInfo?.nickname || '抖音用户',
    avatarUrl: userInfo?.avatar,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (data.expires_in || 86400) * 1000,
  }
}

// ==================== 微信小程序专用登录 ====================

export async function wechatMiniprogramLogin(
  code: string,
  env: OAuthBindings,
  db: ReturnType<typeof drizzle>
): Promise<{ user: any; token: string } | null> {
  const appId = env.WECHAT_MINIPROGRAM_APP_ID || env.WECHAT_APP_ID
  const appSecret = env.WECHAT_MINIPROGRAM_APP_SECRET || env.WECHAT_APP_SECRET
  if (!appId || !appSecret) return null

  // 1. code2session
  const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${appId}&secret=${appSecret}&js_code=${code}&grant_type=authorization_code`
  const res = await fetch(url)
  const data = await json<MiniprogramResp>(res)
  if (data.errcode) return null

  const { openid, session_key, unionid } = data
  const providerUserId = unionid || openid // 优先用 unionid 打通公众号/开放平台
  if (!providerUserId) return null

  // 2. 查找或创建用户
  return await findOrCreateUser(
    'wechat_miniprogram',
    providerUserId,
    { username: '微信小程序用户', avatarUrl: undefined },
    db,
    { accessToken: session_key }
  )
}

// ==================== 核心：查找或创建用户 ====================

export async function findOrCreateUser(
  provider: OAuthProvider,
  providerUserId: string,
  userInfo: { username: string; avatarUrl?: string; email?: string },
  db: ReturnType<typeof drizzle>,
  tokens?: { accessToken?: string; refreshToken?: string; expiresAt?: number }
): Promise<{ user: any; token: string; isNew: boolean }> {
  // 1. 查找第三方账号绑定
  const existing = await db
    .select()
    .from(oauthAccounts)
    .where(and(eq(oauthAccounts.provider, provider), eq(oauthAccounts.providerUserId, providerUserId)))
    .get()

  let userId: string
  let isNew = false

  if (existing) {
    // 已绑定 → 更新token信息
    userId = existing.userId
    await db
      .update(oauthAccounts)
      .set({
        providerUsername: userInfo.username,
        providerAvatar: userInfo.avatarUrl,
        accessToken: tokens?.accessToken,
        refreshToken: tokens?.refreshToken,
        expiresAt: tokens?.expiresAt,
        updatedAt: Date.now(),
      })
      .where(eq(oauthAccounts.id, existing.id))
  } else {
    // 未绑定 → 创建新用户 + 绑定
    isNew = true

    // 如果有邮箱且邮箱已注册，则绑定到该用户；否则创建新用户
    let userRow: any = null
    if (userInfo.email) {
      userRow = await db.select().from(users).where(eq(users.email, userInfo.email)).get()
    }

    if (!userRow) {
      // 生成唯一用户名
      let username = userInfo.username || `${provider}用户`
      username = username.slice(0, 20)
      let suffix = 1
      while (true) {
        const checkName = suffix === 1 ? username : `${username}${suffix}`
        const exists = await db.select().from(users).where(eq(users.username, checkName)).get()
        if (!exists) {
          username = checkName
          break
        }
        suffix++
        if (suffix > 100) {
          username = `${provider}_${Date.now().toString(36)}`
          break
        }
      }

      // 创建用户（随机密码，因为第三方登录不需要密码）
      const randomPassword = await generateToken()
      const passwordHash = await hashPassword(randomPassword)
      const [ins] = await db
        .insert(users)
        .values({
          username,
          email: userInfo.email || `${providerUserId}@${provider}.oauth.local`,
          passwordHash,
          avatarUrl: userInfo.avatarUrl,
        })
        .returning()
      userRow = ins
    }

    userId = userRow.id

    // 创建绑定
    await db.insert(oauthAccounts).values({
      userId,
      provider,
      providerUserId,
      providerUsername: userInfo.username,
      providerAvatar: userInfo.avatarUrl,
      accessToken: tokens?.accessToken,
      refreshToken: tokens?.refreshToken,
      expiresAt: tokens?.expiresAt,
    })
  }

  // 3. 创建会话
  const userRow = await db.select().from(users).where(eq(users.id, userId)).get()
  if (!userRow) throw new Error('User not found after OAuth')

  const token = await generateToken()
  const tokenHash = await hashPassword(token + ':session')
  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt: Date.now() + TOKEN_EXPIRE_MS,
  })

  return {
    user: {
      id: userRow.id,
      username: userRow.username,
      email: userRow.email,
      avatarUrl: userRow.avatarUrl ?? undefined,
      bio: userRow.bio ?? undefined,
      createdAt: new Date(userRow.createdAt).toISOString(),
      updatedAt: new Date(userRow.updatedAt).toISOString(),
      tutorialCompleted: userRow.tutorialCompleted,
      tutorialVersion: userRow.tutorialVersion,
    },
    token,
    isNew,
  }
}

// ==================== 绑定到已有用户 ====================

export async function bindToUser(
  userId: string,
  provider: OAuthProvider,
  providerUserId: string,
  userInfo: { username: string; avatarUrl?: string },
  db: ReturnType<typeof drizzle>,
  tokens?: { accessToken?: string; refreshToken?: string; expiresAt?: number }
): Promise<{ success: boolean; error?: string }> {
  // 检查该第三方账号是否已绑定其他用户
  const existing = await db
    .select()
    .from(oauthAccounts)
    .where(and(eq(oauthAccounts.provider, provider), eq(oauthAccounts.providerUserId, providerUserId)))
    .get()

  if (existing) {
    if (existing.userId === userId) {
      return { success: true } // 已经绑定到当前用户
    }
    return { success: false, error: '该第三方账号已绑定其他用户' }
  }

  // 创建绑定
  await db.insert(oauthAccounts).values({
    userId,
    provider,
    providerUserId,
    providerUsername: userInfo.username,
    providerAvatar: userInfo.avatarUrl,
    accessToken: tokens?.accessToken,
    refreshToken: tokens?.refreshToken,
    expiresAt: tokens?.expiresAt,
  })

  return { success: true }
}

// ==================== 解绑 ====================

export async function unbindFromUser(
  userId: string,
  provider: OAuthProvider,
  db: ReturnType<typeof drizzle>
): Promise<{ success: boolean; error?: string }> {
  const existing = await db
    .select()
    .from(oauthAccounts)
    .where(and(eq(oauthAccounts.userId, userId), eq(oauthAccounts.provider, provider)))
    .get()

  if (!existing) {
    return { success: false, error: '未绑定该平台' }
  }

  // 检查用户是否还有其他登录方式（密码或其他第三方绑定）
  const user = await db.select().from(users).where(eq(users.id, userId)).get()
  const otherBindings = await db
    .select()
    .from(oauthAccounts)
    .where(eq(oauthAccounts.userId, userId))
    .all()
  const hasPassword = user && user.passwordHash && !user.passwordHash.startsWith('$oauth$')

  if (otherBindings.length <= 1 && !hasPassword) {
    return { success: false, error: '解绑后将无任何登录方式，请先设置密码或绑定其他账号' }
  }

  await db
    .delete(oauthAccounts)
    .where(and(eq(oauthAccounts.userId, userId), eq(oauthAccounts.provider, provider)))

  return { success: true }
}

// ==================== 获取用户已绑定的平台列表 ====================

export async function getUserBindings(
  userId: string,
  db: ReturnType<typeof drizzle>
): Promise<Array<{ provider: string; providerUsername?: string; providerAvatar?: string; createdAt: string }>> {
  const rows = await db
    .select()
    .from(oauthAccounts)
    .where(eq(oauthAccounts.userId, userId))
    .all()

  return rows.map((r) => ({
    provider: r.provider,
    providerUsername: r.providerUsername ?? undefined,
    providerAvatar: r.providerAvatar ?? undefined,
    createdAt: new Date(r.createdAt).toISOString(),
  }))
}

// ==================== 导出可用平台列表 ====================

export function getAvailableProviders(env: OAuthBindings): Array<{ provider: OAuthProvider; name: string; enabled: boolean }> {
  const providers: Array<{ provider: OAuthProvider; name: string }> = [
    { provider: 'wechat', name: '微信' },
    { provider: 'wechat_mp', name: '微信公众号' },
    { provider: 'wechat_miniprogram', name: '微信小程序' },
    { provider: 'qq', name: 'QQ' },
    { provider: 'github', name: 'GitHub' },
    { provider: 'google', name: 'Google' },
    { provider: 'weibo', name: '微博' },
    { provider: 'douyin', name: '抖音' },
  ]

  return providers.map((p) => ({
    ...p,
    enabled: !!getProviderConfig(p.provider, env),
  }))
}
