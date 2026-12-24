# MergeCraft

合成类小游戏平台（玩法类似合成大西瓜）。可以选现成的素材包直接玩，也可以上传自己的图片创建一套关卡并发布；每个关卡都能导出成单个 HTML 文件，离线双击就能打开。

线上地址：https://mergecraft-ewh.pages.dev/

## 功能

- 游玩：内置多套素材包（经典水果、经典商品、大学校徽等），支持鼠标/触摸与键盘操作，记录最高分
- 创作：上传图片作为每个等级的素材，调整半径、分数、颜色，设置重力、墙体弹性等物理参数，实时预览
- 作品：发布公开作品或保存草稿，作品广场支持搜索、点赞，每个作品有游玩次数和成绩排行榜
- 公开赛：定期赛事、报名、榜单
- 离线版：把当前关卡导出为单个 HTML 文件，物理引擎和所有图片都内嵌在文件里，不依赖网络
- 账号：邮箱密码注册登录，支持第三方登录（微信、QQ、GitHub、Google、微博、抖音，需自行配置密钥）

## 技术栈

| 部分 | 技术 |
| --- | --- |
| 前端 | React 18、TypeScript、Vite、Tailwind CSS、Zustand、React Router |
| 游戏 | 自研 2D 物理引擎（`src/game/MergeGameEngine.ts`），Canvas 2D 渲染；离线版使用内联的 matter-js |
| 后端 | Cloudflare Workers + Hono |
| 数据库 | Cloudflare D1（SQLite），Drizzle ORM |
| 文件存储 | Cloudflare R2 |

## 目录结构

```
src/
  game/         游戏引擎、类型定义、离线版生成器
  components/   游戏画布、素材编辑器、新手引导、登录弹窗
  pages/        首页、素材库、作品广场、编辑器、游玩页、公开赛、个人主页
  stores/       状态管理（auth / editor / gamePlay）
  api/          后端接口封装
backend/
  index.ts      API 路由（Auth / Materials / Works / Scores / Tournaments / 上传）
  schema.ts     D1 表结构
public/
  materials/    内置素材包图片
supabase/migrations/   D1 初始化 SQL
```

## 本地运行

```bash
npm install

# 初始化本地 D1 数据库
npm run db:migrate:local

# 同时启动前端（http://localhost:5173）和后端 Worker（http://localhost:8787）
npm run dev
```

前端已配置 `/api`、`/assets-upload` 代理到本地 Worker。

## 部署

```bash
# 前端：构建并发布到 Cloudflare Pages 生产环境（main 分支）
npm run build
npx wrangler pages deploy dist --project-name mergecraft --branch main

# 后端 Worker
npm run deploy:backend

# 数据库迁移
npm run db:migrate:remote
```

注意 `wrangler pages deploy` 不指定 `--branch` 时会推到当前 git 分支对应的预览环境，生产环境需要显式加 `--branch main`。

## 第三方登录配置

在 `wrangler.jsonc` 的 `vars` 中填写对应平台的 AppID / AppSecret 即可启用，回调地址为 `https://<域名>/api/auth/oauth/callback/<平台>`。

| 平台 | 配置项 | 回调路径 |
| --- | --- | --- |
| 微信开放平台（网站扫码） | `WECHAT_APP_ID` / `WECHAT_APP_SECRET` | `wechat` |
| 微信公众号（网页授权） | `WECHAT_MP_APP_ID` / `WECHAT_MP_APP_SECRET` | `wechat_mp` |
| 微信小程序 | `WECHAT_MINIPROGRAM_APP_ID` / `WECHAT_MINIPROGRAM_APP_SECRET` | 小程序端 `wx.login()` 取 code 后调用 `/api/auth/oauth/wechat-miniprogram/login` |
| QQ 互联 | `QQ_APP_ID` / `QQ_APP_SECRET` | `qq` |
| GitHub | `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | `github` |
| Google | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `google` |
| 微博 | `WEIBO_CLIENT_ID` / `WEIBO_CLIENT_SECRET` | `weibo` |
| 抖音 | `DOUYIN_CLIENT_KEY` / `DOUYIN_CLIENT_SECRET` | `douyin` |

其他配置项：`OAUTH_REDIRECT_BASE`（站点域名，用于拼回调地址）、`JWT_SECRET`（签名绑定状态的密钥，生产环境务必设置）。

AppSecret 等敏感信息建议用 `npx wrangler secret put <名称>` 管理，不要明文写进配置文件。

## 扩展说明

游戏逻辑、渲染、界面分别放在 `src/game`、`src/components`、`src/pages` 中，添加新玩法时主要改 `MergeGameEngine.ts` 的碰撞/合成部分，或新增 `GameMode` 类型；后端路由集中在 `backend/index.ts`，新增接口时同步更新 `backend/schema.ts` 与 `supabase/migrations` 中的 SQL。
