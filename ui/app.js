/* Antigravity Codex Dialogue aux_pane MCP App controller (incremental delta + cached KaTeX streaming) */
/* Expects globals: marked, katex, and McpExtApps ({ App, applyDocumentTheme, applyHostStyleVariables }) */

const { App, applyDocumentTheme, applyHostStyleVariables } = window.McpExtApps;

const app = new App({ name: "codex-dialogue", version: "0.2.0" }, {});

let selectedConvId = null;
let lastState = null;
let pollInFlight = false;
let sendInFlight = false;
let pollTimer = null;
let isPinnedToBottom = true;
let metaLoaded = false;

// Incremental turns state
let clientConvId = null;
let clientTurnsEpoch = -1;
let clientTotalTurns = 0;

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

const el = (id) => document.getElementById(id);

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

/**
 * Split streaming markdown into top-level blocks at blank lines ONLY when outside
 * fenced code blocks (``` / ~~~) and display math blocks ($$ / \[...\]).
 * Stable blocks 0..n-2 are cached and never re-rendered during streaming!
 */
function splitTopLevelBlocks(text) {
  const lines = String(text || "").split("\n");
  const blocks = [];
  let buf = [];
  let openFence = null; // e.g. "```" or "~~~"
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

    // Track $$ display math toggles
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
}

function renderTopbar(state) {
  const sess = state?.session;
  const isRunning = sess?.status === "running";
  const dot = el("status-dot");
  dot.className = "dot" + (isRunning ? " running" : sess?.status === "error" ? " error" : "");

  // Conversation dropdown
  const convSel = el("conv-select");
  const convs = state?.conversations || [];
  const sig = convs.map((c) => `${c.conversation_id}:${c.title}:${c.status}:${c.turn_count}`).join("|") + "|" + (state?.active_conversation_id || "");
  if (convSel.dataset.sig !== sig) {
    convSel.dataset.sig = sig;
    convSel.innerHTML = "";
    if (!convs.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "等待首个对话...";
      convSel.appendChild(opt);
    } else {
      for (const c of convs) {
        const opt = document.createElement("option");
        opt.value = c.conversation_id;
        const mark = c.status === "running" ? "● " : "";
        opt.textContent = `${mark}${c.title || c.conversation_id.slice(0, 8)} (${c.turn_count})`;
        convSel.appendChild(opt);
      }
      if (state?.active_conversation_id) {
        convSel.value = state.active_conversation_id;
      }
    }
  }

  // Independent Active Agent toggle (never cancels Codex)
  const agentBtn = el("agent-toggle");
  const activeAgent = sess?.active_agent || "gemini";
  if (activeAgent === "codex") {
    agentBtn.className = "pill codex-active";
    agentBtn.textContent = "主框路由: Codex";
  } else {
    agentBtn.className = "pill gemini-active";
    agentBtn.textContent = isRunning ? "主框路由: Gemini (Codex后台中)" : "主框路由: Gemini";
  }

  // Sandbox toggle
  const sbBtn = el("sandbox-toggle");
  const sb = sess?.sandbox || "read-only";
  if (sb === "workspace-write") {
    sbBtn.className = "pill write-mode";
    sbBtn.textContent = "权限: 工作区读写";
  } else {
    sbBtn.className = "pill";
    sbBtn.textContent = "权限: 只读讨论";
  }

  // Sync mode selector
  const syncSel = el("sync-mode-select");
  if (sess?.sync_mode && syncSel.value !== sess.sync_mode) {
    syncSel.value = sess.sync_mode;
  }

  // Board toggle button
  const boardBtn = el("board-toggle");
  const rev = sess?.board_rev ?? 0;
  boardBtn.textContent = rev > 0 ? `白板 r${rev}` : "共识白板";
  if (el("board-drawer").classList.contains("open") && !boardEditMode && (rev !== loadedBoardRev || sess?.conversation_id !== loadedBoardConvId)) {
    refreshBoardDrawer();
  }

  // Queued manual Gemini sync badge
  const syncBadge = el("sync-badge");
  const queuedCount = sess?.queued_sync_count || 0;
  if (queuedCount > 0) {
    syncBadge.style.display = "inline-block";
    syncBadge.textContent = `待同步 ${queuedCount}`;
    syncBadge.title = `有 ${queuedCount} 条手动勾选的 Codex 回复将在下次发给 Gemini 时自动注入`;
  } else {
    syncBadge.style.display = "none";
  }

  // Independent Codex working directory pill
  const cwdBtn = el("cwd-toggle");
  const customCwd = sess?.codex_cwd || "";
  const effCwd = sess?.effective_cwd || sess?.cwd || "";
  if (customCwd) {
    cwdBtn.className = "pill custom-cwd";
    cwdBtn.textContent = `独立目录: ${baseName(customCwd)}`;
    cwdBtn.title = `Codex 当前独立工作目录：${customCwd}（点击修改或恢复跟随项目）`;
  } else {
    cwdBtn.className = "pill";
    cwdBtn.textContent = effCwd ? `目录: 跟随(${baseName(effCwd)})` : "目录: 跟随项目";
    cwdBtn.title = effCwd ? `默认跟随 Gemini 项目目录：${effCwd}（点击可为 Codex 指定独立目录）` : "点击可为 Codex 指定独立目录";
  }

  // Cancel button visibility (completely independent of active_agent!)
  el("cancel-btn").style.display = isRunning ? "inline-flex" : "none";
  el("send-btn").disabled = isRunning || sendInFlight;

  if (sess?.model && el("model-select").options.length > 1) {
    el("model-select").value = sess.model;
  }
  if (sess?.reasoning_effort) {
    el("effort-select").value = sess.reasoning_effort;
  }
}

