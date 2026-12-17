# Deck IDE 中文增强版

可并行管理多个终端的轻量级 Web IDE。针对持久运行 AI 代理（Claude Code、Codex CLI 等）进行了优化。

> **项目渊源**：本项目源自 [tako0614/ide](https://github.com/tako0614/ide)（Deck IDE，作者 [tako0614](https://github.com/tako0614)，MIT 许可）。原项目界面为日语；本仓库（`wzxorg/deckide-zh`）基于上游 `v3.5.33` 进行二次开源，在保留原有架构与核心功能的基础上完成了简体中文化、缺陷修复与一批功能增强；其中 **Claude UI 嵌入**（配套的 Claude WebUI 由本仓库维护者 wzx000000 开发）、Markdown/PDF/图片/CSV 预览等均为本仓库新增，上游原版不包含，增量部分同样以 MIT 许可发布。

## 项目渊源

上游原版 Deck IDE 由 [tako0614](https://github.com/tako0614) 创建，是一个可在浏览器中并行管理多个终端、可通过终端持久运行 Claude Code / Codex CLI 等 AI 代理的轻量级 Web IDE，采用 MIT 许可证开源。上游原版没有内置 Claude UI（Claude WebUI 及其嵌入界面均为本仓库新增，并非上游作者的作品）。

本仓库是基于上游 `v3.5.33` 的二次开源版本，主要面向中文用户与局域网部署场景：

- 保留上游的多终端、终端组、Monaco 编辑器、Git 集成、Basic 认证等核心能力；
- 进行完整的简体中文化与文档翻译；
- 针对实际使用中的问题补充了 Markdown、PDF、图片、CSV 预览以及编辑器、移动端、认证等体验改进；
- 将 Monaco、字体、pdf.js 等外部资源改为本地托管，减少对公网 CDN 的依赖。

需要特别说明的是：**Claude UI 嵌入**（`WebViewPanel` 多实例 iframe）以及 Markdown/PDF/图片/CSV 预览等能力均由本仓库自行添加，上游 Deck IDE 原版并不包含；其中配套的 Claude WebUI 服务由本仓库维护者 wzx000000 独立开发，并非上游或第三方项目。上游原有能力主要是多终端、终端组、Monaco 编辑器、Git 集成、Basic 认证等。

本仓库并非上游官方发行版，而是在上游基础上独立演进的社区二次开发版本。上游的版权与 MIT 许可声明完整保留在 [LICENSE](./LICENSE) 中。

本仓库是 DeckPilot 体系中的 IDE 核心组件：配套的 Claude WebUI 位于 [`wzxorg/claude-webui`](https://github.com/wzxorg/claude-webui)（由本仓库维护者 wzx000000 开发），把两者编排成一个远程办公服务的总部署入口位于 [`wzxorg/deckpilot`](https://github.com/wzxorg/deckpilot)。

## 相关仓库

| 仓库 | 说明 |
|------|------|
| [`wzxorg/deckide-zh`](https://github.com/wzxorg/deckide-zh) | 本仓库，Deck IDE 中文增强版 |
| [`wzxorg/claude-webui`](https://github.com/wzxorg/claude-webui) | Claude WebUI，由本仓库维护者 wzx000000 开发的本地 `claude` CLI Web 界面与服务 |
| [`wzxorg/deckpilot`](https://github.com/wzxorg/deckpilot) | DeckPilot，一体化部署仓库，把 IDE 与 Claude WebUI 编排成一个远程办公服务 |

## 本仓库的边际贡献

以下改动均为本仓库在上游基础上的增量贡献（按类别整理，详见提交历史）：

### 中文化与文档

- 全量界面文案简体中文化，并修复中文排版细节
- README、SPEC 翻译为简体中文

### 编辑器与预览

- **Markdown 预览**：GFM、KaTeX 公式、工作区相对路径图片、整体/分屏预览、源码自动换行、列表标记修复，并支持 Markdown 中 HTML `<table>` 的定向解析与渲染
- **PDF 预览**：接入 Mozilla 官方 PDF.js 组件层，支持文本选择、链接、搜索高亮、页码跳转、缩放、适应宽度/整页、旋转与下载；支持 Range 流式读取，并为旧版 Chrome 补充 polyfill 与 CSS `round()` 构建补丁
- **图片预览**：PNG/JPEG/GIF/WebP/AVIF/BMP/ICO/SVG 等图片只读预览，不支持的图片格式给出提示，不再按文本打开产生乱码
- **CSV/TSV 预览**：只读虚拟滚动表格，支持 RFC 4180 引号/换行、自动识别分隔符、分片解析与行/列上限截断
- **编辑器体验**：标签栏保存/重新加载按钮（适配移动端与外部修改）、未保存关闭确认、标签页横向滚动与悬停关闭按钮、复制绝对/相对路径
- **文件树**：支持在折叠/嵌套目录中新建文件、刷新后保持展开状态、删除目录后的容错、模态框内文件树滚动

### 布局与移动端

- 统一宽屏/中屏工作区侧边栏为可拖拽的左右结构，支持折叠并在文件树图标处收起
- 修复移动端布局溢出与保存按钮不可见问题
- 触摸操作与响应式布局细节修复

### 稳定性与资源本地化

- 自托管 Monaco Editor、JetBrains Mono / Noto Sans SC 字体、pdf.js（CMaps、标准字体、WASM），移除外部 CDN 依赖
- 修复 Monaco 建议列表不可见、静态资源 MIME/路由冲突、非安全来源（HTTP 局域网）下 `crypto.randomUUID` 不可用等问题

### 认证

- Basic 认证凭据修改后立即生效（无需重启）
- 静态页面同样受 Basic 认证保护，修复部分设备上的认证失效问题

### Claude UI 嵌入（本仓库新增，上游原版不包含）

- 配套的 Claude WebUI（[`wzxorg/claude-webui`](https://github.com/wzxorg/claude-webui)）由本仓库维护者 wzx000000 独立开发
- 在同一主机 8880 端口嵌入该 Claude WebUI，支持多实例标签、独占/分屏、隐藏后台继续运行、重命名与状态持久化
- 嵌入地址自动附带当前工作区路径 `cwd` 参数

## 特性

> 标注「本仓库新增 / 本仓库增强」的为本仓库在上游基础上的增量能力，其余为上游 Deck IDE 原有特性。

- **多终端** — 同时启动和管理多个终端。网格布局自动排列
- **终端组系统** — 按工作区将终端分组。最多可分割显示 3 个终端组
- **Monaco Editor** — 使用与 VS Code 相同的编辑器引擎进行代码编辑
- **Git 集成** — 暂存、提交、推送、拉取、分支管理、Diff 查看器
- **多仓库支持** — 自动检测工作区内的多个 Git 仓库
- **文件资源管理器** — 创建、删除文件/文件夹，支持右键菜单（本仓库增强：复制路径、刷新后保持展开、嵌套目录新建、删除目录容错）
- **终端缓冲区持久化** — WebSocket 断开/重连时完整恢复终端输出
- **Markdown 预览** — 支持 GFM、KaTeX 公式、相对路径图片与 HTML 表格，可整体预览或分屏预览（本仓库新增）
- **PDF 预览** — 基于官方 PDF.js viewer，支持文本选择、链接、搜索、翻页、缩放、适应宽度/整页、旋转、下载与 Range 读取（本仓库新增）
- **图片预览** — PNG/JPEG/GIF/WebP/AVIF/BMP/ICO/SVG 等图片只读预览（本仓库新增）
- **CSV/TSV 预览** — 虚拟滚动只读表格，自动识别分隔符，大文件分片解析（本仓库新增）
- **Claude UI 嵌入** — 在同一主机的 8880 端口嵌入 Claude UI，支持多实例标签、独占/分屏视图，隐藏后继续在后台运行，并自动传递当前工作区 `cwd`（本仓库新增，上游原版不包含；配套 Claude WebUI 由 wzx000000 开发）
- **Basic 认证** — 可通过 CLI 或浏览器设置页面启用认证（本仓库增强：修改即时生效、静态页面保护）
- **CLI 工具** — 通过 `deckide` 命令后台启动、停止和管理配置
- **移动端支持** — 触摸操作、滑动切换终端组、响应式布局（本仓库增强：布局与保存按钮修复等）
- **资源本地化** — Monaco、字体与 pdf.js 资源全部本地托管（本仓库新增）

## 快速开始

> 本项目未发布到 npm，请在本地安装依赖、构建后运行。需要 Node.js >= 22.5.0。

### 安装与运行

```bash
git clone https://github.com/wzxorg/deckide-zh.git
cd deckide-zh
npm install
npm run build
npm run serve
```

启动后访问 `http://localhost:8787`。

如需连同 Claude WebUI 一起部署成一个远程办公服务，请使用一体化部署仓库 [DeckPilot](https://github.com/wzxorg/deckpilot)。

### 开发模式（带热重载）

```bash
npm run dev:server   # 终端 1：服务器（端口 8787）
npm run dev:web      # 终端 2：Web（端口 5173）
```

## CLI 参考

> 以下命令需先通过 `npm link` 或 `npm install -g .` 将 `deckide` 命令加入 PATH；也可以直接在仓库目录中用 `node bin/deckide.js` 代替 `deckide`（需先完成构建）。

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

MIT。原始项目版权归 [tako0614](https://github.com/tako0614) 所有，原始版权声明保留在 [LICENSE](./LICENSE) 中；本仓库的修改与增量同样以 MIT 许可发布。

## 作者与致谢

- 原作者：[tako0614](https://github.com/tako0614) — 创建了 Deck IDE
- 本仓库二次开发与维护：wzx000000（[wzx000000@outlook.com](mailto:wzx000000@outlook.com)）— 本仓库增量功能及配套 Claude WebUI（[`wzxorg/claude-webui`](https://github.com/wzxorg/claude-webui)）的作者
