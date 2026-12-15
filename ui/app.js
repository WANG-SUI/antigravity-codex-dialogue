/* Antigravity Codex Dialogue aux_pane MCP App controller (compact UI + fixed viewport + EN/ZH i18n + cached KaTeX streaming) */
/* Expects globals: marked, katex, and McpExtApps ({ App, applyDocumentTheme, applyHostStyleVariables }) */

const { App, applyDocumentTheme, applyHostStyleVariables, McpUiOpenLinkResultSchema } = window.McpExtApps;

// Disable autoResize for full-height aux_pane so host never distorts viewport height or scrolls past composer
const app = new App({ name: "codex-dialogue", version: "0.4.0" }, {}, { autoResize: false });

const I18N = {
  en: {
    docTitle: "Codex Dialogue",
    routeTipGemini: "Route main chat input to Gemini (never interrupts background Codex)",
    routeTipCodex: "Route main chat input directly to Codex (0 Gemini tokens)",
    stopBtn: "■ Stop",
    stopTip: "Interrupt the currently running Codex turn",
    boardBtn: "Board",
    boardTip: "View or edit the shared Consensus Board",
    settingsTip: "Session, model, permissions & sync settings",
    langToggleLabel: "中",
    langToggleTip: "Switch UI language to 简体中文",
    readOnlyShort: "Read-only",
    writeShort: "Write",
    fullAccessShort: "Full Access",
    netShort: "Net/SSH",
    readOnlyTip: "Permissions: Read-only discussion (click to toggle workspace-write)",
    writeTip: "Permissions: Workspace write enabled (click to switch back to read-only)",
    fullAccessTip: "Permissions: Full access (includes SSH, network & filesystem; click to drop back to read-only)",
    netChipTip: "Network / SSH access is enabled for this session (click to configure)",
    networkLabel: "Allow network / SSH",
    networkTip: "Pass official sandboxPolicy.networkAccess=true so Codex can reach SSH/remote servers in read-only or workspace-write mode",
    toastNetOn: "✓ Network / SSH access enabled for next Codex turn",
    toastNetOff: "✓ Network / SSH access restricted",
    toastFullAccess: "⚠ Full access enabled (SSH, network & full filesystem)",
    modelDefault: "Default model",
    effortDefault: "Default",
    modelChipTip: "Current Codex model & reasoning effort (click to configure)",
    syncManualShort: "Manual",
    syncRecent1Short: "Recent 1",
    syncFullShort: "Full",
    syncChipTip: "Cross-model sync mode (click to configure)",
    syncManualOpt: "Manual (On-demand)",
    syncRecent1Opt: "Recent 1 Turn",
    syncFullOpt: "Full Incremental",
    sandboxReadOnlyOpt: "Read-only",
    sandboxWriteOpt: "Workspace write",
    sandboxFullOpt: "Full access (SSH / Net)",
    queuedBadge: (n) => `+${n} queued`,
    queuedTip: (n) => `${n} queued Codex turn(s) will be attached on your next message to Gemini`,
    cwdChipPrefix: "Dir",
    cwdFollowLabel: (name) => (name ? `Following ${name}` : "Following project"),
    cwdCustomLabel: (name) => `Custom: ${name}`,
    cwdPlaceholder: "Auto-follows workspace (or enter custom path)",
    newThreadTip: "Start a fresh Codex thread while preserving Gemini and the Shared Consensus Board",
    newPageTip: "Open a fresh blank Codex page",
    handoffBtn: "Handoff New Codex",
    handoffTip: "Start a fresh Codex thread & clear old cards (keeps Gemini & Consensus Board intact)",
    attachToggleBtn: "Attach Thread",
    attachToggleTip: "Carry over an existing Codex thread & Consensus Board into this new Gemini conversation",
    attachApplyBtn: "Attach",
    attachNoneOpt: "No other active Codex threads",
    clearViewBtn: "Clear View",
    clearViewTip: "Clear displayed cards only (keeps Codex memory, Consensus Board & archive)",
    deleteBtn: "Delete",
    deleteConfirmBtn: "Confirm?",
    deleteTip: "Delete this plugin session record (.json / board / archive); does not affect Antigravity or Codex Desktop",
    ephemeralLabel: "Ephemeral threads (hide from Codex Desktop)",
    ephemeralTip: "Pass official ephemeral=true to new Codex threads so they stay in memory and do not appear in Codex Desktop",
    toastHandoff: "✓ Handed off to a fresh Codex thread (board preserved)",
    toastAttached: "✓ Attached existing Codex thread & board to this conversation",
    toastCleared: "✓ Cleared panel display (memory preserved)",
    toastDeleted: "✓ Deleted plugin session record",
    toastEphemeralOn: "✓ Ephemeral mode ON (new threads hidden from Codex Desktop)",
    toastEphemeralOff: "✓ Ephemeral mode OFF (new threads saved to Codex Desktop)",
    handoffPill: (rev) => (rev > 0 ? `↻ Handed off to fresh Codex thread (Consensus Board r${rev} preserved)` : "↻ Handed off to fresh Codex thread (Gemini untouched)"),
    attachedPill: (src) => `⇄ Attached Codex thread & Consensus Board from "${src}"`,
    resumeRecent: "Or continue a recent session:",
    toastToCodex: "✓ Main chat → Codex (0 Gemini tokens)",
    toastToGemini: "✓ Main chat → Gemini",
    toastToGeminiBg: "✓ Main chat → Gemini (Codex running in background)",
    toastFreshPage: "Fresh Codex page ready — send a message to bind",
    routePillCodex: "⇄ Main chat switched → Codex",
    routePillGemini: "⇄ Main chat switched → Gemini",
    lblSession: "Session",
    lblModel: "Model",
    lblEffort: "Reasoning Effort",
    lblSandbox: "Permissions",
    lblSync: "Sync Mode",
    lblCwd: "Codex Working Directory",
    lblLang: "Language",
    lblFontSize: "Font",
    fontResetTip: "Click to reset to default 15px",
    applyBtn: "Apply",
    followBtn: "Follow",
    waitingConv: "Waiting for first conversation…",
    autoFollowConv: (title) => (title ? `Auto-follow (${title})` : "Auto-follow active conversation"),
    boardTitle: "Shared Consensus Board",
    boardTitleRev: (r) => `Consensus Board · r${r}`,
    editBtn: "Edit",
    previewBtn: "Preview",
    saveBtn: "Save & Notify",
    boardLoadErr: (e) => `Failed to load board: ${e}`,
    boardUpdating: "*(Updating shared consensus board…)*",
    scrollBottom: "↓ Bottom",
    composerPlaceholder: "Message Codex… (Enter to send)",
    sendBtn: "Send",
    emptyTitle: "Gemini × Codex Research Dialogue",
    emptyP1: "Type <code>@codex</code> or <code>&gt;codex</code> in the main chat box to talk directly to local official Codex with zero Gemini paraphrasing.",
    emptyP2: "Switch back any time with <code>@gemini</code> or <code>&gt;gemini</code> without interrupting Codex. Use <code>@codex:code</code> or the Permissions badge to enable edits.",
    youLabel: "You",
    srcPanel: "Panel",
    srcHook: "Main @codex",
    codexStreaming: "Codex · streaming",
    thinking: "Thinking…",
    thinkingWaiting: "Codex is thinking…",
    reasoningSummary: "Reasoning summary",
    boardUpdatedBadge: (r) => `Board r${r}`,
    syncContextSummary: (n, ids) => `Attached ${n} cross-model context item(s) (${ids})`,
    syncBoardLabel: "Consensus Board",
    syncUserLabel: "User",
    codexErrorPrefix: "Codex error: ",
    tokSummary: (total, cached, uncached, out) =>
      `${total.toLocaleString()} tok (cached ${cached.toLocaleString()} / new ${uncached.toLocaleString()} / out ${out.toLocaleString()})`,
    copyBtn: "Copy",
    copiedBtn: "Copied ✓",
    copyFail: "Failed",
    editBubbleBtn: "✎ Edit",
    editBubbleTip: "Edit this message, revert the last Codex turn, and resend",
    editResendBtn: "Resend",
    editResendingBtn: "Reverting…",
    editCancelBtn: "Cancel",
    editShortcutHint: "⌘/Ctrl+Enter resend · Esc cancel",
    toastEditResend: "↻ Reverted last turn & resending to Codex…",
    queueBtn: "Queue for Gemini",
    queueTip: "Queue this reply to be attached automatically on your next message to Gemini",
    queuedBtn: "Queued ✓",
    queueFail: "Failed",
    quoteBtn: "Quote to Gemini",
    quotedBtn: "Quoted → Gemini ✓",
    quoteFail: "Failed",
    quotePrefix: (tag) => `[Quoted from ${tag}]`,
    quoteTurnTag: (n) => `Codex turn #${n}`,
    quotaDirect: "Official Codex",
    quotaSub: (plan) => `Plan: ${plan}`,
    quotaShort: (r5) => `5h ${r5}%`,
    quotaFull: (r5, rwk) => (rwk !== null ? `Quota 5h: ${r5}% · Wk: ${rwk}%` : `Quota 5h: ${r5}%`),
    toolErr: (n) => `Tool call failed: ${n}`,
    previewOpenIde: "Open in IDE",
    previewOpenIdeTip: "Open this file in a native Antigravity side-pane tab",
    previewOpenSys: "Open App",
    previewOpenSysTip: "Open with your OS default application (e.g. Preview, QuickTime)",
    previewCopyPath: "Copy Path",
    previewLoading: "Loading file preview…",
    previewTruncated: "Preview truncated at 512 KB — click 'Open in IDE' to view the full file.",
    previewTooLarge: "File is too large for inline preview — open it directly in IDE or your system app.",
    previewOther: "This file type cannot be previewed inline — open it in IDE or your system app.",
    previewDir: "This link points to a folder — click 'Open App' to view it in your file manager.",
    previewErrPrefix: "Cannot open preview: ",
    previewZoomHint: "Click image to zoom in / out",
    toastOpenedIde: "✓ Opened in Antigravity tab",
    toastOpenedSys: "✓ Opened with system app",
    toastOpenIdeFallback: "Opened with system app (file outside workspace)",
    goalChipOff: "Goal",
    goalChipTip: "Official Codex Goal Mode (autonomous long-running objective + 24h timeout protection)",
    goalDrawerTitle: "Codex Goal Mode",
    goalObjectivePh: "Describe the long-running objective for Codex (supports 24h overnight runs)…",
    goalBudgetLabel: "Token budget",
    goalBudgetPh: "Unlimited",
    goalRefreshBtn: "Refresh",
    goalSaveBtn: "Activate Goal",
    goalUpdateBtn: "Update Goal",
    goalRunBtn: "Activate & Run",
    goalPauseBtn: "Pause",
    goalResumeBtn: "Resume",
    goalClearBtn: "Clear Goal",
    goalBannerEdit: "Edit",
    goalStatusOff: "off",
    goalStatusPending: "pending",
    goalStatusActive: "active",
    goalStatusPaused: "paused",
    goalStatusBlocked: "blocked",
    goalStatusUsageLimited: "usage limited",
    goalStatusBudgetLimited: "budget limited",
    goalStatusComplete: "complete",
    toastGoalSet: "✓ Official Codex Goal activated (24h watchdog enabled)",
    toastGoalRunning: "✓ Goal activated & started Codex",
    toastGoalPaused: "✓ Codex Goal paused",
    toastGoalResumed: "✓ Codex Goal resumed",
    toastGoalCleared: "✓ Codex Goal cleared",
    goalEmptyErr: "Please enter a Goal objective first",
    goalActiveTime: (dur) => `active ${dur}`,
  },
  zh: {
    docTitle: "Codex 对话",
    routeTipGemini: "主聊天框默认发给 Gemini（不影响后台运行中的 Codex）",
    routeTipCodex: "主聊天框默认直连 Codex（零 Gemini Token）",
    stopBtn: "■ 中断",
    stopTip: "中断当前正在生成的 Codex 回复",
    boardBtn: "白板",
    boardTip: "查看或编辑 Gemini 与 Codex 共享的科研共识白板",
    settingsTip: "会话、模型、权限与同步设置",
    langToggleLabel: "EN",
    langToggleTip: "Switch UI language to English",
    readOnlyShort: "只读",
    writeShort: "读写",
    fullAccessShort: "完全访问",
    netShort: "联网/SSH",
    readOnlyTip: "当前权限：只读讨论（点击切换为工作区读写）",
    writeTip: "当前权限：工作区读写（点击切回只读讨论）",
    fullAccessTip: "当前权限：完全访问（含联网、SSH 与本机完整文件系统；点击降回只读）",
    netChipTip: "当前会话已允许联网 / SSH（点击展开配置）",
    networkLabel: "允许联网 / SSH",
    networkTip: "对本会话开启官方 sandboxPolicy.networkAccess=true，只读/读写模式下也可连接内网 GPU 服务器或联网",
    toastNetOn: "✓ 已开启联网 / SSH 权限（下一轮 Codex 立即生效）",
    toastNetOff: "✓ 已关闭联网 / SSH 权限",
    toastFullAccess: "⚠ 已切换为完全访问模式（含联网、SSH 与完整文件权限）",
    modelDefault: "默认模型",
    effortDefault: "默认",
    modelChipTip: "当前 Codex 模型与思考强度（点击展开配置）",
    syncManualShort: "按需",
    syncRecent1Short: "最近1轮",
    syncFullShort: "全量",
    syncChipTip: "跨模型同步策略（点击展开配置）",
    syncManualOpt: "按需精准（默认）",
    syncRecent1Opt: "最近 1 轮轻量",
    syncFullOpt: "全量增量同步",
    sandboxReadOnlyOpt: "只读讨论",
    sandboxWriteOpt: "工作区读写",
    sandboxFullOpt: "完全访问（含联网/SSH）",
    queuedBadge: (n) => `待同步 ${n}`,
    queuedTip: (n) => `有 ${n} 条勾选的 Codex 回复将在下次向 Gemini 发言时自动带入`,
    cwdChipPrefix: "目录",
    cwdFollowLabel: (name) => (name ? `跟随 ${name}` : "跟随当前项目"),
    cwdCustomLabel: (name) => `独立: ${name}`,
    cwdPlaceholder: "发首条消息自动跟随项目（或手动输入目录）",
    newThreadTip: "交接给全新 Codex 线程（保留左侧 Gemini 与共享共识白板）",
    newPageTip: "切换到全新空白 Codex 页面",
    handoffBtn: "交接新 Codex",
    handoffTip: "关闭旧 Codex 线程并清屏，保留左侧 Gemini 与共享共识白板交给新 Codex 续跑",
    attachToggleBtn: "接续旧 Codex",
    attachToggleTip: "将另一个历史对话里的 Codex 线程与共识白板无损接续到当前新 Gemini 对话",
    attachApplyBtn: "确认接续",
    attachNoneOpt: "暂无其他可接续的 Codex 线程",
    clearViewBtn: "清屏",
    clearViewTip: "仅清空右侧面板画面气泡（保留 Codex 记忆、共识白板与归档）",
    deleteBtn: "删除会话",
    deleteConfirmBtn: "确认删除？",
    deleteTip: "仅删除插件本地保存的该条会话记录（不删 Antigravity 左侧与 Codex 桌面版记录）",
    ephemeralLabel: "无痕线程（新线程不写入 Codex 桌面版列表）",
    ephemeralTip: "对新创建的 Codex 线程启用官方 ephemeral=true，仅内存运行、不写入 Codex 桌面版侧栏",
    toastHandoff: "✓ 已交接至全新 Codex 线程（共识白板已保留）",
    toastAttached: "✓ 已将旧 Codex 线程与白板接续到当前对话",
    toastCleared: "✓ 已清空当前画面（记忆与白板已保留）",
    toastDeleted: "✓ 已删除插件本地会话记录",
    toastEphemeralOn: "✓ 已开启无痕线程（新线程不会写入 Codex 桌面版）",
    toastEphemeralOff: "✓ 已关闭无痕线程（新线程正常同步至 Codex 桌面版）",
    handoffPill: (rev) => (rev > 0 ? `↻ 已交接至全新 Codex 线程（保留共识白板 r${rev}，Gemini 未受影响）` : "↻ 已交接至全新 Codex 线程（左侧 Gemini 未受影响）"),
    attachedPill: (src) => `⇄ 已从「${src}」接续旧 Codex 线程与共享共识白板`,
    resumeRecent: "或继续最近的历史会话：",
    toastToCodex: "✓ 主框已切换至 Codex（零 Gemini 消耗）",
    toastToGemini: "✓ 主框已切换至 Gemini",
    toastToGeminiBg: "✓ 主框已切换至 Gemini（Codex 仍在后台运行）",
    toastFreshPage: "已打开全新空白页面，在左侧发消息即自动绑定",
    routePillCodex: "⇄ 主框已切换至 Codex",
    routePillGemini: "⇄ 主框已切换至 Gemini",
    lblSession: "当前会话",
    lblModel: "模型",
    lblEffort: "思考强度",
    lblSandbox: "权限模式",
    lblSync: "同步策略",
    lblCwd: "Codex 工作目录",
    lblLang: "界面语言",
    lblFontSize: "字号",
    fontResetTip: "点击恢复默认 15px",
    applyBtn: "应用",
    followBtn: "跟随项目",
    waitingConv: "等待首个对话…",
    autoFollowConv: (title) => (title ? `自动跟随当前对话（${title}）` : "自动跟随当前对话"),
    boardTitle: "共享科研共识白板",
    boardTitleRev: (r) => `共享共识白板 · r${r}`,
    editBtn: "编辑",
    previewBtn: "预览",
    saveBtn: "保存并通知",
    boardLoadErr: (e) => `加载白板失败：${e}`,
    boardUpdating: "*(正在更新共享科研共识白板…)*",
    scrollBottom: "↓ 回到底部",
    composerPlaceholder: "直接追问 Codex…（Enter 发送）",
    sendBtn: "发送",
    emptyTitle: "Gemini × Codex 跨模型科研讨论已就绪",
    emptyP1: "在主聊天框输入 <code>@codex</code> 或 <code>&gt;codex</code> 即可直连本机官方 Codex，后续追问自动粘性保持，零 Gemini 转述。",
    emptyP2: "随时输入 <code>@gemini</code> 或 <code>&gt;gemini</code> 切回 Gemini（不中断 Codex）。需要改代码时用 <code>@codex:code</code> 或点击上方权限标签。",
    youLabel: "你",
    srcPanel: "侧栏直发",
    srcHook: "主框 @codex",
    codexStreaming: "Codex · 流式输出中",
    thinking: "思考中…",
    thinkingWaiting: "Codex 正在思考…",
    reasoningSummary: "思考过程摘要",
    boardUpdatedBadge: (r) => `白板 r${r}`,
    syncContextSummary: (n, ids) => `本次附带 ${n} 条跨模型上下文（${ids}）`,
    syncBoardLabel: "共识白板",
    syncUserLabel: "用户",
    codexErrorPrefix: "Codex 调用失败：",
    tokSummary: (total, cached, uncached, out) =>
      `本轮 ${total.toLocaleString()} tok（缓存 ${cached.toLocaleString()} / 新增 ${uncached.toLocaleString()} / 出 ${out.toLocaleString()}）`,
    copyBtn: "复制原文",
    copiedBtn: "已复制 ✓",
    copyFail: "失败",
    editBubbleBtn: "✎ 编辑",
    editBubbleTip: "修改本条消息，撤回上一轮 Codex 回复并重新发送",
    editResendBtn: "保存并重发",
    editResendingBtn: "撤回重发中…",
    editCancelBtn: "取消",
    editShortcutHint: "⌘/Ctrl+Enter 重发 · Esc 取消",
    toastEditResend: "↻ 已撤回上一轮并重新发送给 Codex…",
    queueBtn: "同步给 Gemini",
    queueTip: "加入队列，下次向 Gemini 发言时自动带入此轮原文",
    queuedBtn: "已排队 ✓",
    queueFail: "失败",
    quoteBtn: "引用给 Gemini",
    quotedBtn: "已引用并切回 Gemini ✓",
    quoteFail: "失败",
    quotePrefix: (tag) => `[用户引用自 ${tag} 回复]`,
    quoteTurnTag: (n) => `右侧 Codex 第 ${n} 轮`,
    quotaDirect: "Codex 直连",
    quotaSub: (plan) => `订阅: ${plan}`,
    quotaShort: (r5) => `5h ${r5}%`,
    quotaFull: (r5, rwk) => (rwk !== null ? `额度 5h: ${r5}% · 周: ${rwk}%` : `额度 5h: ${r5}%`),
    toolErr: (n) => `工具调用失败: ${n}`,
    previewOpenIde: "在 IDE 打开",
    previewOpenIdeTip: "在 Antigravity 原生标签页中打开该文件",
    previewOpenSys: "系统打开",
    previewOpenSysTip: "使用系统默认应用打开（如预览、QuickTime 等）",
    previewCopyPath: "复制路径",
    previewLoading: "正在加载文件预览…",
    previewTruncated: "预览已截断至 512 KB — 点击上方「在 IDE 打开」查看完整文件。",
    previewTooLarge: "文件体积较大，不支持内联预览 — 请点击上方「在 IDE 打开」或「系统打开」直接查看。",
    previewOther: "此文件格式不支持内联预览 — 请点击上方「在 IDE 打开」或「系统打开」查看。",
    previewDir: "这是一个目录 — 点击上方「系统打开」在访达 / 文件管理器中查看。",
    previewErrPrefix: "无法打开预览：",
    previewZoomHint: "点击图片可放大 / 还原",
    toastOpenedIde: "✓ 已在 Antigravity 标签页打开",
    toastOpenedSys: "✓ 已使用系统应用打开",
    toastOpenIdeFallback: "文件不在当前工作区，已改用系统应用打开",
    goalChipOff: "Goal",
    goalChipTip: "官方 Codex Goal 模式（自主长任务推进 + 自动启用 24 小时通宵防超时保护）",
    goalDrawerTitle: "官方 Codex Goal 模式",
    goalObjectivePh: "输入长期目标，激活后自动放宽至 24 小时硬上限与 40 分钟空闲保护…",
    goalBudgetLabel: "Token 预算",
    goalBudgetPh: "不限",
    goalRefreshBtn: "刷新",
    goalSaveBtn: "激活 Goal",
    goalUpdateBtn: "更新目标",
    goalRunBtn: "激活并开始跑",
    goalPauseBtn: "暂停",
    goalResumeBtn: "恢复",
    goalClearBtn: "清除 Goal",
    goalBannerEdit: "详情",
    goalStatusOff: "未开启",
    goalStatusPending: "待激活",
    goalStatusActive: "进行中",
    goalStatusPaused: "已暂停",
    goalStatusBlocked: "受阻",
    goalStatusUsageLimited: "额度受限",
    goalStatusBudgetLimited: "预算达上限",
    goalStatusComplete: "已完成",
    toastGoalSet: "✓ 已激活官方 Codex Goal（24h 长任务保护已生效）",
    toastGoalRunning: "✓ 已激活 Goal 并启动 Codex 推进",
    toastGoalPaused: "✓ 已暂停 Codex Goal",
    toastGoalResumed: "✓ 已恢复 Codex Goal",
    toastGoalCleared: "✓ 已清除 Codex Goal",
    goalEmptyErr: "请先输入 Goal 目标内容",
    goalActiveTime: (dur) => `活跃 ${dur}`,
  },
};

