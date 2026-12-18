# AI WORLD 2.0 — 开放世界模拟器（第一版基础工程）

这是一个全新项目，与旧版分开，避免覆盖旧项目。当前版本提供：
- 多世界创建、切换、删除
- 自由行动输入与 AI 场景叙事
- 世界状态、时间、地点更新
- NPC 列表与 NPC 资料
- 世界事件和长期记忆的 D1 持久化基础
- 手机浏览器适配的单页前端

## 当前版本边界
这是可继续开发的第一版工程，不是已经完成全部设想的最终产品。
目前 NPC 自主活动采用“用户推进行动时，AI 同步更新相关 NPC 状态”的基础机制；离线定时活动、图片生成服务、账号系统和多用户隔离将在后续阶段接入。

## 文件结构

- `frontend/index.html`：网页主界面
- `frontend/styles.css`：手机优先样式
- `frontend/app.js`：前端交互
- `worker/src/index.js`：Cloudflare Worker API
- `worker/schema.sql`：D1 数据库结构
- `worker/wrangler.toml`：Worker 配置示例

## 部署总览（建议按顺序）

### 1. 创建新的 GitHub 仓库
建议仓库名：`ai-world-2`。
把 `frontend` 文件夹里的三个文件放在仓库根目录：
- `index.html`
- `styles.css`
- `app.js`

GitHub Pages 发布来源选择 `main` 分支和 `/ (root)`。

### 2. 创建 Cloudflare D1 数据库
在 Cloudflare Dashboard：
Workers & Pages → D1 SQL Database → Create database。
数据库名建议：`ai-world-db`。
打开数据库的 Console，把 `worker/schema.sql` 全部内容粘贴执行。

### 3. 创建 Cloudflare Worker
创建一个新的 Worker，名称建议：`ai-world-api`。
把 `worker/src/index.js` 的完整内容粘贴到 Worker 编辑器并部署。

在 Worker Settings → Variables and Secrets 添加：
- Secret：`DEEPSEEK_API_KEY`，值为你的 DeepSeek API Key
- Variable：`DEEPSEEK_MODEL`，值建议 `deepseek-chat`
- Variable：`ALLOWED_ORIGIN`，填你的 GitHub Pages 地址，例如 `https://你的用户名.github.io`

在 Worker Settings → Bindings 添加 D1 Database Binding：
- Variable name：`DB`
- D1 database：选择 `ai-world-db`

注意：不要把 API Key 写进 GitHub 前端文件。

### 4. 配置前端 API 地址
打开 `frontend/app.js`，找到最上方的 `API_BASE`：
```js
const API_BASE = "https://替换成你的-worker名称.你的子域.workers.dev";
```
替换成 Cloudflare Worker 的真实地址，然后重新提交 GitHub。

### 5. 测试
先打开 Worker 地址加 `/api/health`，应返回 `{"ok":true,...}`。
再打开 GitHub Pages：
1. 创建一个世界
2. 进入世界
3. 输入行动并提交
4. 查看场景、NPC、记忆是否更新

## 重要说明
- 如果 DeepSeek 余额不足，AI 请求会失败；需要先在 DeepSeek 平台确认账户余额和 API 权限。
- 图片生成暂未接入。当前会显示场景文字和图片占位区；下一阶段再选择图片 API。
- 请先保留旧版仓库，不要删除或覆盖。
