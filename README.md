# Deck IDE

可并行管理多个终端的轻量级 Web IDE。针对持久运行 AI 代理（Claude Code、Codex CLI 等）进行了优化。

## 特性

- **多终端** — 同时启动和管理多个终端。网格布局自动排列
- **终端组系统** — 按工作区将终端分组。最多可分割显示 3 个终端组
- **Monaco Editor** — 使用与 VS Code 相同的编辑器引擎进行代码编辑
- **Git 集成** — 暂存、提交、推送、拉取、分支管理、Diff 查看器
- **多仓库支持** — 自动检测工作区内的多个 Git 仓库
- **文件资源管理器** — 创建、删除文件/文件夹，支持右键菜单
- **终端缓冲区持久化** — WebSocket 断开/重连时完整恢复终端输出
- **Markdown 预览** — 支持 GFM 和 KaTeX 公式渲染，可整体预览或分屏预览，并显示工作区内的相对路径图片
- **PDF 预览** — 基于 pdf.js，支持连续滚动、翻页、缩放、适应宽度和 Range 读取，兼顾大文件与中文文档
- **Claude UI 嵌入** — 在同一主机的 8880 端口嵌入 Claude UI，支持多实例标签、独占/分屏视图，隐藏后继续在后台运行
- **Basic 认证** — 可通过 CLI 或浏览器设置页面启用认证
- **CLI 工具** — 通过 `deckide` 命令后台启动、停止和管理配置
- **移动端支持** — 触摸操作、滑动切换终端组、响应式布局

## 快速开始

### 从 npm 安装（推荐）

```bash
npm install -g deckide
deckide
```

浏览器会自动打开 `http://localhost:8787`。

### 从源码运行

```bash
git clone https://github.com/tako0614/ide.git
cd ide
npm install

# 开发模式（带热重载）
npm run dev:server   # 终端 1：服务器（端口 8787）
npm run dev:web      # 终端 2：Web（端口 5173）

# 或生产构建
npm run build
npm run serve
```

## CLI 参考

```
deckide [start]                启动服务器（后台）
deckide start --fg             启动服务器（前台）
deckide stop                   停止服务器
deckide restart                重启服务器
deckide status                 显示服务器状态
deckide logs [-f]              显示服务器日志

deckide port                   显示当前端口
deckide port <number>          修改端口（自动重启）

deckide auth on [user] [pass]  启用 Basic 认证
deckide auth off               禁用 Basic 认证
deckide auth status            显示认证状态

deckide config                 显示所有配置
deckide config set <key> <val> 修改配置值
deckide config get <key>       获取配置值
deckide config reset           重置配置
```

### 启动选项

| 选项 | 说明 |
|------|------|
| `-p, --port <port>` | 端口号（默认：8787） |
| `--host <host>` | 绑定地址（默认：0.0.0.0） |
| `--no-open` | 不自动打开浏览器 |
| `--fg` | 在前台启动 |

## 使用方法

### 工作区

1. 点击侧边栏的文件夹图标
2. 在「添加工作区」中指定目录路径
3. 选择工作区后，即可使用编辑器、文件树和 Git 操作

### 终端组与终端

1. 在终端视图中点击「+」创建终端组
2. 在终端组内通过「+」「C」「X」按钮添加终端
   - **+** — 普通 Shell
   - **C** — `claude` 命令（Claude Code）
   - **X** — `codex` 命令（Codex CLI）
3. 通过标签页切换多个终端组。支持拖放排序和分割显示

### Git 操作

1. 打开工作区编辑器中的源代码管理面板
2. 查看变更文件，点击「+」暂存
3. 输入提交消息并提交
4. 通过推送 / 拉取 / 获取进行同步

## 项目结构

```
ide/
├── bin/
│   └── deckide.js       # CLI 入口
├── src/                  # 后端 (Node.js)
│   ├── index.ts          # 服务器启动
│   ├── server.ts         # Hono 应用构建、中间件
│   ├── config.ts         # 环境变量、配置
│   ├── websocket.ts      # WebSocket 服务器、终端连接
│   ├── types.ts          # 类型定义
│   ├── routes/           # API 路由
│   │   ├── workspaces.ts
│   │   ├── decks.ts
│   │   ├── files.ts
│   │   ├── terminals.ts
│   │   ├── git.ts
│   │   └── settings.ts
│   ├── middleware/        # 认证、CORS、安全
│   ├── utils/            # DB、路径、UTF-8、Shell
│   └── shared/           # 前后端共享类型、工具
├── web/                  # 前端 (React)
│   └── src/
│       ├── App.tsx
│       ├── components/   # UI 组件
│       ├── hooks/        # 自定义 Hooks
│       ├── utils/        # 工具函数
│       └── styles.css    # Tailwind CSS + 自定义样式
├── data/                 # SQLite 数据库
└── docs/                 # 文档
```

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | React 18, Vite, Tailwind CSS 4, Monaco Editor, xterm.js 5, pdf.js |
| 后端 | Hono, node-pty, simple-git, WebSocket (ws), Zod |
| 数据库 | Node.js 内置 SQLite (`node:sqlite`) |
| 语言 | TypeScript |
| 运行时 | Node.js >= 22.5.0 |