let uiLangPref = "auto"; // "auto" | "en" | "zh"
let uiFontSize = 15; // 12..20 px (default 15px to match Antigravity Gemini chat)
let uiFontLocallySet = false;
let activeLang = "en";
let hostLocale = "";
let cachedQuota = null;
let cachedModels = [];

let selectedConvId = null;
let lastState = null;
let pollInFlight = false;
let pollQueued = false;
let sendInFlight = false;
let editInFlight = false;
let pollTimer = null;
let toastTimer = null;
let isPinnedToBottom = true;
let metaLoaded = false;

// Standby ("Fresh New Codex Page") & route switch notification state
let standbyMode = false;
let standbySinceHookSeq = -1;
let syncStandbySeqOnVisible = false;
let initialOpenHandled = false;
let lastKnownConvId = null;
let lastKnownAgent = null;
let lastKnownRouteSeq = -1;
let deleteConfirmTimer = null;
let deleteConfirmArmed = false;
let initialToolResultReceived = false;

// Incremental turns state
let clientConvId = null;
let clientTurnsEpoch = -1;
let clientTotalTurns = 0;
let clientTurnsCache = [];

// Incremental streaming state
let clientStreamSeq = -1;
let clientStreamText = "";
let clientStreamReasoning = "";
let renderedStableBlockCount = 0;
let lastRenderedTail = "";
let lastRenderedStep = "";
let lastRenderedReasoningLen = 0;
let liveCardMounted = false;
let loadedBoardRev = -1;
let loadedBoardConvId = null;
let boardEditMode = false;
let previewCurrent = null;
let previewReqSeq = 0;

const el = (id) => document.getElementById(id);
const t = (key, ...args) => {
  const dict = I18N[activeLang] || I18N.en;
  const val = dict[key] ?? I18N.en[key] ?? key;
  return typeof val === "function" ? val(...args) : val;
};

function detectAutoLang() {
  const loc = (hostLocale || navigator.language || "en").toLowerCase();
  return loc.startsWith("zh") ? "zh" : "en";
}

function resolveLang(pref) {
  if (pref === "en" || pref === "zh") return pref;
  return detectAutoLang();
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeHtml(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const blocked = tpl.content.querySelectorAll("script, iframe, object, embed, form, meta, link, style");
  blocked.forEach((n) => n.remove());
  const all = tpl.content.querySelectorAll("*");
  all.forEach((node) => {
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      const val = (attr.value || "").trim().toLowerCase();
      if (name.startsWith("on")) {
        node.removeAttribute(attr.name);
      } else if ((name === "href" || name === "src") && val.startsWith("javascript:")) {
        node.removeAttribute(attr.name);
      }
    }
  });
  return tpl.innerHTML;
}

