# Antigravity Codex Dialogue (`antigravity-codex-dialogue`)

[English](./README.md) · **简体中文**

**在 Google Antigravity Desktop 原生聊天窗内，实现 Gemini 与本机官方 OpenAI Codex 的平等、多轮、非阻塞跨模型科研讨论插件。**

[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](./LICENSE)
[![Python 3.9+ (Zero Deps)](https://img.shields.io/badge/Python-3.9%2B%20(Zero%20Deps)-3776ab?style=flat-square)](https://www.python.org/)
[![Protocol: Official codex app-server](https://img.shields.io/badge/Protocol-Official%20codex%20app--server-10b981?style=flat-square)](https://openai.com/codex/)
[![MCP Apps: SEP-1865](https://img.shields.io/badge/MCP%20Apps-SEP--1865-6366f1?style=flat-square)](https://modelcontextprotocol.io/)

---

## 核心特性

1. **零 Gemini 转述 + 非阻塞并发路由（`PreInvocation` Hook）**
   - 在 Antigravity 主聊天框输入 `@codex` / `>codex` / `切回Codex，...`，Hook 在调用 Gemini **之前**拦截并在后台提交给本机 Codex（~40 ms 释放主框，零 Gemini 改写与 Token 消耗）。
   - **后续追问默认粘性直连 Codex**；即使 Codex 正在后台思考或写代码，你随时可以输入 `@gemini` / `>gemini` / `切回Gemini，...` 切回 Gemini 对话，**绝不中断后台运行中的 Codex**。
2. **右侧原生 MCP App 流式数学面板（SEP-1865 `aux_pane`，支持中/英双语一键切换）**
   - 基于官方 `@modelcontextprotocol/ext-apps` + `marked` + `KaTeX` 打包为单文件视图，原生跟随 Antigravity 深/浅主题与系统语言，顶部一键 **`EN / 中`** 切换并持久化保存。
   - **紧凑两行顶栏 + 折叠式网格设置抽屉与共识白板抽屉**，底部追问输入框严格固定在视口最下方，支持自动增高、独立滚动区与悬浮“回到底部”按钮。
   - 增量轮询（只传新增字符增量，零主模型 Token）+ 顶层段落缓存 KaTeX 流式渲染，支持 `$$...$$` / `$...$` / `\[...\]` / `\(...\)` 与思考过程折叠、中断生成、一键复制、一键去重引用给 Gemini。
3. **三层记忆架构（顺应原生自动压缩，杜绝历史倒灌与回音室）**
   - **第一层（各自原生记忆）**：Gemini（Antigravity 原生）与 Codex（`codex app-server` 原生持久线程与 `model_auto_compact_token_limit` 自动压缩）各管各的记忆，监听 `thread/compacted` 事件透明提示，不人为对抗原生压缩与 Prompt Cache。
   - **第二层（双向协作认知 + 共享共识白板）**：通过 `rules/AGENTS.md`（Gemini 侧）与 `thread/start` 官方 `developerInstructions`（Codex 侧）建立对等协作认知；双方共同维护精炼的 `*.board.md`（强制区分 `[已验证 | 来源 | 证据]` 与 `[待证/分歧]`），采用 `board_rev` 版本门控（无变更时每轮 **0 字符开销**），且 Codex 即使在 `read-only` 讨论模式下也能通过可选 `<board_update>` 块安全更新白板。
   - **第三层（无截断原文档案 + 三档同步策略 + ID 去重）**：完整发言按 `G#N` / `C#N` 持久化存档于 `*.archive.jsonl`；侧栏顶部支持切换 **`按需精准（默认）` / `最近1轮` / `全量增量`**，支持 `+sync` 单轮附带与按消息 ID 自动去重。
4. **100% 官方协议与订阅直连，零逆向工程**
   - 底层复用 [`poliucode/antigravity-codex-mcp`](https://github.com/poliucode/antigravity-codex-mcp) 的官方 `codex app-server --stdio` JSON-RPC 客户端，直接调用你本机已登录的官方 Codex 客户端（ChatGPT Plus/Pro/Team 订阅），**不读取、不提取、不转发任何 Cookie/Token，无第三方中转代理**。
5. **灵活权限与独立工作目录**
   - 默认 `read-only`（纯科研讨论/推导/审查）+ 跟随 Gemini 项目目录；需要改代码或隔离仓库时可随时一键切换 `workspace-write` 与独立 `codex_cwd`（讨论白板与归档仍保持共享）。

---

## 系统架构

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/architecture-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/architecture-light.svg" />
    <img alt="Antigravity Codex Dialogue 系统架构图" src="./docs/architecture-light.svg" width="100%" />
  </picture>
</p>

---

## 前置条件与安装

### 前置条件与平台支持
- **Google Antigravity Desktop**（支持 MCP Apps 与 `PreInvocation` Hooks 的桌面版）
- **本机已安装并登录 OpenAI 官方 Codex**（ChatGPT macOS 客户端内置 `codex` CLI 或独立安装的官方 `codex` CLI，保持登录状态）
- **Python 3.9+**（零外部第三方依赖，macOS 系统自带 `python3` 即可直接运行）
- **平台兼容状态**：已在 **macOS**（Apple Silicon，兼容 ChatGPT.app 内置与独立 Codex CLI）实测通过；**Linux** 理论上通用（暂未实测）；**Windows** 安装脚本暂未提供，欢迎社区 PR。

### 一键安装（macOS / Linux）

```bash
git clone https://github.com/WANG-SUI/antigravity-codex-dialogue.git
cd antigravity-codex-dialogue
chmod +x install.sh
./install.sh
```

安装完成后无需重启 Antigravity（插件会自动被 `~/.gemini/config/plugins/codex-dialogue` 发现）：
1. 在右侧辅助面板点 **`+` → `Codex Dialogue`** 打开流式面板；
2. 在主聊天框直接开始使用！

---

## 日常使用速查

| 场景 | 主聊天框指令 | 右侧面板操作 |
| :--- | :--- | :--- |
| **切换到 Codex 并提问** | `@codex 你的问题` / `>codex 你的问题` / `切回Codex，你的问题` | 也可直接在侧栏底部输入框追问 |
| **连续追问 Codex** | 直接发送普通消息（粘性保持 Codex，零 Gemini 调用） | 右侧实时流式渲染公式与思考过程 |
| **随时切回 Gemini（不中断 Codex）** | `@gemini 你的问题` / `>gemini 你的问题` / `切回Gemini，你的问题` | 点击顶部 `Gemini / Codex` 分段开关 |
| **单轮精准同步对方最近 1 轮** | `@codex +sync 请审查证明` / `切回Gemini，+sync 请核对公式` | 点卡片底部 `引用给 Gemini`（自动去重）或 `同步给 Gemini` |
| **中断运行中的 Codex** | `@codex:cancel` / `>codex:cancel` | 点击顶部红色 `■ 中断` 按钮 |
| **切换代码读写 / 只读模式** | `@codex:code 你的任务` / `@codex:read 你的问题` | 点击第二行 `只读 / 读写` 标签或展开 `⚙` 设置抽屉 |
| **为 Codex 指定独立工作目录** | `@codex:cwd /目标路径`（`@codex:cwd default` 恢复跟随） | 点 `⚙` 设置抽屉中的 `Codex 工作目录` 编辑 |
| **查看或编辑共享共识白板** | 直接对任一模型说“将已验证结论更新到共识白板” | 点击顶部 `白板` 展开预览或编辑 |
| **切换面板中英文界面** | — | 点击右上角 `EN / 中` 按钮一键切换并自动记住 |

---

## 二次开发与重新打包前端

如果你修改了 `ui/app.js` 或 `ui/styles.css`，运行内置零依赖打包脚本重新生成单文件 `ui/dialogue.html`：

```bash
python3 ui/build.py
```

---

## 致谢、开源许可与免责声明

- 本项目以 **MIT License** 开源（见 [LICENSE](./LICENSE)）。
- 底层官方 `codex app-server` 桥接核心复用了 [`poliucode/antigravity-codex-mcp`](https://github.com/poliucode/antigravity-codex-mcp)（MIT），前端打包复用了官方 `@modelcontextprotocol/ext-apps`、`marked` 与 `KaTeX`（MIT），完整第三方许可声明见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
- **免责声明**：本项目为独立的非官方开源社区插件，与 Google 或 OpenAI 无任何隶属、背书或合作关系。