## 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `PORT` | 服务器端口 | 8787 |
| `HOST` | 绑定地址 | 0.0.0.0 |
| `DEFAULT_ROOT` | 默认根路径 | 用户主目录 |
| `BASIC_AUTH_USER` | Basic 认证用户名 | — |
| `BASIC_AUTH_PASSWORD` | Basic 认证密码（生产环境建议 12 个字符以上） | — |
| `CORS_ORIGIN` | CORS 允许的源（生产环境必填） | — |
| `NODE_ENV` | 运行环境 | development |
| `MAX_FILE_SIZE` | 最大文本文件大小 (bytes) | 10485760 (10MB) |
| `MAX_PDF_SIZE` | PDF 最大文件大小 (bytes) | 104857600 (100MB) |
| `TERMINAL_BUFFER_LIMIT` | 终端缓冲区上限 (bytes) | 500000 |
| `TRUST_PROXY` | 信任代理头 | false |
| `DECKIDE_DATA_DIR` | 数据目录 | ~/.deckide |

## API

### 工作区

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/workspaces` | 列表 |
| POST | `/api/workspaces` | 创建 |
| DELETE | `/api/workspaces/:id` | 删除 |
| GET | `/api/config` | 获取默认配置 |

### 终端组

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/decks` | 列表 |
| POST | `/api/decks` | 创建 |
| PUT | `/api/decks/order` | 排序 |
| DELETE | `/api/decks/:id` | 删除 |

### 文件

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/files` | 目录列表 |
| GET | `/api/preview` | 目录预览 |
| GET | `/api/file` | 读取文件 |
| GET | `/api/pdf` | PDF 文件（支持 Range） |
| PUT | `/api/file` | 保存文件 |
| POST | `/api/file` | 创建文件 |
| DELETE | `/api/file` | 删除文件 |
| POST | `/api/dir` | 创建目录 |
| DELETE | `/api/dir` | 删除目录 |

### 终端

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/terminals` | 列表 |
| POST | `/api/terminals` | 创建 |
| DELETE | `/api/terminals/:id` | 删除 |
| WS | `/api/terminals/:id` | WebSocket 连接 |

### Git

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/git/status` | 状态 |
| GET | `/api/git/repos` | 仓库列表 |
| GET | `/api/git/multi-status` | 多仓库汇总状态 |
| POST | `/api/git/stage` | 暂存 |
| POST | `/api/git/unstage` | 取消暂存 |
| POST | `/api/git/commit` | 提交 |
| POST | `/api/git/discard` | 放弃更改 |
| GET | `/api/git/diff` | 获取差异 |
| POST | `/api/git/push` | 推送 |
| POST | `/api/git/pull` | 拉取 |
| POST | `/api/git/fetch` | 获取 |
| GET | `/api/git/remotes` | 远程仓库列表 |
| GET | `/api/git/branch-status` | 分支状态（ahead/behind） |
| GET | `/api/git/branches` | 分支列表 |
| POST | `/api/git/checkout` | 切换分支 |
| POST | `/api/git/create-branch` | 创建分支 |
| GET | `/api/git/log` | 提交历史 |

### 其他

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/health` | 健康检查 |
| GET | `/api/settings` | 获取设置 |
| POST | `/api/settings` | 更新设置 |
| GET | `/api/ws-token` | WebSocket 认证令牌 |
| POST | `/api/shutdown` | 停止服务器 |

## WebSocket 协议

终端连接使用 `/api/terminals/:id` WebSocket 端点。

**客户端 → 服务器：**
- `{ type: "claim" }` — 获取调整大小权限
- `{ type: "resize", cols, rows }` — 调整 PTY 大小
- 二进制帧 — 键盘输入

**服务器 → 客户端：**
- `{ type: "sync", offsetBase, reset }` — 开始缓冲区同步
- `{ type: "ready" }` — 同步完成，可接受输入
- 二进制帧 — 终端输出

重连时可指定缓冲区偏移量，仅获取差异部分（`?bufferOffset=N&reconnect=1`）。

## 许可证

MIT

## 作者

[tako0614](https://github.com/tako0614)