function renderMarkdownWithLatex(rawText) {
  const src = String(rawText || "");
  if (!src) return "";

  const codeSlots = [];
  const mathSlots = [];

  // 1. Protect fenced code blocks (``` and ~~~) and multi-backtick inline code spans
  let text = src.replace(/(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\2[ \t]*(?=\n|$)/g, (m) => {
    const idx = codeSlots.push(m) - 1;
    return `@@CODE_BLOCK_${idx}@@`;
  });
  text = text.replace(/(`+)([^`\n]+?)\1/g, (m) => {
    const idx = codeSlots.push(m) - 1;
    return `@@CODE_INLINE_${idx}@@`;
  });

  const pushMath = (rawMatch, expr, displayMode) => {
    let rendered;
    try {
      rendered = window.katex.renderToString(expr.trim(), {
        displayMode,
        throwOnError: false,
        strict: "ignore",
        trust: false,
      });
    } catch (_e) {
      rendered = `<code>${escapeHtml(expr)}</code>`;
    }
    const idx = mathSlots.push({ html: rendered, raw: rawMatch }) - 1;
    return displayMode ? `\n\n@@MATH_SLOT_${idx}@@\n\n` : `@@MATH_SLOT_${idx}@@`;
  };

  // 2. Display math: $$...$$ and \[...\]
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (m, expr) => pushMath(m, expr, true));
  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (m, expr) => pushMath(m, expr, true));

  // 3. Inline math: \(...\) and $...$ (avoiding escaped \$ and currency like $100)
  text = text.replace(/\\\((.+?)\\\)/g, (m, expr) => pushMath(m, expr, false));
  text = text.replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, (m, pre, expr) => {
    if (/^\d+(?:[.,]\d+)?$/.test(expr.trim())) return m;
    return pre + pushMath(`$${expr}$`, expr, false);
  });

  // 4. Restore protected code blocks before marked.parse
  text = text.replace(/@@CODE_(?:BLOCK|INLINE)_(\d+)@@/g, (_m, i) => codeSlots[Number(i)] || "");

  // 5. Render Markdown & sanitize into DOM template
  const rawHtml = window.marked.parse(text, { gfm: true, breaks: true });
  const tpl = document.createElement("template");
  tpl.innerHTML = sanitizeHtml(rawHtml);

  // 6. Restore KaTeX HTML ONLY outside <pre>/<code>; inside <pre>/<code> restore raw LaTeX text
  const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeValue && node.nodeValue.includes("@@MATH_SLOT_")) {
      textNodes.push(node);
    }
  }
  for (const tn of textNodes) {
    const insideCode = Boolean(tn.parentElement && tn.parentElement.closest("pre, code"));
    if (insideCode) {
      tn.nodeValue = tn.nodeValue.replace(/@@MATH_SLOT_(\d+)@@/g, (_m, i) => mathSlots[Number(i)]?.raw || "");
    } else {
      const frag = document.createDocumentFragment();
      const parts = tn.nodeValue.split(/(@@MATH_SLOT_\d+@@)/g);
      for (const part of parts) {
        const m = /^@@MATH_SLOT_(\d+)@@$/.exec(part);
        if (m) {
          const span = document.createElement("span");
          span.innerHTML = mathSlots[Number(m[1])]?.html || "";
          while (span.firstChild) frag.appendChild(span.firstChild);
        } else if (part) {
          frag.appendChild(document.createTextNode(part));
        }
      }
      tn.parentNode.replaceChild(frag, tn);
    }
  }
  return tpl.innerHTML;
}