function buildTurnElement(turn, index) {
  if (turn.role === "gemini_sync") {
    const det = document.createElement("details");
    det.className = "sync-chip";
    const items = turn.items || [];
    const sum = document.createElement("summary");
    sum.textContent = `本次附带 ${items.length} 条跨模型上下文（${items.map((x) => x.msg_id || x.role).join(", ")}）`;
    det.appendChild(sum);
    const body = document.createElement("div");
    body.className = "sync-chip-body";
    for (const it of items) {
      const row = document.createElement("div");
      const label = it.role === "board" ? "共识白板" : (it.msg_id ? `Gemini ${it.msg_id}` : (it.role === "user" ? "用户" : "Gemini"));
      row.innerHTML = `<strong>${escapeHtml(label)}：</strong>${escapeHtml((it.text || "").slice(0, 600))}`;
      body.appendChild(row);
    }
    det.appendChild(body);
    return det;
  }

  if (turn.role === "system_note") {
    const div = document.createElement("div");
    div.className = "system-note";
    div.textContent = turn.text || "";
    return div;
  }

  if (turn.role === "error") {
    const div = document.createElement("div");
    div.className = "error-box";
    div.textContent = `Codex 调用失败：${turn.text || ""}`;
    return div;
  }

  if (turn.role === "user") {
    const div = document.createElement("div");
    div.className = "turn-user";
    const srcLabel = turn.source === "panel" ? "侧栏直发" : "主框 @codex";
    const sbLabel = turn.sandbox === "workspace-write" ? "读写" : "只读";
    const cwdLabel = turn.cwd ? `<span class="badge" title="${escapeHtml(turn.cwd)}">${escapeHtml(baseName(turn.cwd))}</span>` : "";
    div.innerHTML =
      `<div class="turn-user-meta"><span>你</span><span class="badge">${srcLabel}</span><span class="badge">${sbLabel}</span>${cwdLabel}<span>${fmtTime(turn.timestamp)}</span></div>` +
      `<div class="turn-user-body">${escapeHtml(turn.text || "")}</div>`;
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
    (turn.board_updated_rev ? `<span class="badge board-hit">已更新白板 r${turn.board_updated_rev}</span>` : "") +
    `<span class="spacer"></span><span>${fmtTime(turn.timestamp)}</span>`;
  card.appendChild(hdr);

  if (turn.reasoning) {
    const rbox = document.createElement("details");
    rbox.className = "reasoning-box";
    rbox.innerHTML = `<summary>思考过程摘要</summary><div class="reasoning-text">${escapeHtml(turn.reasoning)}</div>`;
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
    stats.push(`本轮 ${tu.total_tokens.toLocaleString()} tok（缓存 ${cached.toLocaleString()} / 新增 ${uncached.toLocaleString()} / 出 ${outTok.toLocaleString()}）`);
  }
  const statSpan = document.createElement("span");
  statSpan.textContent = stats.join(" · ");
  footer.appendChild(statSpan);

  const spacer = document.createElement("span");
  spacer.className = "spacer";
  footer.appendChild(spacer);

  const copyBtn = document.createElement("button");
  copyBtn.className = "mini-btn";
  copyBtn.textContent = "复制原文";
  copyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(turn.text || "");
      copyBtn.textContent = "已复制 ✓";
      setTimeout(() => { copyBtn.textContent = "复制原文"; }, 1400);
    } catch (_e) {
      copyBtn.textContent = "复制失败";
    }
  };
  footer.appendChild(copyBtn);

  if (turn.msg_id) {
    const queueBtn = document.createElement("button");
    queueBtn.className = "mini-btn";
    queueBtn.textContent = "同步给 Gemini";
    queueBtn.title = "加入队列，下次向 Gemini 发言时自动带入此轮原文";
    queueBtn.onclick = async () => {
      try {
        await callTool("codex_dialogue_mark_synced", {
          ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
          msg_id: turn.msg_id,
          action: "queue_sync",
        });
        queueBtn.textContent = "已排队 ✓";
        pollState();
        setTimeout(() => { queueBtn.textContent = "同步给 Gemini"; }, 1800);
      } catch (_e) {
        queueBtn.textContent = "同步失败";
      }
    };
    footer.appendChild(queueBtn);
  }

  const caps = app.getHostCapabilities?.() || {};
  if (caps.updateModelContext) {
    const quoteBtn = document.createElement("button");
    quoteBtn.className = "mini-btn";
    quoteBtn.textContent = "引用给 Gemini";
    quoteBtn.onclick = async () => {
      try {
        const tag = turn.msg_id ? `Codex ${turn.msg_id}` : `右侧 Codex 第 ${index + 1} 轮`;
        await app.updateModelContext({
          content: [{
            type: "text",
            text: `[用户引用自 ${tag} 回复]\n${turn.text || ""}`,
          }],
        });
        if (turn.msg_id) {
          // Mark msg_id as already synced to prevent duplicate injection
          callTool("codex_dialogue_mark_synced", {
            ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
            msg_id: turn.msg_id,
            action: "mark_synced",
          }).catch(() => {});
        }
        quoteBtn.textContent = "已挂载(自动去重) ✓";
        setTimeout(() => { quoteBtn.textContent = "引用给 Gemini"; }, 1800);
      } catch (_e) {
        quoteBtn.textContent = "挂载失败";
      }
    };
    footer.appendChild(quoteBtn);
  }

  card.appendChild(footer);
  return card;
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
    `<div class="turn-header"><span class="dot running"></span><strong>Codex（流式输出中）</strong>` +
    `<span id="live-step-badge" class="badge">running</span></div>` +
    `<details id="live-reasoning-box" class="reasoning-box" style="display:none"><summary>思考中...</summary><div id="live-reasoning-text" class="reasoning-text"></div></details>` +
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
    tailContainer.innerHTML = `<span style="color:var(--fg-2)">${escapeHtml(step || "Codex 正在思考...")}</span>`;
    return;
  }

  // Hide raw <board_update> block while Codex is streaming it at the end of a reply
  const boardTagPos = clientStreamText.search(/<board_update>/i);
  const visibleStreamText = boardTagPos >= 0
    ? clientStreamText.slice(0, boardTagPos).trimEnd() + "\n\n*(正在更新共享科研共识白板...)*"
    : clientStreamText;

  const blocks = splitTopLevelBlocks(visibleStreamText);
  const stableCount = Math.max(0, blocks.length - 1);

  // Append newly finalized blocks ONCE (cached forever for this turn!)
  while (renderedStableBlockCount < stableCount) {
    const div = document.createElement("div");
    div.innerHTML = renderMarkdownWithLatex(blocks[renderedStableBlockCount]);
    stableContainer.appendChild(div);
    renderedStableBlockCount++;
  }

  // Only re-render the single actively-growing tail paragraph
  const tailText = blocks[blocks.length - 1] || "";
  if (tailText !== lastRenderedTail) {
    lastRenderedTail = tailText;
    tailContainer.innerHTML = renderMarkdownWithLatex(tailText);
  }
}

