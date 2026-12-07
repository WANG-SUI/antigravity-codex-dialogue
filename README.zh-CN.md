# Antigravity Codex Dialogue (`antigravity-codex-dialogue`)

[English](./README.md) · **简体中文**

**在 Google Antigravity Desktop 原生聊天窗内，实现 Gemini 与本机官方 OpenAI Codex 的平等、多轮、非阻塞跨模型科研讨论插件。**

[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](./LICENSE)
[![Python 3.9+ (Zero Deps)](https://img.shields.io/badge/Python-3.9%2B%20(Zero%20Deps)-3776ab?style=flat-square)](https://www.python.org/)
[![Protocol: Official codex app-server](https://img.shields.io/badge/Protocol-Official%20codex%20app--server-10b981?style=flat-square)](https://openai.com/codex/)
[![MCP Apps: SEP-1865](https://img.shields.io/badge/MCP%20Apps-SEP--1865-6366f1?style=flat-square)](https://modelcontextprotocol.io/)

> **在 Google Antigravity 单一页面内原生并排使用 Gemini 与 OpenAI Codex——用 Gemini 清晰对话，配合 Codex 严谨数学推导，零转述、无需 API。**

<p align="center">
  <img src="./docs/demo.png" alt="Antigravity Codex Dialogue 同屏双模型科研演示" width="100%" />
  <br />
  <sub><em>左侧：Antigravity 原生 Gemini 对话与 <code>@codex</code> 零转述路由 · 右侧：原生流式 KaTeX Codex 侧栏（支持 EN / 中 一键切换）</em></sub>
</p>

## 为什么做这个插件

作为一名平时要做数学推导和代码研究的研究生，我同时依赖 Gemini 和 OpenAI Codex，因为两者的长处非常互补：**Gemini** 表达清晰、读起来舒服得多，而 **Codex** 的语气往往防御性太重、文字读起来很生硬——但 Codex 在严谨数学推导和深度技术核查上的能力又非常强。既然各有优势，所以我同时订阅了 Codex Pro（ChatGPT）和 Antigravity Pro。

痛点在于工作流：我厌倦了在两个软件之间来回复制粘贴，而现有的多模型协作工具也不太贴合我的思考方式——有的把 Codex 当成下级工具来调用（导致 Gemini 改写我的提问、总结丢掉关键推导步骤，还额外消耗 Token），有的需要跳去单独的网页应用或配置繁琐，还有的会让多轮上下文不断膨胀或要求单独按 API 计费。

我真正想要的，是**原生使用 Gemini 和 Codex 并让两者协同工作**——用 Gemini 进行清晰流畅的科研对话的同时，配合 Codex 完成高强度的数学推导，让两个模型并行思考、互相核对，在单一页面内完成整个科研工作流。

---

## 与同类多模型工具的不同之处

1. **单一页面内实现 Gemini 与 Codex 真正的同屏协同**
   - 将**零转述非阻塞路由（`PreInvocation` Hook）**与**原生流式 KaTeX 侧栏面板（SEP-1865 `aux_pane` MCP App）**结合起来。
   - 在 Antigravity 主聊天框输入 `@codex` / `>codex` / `切换Codex`，Hook 会在调用 Gemini **之前**拦截并 ~40ms 直达本机 Codex（零 Gemini Token 与改写），后续追问粘性保持，同时在右侧实时流式渲染数学公式（`$$...$$` / `$...$` / `\[...\]` / `\(...\)`）与可折叠思考过程。
   - 随时输入 `@gemini` / `>gemini` / `切回Gemini`（或直接点击侧栏「引用给 Gemini」自动切回）即可并行对话，绝不打断后台运行中的 Codex。
   - 紧凑两行顶栏 + 折叠式网格设置抽屉与共识白板抽屉、视口锁定固定底栏追问框，并支持右上角 **`EN / 中`** 双语一键切换与持久化。
2. **专为多轮科研打造的清晰记忆系统**
   - 在保留两个 Agent 各自优秀的原生记忆与自动压缩（Gemini 的 Antigravity 原生会话 + Codex 的原生持久线程与自动压缩）的基础上，新增了一块精炼且用户可编辑的**共享共识白板**（`*.board.md`，严格区分 `[已验证 | 来源 | 证据]` 与 `[待证/分歧]`，按 `board_rev` 版本门控，无变化时 **0 额外 Token 开销**，且 Codex 在 `read-only` 模式下也可通过 `<board_update>` 更新）。
   - 配套完整无截断的原文档案（`*.archive.jsonl`，稳定 `G#N` / `C#N` 编号），支持 **`按需精准（默认）` / `最近 1 轮` / `全量增量`** 三档同步策略、单轮 `+sync` 附带与按消息 ID 自动去重。
3. **轻量，直接内置在 Antigravity Agent 中使用**
   - 无需单独打开网页群聊，无需重型编排框架，**零外部 `pip` 或 Node 依赖**（纯 Python 3.9+ 标准库 + 自包含单文件 MCP App）。
   - 安装一次即可直接在日常的 Antigravity 工作区里使用。
4. **直接复用你已有的订阅——无需额外购买 API**
   - 基于 [`poliucode/antigravity-codex-mcp`](https://github.com/poliucode/antigravity-codex-mcp) 直接调用本机已登录的官方 `codex app-server --stdio`（复用你现有的 ChatGPT Plus/Pro/Team 订阅）配合 Antigravity Pro。
   - 100% 本机官方协议，零逆向工程、不提取 Cookie、无第三方代理。
   - 默认以安全的 `read-only`（只读讨论）模式跟随 Gemini 工作区启动，随时可一键切换 `workspace-write` 或独立工作目录（`@codex:cwd /路径`）。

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
| **切换到 Codex 并提问** | `>codex 你的问题` / `@codex 你的问题` / `切换Codex，...` | 也可直接在侧栏固定底栏输入框追问 |
| **零 Token 秒切路由 / 秒同步面板** | 直接发送 `>codex` 或 `>gemini`（40ms，不唤醒模型） | 点击顶部 `Gemini / Codex` 分段开关 |
| **连续追问 Codex** | 直接发送普通消息（粘性保持 Codex，零 Gemini 调用） | 右侧实时流式渲染公式与思考过程 |
| **随时切回 Gemini（不中断 Codex）** | `>gemini 你的问题` / `@gemini 你的问题` / `切回Gemini，...` | 点击顶部 `Gemini` 开关（不中断后台 Codex） |
| **单轮精准同步对方最近 1 轮** | `>codex +sync 请审查证明` / `>gemini +sync 请核对` | 点 `引用给 Gemini`（自动去重并切回 Gemini）或 `同步给 Gemini` |
| **中断运行中的 Codex** | `>codex:cancel` / `@codex:cancel` | 点击顶部红色 `■ 中断` 按钮 |
| **切换代码读写 / 只读模式** | `>codex:code 你的任务` / `>codex:read 你的问题` | 点击第二行 `只读 / 读写` 标签或展开 `⚙` 设置抽屉 |
| **为 Codex 指定独立工作目录** | `>codex:cwd /目标路径`（`>codex:cwd default` 恢复跟随） | 点 `⚙` 设置抽屉中的 `Codex 工作目录` 编辑 |
| **双向交接换代与清理删除** | — | 点 `⚙` 设置 → `交接新 Codex` / `接续旧 Codex` / `清屏` / `删除会话` |
| **不写入 Codex 桌面版侧栏（无痕）** | — | 点 `⚙` 设置底部勾选 `无痕线程`（官方 `ephemeral=true`） |
| **查看或编辑共享共识白板** | 直接对任一模型说“将已验证结论更新到共识白板” | 点击顶部 `白板` 展开预览或编辑 |
| **切换面板中英文界面** | — | 点击右上角 `EN / 中` 按钮一键切换并自动记住 |

> **小技巧**：日常推荐优先用 `>codex` / `>gemini`，完全不会触发 Antigravity 的 `@` 自动补全弹窗。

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