function splitTopLevelBlocks(text) {
  const lines = String(text || "").split("\n");
  const blocks = [];
  let buf = [];
  let openFence = null;
  let inDollarDisplay = false;
  let inBracketDisplay = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (openFence) {
      buf.push(line);
      if (trimmed.startsWith(openFence[0].repeat(openFence.length)) && /^[`~]+\s*$/.test(trimmed)) {
        openFence = null;
      }
      continue;
    }

    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch && !inDollarDisplay && !inBracketDisplay) {
      openFence = fenceMatch[1];
      buf.push(line);
      continue;
    }

    const ddMatches = line.match(/(^|[^\\])\$\$/g);
    if (ddMatches && ddMatches.length % 2 === 1) {
      inDollarDisplay = !inDollarDisplay;
    }
    if (!inDollarDisplay) {
      if (/(^|[^\\])\\\[/.test(line) && !/(^|[^\\])\\\]/.test(line)) inBracketDisplay = true;
      else if (inBracketDisplay && /(^|[^\\])\\\]/.test(line)) inBracketDisplay = false;
    }

    if (trimmed === "" && !inDollarDisplay && !inBracketDisplay && buf.length > 0) {
      blocks.push(buf.join("\n"));
      buf = [];
    } else {
      buf.push(line);
    }
  }
  if (buf.length > 0) {
    blocks.push(buf.join("\n"));
  }
  return blocks;
}

function fmtTime(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function fmtDuration(ms) {
  if (!ms) return "";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}

function baseName(p) {
  if (!p) return "";
  const parts = String(p).replace(/\/+$/, "").split("/");
  return parts[parts.length - 1] || p;
}

function applyTheme(ctx) {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles && ctx.styles.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.locale) {
    hostLocale = ctx.locale;
    if (uiLangPref === "auto") {
      const next = resolveLang("auto");
      if (next !== activeLang) {
        activeLang = next;
        applyStaticTranslations();
        rerenderAllTurns();
      }
    }
  }
}

function renderQuotaDisplay() {
  const qBadge = el("quota-badge");
  const qDetail = el("quota-detail");
  const q = cachedQuota || {};
  if (q.available && q.primary) {
    const rem5h = Math.max(0, 100 - Math.round(q.primary.used_percent || 0));
    const remWk = q.secondary ? Math.max(0, 100 - Math.round(q.secondary.used_percent || 0)) : null;
    qBadge.textContent = t("quotaShort", rem5h);
    qBadge.title = t("quotaFull", rem5h, remWk);
    qDetail.textContent = t("quotaFull", rem5h, remWk);
  } else if (q.plan_type) {
    qBadge.textContent = q.plan_type;
    qDetail.textContent = t("quotaSub", q.plan_type);
  } else {
    qBadge.textContent = "";
    qDetail.textContent = t("quotaDirect");
  }
}

function renderModelOptions() {
  const modelSel = el("model-select");
  const prev = lastState?.session?.model || modelSel.value || "";
  modelSel.innerHTML = `<option value="">${escapeHtml(t("modelDefault"))}</option>`;
  for (const m of cachedModels) {
    const id = m.id || m.slug;
    if (!id) continue;
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = m.display_name && m.display_name !== id ? m.display_name : id;
    modelSel.appendChild(opt);
  }
  if (prev) modelSel.value = prev;
}

function applyStaticTranslations() {
  document.documentElement.lang = activeLang === "zh" ? "zh-CN" : "en";
  document.title = t("docTitle");

  el("route-gemini").title = t("routeTipGemini");
  el("route-codex").title = t("routeTipCodex");
  el("cancel-btn").textContent = t("stopBtn");
  el("cancel-btn").title = t("stopTip");
  el("board-btn-label").textContent = t("boardBtn");
  el("board-toggle").title = t("boardTip");
  el("settings-toggle").title = t("settingsTip");
  el("lang-toggle").textContent = t("langToggleLabel");
  el("lang-toggle").title = t("langToggleTip");
  el("new-thread-quick").title = t("newPageTip");

  // Settings drawer labels & options
  el("lbl-session").textContent = t("lblSession");
  el("handoff-btn").textContent = t("handoffBtn");
  el("handoff-btn").title = t("handoffTip");
  el("attach-toggle-btn").textContent = t("attachToggleBtn");
  el("attach-toggle-btn").title = t("attachToggleTip");
  el("attach-apply-btn").textContent = t("attachApplyBtn");
  el("clear-view-btn").textContent = t("clearViewBtn");
  el("clear-view-btn").title = t("clearViewTip");
  el("delete-session-btn").textContent = deleteConfirmArmed ? t("deleteConfirmBtn") : t("deleteBtn");
  el("delete-session-btn").title = t("deleteTip");
  el("lbl-network").textContent = t("networkLabel");
  el("lbl-network").title = t("networkTip");
  el("lbl-ephemeral").textContent = t("ephemeralLabel");
  el("lbl-ephemeral").title = t("ephemeralTip");
  el("lbl-model").textContent = t("lblModel");
  el("lbl-effort").textContent = t("lblEffort");
  el("lbl-sandbox").textContent = t("lblSandbox");
  el("lbl-sync").textContent = t("lblSync");
  el("lbl-cwd").firstElementChild.textContent = t("lblCwd");
  el("lbl-lang").textContent = t("lblLang");
  el("lbl-font-size").textContent = t("lblFontSize");
  el("font-size-val").title = t("fontResetTip");
  el("cwd-input").placeholder = t("cwdPlaceholder");
  el("cwd-apply-btn").textContent = t("applyBtn");
  el("cwd-reset-btn").textContent = t("followBtn");

  // Language buttons inside settings
  el("lang-en-btn").className = "seg-btn" + (activeLang === "en" ? " active-lang" : "");
  el("lang-zh-btn").className = "seg-btn" + (activeLang === "zh" ? " active-lang" : "");

  // Effort default option
  const effDefault = el("effort-select").querySelector('option[value=""]');
  if (effDefault) effDefault.textContent = t("effortDefault");

  // Sandbox options
  const sbSel = el("sandbox-select");
  sbSel.options[0].textContent = t("sandboxReadOnlyOpt");
  sbSel.options[1].textContent = t("sandboxWriteOpt");
  sbSel.options[2].textContent = t("sandboxFullOpt");

  // Sync mode options
  const syncSel = el("sync-mode-select");
  syncSel.options[0].textContent = t("syncManualOpt");
  syncSel.options[1].textContent = t("syncRecent1Opt");
  syncSel.options[2].textContent = t("syncFullOpt");

  // Board drawer buttons
  el("board-rev-label").textContent = loadedBoardRev > 0 ? t("boardTitleRev", loadedBoardRev) : t("boardTitle");
  el("board-edit-btn").textContent = boardEditMode ? t("previewBtn") : t("editBtn");
  el("board-save-btn").textContent = t("saveBtn");

  // Empty state & composer & scroll button
  renderEmptyState(lastState?.conversations || []);
  el("panel-input").placeholder = t("composerPlaceholder");
  el("send-btn").textContent = t("sendBtn");
  el("scroll-bottom-btn").textContent = t("scrollBottom");

  // Preview Lightbox buttons
  el("preview-open-ide").textContent = t("previewOpenIde");
  el("preview-open-ide").title = t("previewOpenIdeTip");
  el("preview-open-sys").textContent = t("previewOpenSys");
  el("preview-open-sys").title = t("previewOpenSysTip");
  el("preview-copy-path").textContent = t("previewCopyPath");

  // Official Codex Goal drawer labels
  el("goal-chip").title = t("goalChipTip");
  el("goal-drawer-title").textContent = t("goalDrawerTitle");
  el("goal-refresh-btn").textContent = t("goalRefreshBtn");
  el("goal-objective-input").placeholder = t("goalObjectivePh");
  el("lbl-goal-budget").textContent = t("goalBudgetLabel");
  el("goal-budget-input").placeholder = t("goalBudgetPh");
  el("goal-run-btn").textContent = t("goalRunBtn");
  el("goal-clear-btn").textContent = t("goalClearBtn");
  el("goal-banner-open").textContent = t("goalBannerEdit");

  renderModelOptions();
  renderQuotaDisplay();
  if (lastState) {
    el("conv-select").dataset.sig = "";
    renderTopbar(lastState);
  }
}

function showRouteToast(agent, isRunning = false, customText = null) {
  const toast = el("route-toast");
  if (!toast) return;
  clearTimeout(toastTimer);
  const text = customText || (agent === "codex"
    ? t("toastToCodex")
    : (isRunning ? t("toastToGeminiBg") : t("toastToGemini")));
  toast.textContent = text;
  toast.className = "route-toast show" + (agent === "codex" ? " codex" : agent === "gemini" ? " gemini" : "");
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
}

function renderRouteButtons(activeAgent, isRunning) {
  const gemBtn = el("route-gemini");
  const codBtn = el("route-codex");
  gemBtn.className = "seg-btn" + (activeAgent === "gemini" ? " active-gemini" : "");
  codBtn.className = "seg-btn" + (activeAgent === "codex" ? " active-codex" : "");
  codBtn.innerHTML = isRunning && activeAgent === "gemini" ? `<span class="mini-dot"></span>Codex` : "Codex";
}

function renderEmptyState(convs = []) {
  const emptyEl = el("empty-state");
  let html = `<h3>${escapeHtml(t("emptyTitle"))}</h3><p>${t("emptyP1")}</p><p>${t("emptyP2")}</p>`;
  if (standbyMode && convs && convs.length > 0) {
    const top = convs.slice(0, 3);
    html += `<div class="resume-box"><span class="resume-label">${escapeHtml(t("resumeRecent"))}</span><div class="resume-chips">`;
    for (const c of top) {
      const proj = c.cwd ? `[${baseName(c.cwd)}] ` : "";
      const label = `${proj}${c.title || c.conversation_id.slice(0, 8)} (${c.turn_count})`;
      html += `<button class="resume-chip" type="button" data-conv-id="${escapeHtml(c.conversation_id)}" title="${escapeHtml(label)}">${escapeHtml(label)}</button>`;
    }
    html += `</div></div>`;
  }
  emptyEl.innerHTML = html;
  emptyEl.querySelectorAll(".resume-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cid = btn.dataset.convId;
      if (!cid) return;
      standbyMode = false;
      selectedConvId = cid;
      clientConvId = null;
      clientTurnsEpoch = -1;
      clientTotalTurns = 0;
      clientTurnsCache = [];
      clientStreamSeq = -1;
      lastKnownConvId = null;
      pollState(true);
    });
  });
}

function enterStandbyMode(hookSeq, silent = false) {
  standbyMode = true;
  standbySinceHookSeq = hookSeq ?? (lastState?.hook_seq ?? 0);
  selectedConvId = null;
  clientConvId = null;
  clientTurnsEpoch = -1;
  clientTotalTurns = 0;
  clientTurnsCache = [];
  clientStreamSeq = -1;
  lastKnownConvId = null;
  lastKnownAgent = null;
  lastKnownRouteSeq = -1;
  el("turns-slot").innerHTML = "";
  el("cwd-input").value = lastState?.pending_defaults?.codex_cwd || "";
  resetLiveCard();
  renderEmptyState(lastState?.conversations || []);
  el("empty-state").style.display = "block";
  if (lastState) renderTopbar(lastState);
  if (!silent) showRouteToast("", false, t("toastFreshPage"));
}

function applyFontSize(px, persist = false) {
  const clamped = Math.max(12, Math.min(20, Math.round(Number(px) || 15)));
  uiFontSize = clamped;
  const root = document.documentElement;
  root.style.setProperty("--chat-font-size", `${clamped}px`);
  root.style.setProperty("--chat-code-size", `${Math.max(11, clamped - 2)}px`);
  root.style.setProperty("--chat-table-size", `${Math.max(11.5, clamped - 1.5)}px`);
  const valEl = el("font-size-val");
  if (valEl) valEl.textContent = `${clamped}px`;
  if (persist) {
    uiFontLocallySet = true;
    try {
      window.localStorage?.setItem("codex_dialogue_font_size", String(clamped));
    } catch (_e) {}
    callTool("codex_dialogue_config", {
      ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
      ui_font_size: clamped,
    }).catch(() => {});
  }
}

function setUiLanguage(lang) {
  uiLangPref = lang;
  activeLang = resolveLang(lang);
  try {
    window.localStorage?.setItem("codex_dialogue_lang", lang);
  } catch (_e) {}
  applyStaticTranslations();
  rerenderAllTurns();
  callTool("codex_dialogue_config", {
    ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
    ui_lang: lang,
  }).catch(() => {});
}

function flashStatus(msg) {
  const qBadge = el("quota-badge");
  qBadge.textContent = msg;
  setTimeout(() => renderQuotaDisplay(), 2500);
}

function closeDrawers(except) {
  if (except !== "settings") {
    el("settings-drawer").classList.remove("open");
    el("settings-toggle").classList.remove("active");
  }
  if (except !== "board") {
    el("board-drawer").classList.remove("open");
    el("board-toggle").classList.remove("active");
  }
  if (except !== "goal") {
    el("goal-drawer").classList.remove("open");
    el("goal-chip").classList.remove("active");
  }
}

function fmtGoalStatus(status) {
  const map = {
    pending: "goalStatusPending",
    active: "goalStatusActive",
    paused: "goalStatusPaused",
    blocked: "goalStatusBlocked",
    usageLimited: "goalStatusUsageLimited",
    budgetLimited: "goalStatusBudgetLimited",
    complete: "goalStatusComplete",
  };
  return t(map[status] || "goalStatusOff");
}

function fmtDurShort(secs) {
  const s = Math.max(0, Math.round(Number(secs) || 0));
  if (s >= 3600) return `${(s / 3600).toFixed(1)}h`;
  if (s >= 60) return `${Math.round(s / 60)}m`;
  return `${s}s`;
}

function fmtGoalMetrics(goal) {
  if (!goal) return "";
  const parts = [];
  const activeSecs = Number(goal.timeUsedSeconds || 0);
  const createdAt = Number(goal.createdAt || 0);
  const updatedAt = Number(goal.updatedAt || 0);
  let wallSecs = 0;
  if (createdAt > 0) {
    const endTs = goal.status === "active" ? Math.floor(Date.now() / 1000) : (updatedAt || Math.floor(Date.now() / 1000));
    wallSecs = Math.max(activeSecs, endTs - createdAt);
  }
  if (wallSecs > 0 && activeSecs > 0 && (wallSecs - activeSecs) >= 60) {
    parts.push(`${fmtDurShort(wallSecs)} (${t("goalActiveTime", fmtDurShort(activeSecs))})`);
  } else if (wallSecs > 0) {
    parts.push(fmtDurShort(wallSecs));
  } else if (activeSecs > 0) {
    parts.push(fmtDurShort(activeSecs));
  }
  const used = Number(goal.tokensUsed || 0);
  const budget = Number(goal.tokenBudget || 0);
  const fmtTok = (n) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`);
  if (used > 0 || budget > 0) {
    parts.push(budget > 0 ? `${fmtTok(used)}/${fmtTok(budget)} tok` : `${fmtTok(used)} tok`);
  }
  return parts.join(" · ");
}

function syncGoalInputsFromState(goal) {
  el("goal-objective-input").value = goal?.objective || "";
  el("goal-budget-input").value = goal?.tokenBudget ? String(goal.tokenBudget) : "";
}

async function refreshGoalState() {
  if (standbyMode) return;
  try {
    const res = await callTool("codex_dialogue_goal", {
      ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
      action: "get",
    });
    if (lastState?.session) {
      lastState.session.goal = res?.goal || null;
      renderGoalUI(lastState.session, lastState.session.status === "running");
      if (el("goal-drawer").classList.contains("open") && document.activeElement !== el("goal-objective-input")) {
        syncGoalInputsFromState(lastState.session.goal);
      }
    }
  } catch (_e) {}
}

function toggleGoalDrawer(forceOpen) {
  const drawer = el("goal-drawer");
  const open = forceOpen !== undefined ? forceOpen : !drawer.classList.contains("open");
  closeDrawers(open ? "goal" : null);
  drawer.classList.toggle("open", open);
  el("goal-chip").classList.toggle("active", open);
  if (open) {
    const goal = standbyMode ? null : (lastState?.session?.goal || null);
    syncGoalInputsFromState(goal);
    refreshGoalState();
  }
}

function renderGoalUI(sess, isRunning) {
  const goal = standbyMode ? null : (sess?.goal || null);
  const chip = el("goal-chip");
  const banner = el("goal-banner");
  const badge = el("goal-status-badge");
  const stats = el("goal-stats-text");
  const saveBtn = el("goal-save-btn");
  const runBtn = el("goal-run-btn");
  const pauseBtn = el("goal-pause-btn");
  const clearBtn = el("goal-clear-btn");

  const status = goal?.status || "";
  const isActive = status === "active";
  const isPaused = status === "paused";

  if (!goal) {
    chip.className = "sub-chip";
    chip.textContent = t("goalChipOff");
    banner.style.display = "none";
    badge.textContent = t("goalStatusOff");
    stats.textContent = "";
    saveBtn.textContent = t("goalSaveBtn");
    pauseBtn.style.display = "none";
    clearBtn.style.display = "none";
  } else {
    const statusLabel = fmtGoalStatus(status);
    chip.className = "sub-chip" + (isActive ? " goal-active" : (isPaused || status === "pending") ? " goal-paused" : "");
    chip.textContent = `Goal · ${statusLabel}`;

    const metrics = fmtGoalMetrics(goal);
    badge.textContent = statusLabel;
    stats.textContent = metrics;
    saveBtn.textContent = t("goalUpdateBtn");
    pauseBtn.style.display = (isActive || isPaused) ? "inline-flex" : "none";
    pauseBtn.textContent = isPaused ? t("goalResumeBtn") : t("goalPauseBtn");
    clearBtn.style.display = "inline-flex";

    banner.style.display = "flex";
    banner.className = "goal-banner" + (isPaused ? " paused" : status === "pending" ? " pending" : status === "blocked" ? " blocked" : (status === "usageLimited" || status === "budgetLimited") ? " limited" : "");
    el("goal-banner-dot").className = "dot" + (isActive ? " running" : (status === "blocked" || status === "usageLimited" || status === "budgetLimited") ? " error" : "");
    el("goal-banner-status").textContent = `Goal · ${statusLabel}`;
    el("goal-banner-text").textContent = goal.objective || "";
    el("goal-banner-text").title = goal.objective || "";
    el("goal-banner-metrics").textContent = metrics;
    const bToggle = el("goal-banner-toggle");
    bToggle.style.display = (isActive || isPaused) ? "inline-flex" : "none";
    bToggle.textContent = isPaused ? t("goalResumeBtn") : t("goalPauseBtn");
  }

  saveBtn.disabled = standbyMode;
  runBtn.disabled = standbyMode || isRunning;
  el("goal-refresh-btn").disabled = standbyMode;
}

function toggleSettingsDrawer(forceOpen) {
  const drawer = el("settings-drawer");
  const open = forceOpen !== undefined ? forceOpen : !drawer.classList.contains("open");
  closeDrawers(open ? "settings" : null);
  drawer.classList.toggle("open", open);
  el("settings-toggle").classList.toggle("active", open);
  if (open) {
    loadMeta(true);
    if (standbyMode) {
      el("cwd-input").value = lastState?.pending_defaults?.codex_cwd || "";
    } else if (lastState?.session) {
      el("cwd-input").value = lastState.session.codex_cwd || lastState.session.effective_cwd || "";
    } else {
      el("cwd-input").value = "";
    }
  }
}

function toggleBoardDrawer(forceOpen) {
  const drawer = el("board-drawer");
  const open = forceOpen !== undefined ? forceOpen : !drawer.classList.contains("open");
  closeDrawers(open ? "board" : null);
  drawer.classList.toggle("open", open);
  el("board-toggle").classList.toggle("active", open);
  if (open) {
    boardEditMode = false;
    el("board-preview").style.display = "block";
    el("board-editor").style.display = "none";
    el("board-save-btn").style.display = "none";
    el("board-edit-btn").textContent = t("editBtn");
    refreshBoardDrawer();
  }
}

function renderTopbar(state) {
  const sess = standbyMode ? null : state?.session;
  const pending = state?.pending_defaults || {};
  const isRunning = Boolean(sess && sess.status === "running");
  const dot = el("status-dot");
  dot.className = "dot" + (isRunning ? " running" : sess?.status === "error" ? " error" : "");

  // Sync persisted server ui_lang once if user hasn't manually overridden locally
  if (state?.ui_lang && state.ui_lang !== uiLangPref && (state.ui_lang === "en" || state.ui_lang === "zh")) {
    uiLangPref = state.ui_lang;
    const nextLang = resolveLang(uiLangPref);
    if (nextLang !== activeLang) {
      activeLang = nextLang;
      applyStaticTranslations();
      rerenderAllTurns();
    }
  }
  if (!uiFontLocallySet && typeof state?.ui_font_size === "number" && state.ui_font_size >= 12 && state.ui_font_size <= 20 && state.ui_font_size !== uiFontSize) {
    applyFontSize(state.ui_font_size, false);
  }

  // Segmented Route Control + automatic switch toast when main box changes active_agent
  const activeAgent = standbyMode ? (pending.active_agent || "gemini") : (sess?.active_agent || "gemini");
  renderRouteButtons(activeAgent, isRunning);
  if (!standbyMode && sess) {
    const curSeq = sess.route_change_seq ?? 0;
    if (
      lastKnownConvId === sess.conversation_id &&
      (sess.active_agent !== lastKnownAgent || curSeq > lastKnownRouteSeq)
    ) {
      showRouteToast(sess.active_agent, isRunning);
    }
    lastKnownConvId = sess.conversation_id;
    lastKnownAgent = sess.active_agent;
    lastKnownRouteSeq = curSeq;
  }

  // Cancel button
  el("cancel-btn").style.display = isRunning ? "inline-flex" : "none";
  el("send-btn").disabled = isRunning || sendInFlight || editInFlight;

  // Board rev badge
  const rev = sess?.board_rev ?? 0;
  const revTag = el("board-rev-tag");
  if (rev > 0) {
    revTag.style.display = "inline-block";
    revTag.textContent = `r${rev}`;
  } else {
    revTag.style.display = "none";
  }
  if (!standbyMode && el("board-drawer").classList.contains("open") && !boardEditMode && (rev !== loadedBoardRev || sess?.conversation_id !== loadedBoardConvId)) {
    refreshBoardDrawer();
  }

  // Sub-bar: Sandbox & Network chips
  const sb = standbyMode ? (pending.sandbox || "read-only") : (sess?.sandbox || "read-only");
  const netOn = standbyMode ? Boolean(pending.network_access) : Boolean(sess?.network_access);
  const sbChip = el("sandbox-chip");
  if (sb === "danger-full-access") {
    sbChip.className = "sub-chip danger-mode";
    sbChip.textContent = t("fullAccessShort");
    sbChip.title = t("fullAccessTip");
  } else if (sb === "workspace-write") {
    sbChip.className = "sub-chip write-mode";
    sbChip.textContent = t("writeShort");
    sbChip.title = t("writeTip");
  } else {
    sbChip.className = "sub-chip";
    sbChip.textContent = t("readOnlyShort");
    sbChip.title = t("readOnlyTip");
  }
  el("sandbox-select").value = sb;

  const netChip = el("net-chip");
  if (netOn && sb !== "danger-full-access") {
    netChip.style.display = "inline-flex";
    netChip.textContent = t("netShort");
    netChip.title = t("netChipTip");
  } else {
    netChip.style.display = "none";
  }
  const netToggle = el("network-toggle");
  netToggle.checked = sb === "danger-full-access" ? true : netOn;
  netToggle.disabled = sb === "danger-full-access";

  // Sub-bar: Model + Effort chip
  const curModel = standbyMode ? (pending.model || "") : (sess?.model || "");
  const curEffort = standbyMode ? (pending.reasoning_effort || "") : (sess?.reasoning_effort || "");
  const modelSel = el("model-select");
  if (curModel && modelSel.options.length > 1) {
    modelSel.value = curModel;
  } else if (!curModel) {
    modelSel.value = "";
  }
  el("effort-select").value = curEffort;
  const modelLabel = (modelSel.selectedOptions?.[0]?.value ? modelSel.selectedOptions[0].textContent : (curModel || t("modelDefault")));
  const modelChip = el("model-chip");
  modelChip.textContent = curEffort ? `${modelLabel} · ${curEffort}` : modelLabel;
  modelChip.title = t("modelChipTip");

  // Sub-bar: Sync mode chip
  const syncMode = standbyMode ? (pending.sync_mode || "manual") : (sess?.sync_mode || "manual");
  el("sync-mode-select").value = syncMode;
  const syncChip = el("sync-chip");
  syncChip.textContent = syncMode === "full" ? t("syncFullShort") : syncMode === "recent1" ? t("syncRecent1Short") : t("syncManualShort");
  syncChip.title = t("syncChipTip");

  // Queued sync badge
  const syncBadge = el("sync-badge");
  const queuedCount = sess?.queued_sync_count || 0;
  if (queuedCount > 0) {
    syncBadge.style.display = "inline-block";
    syncBadge.textContent = t("queuedBadge", queuedCount);
    syncBadge.title = t("queuedTip", queuedCount);
  } else {
    syncBadge.style.display = "none";
  }

  // Custom CWD chip & hint inside Settings
  const customCwd = standbyMode ? (pending.codex_cwd || "") : (sess?.codex_cwd || "");
  const effCwd = sess?.effective_cwd || sess?.cwd || "";
  const cwdChip = el("cwd-chip");
  if (customCwd) {
    cwdChip.style.display = "inline-flex";
    cwdChip.textContent = `${t("cwdChipPrefix")}: ${baseName(customCwd)}`;
    cwdChip.title = customCwd;
    el("cwd-status-hint").textContent = t("cwdCustomLabel", baseName(customCwd));
  } else {
    cwdChip.style.display = "none";
    el("cwd-status-hint").textContent = t("cwdFollowLabel", baseName(effCwd));
  }

  // Ephemeral checkbox sync
  if (typeof state?.codex_ephemeral === "boolean") {
    el("ephemeral-toggle").checked = state.codex_ephemeral;
  }

  // Conversation dropdown inside Settings (default "" = auto-follow active conversation)
  const convSel = el("conv-select");
  const convs = state?.conversations || [];
  const activeTitle = standbyMode ? "" : (sess?.title || (state?.active_conversation_id ? state.active_conversation_id.slice(0, 8) : ""));
  const sig = activeLang + "|" + (standbyMode ? "standby" : "live") + "|" + (selectedConvId || "") + "|" + activeTitle + "|" + convs.map((c) => `${c.conversation_id}:${c.title}:${c.cwd || ""}:${c.status}:${c.turn_count}`).join("|") + "|" + (state?.active_conversation_id || "");
  if (convSel.dataset.sig !== sig) {
    convSel.dataset.sig = sig;
    convSel.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "";
    autoOpt.textContent = convs.length ? t("autoFollowConv", activeTitle) : t("waitingConv");
    convSel.appendChild(autoOpt);
    for (const c of convs) {
      const opt = document.createElement("option");
      opt.value = c.conversation_id;
      const mark = c.status === "running" ? "● " : "";
      const proj = c.cwd ? `[${baseName(c.cwd)}] ` : "";
      opt.textContent = `${mark}${proj}${c.title || c.conversation_id.slice(0, 8)} (${c.turn_count})`;
      convSel.appendChild(opt);
    }
    convSel.value = selectedConvId || "";
  }

  // Populate attachable Codex threads picker (excluding current bound conversation)
  const curTargetCid = standbyMode ? null : (selectedConvId || state?.active_conversation_id || null);
  const attachSel = el("attach-select");
  const attachable = convs.filter((c) => c.has_thread && c.conversation_id !== curTargetCid);
  const aSig = activeLang + "|" + (curTargetCid || "") + "|" + attachable.map((c) => `${c.conversation_id}:${c.title}:${c.cwd || ""}`).join("|");
  if (attachSel.dataset.sig !== aSig) {
    attachSel.dataset.sig = aSig;
    attachSel.innerHTML = "";
    if (!attachable.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = t("attachNoneOpt");
      attachSel.appendChild(opt);
      el("attach-apply-btn").disabled = true;
    } else {
      for (const c of attachable) {
        const opt = document.createElement("option");
        opt.value = c.conversation_id;
        const proj = c.cwd ? `[${baseName(c.cwd)}] ` : "";
        opt.textContent = `${proj}${c.title || c.conversation_id.slice(0, 8)} (${c.turn_count})`;
        attachSel.appendChild(opt);
      }
      el("attach-apply-btn").disabled = false;
    }
  }
  el("handoff-btn").disabled = standbyMode || isRunning;
  el("clear-view-btn").disabled = standbyMode || isRunning;
  el("attach-toggle-btn").disabled = standbyMode || isRunning;
  el("delete-session-btn").disabled = isRunning || (!curTargetCid);
  renderGoalUI(sess, isRunning);
}

function buildTurnElement(turn, index) {
  if (turn.role === "gemini_sync") {
    const det = document.createElement("details");
    det.className = "sync-chip";
    const items = turn.items || [];
    const sum = document.createElement("summary");
    sum.textContent = t("syncContextSummary", items.length, items.map((x) => x.msg_id || x.role).join(", "));
    det.appendChild(sum);
    const body = document.createElement("div");
    body.className = "sync-chip-body";
    for (const it of items) {
      const row = document.createElement("div");
      const label = it.role === "board" ? t("syncBoardLabel") : (it.msg_id ? `Gemini ${it.msg_id}` : (it.role === "user" ? t("syncUserLabel") : "Gemini"));
      row.innerHTML = `<strong>${escapeHtml(label)}: </strong>${escapeHtml((it.text || "").slice(0, 600))}`;
      body.appendChild(row);
    }
    det.appendChild(body);
    return det;
  }

  if (turn.role === "system_note") {
    const div = document.createElement("div");
    if (turn.note_type === "route_switch") {
      const toCodex = turn.to_agent === "codex";
      div.className = "system-note " + (toCodex ? "route-codex" : "route-gemini");
      div.textContent = toCodex ? t("routePillCodex") : t("routePillGemini");
    } else if (turn.note_type === "codex_handoff") {
      div.className = "system-note route-codex";
      div.textContent = t("handoffPill", turn.board_rev || 0);
    } else if (turn.note_type === "attached_thread") {
      div.className = "system-note route-gemini";
      div.textContent = t("attachedPill", turn.source_title || "");
    } else {
      div.className = "system-note";
      div.textContent = turn.text || "";
    }
    return div;
  }

  if (turn.role === "error") {
    const div = document.createElement("div");
    div.className = "error-box";
    div.textContent = `${t("codexErrorPrefix")}${turn.text || ""}`;
    return div;
  }

  if (turn.role === "user") {
    const div = document.createElement("div");
    div.className = "turn-user";
    const srcLabel = turn.source === "panel" ? t("srcPanel") : t("srcHook");
    const sbLabel = turn.sandbox === "danger-full-access"
      ? t("fullAccessShort")
      : (turn.sandbox === "workspace-write" ? t("writeShort") : t("readOnlyShort"));
    const cwdLabel = turn.cwd ? `<span class="badge" title="${escapeHtml(turn.cwd)}">${escapeHtml(baseName(turn.cwd))}</span>` : "";
    div.innerHTML =
      `<div class="turn-user-meta"><span>${escapeHtml(t("youLabel"))}</span><span class="badge">${escapeHtml(srcLabel)}</span><span class="badge">${escapeHtml(sbLabel)}</span>${cwdLabel}<span>${fmtTime(turn.timestamp)}</span>` +
      `<button class="turn-edit-btn" type="button" title="${escapeHtml(t("editBubbleTip"))}">${escapeHtml(t("editBubbleBtn"))}</button></div>` +
      `<div class="turn-user-body">${escapeHtml(turn.text || "")}</div>`;
    const editBtn = div.querySelector(".turn-edit-btn");
    if (editBtn) {
      editBtn.addEventListener("click", () => openUserBubbleEditor(div, turn.text || ""));
    }
    return div;
  }

  // Codex reply
  const card = document.createElement("div");
  card.className = "turn-codex";

  const hdr = document.createElement("div");
  hdr.className = "turn-header";
  hdr.innerHTML =
    `<strong>Codex</strong>` +
    (turn.msg_id ? `<span class="badge msg-id">${escapeHtml(turn.msg_id)}</span>` : "") +
    (turn.model ? `<span class="badge">${escapeHtml(turn.model)}</span>` : "") +
    (turn.reasoning_effort ? `<span class="badge">${escapeHtml(turn.reasoning_effort)}</span>` : "") +
    (turn.board_updated_rev ? `<span class="badge board-hit">${escapeHtml(t("boardUpdatedBadge", turn.board_updated_rev))}</span>` : "") +
    `<span class="spacer"></span><span>${fmtTime(turn.timestamp)}</span>`;
  card.appendChild(hdr);

  if (turn.reasoning) {
    const rbox = document.createElement("details");
    rbox.className = "reasoning-box";
    rbox.innerHTML = `<summary>${escapeHtml(t("reasoningSummary"))}</summary><div class="reasoning-text">${escapeHtml(turn.reasoning)}</div>`;
    card.appendChild(rbox);
  }

  const body = document.createElement("div");
  body.className = "md-body";
  body.innerHTML = renderMarkdownWithLatex(turn.text || "");
  card.appendChild(body);

  const footer = document.createElement("div");
  footer.className = "turn-footer";
  const stats = [];
  if (turn.duration_ms) stats.push(fmtDuration(turn.duration_ms));
  if (turn.token_usage && turn.token_usage.total_tokens) {
    const tu = turn.token_usage;
    const cached = tu.cached_input_tokens || 0;
    const uncached = Math.max(0, (tu.input_tokens || 0) - cached);
    const outTok = tu.output_tokens || 0;
    stats.push(t("tokSummary", tu.total_tokens, cached, uncached, outTok));
  }
  const statSpan = document.createElement("span");
  statSpan.textContent = stats.join(" · ");
  footer.appendChild(statSpan);

  const spacer = document.createElement("span");
  spacer.className = "spacer";
  footer.appendChild(spacer);

  const copyBtn = document.createElement("button");
  copyBtn.className = "mini-btn";
  copyBtn.type = "button";
  copyBtn.textContent = t("copyBtn");
  copyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(turn.text || "");
      copyBtn.textContent = t("copiedBtn");
      setTimeout(() => { copyBtn.textContent = t("copyBtn"); }, 1400);
    } catch (_e) {
      copyBtn.textContent = t("copyFail");
    }
  };
  footer.appendChild(copyBtn);

  if (turn.msg_id) {
    const queueBtn = document.createElement("button");
    queueBtn.className = "mini-btn";
    queueBtn.type = "button";
    queueBtn.textContent = t("queueBtn");
    queueBtn.title = t("queueTip");
    queueBtn.onclick = async () => {
      try {
        await callTool("codex_dialogue_mark_synced", {
          ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
          msg_id: turn.msg_id,
          action: "queue_sync",
        });
        queueBtn.textContent = t("queuedBtn");
        pollState();
        setTimeout(() => { queueBtn.textContent = t("queueBtn"); }, 1800);
      } catch (_e) {
        queueBtn.textContent = t("queueFail");
      }
    };
    footer.appendChild(queueBtn);
  }

  const caps = app.getHostCapabilities?.() || {};
  if (caps.updateModelContext) {
    const quoteBtn = document.createElement("button");
    quoteBtn.className = "mini-btn";
    quoteBtn.type = "button";
    quoteBtn.textContent = t("quoteBtn");
    quoteBtn.onclick = async () => {
      try {
        const tag = turn.msg_id ? `Codex ${turn.msg_id}` : t("quoteTurnTag", index + 1);
        await app.updateModelContext({
          content: [{
            type: "text",
            text: `${t("quotePrefix", tag)}\n${turn.text || ""}`,
          }],
        });
        if (turn.msg_id) {
          callTool("codex_dialogue_mark_synced", {
            ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
            msg_id: turn.msg_id,
            action: "mark_synced",
          }).catch(() => {});
        }
        // Automatically switch main-box route back to Gemini (without cancelling Codex)
        // so the user's next message with this quote goes straight to Gemini.
        renderRouteButtons("gemini", lastState?.session?.status === "running");
        showRouteToast("gemini", lastState?.session?.status === "running");
        callTool("codex_dialogue_config", {
          ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
          active_agent: "gemini",
        }).then((res) => {
          if (lastState?.session && res?.active_agent) {
            lastState.session.active_agent = res.active_agent;
            lastKnownAgent = res.active_agent;
          }
          pollState(true);
        }).catch(() => {});
        quoteBtn.textContent = t("quotedBtn");
        setTimeout(() => { quoteBtn.textContent = t("quoteBtn"); }, 1800);
      } catch (_e) {
        quoteBtn.textContent = t("quoteFail");
      }
    };
    footer.appendChild(quoteBtn);
  }

  card.appendChild(footer);
  return card;
}