function applyState(state) {
  const streamEl = el("stream");
  const turnsEl = el("turns-slot");
  const emptyEl = el("empty-state");
  const sess = state?.session;

  if (!sess) {
    emptyEl.style.display = "block";
    turnsEl.innerHTML = "";
    resetLiveCard();
    return;
  }

  const convChanged = sess.conversation_id !== clientConvId;
  const epochChanged = sess.turns_epoch !== clientTurnsEpoch;
  if (convChanged || epochChanged || !sess.incremental) {
    clientConvId = sess.conversation_id;
    clientTurnsEpoch = sess.turns_epoch ?? 1;
    turnsEl.innerHTML = "";
    const base = sess.turns_base_idx || 0;
    const turns = sess.turns || [];
    turns.forEach((t, i) => turnsEl.appendChild(buildTurnElement(t, base + i)));
    clientTotalTurns = sess.total_turns ?? (base + turns.length);
    if (isPinnedToBottom) streamEl.scrollTop = streamEl.scrollHeight;
  } else {
    const newTurns = sess.turns || [];
    if (newTurns.length > 0) {
      const base = sess.turns_base_idx ?? clientTotalTurns;
      newTurns.forEach((t, i) => turnsEl.appendChild(buildTurnElement(t, base + i)));
      clientTotalTurns = sess.total_turns ?? (base + newTurns.length);
      if (isPinnedToBottom) streamEl.scrollTop = streamEl.scrollHeight;
    }
  }

  const isRunning = sess.status === "running";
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
  if (isPinnedToBottom) streamEl.scrollTop = streamEl.scrollHeight;
}

