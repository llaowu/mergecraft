import app from '../../backend/index'

// Pages Functions 入口：把 /api/* 的请求转发给后端 Hono 应用（去掉 /api 前缀）
export const onRequest = async (context: any) => {
  const { request, env } = context
  const url = new URL(request.url)

  // 去掉 /api 前缀，让后端路由正常匹配
  if (url.pathname.startsWith('/api/')) {
    url.pathname = url.pathname.replace(/^\/api/, '')
    const newRequest = new Request(url.toString(), request)
    return app.fetch(newRequest, env, context)
  }

  // /api 本身（不带子路径）
  if (url.pathname === '/api') {
    url.pathname = '/'
    const newRequest = new Request(url.toString(), request)
    return app.fetch(newRequest, env, context)
  }

  return app.fetch(request, env, context)
}