function refreshLatestUserEditButton(isRunning) {
  const turnsEl = el("turns-slot");
  if (!turnsEl) return;
  const userCards = turnsEl.querySelectorAll(".turn-user");
  userCards.forEach((card) => card.classList.remove("can-edit"));
  if (!isRunning && !standbyMode && !editInFlight && !sendInFlight && userCards.length > 0) {
    userCards[userCards.length - 1].classList.add("can-edit");
  }
}

function openUserBubbleEditor(cardEl, originalText) {
  if (!cardEl || editInFlight || sendInFlight || (!standbyMode && lastState?.session?.status === "running")) return;
  if (cardEl.classList.contains("editing")) return;

  const bodyEl = cardEl.querySelector(".turn-user-body");
  if (!bodyEl) return;

  cardEl.classList.add("editing");
  bodyEl.style.display = "none";

  const box = document.createElement("div");
  box.className = "edit-bubble-box";

  const ta = document.createElement("textarea");
  ta.className = "edit-bubble-input";
  ta.value = originalText || "";

  const actions = document.createElement("div");
  actions.className = "edit-bubble-actions";

  const hint = document.createElement("span");
  hint.className = "edit-bubble-hint";
  hint.textContent = t("editShortcutHint");

  const cancelBtn = document.createElement("button");
  cancelBtn.className = "mini-btn";
  cancelBtn.type = "button";
  cancelBtn.textContent = t("editCancelBtn");

  const resendBtn = document.createElement("button");
  resendBtn.className = "mini-btn primary";
  resendBtn.type = "button";
  resendBtn.textContent = t("editResendBtn");

  actions.appendChild(hint);
  actions.appendChild(cancelBtn);
  actions.appendChild(resendBtn);
  box.appendChild(ta);
  box.appendChild(actions);
  cardEl.appendChild(box);

  const autoSize = () => {
    ta.style.height = "68px";
    ta.style.height = `${Math.min(240, Math.max(68, ta.scrollHeight + 2))}px`;
  };
  autoSize();
  ta.addEventListener("input", autoSize);

  const closeEditor = () => {
    box.remove();
    bodyEl.style.display = "";
    cardEl.classList.remove("editing");
    refreshLatestUserEditButton(Boolean(!standbyMode && lastState?.session?.status === "running"));
  };

  const submitEdit = async () => {
    const newText = ta.value.trim();
    if (!newText || editInFlight) {
      ta.focus();
      return;
    }
    editInFlight = true;
    ta.disabled = true;
    cancelBtn.disabled = true;
    resendBtn.disabled = true;
    resendBtn.textContent = t("editResendingBtn");
    el("send-btn").disabled = true;
    try {
      await callTool("codex_dialogue_edit_last", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        text: newText,
      });
      isPinnedToBottom = true;
      closeEditor();
      showRouteToast("codex", false, t("toastEditResend"));
      pollState(true);
    } catch (err) {
      ta.disabled = false;
      cancelBtn.disabled = false;
      resendBtn.disabled = false;
      resendBtn.textContent = t("editResendBtn");
      flashStatus(err.message || "Error");
      ta.focus();
    } finally {
      editInFlight = false;
      el("send-btn").disabled = !standbyMode && lastState?.session?.status === "running";
      refreshLatestUserEditButton(Boolean(!standbyMode && lastState?.session?.status === "running"));
    }
  };

  cancelBtn.addEventListener("click", closeEditor);
  resendBtn.addEventListener("click", submitEdit);
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeEditor();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.isComposing) {
      e.preventDefault();
      submitEdit();
    }
  });

  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
  cardEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function rerenderAllTurns() {
  const turnsEl = el("turns-slot");
  if (!clientTurnsCache.length) return;
  turnsEl.innerHTML = "";
  clientTurnsCache.forEach((item) => {
    turnsEl.appendChild(buildTurnElement(item.turn, item.idx));
  });
  refreshLatestUserEditButton(Boolean(!standbyMode && lastState?.session?.status === "running"));
}