async function callTool(name, args = {}) {
  const res = await app.callServerTool({ name, arguments: args });
  const sc = res?.structuredContent || {};
  if (res?.isError || sc.error) {
    throw new Error(sc.error || res?.content?.[0]?.text || `工具调用失败: ${name}`);
  }
  return sc;
}

async function pollState() {
  if (pollInFlight || document.hidden) return;
  pollInFlight = true;
  try {
    const reqArgs = {};
    if (selectedConvId) reqArgs.conversation_id = selectedConvId;
    if (clientConvId && (!selectedConvId || selectedConvId === clientConvId) && clientTurnsEpoch >= 0) {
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
      lastState = state;
      if (!selectedConvId && state.active_conversation_id) {
        selectedConvId = state.active_conversation_id;
      }
      renderTopbar(state);
      applyState(state);
    }
  } catch (_e) {
    // Retry on next tick
  } finally {
    pollInFlight = false;
    const interval = lastState?.session?.status === "running" ? 120 : 1000;
    clearTimeout(pollTimer);
    pollTimer = setTimeout(pollState, interval);
  }
}

async function refreshBoardDrawer() {
  try {
    const data = await callTool("codex_dialogue_board", selectedConvId ? { conversation_id: selectedConvId } : {});
    loadedBoardRev = data.board_rev ?? 0;
    loadedBoardConvId = data.conversation_id || selectedConvId;
    el("board-rev-label").textContent = `共享科研共识白板 · rev ${loadedBoardRev}`;
    el("board-rev-label").title = data.board_path || "";
    el("board-preview").innerHTML = renderMarkdownWithLatex(data.board_text || "");
    if (!boardEditMode) {
      el("board-editor").value = data.board_text || "";
    }
  } catch (err) {
    el("board-preview").textContent = `加载白板失败：${err.message || err}`;
  }
}