function resetLiveCard() {
  el("streaming-slot").innerHTML = "";
  liveCardMounted = false;
  renderedStableBlockCount = 0;
  lastRenderedTail = "";
  lastRenderedStep = "";
  lastRenderedReasoningLen = 0;
}

function ensureLiveCard() {
  if (liveCardMounted) return;
  const liveEl = el("streaming-slot");
  liveEl.innerHTML =
    `<div class="turn-codex streaming">` +
    `<div class="turn-header"><span class="dot running"></span><strong>${escapeHtml(t("codexStreaming"))}</strong>` +
    `<span id="live-step-badge" class="badge">running</span></div>` +
    `<details id="live-reasoning-box" class="reasoning-box" style="display:none"><summary>${escapeHtml(t("thinking"))}</summary><div id="live-reasoning-text" class="reasoning-text"></div></details>` +
    `<div id="live-md-body" class="md-body"><div id="live-stable-blocks"></div><div id="live-tail-block"></div></div>` +
    `</div>`;
  liveCardMounted = true;
}

function updateLiveStreamingView(stepLabel) {
  ensureLiveCard();

  const step = stepLabel || "running";
  if (step !== lastRenderedStep) {
    lastRenderedStep = step;
    const badge = el("live-step-badge");
    if (badge) badge.textContent = step;
  }

  if (clientStreamReasoning.length !== lastRenderedReasoningLen) {
    lastRenderedReasoningLen = clientStreamReasoning.length;
    const rBox = el("live-reasoning-box");
    const rText = el("live-reasoning-text");
    if (rBox && rText) {
      rBox.style.display = clientStreamReasoning ? "block" : "none";
      rText.textContent = clientStreamReasoning;
    }
  }

  const stableContainer = el("live-stable-blocks");
  const tailContainer = el("live-tail-block");
  if (!stableContainer || !tailContainer) return;

  if (!clientStreamText) {
    tailContainer.innerHTML = `<span style="color:var(--fg-2)">${escapeHtml(step || t("thinkingWaiting"))}</span>`;
    return;
  }

  const boardTagPos = clientStreamText.search(/<board_update>/i);
  const visibleStreamText = boardTagPos >= 0
    ? clientStreamText.slice(0, boardTagPos).trimEnd() + "\n\n" + t("boardUpdating")
    : clientStreamText;

  const blocks = splitTopLevelBlocks(visibleStreamText);
  const stableCount = Math.max(0, blocks.length - 1);

  while (renderedStableBlockCount < stableCount) {
    const div = document.createElement("div");
    div.innerHTML = renderMarkdownWithLatex(blocks[renderedStableBlockCount]);
    stableContainer.appendChild(div);
    renderedStableBlockCount++;
  }

  const tailText = blocks[blocks.length - 1] || "";
  if (tailText !== lastRenderedTail) {
    lastRenderedTail = tailText;
    tailContainer.innerHTML = renderMarkdownWithLatex(tailText);
  }
}

function scrollToBottom(smooth = false) {
  const streamEl = el("stream");
  if (smooth) {
    streamEl.scrollTo({ top: streamEl.scrollHeight, behavior: "smooth" });
  } else {
    streamEl.scrollTop = streamEl.scrollHeight;
  }
  isPinnedToBottom = true;
  el("scroll-bottom-btn").classList.remove("visible");
}

function applyState(state) {
  const turnsEl = el("turns-slot");
  const emptyEl = el("empty-state");
  const sess = standbyMode ? null : state?.session;

  if (!sess) {
    renderEmptyState(state?.conversations || []);
    emptyEl.style.display = "block";
    turnsEl.innerHTML = "";
    clientTurnsCache = [];
    resetLiveCard();
    return;
  }

  const convChanged = sess.conversation_id !== clientConvId;
  const epochChanged = sess.turns_epoch !== clientTurnsEpoch;
  if (convChanged || epochChanged || !sess.incremental) {
    clientConvId = sess.conversation_id;
    clientTurnsEpoch = sess.turns_epoch ?? 1;
    turnsEl.innerHTML = "";
    clientTurnsCache = [];
    const base = sess.turns_base_idx || 0;
    const turns = sess.turns || [];
    turns.forEach((turn, i) => {
      clientTurnsCache.push({ turn, idx: base + i });
      turnsEl.appendChild(buildTurnElement(turn, base + i));
    });
    clientTotalTurns = sess.total_turns ?? (base + turns.length);
    if (isPinnedToBottom) scrollToBottom();
  } else {
    const newTurns = sess.turns || [];
    if (newTurns.length > 0) {
      const base = sess.turns_base_idx ?? clientTotalTurns;
      newTurns.forEach((turn, i) => {
        clientTurnsCache.push({ turn, idx: base + i });
        turnsEl.appendChild(buildTurnElement(turn, base + i));
      });
      clientTotalTurns = sess.total_turns ?? (base + newTurns.length);
      if (isPinnedToBottom) scrollToBottom();
    }
  }

  const isRunning = sess.status === "running";
  refreshLatestUserEditButton(isRunning);
  const hasContent = clientTotalTurns > 0 || isRunning;
  emptyEl.style.display = hasContent ? "none" : "block";

  if (!isRunning) {
    if (liveCardMounted || clientStreamText || clientStreamReasoning) {
      clientStreamText = "";
      clientStreamReasoning = "";
      resetLiveCard();
    }
    clientStreamSeq = sess.stream_seq ?? clientStreamSeq;
    return;
  }

  if (sess.stream_reset || sess.stream_seq !== clientStreamSeq || convChanged) {
    clientStreamSeq = sess.stream_seq ?? 0;
    clientStreamText = sess.streaming_text_delta ?? sess.streaming_text ?? "";
    clientStreamReasoning = sess.streaming_reasoning_delta ?? sess.streaming_reasoning ?? "";
    resetLiveCard();
  } else {
    if (sess.streaming_text_delta) clientStreamText += sess.streaming_text_delta;
    if (sess.streaming_reasoning_delta) clientStreamReasoning += sess.streaming_reasoning_delta;
  }

  updateLiveStreamingView(sess.streaming_step);
  if (isPinnedToBottom) scrollToBottom();
}

async function callTool(name, args = {}) {
  const res = await app.callServerTool({ name, arguments: args });
  const sc = res?.structuredContent || {};
  if (res?.isError || sc.error) {
    throw new Error(sc.error || res?.content?.[0]?.text || t("toolErr", name));
  }
  return sc;
}

async function pollState(immediate = false) {
  if (document.hidden) return;
  if (pollInFlight) {
    if (immediate) pollQueued = true;
    return;
  }
  pollInFlight = true;
  pollQueued = false;
  try {
    const reqArgs = {};
    if (selectedConvId) reqArgs.conversation_id = selectedConvId;
    if (!standbyMode && clientConvId && (!selectedConvId || selectedConvId === clientConvId) && clientTurnsEpoch >= 0) {
      reqArgs.since_turn_idx = clientTotalTurns;
      reqArgs.turns_epoch = clientTurnsEpoch;
      if (clientStreamSeq >= 0) {
        reqArgs.stream_seq = clientStreamSeq;
        reqArgs.stream_offset = clientStreamText.length;
        reqArgs.reasoning_offset = clientStreamReasoning.length;
      }
    }
    const state = await callTool("codex_dialogue_state", reqArgs);
    if (state) {
      // On first load without explicit conversation binding:
      // - If the active session already has old history, open on a fresh Standby page.
      // - If the active session is brand-new empty (e.g. from SessionStart), pin this panel to it.
      if (!initialOpenHandled) {
        initialOpenHandled = true;
        if (!selectedConvId && state.session) {
          if ((state.session.total_turns || 0) > 0) {
            lastState = state;
            enterStandbyMode(state.hook_seq ?? 0, true);
            return;
          }
          if (state.active_conversation_id) {
            selectedConvId = state.active_conversation_id;
          }
        }
      }
      // If panel was hidden while in Standby, ignore hook events from other background tabs
      if (standbyMode && syncStandbySeqOnVisible) {
        syncStandbySeqOnVisible = false;
        standbySinceHookSeq = state.hook_seq ?? standbySinceHookSeq;
      }
      // Auto-exit Standby and PIN this panel to the active conversation when a message arrives while visible
      if (standbyMode && (state.hook_seq ?? 0) > standbySinceHookSeq) {
        standbyMode = false;
        selectedConvId = state.active_conversation_id || null;
        clientConvId = null;
        clientTurnsEpoch = -1;
        clientTotalTurns = 0;
        clientTurnsCache = [];
        clientStreamSeq = -1;
        lastKnownConvId = null;
      }
      lastState = state;
      renderTopbar(state);
      applyState(state);
    }
  } catch (_e) {
    // Retry on next tick
  } finally {
    pollInFlight = false;
    clearTimeout(pollTimer);
    if (pollQueued) {
      pollQueued = false;
      pollTimer = setTimeout(() => pollState(false), 10);
    } else {
      const interval = (!standbyMode && lastState?.session?.status === "running") ? 120 : 250;
      pollTimer = setTimeout(() => pollState(false), interval);
    }
  }
}