async function loadMeta() {
  if (metaLoaded) return;
  metaLoaded = true;
  try {
    const meta = await callTool("codex_dialogue_meta", {});
    const modelSel = el("model-select");
    const models = meta?.models?.models || [];
    if (models.length) {
      modelSel.innerHTML = `<option value="">默认模型</option>`;
      for (const m of models) {
        const id = m.id || m.slug;
        if (!id) continue;
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = m.display_name && m.display_name !== id ? `${m.display_name}` : id;
        modelSel.appendChild(opt);
      }
      if (lastState?.session?.model) modelSel.value = lastState.session.model;
    }

    const q = meta?.quota || {};
    const qBadge = el("quota-badge");
    if (q.available && q.primary) {
      const rem5h = Math.max(0, 100 - Math.round(q.primary.used_percent || 0));
      const remWk = q.secondary ? Math.max(0, 100 - Math.round(q.secondary.used_percent || 0)) : null;
      qBadge.textContent = remWk !== null ? `额度 5h:${rem5h}% · 周:${remWk}%` : `额度 5h:${rem5h}%`;
    } else if (q.plan_type) {
      qBadge.textContent = `订阅: ${q.plan_type}`;
    } else {
      qBadge.textContent = "Codex 官方直连";
    }
  } catch (_e) {
    el("quota-badge").textContent = "Codex 官方直连";
  }
}

function wireEvents() {
  const streamEl = el("stream");
  streamEl.addEventListener("scroll", () => {
    const gap = streamEl.scrollHeight - streamEl.scrollTop - streamEl.clientHeight;
    isPinnedToBottom = gap < 48;
  });

  el("conv-select").addEventListener("change", (e) => {
    selectedConvId = e.target.value || null;
    clientConvId = null;
    clientTurnsEpoch = -1;
    clientTotalTurns = 0;
    clientStreamSeq = -1;
    pollState();
  });

  el("agent-toggle").addEventListener("click", async () => {
    try {
      const next = lastState?.session?.active_agent === "codex" ? "gemini" : "codex";
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        active_agent: next,
      });
      pollState();
    } catch (err) {
      el("quota-badge").textContent = err.message || "切换失败";
    }
  });

  el("sandbox-toggle").addEventListener("click", async () => {
    try {
      const next = lastState?.session?.sandbox === "workspace-write" ? "read-only" : "workspace-write";
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        sandbox: next,
      });
      pollState();
    } catch (err) {
      el("quota-badge").textContent = err.message || "权限切换失败";
    }
  });

  el("sync-mode-select").addEventListener("change", async (e) => {
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        sync_mode: e.target.value,
      });
      pollState();
    } catch (err) {
      el("quota-badge").textContent = err.message || "切换同步策略失败";
    }
  });

  el("board-toggle").addEventListener("click", () => {
    const drawer = el("board-drawer");
    const isOpen = drawer.classList.toggle("open");
    if (isOpen) {
      boardEditMode = false;
      el("board-preview").style.display = "block";
      el("board-editor").style.display = "none";
      el("board-save-btn").style.display = "none";
      el("board-edit-btn").textContent = "编辑";
      refreshBoardDrawer();
    }
  });

  el("board-edit-btn").addEventListener("click", () => {
    boardEditMode = !boardEditMode;
    el("board-preview").style.display = boardEditMode ? "none" : "block";
    el("board-editor").style.display = boardEditMode ? "block" : "none";
    el("board-save-btn").style.display = boardEditMode ? "inline-block" : "none";
    el("board-edit-btn").textContent = boardEditMode ? "预览" : "编辑";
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
      el("board-rev-label").textContent = `共享科研共识白板 · rev ${loadedBoardRev}`;
      el("board-preview").innerHTML = renderMarkdownWithLatex(data.board_text || "");
      el("board-preview").style.display = "block";
      el("board-editor").style.display = "none";
      el("board-save-btn").style.display = "none";
      el("board-edit-btn").textContent = "编辑";
      pollState();
    } catch (err) {
      el("quota-badge").textContent = err.message || "保存白板失败";
    }
  });

  // Independent Codex working directory drawer
  el("cwd-toggle").addEventListener("click", () => {
    const bar = el("cwd-bar");
    const isOpen = bar.classList.toggle("open");
    if (isOpen) {
      el("cwd-input").value = lastState?.session?.codex_cwd || lastState?.session?.effective_cwd || "";
      el("cwd-input").focus();
    }
  });

  el("cwd-apply-btn").addEventListener("click", async () => {
    const val = el("cwd-input").value.trim();
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        codex_cwd: val,
      });
      el("cwd-bar").classList.remove("open");
      pollState();
    } catch (err) {
      el("quota-badge").textContent = err.message || "目录无效";
    }
  });

  el("cwd-reset-btn").addEventListener("click", async () => {
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        codex_cwd: "",
      });
      el("cwd-bar").classList.remove("open");
      pollState();
    } catch (err) {
      el("quota-badge").textContent = err.message || "重置失败";
    }
  });

  el("model-select").addEventListener("change", async (e) => {
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        model: e.target.value,
      });
      pollState();
    } catch (_e) {}
  });

  el("effort-select").addEventListener("change", async (e) => {
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        reasoning_effort: e.target.value,
      });
      pollState();
    } catch (_e) {}
  });

  el("reset-thread-btn").addEventListener("click", async () => {
    try {
      await callTool("codex_dialogue_config", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        reset_thread: true,
      });
      pollState();
    } catch (err) {
      el("quota-badge").textContent = err.message || "重置失败";
    }
  });

  el("cancel-btn").addEventListener("click", async () => {
    try {
      await callTool("codex_dialogue_cancel", selectedConvId ? { conversation_id: selectedConvId } : {});
      pollState();
    } catch (_e) {}
  });

  const inputEl = el("panel-input");
  const sendNow = async () => {
    const text = inputEl.value.trim();
    if (!text || sendInFlight || lastState?.session?.status === "running") return;
    sendInFlight = true;
    el("send-btn").disabled = true;
    isPinnedToBottom = true;
    try {
      await callTool("codex_dialogue_send", {
        ...(selectedConvId ? { conversation_id: selectedConvId } : {}),
        text,
      });
      inputEl.value = "";
      pollState();
    } catch (err) {
      el("quota-badge").textContent = err.message || "发送失败";
    } finally {
      sendInFlight = false;
      el("send-btn").disabled = lastState?.session?.status === "running";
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
    if (!document.hidden) pollState();
  });
}

// Register handlers BEFORE app.connect() per Antigravity MCP Apps spec
app.onhostcontextchanged = (ctx) => applyTheme(ctx);
app.ontoolresult = (result) => {
  const sc = result?.structuredContent;
  if (sc && sc.conversations) {
    lastState = sc;
    if (sc.active_conversation_id) selectedConvId = sc.active_conversation_id;
    renderTopbar(sc);
    applyState(sc);
  }
};

async function boot() {
  wireEvents();
  await app.connect();
  applyTheme(app.getHostContext());
  pollState();
  loadMeta();
}

boot();