async function refreshBoardDrawer() {
  try {
    const data = await callTool("codex_dialogue_board", selectedConvId ? { conversation_id: selectedConvId } : {});
    loadedBoardRev = data.board_rev ?? 0;
    loadedBoardConvId = data.conversation_id || selectedConvId;
    el("board-rev-label").textContent = t("boardTitleRev", loadedBoardRev);
    el("board-rev-label").title = data.board_path || "";
    el("board-preview").innerHTML = renderMarkdownWithLatex(data.board_text || "");
    if (!boardEditMode) {
      el("board-editor").value = data.board_text || "";
    }
  } catch (err) {
    el("board-preview").textContent = t("boardLoadErr", err.message || err);
  }
}

async function loadMeta(force = false) {
  if (metaLoaded && !force) return;
  metaLoaded = true;
  try {
    const meta = await callTool("codex_dialogue_meta", {});
    cachedModels = meta?.models?.models || [];
    cachedQuota = meta?.quota || {};
    renderModelOptions();
    renderQuotaDisplay();
    if (lastState) renderTopbar(lastState);
  } catch (_e) {
    if (!cachedModels.length) {
      cachedQuota = {};
      renderQuotaDisplay();
    }
  }
}

function fmtBytes(n) {
  if (!n || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function closeFilePreview() {
  previewReqSeq++;
  previewCurrent = null;
  el("preview-overlay").classList.remove("open");
  el("preview-body").innerHTML = "";
}

async function openInAntigravityFileView(uri) {
  if (!uri || !McpUiOpenLinkResultSchema) return false;
  try {
    const res = await app.request(
      {
        method: "com.google.antigravity/toggle-aux-pane",
        params: { tabType: "fileView", uri },
      },
      McpUiOpenLinkResultSchema,
    );
    return !res?.isError;
  } catch (_e) {
    return false;
  }
}

async function openFileWithSystem(path) {
  await callTool("codex_dialogue_open_path", {
    ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
    path,
  });
}

async function openLocalFilePreview(rawPath, linkLabel = "", baseDir = "") {
  const seq = ++previewReqSeq;
  previewCurrent = { resolved_path: rawPath, uri: "" };

  const overlay = el("preview-overlay");
  const titleEl = el("preview-title");
  const metaEl = el("preview-meta");
  const bodyEl = el("preview-body");
  const ideBtn = el("preview-open-ide");
  const sysBtn = el("preview-open-sys");
  const copyBtn = el("preview-copy-path");

  titleEl.textContent = linkLabel || baseName(rawPath) || rawPath;
  titleEl.title = rawPath;
  metaEl.style.display = "none";
  ideBtn.disabled = true;
  sysBtn.disabled = true;
  copyBtn.disabled = true;
  bodyEl.innerHTML = `<div class="preview-fallback">${escapeHtml(t("previewLoading"))}</div>`;
  overlay.classList.add("open");

  try {
    const data = await callTool("codex_dialogue_preview_file", {
      ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
      path: rawPath,
      ...(baseDir ? { base_dir: baseDir } : {}),
    });
    if (seq !== previewReqSeq) return;
    previewCurrent = data;

    titleEl.textContent = data.filename || linkLabel || baseName(rawPath);
    titleEl.title = data.resolved_path || rawPath;
    const extTag = (data.filename || "").includes(".") ? data.filename.split(".").pop().toUpperCase() : (data.kind || "").toUpperCase();
    const sizeStr = fmtBytes(data.size_bytes);
    const metaText = [extTag, sizeStr].filter(Boolean).join(" · ");
    if (metaText) {
      metaEl.textContent = metaText;
      metaEl.style.display = "inline-block";
    }
    ideBtn.disabled = !data.uri || data.kind === "dir";
    sysBtn.disabled = !data.resolved_path;
    copyBtn.disabled = !data.resolved_path;

    bodyEl.innerHTML = "";
    if (data.kind === "image" && data.data_url) {
      const wrap = document.createElement("div");
      wrap.className = "preview-media-wrap";
      const img = document.createElement("img");
      img.className = "preview-img";
      img.src = data.data_url;
      img.alt = data.filename || "";
      img.title = t("previewZoomHint");
      img.addEventListener("click", () => wrap.classList.toggle("zoomed"));
      wrap.appendChild(img);
      bodyEl.appendChild(wrap);
      return;
    }

    if (data.kind === "video" && data.data_url) {
      const wrap = document.createElement("div");
      wrap.className = "preview-media-wrap";
      const vid = document.createElement("video");
      vid.className = "preview-video";
      vid.src = data.data_url;
      vid.controls = true;
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      wrap.appendChild(vid);
      bodyEl.appendChild(wrap);
      return;
    }

    if (data.kind === "markdown" && typeof data.text === "string") {
      if (data.truncated) {
        const note = document.createElement("div");
        note.className = "preview-notice";
        note.textContent = t("previewTruncated");
        bodyEl.appendChild(note);
      }
      const md = document.createElement("div");
      md.className = "md-body";
      md.innerHTML = renderMarkdownWithLatex(data.text);
      bodyEl.appendChild(md);
      return;
    }

    if (data.kind === "text" && typeof data.text === "string") {
      if (data.truncated) {
        const note = document.createElement("div");
        note.className = "preview-notice";
        note.textContent = t("previewTruncated");
        bodyEl.appendChild(note);
      }
      const pre = document.createElement("pre");
      pre.className = "preview-code";
      pre.textContent = data.text;
      bodyEl.appendChild(pre);
      return;
    }

    const fb = document.createElement("div");
    fb.className = "preview-fallback";
    const msg = data.kind === "dir"
      ? t("previewDir")
      : (data.too_large ? t("previewTooLarge") : t("previewOther"));
    fb.innerHTML = `<div>${escapeHtml(msg)}</div><div class="preview-path-code">${escapeHtml(data.resolved_path || rawPath)}</div>`;
    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;";
    if (data.resolved_path) {
      const openSysNow = document.createElement("button");
      openSysNow.className = "mini-btn primary";
      openSysNow.type = "button";
      openSysNow.textContent = sizeStr ? `${t("previewOpenSys")} (${sizeStr})` : t("previewOpenSys");
      openSysNow.addEventListener("click", async () => {
        try {
          await openFileWithSystem(data.resolved_path);
          showRouteToast("", false, t("toastOpenedSys"));
        } catch (e) {
          flashStatus(e.message || "Error");
        }
      });
      btnRow.appendChild(openSysNow);
    }
    if (data.uri && data.kind !== "dir") {
      const openIdeNow = document.createElement("button");
      openIdeNow.className = "mini-btn";
      openIdeNow.type = "button";
      openIdeNow.textContent = t("previewOpenIde");
      openIdeNow.addEventListener("click", async () => {
        const ok = await openInAntigravityFileView(data.uri);
        if (ok) {
          showRouteToast("codex", false, t("toastOpenedIde"));
          closeFilePreview();
        } else if (data.resolved_path) {
          await openFileWithSystem(data.resolved_path);
          showRouteToast("", false, t("toastOpenIdeFallback"));
        }
      });
      btnRow.appendChild(openIdeNow);
    }
    if (btnRow.childElementCount > 0) fb.appendChild(btnRow);
    bodyEl.appendChild(fb);
  } catch (err) {
    if (seq !== previewReqSeq) return;
    bodyEl.innerHTML =
      `<div class="preview-fallback">` +
      `<div class="error-box">${escapeHtml(t("previewErrPrefix") + (err.message || err))}</div>` +
      `<div class="preview-path-code">${escapeHtml(rawPath)}</div>` +
      `</div>`;
  }
}

async function handleLinkClick(rawHref, linkLabel = "", baseDir = "") {
  const href = String(rawHref || "").trim();
  if (!href || href.startsWith("#")) return;
  if (/^(https?:|mailto:)/i.test(href)) {
    try {
      await app.openLink({ url: href });
    } catch (err) {
      flashStatus(err.message || "Error");
    }
    return;
  }
  openLocalFilePreview(href, linkLabel, baseDir);
}

function wireLinkDelegation(container, getBaseDir = null) {
  if (!container) return;
  container.addEventListener("click", (e) => {
    const baseDir = getBaseDir ? (getBaseDir() || "") : "";
    const a = e.target.closest("a[href]");
    if (a) {
      const rawHref = a.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;
      e.preventDefault();
      handleLinkClick(rawHref, a.textContent?.trim() || "", baseDir);
      return;
    }
    const img = e.target.closest(".md-body img[src]");
    if (img) {
      const rawSrc = img.getAttribute("src") || "";
      if (rawSrc && !/^(data:|blob:|https?:)/i.test(rawSrc)) {
        e.preventDefault();
        openLocalFilePreview(rawSrc, img.getAttribute("alt") || "", baseDir);
      }
    }
  });
}

function autoResizeInput() {
  const inputEl = el("panel-input");
  inputEl.style.height = "42px";
  const next = Math.min(150, Math.max(42, inputEl.scrollHeight));
  inputEl.style.height = `${next}px`;
}

function wireEvents() {
  const streamEl = el("stream");
  const scrollBtn = el("scroll-bottom-btn");
  streamEl.addEventListener("scroll", () => {
    const gap = streamEl.scrollHeight - streamEl.scrollTop - streamEl.clientHeight;
    isPinnedToBottom = gap < 48;
    scrollBtn.classList.toggle("visible", !isPinnedToBottom && streamEl.scrollHeight > streamEl.clientHeight + 60);
  });
  scrollBtn.addEventListener("click", () => scrollToBottom(true));

  const configScopeArgs = () => (standbyMode ? { standby: true } : (selectedConvId ? { conversation_id: selectedConvId } : {}));

  // Route segmented switcher (instant optimistic update + toast + guaranteed poll)
  const switchAgent = async (target) => {
    const curAgent = standbyMode
      ? (lastState?.pending_defaults?.active_agent || "gemini")
      : (lastState?.session?.active_agent || "gemini");
    const isRunning = !standbyMode && lastState?.session?.status === "running";
    if (curAgent === target) {
      showRouteToast(target, isRunning);
      return;
    }
    renderRouteButtons(target, isRunning);
    showRouteToast(target, isRunning);
    try {
      const res = await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        active_agent: target,
      });
      if (standbyMode) {
        if (!lastState) lastState = {};
        lastState.pending_defaults = { ...(lastState.pending_defaults || {}), active_agent: res?.active_agent || target };
      } else if (lastState?.session) {
        lastState.session.active_agent = res?.active_agent || target;
        lastKnownAgent = lastState.session.active_agent;
      }
      pollState(true);
    } catch (err) {
      renderRouteButtons(curAgent, isRunning);
      flashStatus(err.message || "Error");
    }
  };
  el("route-gemini").addEventListener("click", () => switchAgent("gemini"));
  el("route-codex").addEventListener("click", () => switchAgent("codex"));

  // Quick sandbox chip toggle (safely toggles read-only <-> workspace-write; drops danger-full-access back to read-only)
  el("sandbox-chip").addEventListener("click", async () => {
    try {
      const cur = standbyMode ? (lastState?.pending_defaults?.sandbox || "read-only") : (lastState?.session?.sandbox || "read-only");
      const next = cur === "read-only" ? "workspace-write" : "read-only";
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        sandbox: next,
      });
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });
  el("net-chip").addEventListener("click", () => toggleSettingsDrawer(true));

  // Sub-bar chips open settings drawer
  el("model-chip").addEventListener("click", () => toggleSettingsDrawer());
  el("sync-chip").addEventListener("click", () => toggleSettingsDrawer());
  el("cwd-chip").addEventListener("click", () => toggleSettingsDrawer(true));
  el("settings-toggle").addEventListener("click", () => toggleSettingsDrawer());
  el("board-toggle").addEventListener("click", () => toggleBoardDrawer());
  el("board-close-btn").addEventListener("click", () => toggleBoardDrawer(false));
  el("goal-chip").addEventListener("click", () => toggleGoalDrawer());
  el("goal-close-btn").addEventListener("click", () => toggleGoalDrawer(false));
  el("goal-banner-open").addEventListener("click", () => toggleGoalDrawer(true));
  el("goal-refresh-btn").addEventListener("click", () => refreshGoalState());

  const submitGoal = async (startNow) => {
    if (standbyMode) return;
    const objective = el("goal-objective-input").value.trim();
    if (!objective) {
      flashStatus(t("goalEmptyErr"));
      el("goal-objective-input").focus();
      return;
    }
    const rawBudget = el("goal-budget-input").value.trim();
    const budget = rawBudget ? parseInt(rawBudget, 10) : 0;
    try {
      await callTool("codex_dialogue_goal", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        action: "set",
        objective,
        status: "active",
        ...(budget > 0 ? { token_budget: budget } : {}),
        start_now: Boolean(startNow),
      });
      toggleGoalDrawer(false);
      showRouteToast("codex", false, startNow ? t("toastGoalRunning") : t("toastGoalSet"));
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  };
  el("goal-save-btn").addEventListener("click", () => submitGoal(false));
  el("goal-run-btn").addEventListener("click", () => submitGoal(true));

  const toggleGoalPause = async () => {
    const goal = lastState?.session?.goal;
    if (!goal || standbyMode) return;
    const isPaused = goal.status === "paused";
    try {
      await callTool("codex_dialogue_goal", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        action: isPaused ? "resume" : "pause",
      });
      showRouteToast("codex", false, isPaused ? t("toastGoalResumed") : t("toastGoalPaused"));
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  };
  el("goal-pause-btn").addEventListener("click", toggleGoalPause);
  el("goal-banner-toggle").addEventListener("click", toggleGoalPause);

  el("goal-clear-btn").addEventListener("click", async () => {
    if (standbyMode) return;
    try {
      await callTool("codex_dialogue_goal", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        action: "clear",
      });
      syncGoalInputsFromState(null);
      toggleGoalDrawer(false);
      showRouteToast("", false, t("toastGoalCleared"));
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Language quick toggle & settings buttons
  el("lang-toggle").addEventListener("click", () => setUiLanguage(activeLang === "zh" ? "en" : "zh"));
  el("lang-en-btn").addEventListener("click", () => setUiLanguage("en"));
  el("lang-zh-btn").addEventListener("click", () => setUiLanguage("zh"));
  el("font-dec-btn").addEventListener("click", () => applyFontSize(uiFontSize - 1, true));
  el("font-inc-btn").addEventListener("click", () => applyFontSize(uiFontSize + 1, true));
  el("font-size-val").addEventListener("click", () => applyFontSize(15, true));

  // Session switcher
  el("conv-select").addEventListener("change", (e) => {
    const val = e.target.value || null;
    standbyMode = false;
    selectedConvId = val;
    clientConvId = null;
    clientTurnsEpoch = -1;
    clientTotalTurns = 0;
    clientTurnsCache = [];
    clientStreamSeq = -1;
    lastKnownConvId = null;
    pollState(true);
  });

  // Sandbox select in settings
  el("sandbox-select").addEventListener("change", async (e) => {
    const val = e.target.value;
    try {
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        sandbox: val,
      });
      if (val === "danger-full-access") {
        showRouteToast("", false, t("toastFullAccess"));
      }
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Network / SSH toggle in settings
  el("network-toggle").addEventListener("change", async (e) => {
    const enabled = Boolean(e.target.checked);
    try {
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        network_access: enabled,
      });
      showRouteToast("", false, enabled ? t("toastNetOn") : t("toastNetOff"));
      pollState(true);
    } catch (err) {
      e.target.checked = !enabled;
      flashStatus(err.message || "Error");
    }
  });

  // Sync mode select
  el("sync-mode-select").addEventListener("change", async (e) => {
    try {
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        sync_mode: e.target.value,
      });
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Model & effort selects
  el("model-select").addEventListener("change", async (e) => {
    try {
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        model: e.target.value,
      });
      pollState(true);
    } catch (_e) {}
  });

  el("effort-select").addEventListener("change", async (e) => {
    try {
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        reasoning_effort: e.target.value,
      });
      pollState(true);
    } catch (_e) {}
  });

  // CWD apply & reset
  el("cwd-apply-btn").addEventListener("click", async () => {
    const val = el("cwd-input").value.trim();
    try {
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        codex_cwd: val,
      });
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  el("cwd-reset-btn").addEventListener("click", async () => {
    try {
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        codex_cwd: "",
      });
      el("cwd-input").value = lastState?.session?.cwd || "";
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Handoff to fresh Codex thread (preserves Gemini + Consensus Board, clears old visual bubbles)
  el("handoff-btn").addEventListener("click", async () => {
    if (standbyMode) {
      showRouteToast("", false, t("toastFreshPage"));
      return;
    }
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        reset_thread: true,
        clear_turns: true,
      });
      showRouteToast("codex", false, t("toastHandoff"));
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Attach existing Codex thread & Consensus Board to current Gemini conversation
  el("attach-toggle-btn").addEventListener("click", () => {
    el("attach-row").classList.toggle("open");
  });
  el("attach-apply-btn").addEventListener("click", async () => {
    const srcId = el("attach-select").value;
    if (!srcId || standbyMode) return;
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        attach_from_conversation_id: srcId,
      });
      el("attach-row").classList.remove("open");
      showRouteToast("gemini", false, t("toastAttached"));
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Clear panel display only (keeps Codex memory & board)
  el("clear-view-btn").addEventListener("click", async () => {
    if (standbyMode) return;
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        clear_turns: true,
      });
      showRouteToast("", false, t("toastCleared"));
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Two-step Delete plugin session record (never uses blocked iframe confirm())
  const resetDeleteConfirm = () => {
    deleteConfirmArmed = false;
    clearTimeout(deleteConfirmTimer);
    const btn = el("delete-session-btn");
    btn.className = "mini-btn danger-outline";
    btn.textContent = t("deleteBtn");
  };
  el("delete-session-btn").addEventListener("click", async () => {
    const targetCid = standbyMode ? null : (selectedConvId || lastState?.active_conversation_id);
    if (!targetCid) return;
    if (!deleteConfirmArmed) {
      deleteConfirmArmed = true;
      const btn = el("delete-session-btn");
      btn.className = "mini-btn danger-solid";
      btn.textContent = t("deleteConfirmBtn");
      clearTimeout(deleteConfirmTimer);
      deleteConfirmTimer = setTimeout(resetDeleteConfirm, 4000);
      return;
    }
    resetDeleteConfirm();
    try {
      await callTool("codex_dialogue_delete_session", { conversation_id: targetCid });
      enterStandbyMode(lastState?.hook_seq ?? 0, true);
      showRouteToast("", false, t("toastDeleted"));
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Ephemeral mode toggle (official thread/start ephemeral=true)
  el("ephemeral-toggle").addEventListener("change", async (e) => {
    const enabled = Boolean(e.target.checked);
    try {
      await callTool("codex_dialogue_config", {
        ...configScopeArgs(),
        codex_ephemeral: enabled,
      });
      showRouteToast("", false, enabled ? t("toastEphemeralOn") : t("toastEphemeralOff"));
      pollState(true);
    } catch (err) {
      e.target.checked = !enabled;
      flashStatus(err.message || "Error");
    }
  });

  // Quick "+" opens a fresh blank page
  el("new-thread-quick").addEventListener("click", () => {
    enterStandbyMode(lastState?.hook_seq ?? 0, false);
  });

  // Cancel button
  el("cancel-btn").addEventListener("click", async () => {
    try {
      await callTool("codex_dialogue_cancel", selectedConvId ? { conversation_id: selectedConvId } : {});
      pollState();
    } catch (_e) {}
  });

  // Consensus Board editor
  el("board-edit-btn").addEventListener("click", () => {
    boardEditMode = !boardEditMode;
    el("board-preview").style.display = boardEditMode ? "none" : "block";
    el("board-editor").style.display = boardEditMode ? "block" : "none";
    el("board-save-btn").style.display = boardEditMode ? "inline-block" : "none";
    el("board-edit-btn").textContent = boardEditMode ? t("previewBtn") : t("editBtn");
    if (boardEditMode) el("board-editor").focus();
  });

  el("board-save-btn").addEventListener("click", async () => {
    try {
      const data = await callTool("codex_dialogue_board", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        board_text: el("board-editor").value,
      });
      boardEditMode = false;
      loadedBoardRev = data.board_rev ?? loadedBoardRev;
      el("board-rev-label").textContent = t("boardTitleRev", loadedBoardRev);
      el("board-preview").innerHTML = renderMarkdownWithLatex(data.board_text || "");
      el("board-preview").style.display = "block";
      el("board-editor").style.display = "none";
      el("board-save-btn").style.display = "none";
      el("board-edit-btn").textContent = t("editBtn");
      pollState();
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  // Composer input + auto-resize
  const inputEl = el("panel-input");
  inputEl.addEventListener("input", autoResizeInput);

  const sendNow = async () => {
    const text = inputEl.value.trim();
    if (!text || sendInFlight || editInFlight || (!standbyMode && lastState?.session?.status === "running")) return;
    sendInFlight = true;
    el("send-btn").disabled = true;
    isPinnedToBottom = true;
    try {
      const res = await callTool("codex_dialogue_send", {
        ...(standbyMode ? { new_session: true } : (selectedConvId ? { conversation_id: selectedConvId } : {})),
        text,
      });
      if (standbyMode && res?.conversation_id) {
        standbyMode = false;
        selectedConvId = res.conversation_id;
        clientConvId = null;
        clientTurnsEpoch = -1;
        clientTotalTurns = 0;
        clientTurnsCache = [];
        clientStreamSeq = -1;
      }
      inputEl.value = "";
      autoResizeInput();
      pollState(true);
    } catch (err) {
      flashStatus(err.message || "Error");
    } finally {
      sendInFlight = false;
      el("send-btn").disabled = !standbyMode && lastState?.session?.status === "running";
    }
  };

  el("send-btn").addEventListener("click", sendNow);
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendNow();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      if (standbyMode) syncStandbySeqOnVisible = true;
      pollState(true);
    }
  });

  // Smart link & local file preview delegation (stream, consensus board, and recursive preview modal)
  wireLinkDelegation(el("stream"));
  wireLinkDelegation(el("board-preview"));
  wireLinkDelegation(el("preview-body"), () => previewCurrent?.resolved_dir || "");

  el("preview-close").addEventListener("click", closeFilePreview);
  el("preview-overlay").addEventListener("click", (e) => {
    if (e.target === el("preview-overlay")) closeFilePreview();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && el("preview-overlay").classList.contains("open")) {
      closeFilePreview();
    }
  });

  el("preview-open-ide").addEventListener("click", async () => {
    if (!previewCurrent?.uri) return;
    const ok = await openInAntigravityFileView(previewCurrent.uri);
    if (ok) {
      showRouteToast("codex", false, t("toastOpenedIde"));
      closeFilePreview();
      return;
    }
    if (previewCurrent.resolved_path) {
      try {
        await openFileWithSystem(previewCurrent.resolved_path);
        showRouteToast("", false, t("toastOpenIdeFallback"));
      } catch (err) {
        flashStatus(err.message || "Error");
      }
    }
  });

  el("preview-open-sys").addEventListener("click", async () => {
    if (!previewCurrent?.resolved_path) return;
    try {
      await openFileWithSystem(previewCurrent.resolved_path);
      showRouteToast("", false, t("toastOpenedSys"));
    } catch (err) {
      flashStatus(err.message || "Error");
    }
  });

  el("preview-copy-path").addEventListener("click", async () => {
    if (!previewCurrent?.resolved_path) return;
    const btn = el("preview-copy-path");
    try {
      await navigator.clipboard.writeText(previewCurrent.resolved_path);
      btn.textContent = t("copiedBtn");
      setTimeout(() => { btn.textContent = t("previewCopyPath"); }, 1400);
    } catch (_e) {
      btn.textContent = t("copyFail");
    }
  });
}

function hydrateMeta(meta) {
  if (!meta) return false;
  let hydrated = false;
  if (meta.models?.models?.length) {
    cachedModels = meta.models.models;
    renderModelOptions();
    hydrated = true;
  }
  if (meta.quota && (meta.quota.available || meta.quota.plan_type)) {
    cachedQuota = meta.quota;
    renderQuotaDisplay();
    hydrated = true;
  }
  return hydrated;
}

// Register handlers BEFORE app.connect() per Antigravity MCP Apps spec
app.onhostcontextchanged = (ctx) => applyTheme(ctx);
app.ontoolresult = (result) => {
  const sc = result?.structuredContent;
  if (sc && sc.conversations) {
    initialToolResultReceived = true;
    lastState = sc;
    if (sc.meta && hydrateMeta(sc.meta)) {
      metaLoaded = true;
    }
    if (!initialOpenHandled) {
      initialOpenHandled = true;
      if (sc.open_in_standby) {
        enterStandbyMode(sc.hook_seq ?? 0, true);
        return;
      }
      if (!selectedConvId && sc.active_conversation_id) {
        selectedConvId = sc.active_conversation_id;
      }
    }
    renderTopbar(sc);
    applyState(sc);
  }
};

async function boot() {
  try {
    const saved = window.localStorage?.getItem("codex_dialogue_lang");
    if (saved === "en" || saved === "zh" || saved === "auto") uiLangPref = saved;
    const savedFont = parseInt(window.localStorage?.getItem("codex_dialogue_font_size") || "", 10);
    if (savedFont >= 12 && savedFont <= 20) uiFontSize = savedFont;
  } catch (_e) {}
  activeLang = resolveLang(uiLangPref);
  applyFontSize(uiFontSize, false);
  applyStaticTranslations();
  wireEvents();
  await app.connect();
  applyTheme(app.getHostContext());
  if (!initialToolResultReceived) {
    pollState();
  } else {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(() => pollState(false), 250);
  }
  if (!metaLoaded) {
    loadMeta();
  }
}

boot();
