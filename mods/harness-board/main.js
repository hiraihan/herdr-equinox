// Harness Board mod: the right rail's tab strip (role "tabs") and its views (role "body") —
// Inbox (decision queue + quick capture), Kanban (queued/in_progress/blocked/done),
// Changes (the shipped `changes` mod, the other child of the layout's board-stack),
// PR (review requested), Issues (assigned/created/stale >30d), Stats (real Claude + OpenCode usage).
// Office connectors (Slack, Teams, Jira) are intentionally on hold.
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import {
  exec, hc, home, run, spaces, agents, terminals, window as appWindow,
  theme, settings, shared, setShared, openOverlay, nextCommand, checking,
  props as blockProps, watchFolder,
} from "herdr";

const CTL = () => `${home()}/.local/share/herdr-harness/bin/harnessctl`;
const STORE = () => `${home()}/.local/share/herdr-harness`;
const REFRESH_KEY = "harness.refresh.v1";
const SUMMARY_KEY = "harness.summary.v1"; // written by harness-workers' sidebar
const UI_TAB_KEY = "harness.ui.tab.v1";
const TABS = ["inbox", "kanban", "changes", "pr", "issues", "stats"];
const RANGES = [["today", "Today"], ["7d", "7d"], ["14d", "14d"], ["30d", "30d"], ["90d", "90d"], ["all", "All"], ["custom", "Custom"]];
const currentTab = () => {
  const saved = String(shared(UI_TAB_KEY) ?? "inbox");
  return TABS.includes(saved) ? saved : "inbox";
};
function selectTab(key) {
  setShared(UI_TAB_KEY, key);
  run("layout.select", { stack: "board-stack", child: key === "changes" ? "changes" : "board" });
}
const UI_RANGE_KEY = "harness.ui.statsRange.v1";
const UI_FROM_KEY = "harness.ui.fromDate.v1";
const UI_TO_KEY = "harness.ui.toDate.v1";
const UI_ISSUE_FILTER_KEY = "harness.ui.issueFilter.v1";
const UI_REPO_FILTER_KEY = "harness.ui.repoFilter.v1";
const UI_CHART_MODE_KEY = "harness.ui.chartMode.v1";
const stop = (_e, cx) => cx.stop_propagation();
const mono = () => settings().font_family || "JetBrains Mono";
const normQuery = (s) => String(s ?? "").trim().toLowerCase();
const matchesQuery = (q, fields) => {
  if (!q) return true;
  return fields.some((f) => String(f ?? "").toLowerCase().includes(q));
};
const issueLabelName = (lbl) => (typeof lbl === "string" ? lbl : String(lbl?.name ?? "")).trim();
function issueLabelTone(label, t) {
  const k = issueLabelName(label).toLowerCase();
  if (k === "bug" || k.startsWith("bug:") || k.startsWith("bug-") || k.startsWith("bug ")) {
    return { color: "#f28b82", bg: "#2a1919", border: "#522b2b" };
  }
  if (k.includes("security") || k.startsWith("sec:") || k.startsWith("cve")) {
    return { color: "#f472b6", bg: "#291622", border: "#522a43" };
  }
  if (k.includes("enhancement") || k === "feat" || k.startsWith("feat:") || k.startsWith("feat-") || k.includes("feature")) {
    return { color: "#60a5fa", bg: "#141f30", border: "#263e61" };
  }
  if (k === "docs" || k === "doc" || k.startsWith("doc:") || k.startsWith("docs:") || k.includes("documentation")) {
    return { color: "#5fd3bc", bg: "#122421", border: "#224741" };
  }
  if (k.startsWith("perf") || k.includes("performance")) {
    return { color: "#e6b45a", bg: "#251e12", border: "#4a3b20" };
  }
  return { color: t.muted, bg: t.raised, border: t.border };
}
function hasAntigravity(entry) {
  if (!entry) return false;
  if (String(entry.client ?? "").toLowerCase().includes("antigravity")) return true;
  return Array.isArray(entry.clients) && entry.clients.some((c) => String(c ?? "").toLowerCase().includes("antigravity"));
}
function renderAgyBadge(compact = false) {
  return h_flex().h(compact ? 16 : 17).px(compact ? 4 : 5).gap(3).flex_none().items_center().rounded(compact ? 3 : 4)
    .bg("#1d182d").border_1().border_color("#392e59")
    .child(image("icons/antigravity.svg").size(9).flex_none())
    .child(div().font_family(mono()).text_size(9.5).text_color("#A78BFA").child("agy"));
}
function normalizeToday(rec) {
  if (!rec || typeof rec !== "object") return null;
  const inp = Number(rec.input_tokens ?? rec.input ?? 0);
  const out = Number(rec.output_tokens ?? rec.output ?? 0);
  const total = rec.total != null ? Number(rec.total) : (inp + out);
  const rawCost = rec.cost_usd ?? rec.est_cost_usd;
  const cost = rawCost !== null && rawCost !== undefined && Number.isFinite(Number(rawCost)) ? Number(rawCost) : null;
  return {
    date: String(rec.date ?? ""),
    tokens: Number.isFinite(total) ? total : 0,
    cost_usd: cost,
    has_unpriced: Boolean(rec.has_unpriced),
    updated_at: String(rec.updated_at ?? ""),
  };
}
function reconcileToday(stateToday, usageToday) {
  const a = normalizeToday(stateToday);
  const b = normalizeToday(usageToday);
  if (!a) return b;
  if (!b) return a;
  if (a.date && b.date && a.date !== b.date) return a.date > b.date ? a : b;
  if (a.tokens !== b.tokens) return a.tokens > b.tokens ? a : b;
  if (a.updated_at && b.updated_at && a.updated_at !== b.updated_at) return a.updated_at > b.updated_at ? a : b;
  if (a.cost_usd == null && b.cost_usd != null) return b;
  return a;
}
function costTopTick(maxCost) {
  if (!Number.isFinite(maxCost) || maxCost <= 0) return 0;
  const steps = [0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 250, 500, 1000];
  for (const s of steps) {
    if (maxCost <= s) return s;
  }
  return Math.ceil(maxCost / 100) * 100;
}
function barPerSourceCost(d) {
  const raw = {
    claude: d.claude_cost_usd ?? d.claude_cost ?? null,
    gemini: d.gemini_cost_usd ?? d.gemini_cost ?? null,
    opencode: d.opencode_cost_usd ?? d.opencode_cost ?? null,
  };
  const hasAny = Object.values(raw).some((v) => v !== null && v !== undefined && Number.isFinite(Number(v)));
  return { hasAny, values: raw };
}
function barMetricValue(d, mode, agentFilter) {
  if (mode === "cost") {
    if (agentFilter) {
      const ps = barPerSourceCost(d);
      if (ps.hasAny) {
        const v = Number(ps.values[agentFilter] ?? 0);
        return Number.isFinite(v) ? Math.max(0, v) : 0;
      }
      const tot = Number(d.total ?? 0);
      const agTot = Number(d[`${agentFilter}_total`] ?? 0);
      if (tot > 0 && agTot === tot && d.est_cost_usd != null) return Math.max(0, Number(d.est_cost_usd));
      return 0;
    }
    const v = Number(d.est_cost_usd ?? 0);
    return Number.isFinite(v) ? Math.max(0, v) : 0;
  }
  if (agentFilter) {
    const v = Number(d[`${agentFilter}_total`] ?? 0);
    return Number.isFinite(v) ? Math.max(0, v) : 0;
  }
  const v = Number(d.total ?? 0);
  return Number.isFinite(v) ? Math.max(0, v) : 0;
}
const baseName = (p) => String(p ?? "").split("/").filter(Boolean).pop() || "";
const fmtPct = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? "—" : `${Number(v).toFixed(1)}%`);
const fmtNum = (n) => {
  const v = Number(n ?? 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
};
const fmtUsd = (v) => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return "—";
  const n = Number(v);
  if (n === 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
};
const fmtAgo = (iso) => {
  if (!iso) return "—";
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 0) return "now";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};
const shortDate = (d) => {
  const parts = String(d ?? "").split("-");
  return parts.length === 3 ? `${parts[1]}/${parts[2]}` : String(d ?? "");
};

const SOURCE_META = {
  claude: { label: "claude", color: "#E07A5F", bar: "#D97757", bg: "#261814", border: "#4d2e24", icon: "icons/claude.svg", tint: false },
  gemini: { label: "gemini", color: "#7AA8FF", bar: "#5B93F5", bg: "#141e30", border: "#273b61", icon: "icons/gemini.svg", tint: true },
  opencode: { label: "opencode", color: "#5FD3BC", bar: "#3EC1AA", bg: "#122421", border: "#224741", icon: "icons/opencode.svg", tint: true },
  agy: { label: "agy", color: "#A78BFA", bar: "#8B5CF6", bg: "#1d182d", border: "#392e59", icon: "icons/antigravity.svg", tint: false },
};
const sourceMeta = (src) => {
  const k = String(src ?? "").trim().toLowerCase();
  if (SOURCE_META[k]) return SOURCE_META[k];
  if (k.includes("claude")) return SOURCE_META.claude;
  if (k.includes("gemini")) return SOURCE_META.gemini;
  if (k.includes("opencode")) return SOURCE_META.opencode;
  if (k.includes("antigravity") || k === "agy") return SOURCE_META.agy;
  return { label: src || "agent", color: "#C9A5C2", bar: "#B48EAD", bg: "#211b20", border: "#423440", icon: "icons/agent.svg", tint: true };
};

const PROJECT_PALETTE = [
  { color: "#E6B45A", bg: "#251e12", border: "#4a3b20" },
  { color: "#60A5FA", bg: "#141f30", border: "#263e61" },
  { color: "#5FD3BC", bg: "#122421", border: "#224741" },
  { color: "#B895FA", bg: "#1e172d", border: "#3d2d5b" },
  { color: "#E8826B", bg: "#271916", border: "#4f312b" },
  { color: "#66C98E", bg: "#13251c", border: "#234a36" },
];
const projectTone = (name) => {
  let h = 0;
  const s = String(name ?? "");
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PROJECT_PALETTE[h % PROJECT_PALETTE.length];
};

function modelMeta(model, source) {
  const m = String(model ?? "").trim().toLowerCase();
  const isFree = m.includes("-free") || m.endsWith(":free");
  if (m.includes("claude")) {
    if (m.includes("opus")) return { color: "#E07A5F", bar: "#D97757", bg: "#261814", border: "#4d2e24", icon: "icons/claude.svg", tint: false, tier: "Opus", isFree };
    if (m.includes("sonnet")) return { color: "#F09458", bar: "#E88246", bg: "#271b13", border: "#4e3422", icon: "icons/claude.svg", tint: false, tier: "Sonnet", isFree };
    if (m.includes("haiku")) return { color: "#F5B971", bar: "#EBA956", bg: "#261e13", border: "#4d3c23", icon: "icons/claude.svg", tint: false, tier: "Haiku", isFree };
    return { ...SOURCE_META.claude, tier: null, isFree };
  }
  if (m.includes("gemini")) {
    if (m.includes("carbon") || m.includes("pro")) return { color: "#8B9BFF", bar: "#7485F8", bg: "#161a31", border: "#2e3766", icon: "icons/gemini.svg", tint: true, tier: m.includes("carbon") ? "Carbon" : "Pro", isFree };
    if (m.includes("neon")) return { color: "#60A5FA", bar: "#4A93F2", bg: "#141f30", border: "#263e61", icon: "icons/gemini.svg", tint: true, tier: "Neon", isFree };
    if (m.includes("helium")) return { color: "#4CC3F7", bar: "#33B3EB", bg: "#12232c", border: "#224457", icon: "icons/gemini.svg", tint: true, tier: "Helium", isFree };
    if (m.includes("hydrogen") || m.includes("flash")) return { color: "#38BDF8", bar: "#22AEEB", bg: "#11222b", border: "#1f4254", icon: "icons/gemini.svg", tint: true, tier: m.includes("hydrogen") ? "Hydrogen" : "Flash", isFree };
    return { ...SOURCE_META.gemini, tier: null, isFree };
  }
  if (m.includes("deepseek")) return { color: "#818CF8", bar: "#6B78F0", bg: "#181a30", border: "#303561", icon: "mods/harness-board/model-deepseek.svg", tint: true, tier: null, isFree };
  if (m.includes("glm")) return { color: "#34D399", bar: "#22BF87", bg: "#12251f", border: "#224a3d", icon: "mods/harness-board/model-glm.svg", tint: true, tier: null, isFree };
  if (m.includes("minimax")) return { color: "#F472B6", bar: "#EC5BA7", bg: "#291622", border: "#522a43", icon: "mods/harness-board/model-minimax.svg", tint: true, tier: null, isFree };
  if (m.startsWith("gpt") || m.startsWith("o1") || m.startsWith("o3") || m.startsWith("o4") || m.includes("codex")) {
    return { color: "#34D399", bar: "#22BF87", bg: "#12251f", border: "#224a3d", icon: "icons/codex.svg", tint: false, tier: null, isFree };
  }
  if (m.includes("grok")) return { color: "#FBBF24", bar: "#EAB308", bg: "#261f11", border: "#4f3f21", icon: "icons/grok.svg", tint: true, tier: null, isFree };
  if (m.includes("kimi")) return { color: "#C084FC", bar: "#A855F7", bg: "#20162c", border: "#422b59", icon: "icons/kimi.svg", tint: false, tier: null, isFree };
  if (m.includes("antigravity") || m.includes("agy")) return { ...SOURCE_META.agy, tier: null, isFree };
  return { ...sourceMeta(source), tier: null, isFree };
}

function renderIconTile(meta, size = 22, iconSize = 13) {
  const glyph = meta.tint
    ? svg(meta.icon).size(iconSize).flex_none().text_color(meta.color)
    : image(meta.icon).size(iconSize).flex_none();
  return h_flex().size(size).flex_none().items_center().justify_center().rounded(5)
    .bg(meta.bg).border_1().border_color(meta.border)
    .child(glyph);
}

function renderMiniIcon(meta, iconSize = 11) {
  return meta.tint
    ? svg(meta.icon).size(iconSize).flex_none().text_color(meta.color)
    : image(meta.icon).size(iconSize).flex_none();
}

function hitTone(pct) {
  const v = pct === null || pct === undefined ? NaN : Number(pct);
  if (!Number.isFinite(v) || v <= 0) return { color: "#858585", bg: "#191919", border: "#292929" };
  if (v >= 70) return { color: "#74c995", bg: "#13241a", border: "#234733" };
  if (v >= 40) return { color: "#7dc4bd", bg: "#122321", border: "#224340" };
  return { color: "#e6b45a", bg: "#251e12", border: "#47381f" };
}

function renderHitBadge(pct) {
  const ht = hitTone(pct);
  return h_flex().h(17).px(5).flex_none().items_center().rounded(4)
    .bg(ht.bg).border_1().border_color(ht.border)
    .font_family(mono()).text_size(10).text_color(ht.color)
    .child(`hit ${fmtPct(pct)}`);
}

function distributeSegmentHeights(entries, barH, fallbackColor) {
  if (barH <= 0) return [];
  if (entries.length === 0) return [["fallback", barH, fallbackColor]];
  const sum = entries.reduce((acc, [, v]) => acc + v, 0);
  if (sum <= 0) return [["fallback", barH, fallbackColor]];
  if (entries.length === 1) return [[entries[0][0], barH, entries[0][2] ?? sourceMeta(entries[0][0]).bar]];
  const minSeg = barH >= entries.length * 2 ? 2 : 1;
  const raw = entries.map(([k, v, c]) => ({ k, c: c ?? sourceMeta(k).bar, exact: (v / sum) * barH }));
  const segs = raw.map((r) => ({ k: r.k, c: r.c, h: Math.max(minSeg, Math.floor(r.exact)), rem: r.exact - Math.floor(r.exact) }));
  let used = segs.reduce((acc, s) => acc + s.h, 0);
  while (used > barH) {
    const big = [...segs].sort((a, b) => b.h - a.h)[0];
    if (big.h <= 1) break;
    big.h -= 1;
    used -= 1;
  }
  while (used < barH) {
    const best = [...segs].sort((a, b) => b.rem - a.rem)[0];
    best.h += 1;
    best.rem = -1;
    used += 1;
  }
  return segs.map((s) => [s.k, s.h, s.c]);
}

function stackedBarSegments(d, barH, mode = "tokens", agentFilter = null) {
  const val = barMetricValue(d, mode, agentFilter);
  if (barH <= 0 || val <= 0) return [];
  if (mode === "cost") {
    const fallbackCol = d.has_unpriced || !d.has_cost ? "#e6b45a" : "#34D399";
    if (agentFilter) return [[agentFilter, barH, sourceMeta(agentFilter).bar]];
    const ps = barPerSourceCost(d);
    if (ps.hasAny) {
      const entries = [
        ["claude", Number(ps.values.claude ?? 0), sourceMeta("claude").bar],
        ["gemini", Number(ps.values.gemini ?? 0), sourceMeta("gemini").bar],
        ["opencode", Number(ps.values.opencode ?? 0), sourceMeta("opencode").bar],
      ].filter(([, v]) => v > 0);
      return distributeSegmentHeights(entries, barH, fallbackCol);
    }
    return [["cost", barH, fallbackCol]];
  }
  if (agentFilter) return [[agentFilter, barH, sourceMeta(agentFilter).bar]];
  const entries = [
    ["claude", Number(d.claude_total ?? 0), sourceMeta("claude").bar],
    ["gemini", Number(d.gemini_total ?? 0), sourceMeta("gemini").bar],
    ["opencode", Number(d.opencode_total ?? 0), sourceMeta("opencode").bar],
  ].filter(([, v]) => v > 0);
  return distributeSegmentHeights(entries, barH, "#d99b38");
}

function findCoordinator() {
  const terms = terminals();
  return terms.find((x) => x.state === "live" && (x.labels?.["harness.role"] === "coordinator" || x.name === "stella" || x.name === "coordinator" || x.template === "stella" || x.template === "coordinator")) ?? null;
}

export default class HarnessBoard extends View {
  init(_props, cx) {
    this.role = blockProps()?.role ?? "body";
    this.handle = cx.focus_handle();
    if (this.role === "tabs") {
      if (checking()) return;
      cx.spawn(async (cx) => {
        for (;;) {
          const cmd = await nextCommand();
          if (cmd === "focus") this.handle.focus();
          else if (cmd?.startsWith("tab:") && TABS.includes(cmd.slice(4))) selectTab(cmd.slice(4));
          cx.notify();
        }
      });
      return;
    }
    const savedRange = String(shared(UI_RANGE_KEY) ?? "14d");
    const savedChartMode = String(shared(UI_CHART_MODE_KEY) ?? "tokens");
    const savedIssueFilter = String(shared(UI_ISSUE_FILTER_KEY) ?? "all");
    const savedRepoFilter = String(shared(UI_REPO_FILTER_KEY) ?? "all");
    this.issueFilter = ["all", "assigned", "created", "stale"].includes(savedIssueFilter) ? savedIssueFilter : "all";
    this.repoFilter = savedRepoFilter || "all";
    this.statsRange = RANGES.some(([k]) => k === savedRange) ? savedRange : "14d";
    this.chartMode = savedChartMode === "cost" ? "cost" : "tokens";
    this.statsFilter = null;
    this.workersExpanded = false;
    this.customOpen = false;
    this.budgetOpen = false;
    this.selectedBar = null;
    this.openAssignKey = null;
    this.statsScanning = false;
    this.exporting = null;
    this.state = null;
    this.loading = false;
    this.syncing = false;
    this.notice = null;
    this.width = 468;
    this.refreshKey = 0;
    this.ideaInput = InputState.new({ placeholder: "Capture an idea or task for Coordinator…" });
    this.ideaInput.on("submit", (_e, cx) => this.submitIdea(cx));
    this.inboxSearch = InputState.new({ placeholder: "Filter inbox…" });
    this.inboxSearch.on("change", (_e, cx) => cx.notify());
    this.kanbanSearch = InputState.new({ placeholder: "Filter workers…" });
    this.kanbanSearch.on("change", (_e, cx) => cx.notify());
    this.issuesSearch = InputState.new({ placeholder: "Filter issues…" });
    this.issuesSearch.on("change", (_e, cx) => cx.notify());
    this.budgetInput = InputState.new({ placeholder: "e.g. 25 (0 removes it)" });
    this.budgetInput.on("submit", (_e, cx) => this.saveBudget(cx));
    this.fromInput = InputState.new({ placeholder: "YYYY-MM-DD" });
    this.toInput = InputState.new({ placeholder: "YYYY-MM-DD" });
    const savedFrom = String(shared(UI_FROM_KEY) ?? "");
    const savedTo = String(shared(UI_TO_KEY) ?? "");
    if (savedFrom) this.fromInput.set_value(savedFrom);
    if (savedTo) this.toInput.set_value(savedTo);
    this.fromInput.on("submit", (_e, cx) => this.applyCustomRange(cx));
    this.toInput.on("submit", (_e, cx) => this.applyCustomRange(cx));

    if (checking()) return;
    this.load(cx);
    this.scanStats(cx, true);
    cx.timer.every(120000, (cx) => {
      if (appWindow()?.visible === false) return;
      this.syncGh(cx, true);
    });
    this.watch = null;
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          this.watch = watchFolder(STORE());
          const changed = await this.watch;
          if (!changed || !changed.length) break;
          this.load(cx);
        }
      } catch {
        // Ignore when unavailable.
      }
    });
    cx.spawn(async (cx) => {
      for (;;) {
        const cmd = await nextCommand();
        if (cmd === "focus") this.handle.focus();
        else if (cmd?.startsWith("tab:") && TABS.includes(cmd.slice(4))) selectTab(cmd.slice(4));
        cx.notify();
      }
    });
  }

  async close() {
    if (this.watch && typeof this.watch.cancel === "function") {
      this.watch.cancel();
      this.watch = null;
    }
  }

  bumpRefresh() {
    setShared(REFRESH_KEY, Number(shared(REFRESH_KEY) ?? 0) + 1);
  }

  say(text, kind = "info", cx) {
    this.notice = { text, kind, at: Date.now() };
    cx.notify();
    cx.spawn(async (cx) => {
      const at = this.notice?.at;
      await cx.sleep(4500);
      if (this.notice?.at === at) { this.notice = null; cx.notify(); }
    });
  }

  load(cx) {
    if (this.loading) return;
    this.loading = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec(CTL(), ["state"], { timeout: 10000 });
        if (r.code === 0 && r.stdout) this.state = JSON.parse(r.stdout);
      } finally {
        this.loading = false;
        cx.notify();
      }
    });
  }

  usageArgs() {
    if (this.statsRange === "custom") {
      const f = this.fromInput.value().trim();
      const t = this.toInput.value().trim();
      const args = ["usage-scan"];
      if (/^\d{4}-\d{2}-\d{2}$/.test(f)) args.push("--from", f);
      if (/^\d{4}-\d{2}-\d{2}$/.test(t)) args.push("--to", t);
      return args.length > 1 ? args : ["usage-scan", "--range", "14d"];
    }
    return ["usage-scan", "--range", this.statsRange || "14d"];
  }

  scanStats(cx, silent = false) {
    if (this.statsScanning) return;
    this.statsScanning = true;
    if (!silent) cx.notify();
    cx.spawn(async (cx) => {
      try {
        const sr = await exec(CTL(), this.usageArgs(), { timeout: 30000 });
        if (sr.code !== 0) {
          if (!silent) this.say(sr.stderr || "Invalid date range (use YYYY-MM-DD)", "error", cx);
          return;
        }
        const r = await exec(CTL(), ["state"], { timeout: 10000 });
        if (r.code === 0 && r.stdout) this.state = JSON.parse(r.stdout);
      } catch (e) {
        if (!silent) this.say(String(e?.message ?? e), "error", cx);
      } finally {
        this.statsScanning = false;
        cx.notify();
      }
    });
  }

  pickStatsRange(range, cx) {
    if (range === "custom") {
      this.customOpen = !this.customOpen;
      if (this.customOpen && !this.fromInput.value() && this.state?.usage?.from_date) {
        this.fromInput.set_value(this.state.usage.from_date);
      }
      if (this.customOpen && !this.toInput.value() && this.state?.usage?.to_date) {
        this.toInput.set_value(this.state.usage.to_date);
      }
      cx.notify();
      return;
    }
    this.statsRange = range;
    this.customOpen = false;
    this.selectedBar = null;
    setShared(UI_RANGE_KEY, range);
    this.scanStats(cx, false);
  }

  applyCustomRange(cx) {
    const f = this.fromInput.value().trim();
    const t = this.toInput.value().trim();
    if ((f && !/^\d{4}-\d{2}-\d{2}$/.test(f)) || (t && !/^\d{4}-\d{2}-\d{2}$/.test(t)) || (!f && !t)) {
      this.say("Use YYYY-MM-DD format for From/To", "error", cx);
      return;
    }
    this.statsRange = "custom";
    this.selectedBar = null;
    setShared(UI_RANGE_KEY, "custom");
    setShared(UI_FROM_KEY, f);
    setShared(UI_TO_KEY, t);
    this.scanStats(cx, false);
  }

  saveBudget(cx) {
    const raw = this.budgetInput.value().trim().replace(/^\$/, "");
    const usd = Number(raw);
    if (raw === "" || !Number.isFinite(usd) || usd < 0) {
      this.say("Enter a daily budget in USD, or 0 to remove it", "error", cx);
      return;
    }
    cx.spawn(async (cx) => {
      const r = await exec(CTL(), ["set-budget", String(usd)]);
      if (r.code !== 0) { this.say(r.stderr.trim() || "Could not save the budget", "error", cx); return; }
      this.budgetOpen = false;
      this.say(usd > 0 ? `Daily budget set to ${fmtUsd(usd)}` : "Daily budget removed", "done", cx);
      this.bumpRefresh();
      this.load(cx);
    });
  }

  exportUsage(fmt, copy, cx) {
    if (this.exporting) return;
    this.exporting = fmt;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const args = ["usage-export", "--format", fmt];
        if (copy) args.push("--copy");
        const r = await exec(CTL(), args, { timeout: 15000 });
        if (r.code !== 0) {
          this.say(r.stderr || "Export failed", "error", cx);
          return;
        }
        const info = JSON.parse(r.stdout || "{}");
        if (copy && info.copied) this.say(`Copied ${fmt.toUpperCase()} summary & saved`, "done", cx);
        else if (info.path) this.say(`Saved ${baseName(info.path)}`, "done", cx);
        else this.say(`Exported ${fmt.toUpperCase()}`, "done", cx);
      } catch (e) {
        this.say(String(e?.message ?? e), "error", cx);
      } finally {
        this.exporting = null;
        cx.notify();
      }
    });
  }

  openPricingEditor(model = "") {
    openOverlay({
      mod: "harness-detail",
      kind: "dialog",
      frame: "none",
      width: 620,
      height: 580,
      props: { role: "pricing-editor", model },
    });
  }

  deleteInbox(id, cx) {
    cx.spawn(async (cx) => {
      const r = await exec(CTL(), ["inbox-delete", "--id", id]);
      if (r.code !== 0) {
        this.say("Failed to dismiss inbox item", "error", cx);
        return;
      }
      this.say("Removed from Inbox", "info", cx);
      this.bumpRefresh();
      this.load(cx);
    });
  }

  syncGh(cx, silent = false) {
    if (this.syncing) return;
    this.syncing = true;
    if (!silent) cx.notify();
    cx.spawn(async (cx) => {
      try {
        await exec(CTL(), ["gh-sync"], { timeout: 30000 });
        await exec(CTL(), this.usageArgs(), { timeout: 30000 });
        const r = await exec(CTL(), ["state"], { timeout: 10000 });
        if (r.code === 0 && r.stdout) this.state = JSON.parse(r.stdout);
        this.bumpRefresh();
        if (!silent) this.say("Synced GitHub & local usage logs", "done", cx);
      } catch (e) {
        if (!silent) this.say(String(e?.message ?? e), "error", cx);
      } finally {
        this.syncing = false;
        cx.notify();
      }
    });
  }

  submitIdea(cx) {
    const text = this.ideaInput.value().trim();
    if (!text) return;
    this.ideaInput.set_value("");
    cx.spawn(async (cx) => {
      const title = text.length > 72 ? `${text.slice(0, 72)}…` : text;
      const r = await exec(CTL(), [
        "inbox-add", "--source", "idea", "--title", title, "--context", text,
        "--options-json", JSON.stringify([
          { id: "research", label: "Research first" },
          { id: "execute", label: "Start now" },
        ]),
      ]);
      if (r.code !== 0) { this.say("Failed to save inbox item", "error", cx); return; }
      const item = JSON.parse(r.stdout || "{}");
      const coord = findCoordinator();
      if (coord) {
        await hc(["send", coord.address, `New inbox item ${item.id}: "${text}". Enrich its context/options via harnessctl inbox-add --id ${item.id} or ask if unclear.`]);
        this.say("Added to Inbox & sent to Stella", "done", cx);
      } else {
        this.say("Saved to Inbox (start Stella to dispatch)", "info", cx);
      }
      this.bumpRefresh();
      this.load(cx);
    });
  }

  dispatchOption(item, choiceLabel, cx) {
    cx.spawn(async (cx) => {
      const coord = findCoordinator();
      if (!coord) {
        this.say("Start Stella first to dispatch", "error", cx);
        return;
      }
      await exec(CTL(), ["inbox-resolve", "--id", item.id, "--status", "dispatched", "--choice", choiceLabel]);
      const ref = item.source_ref ? ` (${item.source_ref})` : "";
      const target = item.worker_id ? ` [worker: ${item.worker_id}]` : "";
      await hc(["send", coord.address, `Inbox decision for ${item.id}${ref}${target}: "${item.title}" -> Selected: "${choiceLabel}". Proceed and update harnessctl.`]);
      this.say(`Dispatched "${choiceLabel}" to Stella`, "done", cx);
      this.bumpRefresh();
      this.load(cx);
    });
  }

  findWorkerTerm(workerId) {
    if (!workerId) return null;
    if (workerId === "stella" || workerId === "coordinator") return findCoordinator();
    return terminals().find((x) => x.state === "live" && (x.labels?.["harness.worker_id"] === workerId || x.name === workerId || x.template === workerId)) ?? null;
  }

  assignTargets() {
    const coordName = this.state?.config?.coordinator_name || "Stella";
    const roster = Array.isArray(this.state?.config?.roster) ? this.state.config.roster : [];
    return [{ id: "stella", name: coordName, specialty: "coord" }, ...roster.map((r) => ({ id: r.id, name: r.name, specialty: r.specialty }))];
  }

  sendGhItem(kind, item, targetId, targetName, cx) {
    const tId = targetId || (kind === "pr" ? "claire" : "stella");
    const tName = targetName || (kind === "pr" ? "Claire" : (this.state?.config?.coordinator_name || "Stella"));
    this.openAssignKey = null;
    cx.spawn(async (cx) => {
      const ref = `${item.repo}#${item.number}`;
      const r = await exec(CTL(), [
        "inbox-add", "--source", kind === "pr" ? "github-pr" : "github-issue",
        "--source-ref", ref, "--project", item.repo.split("/").pop() || "",
        "--worker-id", tId,
        "--title", `${kind === "pr" ? "PR" : "Issue"} #${item.number}: ${item.title}`,
        "--context", item.url,
        "--options-json", JSON.stringify(kind === "pr"
          ? [{ id: "review", label: "Review PR" }, { id: "summarize", label: "Summarize diff" }]
          : [{ id: "work", label: "Work on issue" }, { id: "triage", label: "Triage & plan" }]),
      ]);
      const saved = r.code === 0 ? JSON.parse(r.stdout || "{}") : null;
      const directTerm = this.findWorkerTerm(tId);
      const coord = findCoordinator();
      const actionText = kind === "pr"
        ? `Review requested PR ${ref} (${item.url}) "${item.title}". Summarize findings and risks.`
        : `Work on GitHub issue ${ref} (${item.url}) "${item.title}". Track progress in Kanban.`;
      if (directTerm) {
        await hc(["send", directTerm.address, actionText]);
        await exec(CTL(), ["worker-upsert", "--id", directTerm.address, "--kanban-col", "in_progress", "--summary", `${kind === "pr" ? "PR" : "Issue"} ${ref}: ${item.title}`, "--prompt", actionText, "--prompt-from", "user", "--lineage-event", kind === "pr" ? "assign_pr" : "assign_issue", "--lineage-actor", "user", "--lineage-ref", ref]);
        if (saved?.id) await exec(CTL(), ["inbox-resolve", "--id", saved.id, "--status", "dispatched", "--choice", `Assigned → ${tName}`]);
        this.say(`Sent ${ref} directly to ${tName}`, "done", cx);
      } else if (coord) {
        await hc(["send", coord.address, `[worker: ${tId} (${tName})] ${actionText} Start or route to ${tName} (${tId}).`]);
        if (saved?.id) await exec(CTL(), ["inbox-resolve", "--id", saved.id, "--status", "dispatched", "--choice", `Queued via Stella → ${tName}`]);
        this.say(`Sent ${ref} to Stella for ${tName}`, "done", cx);
      } else {
        this.say(`Queued ${ref} for ${tName} in Inbox (start Stella or ${tName})`, "info", cx);
      }
      this.bumpRefresh();
      this.load(cx);
    });
  }

  openUrl(url) {
    if (!url) return;
    exec("xdg-open", [url])
      .then((r) => {
        if (r && r.code !== 0) exec("open", [url]).catch(() => {});
      })
      .catch(() => {
        exec("open", [url]).catch(() => {});
      });
  }

  toggleStatsFilter(kind, value, source, cx) {
    const cur = this.statsFilter;
    if (cur && cur.kind === kind && cur.value === value && (kind !== "model" || cur.source === source)) {
      this.statsFilter = null;
    } else {
      this.statsFilter = source ? { kind, value, source } : { kind, value };
    }
    cx.notify();
  }

  renderSearchBar(t, idPrefix, inputState, rightLabel = "") {
    const hasVal = inputState.value().length > 0;
    return h_flex().flex_none().gap(8).items_center()
      .child(
        h_flex().flex_1().min_w(0).h(28).px(8).gap(6).items_center().rounded(5)
          .border_1().border_color(t.input).bg(t.background)
          .child(svg("mods/workspace-chrome/search.svg").size(12).flex_none().text_color(t.dim))
          .child(Input.new(inputState).flex_1().min_w(0).h_full().text_size(12).text_color(t.foreground))
          .when(hasVal, (el) =>
            el.child(
              h_flex().id(`${idPrefix}-clr`).size(18).flex_none().items_center().justify_center().rounded(3)
                .cursor_pointer().hover((s) => s.bg(t.hover))
                .on_mouse_down("left", stop)
                .on_click((_e, cx) => { inputState.set_value(""); cx.notify(); })
                .child(svg("mods/workspace-chrome/x.svg").size(10).text_color(t.dim))
            )
          )
      )
      .when(Boolean(rightLabel), (el) =>
        el.child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(rightLabel))
      );
  }

  openDetail(worker) {
    openOverlay({
      mod: "harness-detail",
      kind: "dialog",
      frame: "none",
      width: 760,
      height: 580,
      props: {
        role: "detail",
        workerId: worker.id,
        workerName: worker.project || worker.name || worker.id,
        cwd: worker.cwd || "",
        liveStatus: worker.status || "idle",
        taskId: worker.task_id || null,
        isCoordinator: false,
      },
    });
  }

  sourceBadge(t, src) {
    const label = { worker: "worker", "github-pr": "PR", "github-issue": "issue", idea: "idea" }[src] ?? src;
    const isUrgent = src === "worker";
    return h_flex().h(18).px(6).flex_none().items_center().rounded(4)
      .bg(isUrgent ? "#2a1b1a" : t.raised)
      .text_size(11).text_color(isUrgent ? t.blocked : t.muted)
      .child(label);
  }

  renderInbox(t, inbox) {
    const q = normQuery(this.inboxSearch.value());
    const matchInbox = (it) => matchesQuery(q, [it.title, it.context, it.project, it.source_ref, it.source, it.id, it.worker_id, it.choice]);
    const filtered = inbox.filter(matchInbox);
    const pending = filtered.filter((i) => i.status === "pending");
    const recent = filtered.filter((i) => i.status !== "pending").slice(0, 6);

    const card = (it) =>
      v_flex().id(`inb-${it.id}`).p(12).gap(8).rounded(6).border_1().border_color(it.source === "worker" && it.status === "pending" ? "#472928" : t.border).bg(t.surface)
        .child(
          h_flex().gap(8).items_center()
            .child(this.sourceBadge(t, it.source))
            .when(Boolean(it.project || it.source_ref), (el) =>
              el.child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11).text_color(t.dim).child(it.source_ref || it.project))
            )
            .when(!it.project && !it.source_ref, (el) => el.child(div().flex_1()))
            .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(fmtAgo(it.ts)))
            .child(
              h_flex().id(`inb-del-${it.id}`).size(20).flex_none().items_center().justify_center().rounded(4)
                .text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.blocked))
                .on_mouse_down("left", stop)
                .on_click((_e, cx) => this.deleteInbox(it.id, cx))
                .child(svg("mods/workspace-chrome/x.svg").size(11))
            )
        )
        .child(div().text_size(13.5).font_medium().text_color(t.foreground).child(it.title || it.id))
        .when(Boolean(it.context && it.context !== it.title), (el) =>
          el.child(div().text_size(12.5).text_color(t.muted).child(it.context))
        )
        .when(it.status === "pending" && (it.options?.length ?? 0) > 0, (el) =>
          el.child(
            h_flex().gap(6).flex_wrap().children(
              it.options.map((opt, idx) => {
                const primary = idx === 0;
                return h_flex().id(`opt-${it.id}-${opt.id}`).h(26).px(10).items_center().rounded(5)
                  .bg(primary ? t.solid : t.raised)
                  .when(!primary, (x) => x.border_1().border_color(t.input))
                  .text_size(12).font_medium().text_color(primary ? t.solid_foreground : t.foreground)
                  .cursor_pointer().hover((s) => s.opacity(0.86))
                  .on_mouse_down("left", stop)
                  .on_click((_e, cx) => this.dispatchOption(it, opt.label, cx))
                  .child(opt.label);
              })
            )
          )
        )
        .when(it.status !== "pending", (el) =>
          el.child(
            h_flex().gap(6).items_center()
              .child(div().text_size(11.5).text_color(t.done).child(it.status === "dispatched" ? `Sent: ${it.choice || "ok"}` : "Resolved"))
          )
        );

    return v_flex().flex_1().min_h(0)
      .child(
        h_flex().flex_none().px(14).py(12).gap(8).items_center().border_b(1).border_color(t.border)
          .child(
            h_flex().flex_1().min_w(0).h(32).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.background)
              .child(Input.new(this.ideaInput).flex_1().min_w(0).h_full().text_size(12.5).text_color(t.foreground))
          )
          .child(
            h_flex().id("inb-send").h(32).px(12).flex_none().items_center().rounded(6).bg(t.solid)
              .text_size(12).font_semibold().text_color(t.solid_foreground).cursor_pointer()
              .hover((s) => s.opacity(0.88)).on_mouse_down("left", stop).on_click((_e, cx) => this.submitIdea(cx))
              .child("Add")
          )
      )
      .child(
        div().flex_none().px(14).py(8).border_b(1).border_color(t.border)
          .child(this.renderSearchBar(t, "inb-q", this.inboxSearch, q ? `${filtered.length}/${inbox.length}` : ""))
      )
      .child(
        div().id("inbox-scroll").flex_1().min_h(0).overflow_y_scrollbar()
          .child(
            v_flex().p(14).gap(10)
              .child(div().text_size(12).text_color(t.muted).child(`Pending decisions · ${pending.length}`))
              .when(pending.length === 0, (el) =>
                el.child(
                  div().p(14).rounded(6).border_1().border_color(t.border).text_size(12.5).text_color(t.dim)
                    .child(q ? `No pending items match "${this.inboxSearch.value().trim()}".` : "Queue is clear. Capture an idea above or wait for Coordinator escalations.")
                )
              )
              .children(pending.map(card))
              .when(recent.length > 0, (el) =>
                el.child(div().pt(8).text_size(12).text_color(t.dim).child(`Recent · ${recent.length}`))
                  .children(recent.map(card))
              )
          )
      );
  }

  renderKanban(t) {
    const liveTerms = terminals().filter((x) => x.state === "live" && ["worker", "coordinator"].includes(x.labels?.["harness.role"]));
    const liveById = new Map(liveTerms.map((x) => [x.address, x]));
    const stored = this.state?.workers ?? [];
    const seen = new Set();
    const cards = [];

    for (const w of stored) {
      seen.add(w.id);
      const lt = liveById.get(w.id);
      const status = lt?.status && lt.status !== "none" ? lt.status : null;
      const col = status === "blocked" || status === "error" ? "blocked" : (status === "working" ? "in_progress" : (status === "done" ? "done" : (w.kanban_col || "queued")));
      cards.push({ ...w, status: status || (col === "done" ? "done" : "idle"), col, live: Boolean(lt) });
    }
    for (const lt of liveTerms) {
      if (seen.has(lt.address)) continue;
      const st = lt.status && lt.status !== "none" ? lt.status : "idle";
      const col = st === "blocked" || st === "error" ? "blocked" : (st === "working" ? "in_progress" : (st === "done" ? "done" : "queued"));
      cards.push({ id: lt.address, name: lt.name || lt.address, project: lt.labels?.["harness.project"] || lt.name || lt.address, cwd: lt.foreground?.cwd || lt.cwd || "", summary: "", status: st, col, live: true });
    }

    const liveCount = cards.filter((c) => c.live).length;
    const doneCount = cards.filter((c) => c.col === "done").length;
    const q = normQuery(this.kanbanSearch.value());
    const visibleCards = q
      ? cards.filter((c) => matchesQuery(q, [c.project, c.name, c.id, c.summary, c.release_state, c.col, c.status]))
      : cards;
    const summaryLabel = q ? `${visibleCards.length}/${cards.length} · ${doneCount} done` : `${liveCount} live · ${doneCount} done`;

    const cols = [
      ["blocked", "Blocked", t.blocked],
      ["in_progress", "In Progress", t.working],
      ["queued", "Queued", t.muted],
      ["done", "Done", t.done],
    ];
    const wide = this.width >= 720;

    const cardEl = (c) =>
      v_flex().id(`kb-${c.id}`).p(10).gap(4).rounded(6).border_1().border_color(t.border).bg(t.surface)
        .cursor_pointer().hover((s) => s.border_color(t.input).bg(t.hover))
        .on_mouse_down("left", stop).on_click(() => this.openDetail(c))
        .child(
          h_flex().gap(6).items_center()
            .child(div().flex_1().min_w(0).truncate().text_size(13).font_medium().text_color(t.foreground).child(c.project || c.name))
            .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(c.id))
        )
        .when(Boolean(c.summary), (el) => el.child(div().truncate().text_size(12).text_color(t.muted).child(c.summary)))
        .child(
          h_flex().gap(8).items_center()
            .child(div().text_size(11).text_color(t.dim).child(c.live ? "live" : "archived"))
            .when(c.usage?.cost_usd != null, (el) =>
              el.child(div().font_family(mono()).text_size(11).text_color(t.muted).child(`${fmtUsd(c.usage.cost_usd)}${c.usage.has_unpriced ? "+" : ""}`))
            )
            .when(c.release_state && c.release_state !== "none", (el) =>
              el.child(div().font_family(mono()).text_size(11).text_color(t.dim).child(c.release_state))
            )
        );

    const lane = ([key, label, dotColor]) => {
      const list = visibleCards.filter((c) => c.col === key);
      return v_flex().when(wide, (el) => el.flex_1().min_w(0)).gap(8)
        .child(
          h_flex().gap(7).items_center().pb(4).border_b(1).border_color(t.border)
            .child(div().w(6).h(6).rounded_full().bg(dotColor))
            .child(div().flex_1().text_size(12).font_medium().text_color(t.foreground).child(label))
            .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(String(list.length)))
        )
        .when(list.length === 0, (el) =>
          el.child(div().px(8).py(8).text_size(12).text_color(t.dim).child("—"))
        )
        .children(list.map(cardEl));
    };

    return v_flex().flex_1().min_h(0)
      .child(
        div().flex_none().px(14).py(9).border_b(1).border_color(t.border)
          .child(this.renderSearchBar(t, "kb-q", this.kanbanSearch, summaryLabel))
      )
      .child(
        div().id("kanban-scroll").flex_1().min_h(0).overflow_y_scrollbar()
          .child(
            q && visibleCards.length === 0
              ? v_flex().p(14).child(div().p(14).rounded(6).border_1().border_color(t.border).text_size(12.5).text_color(t.dim).child(`No workers match "${this.kanbanSearch.value().trim()}".`))
              : (wide ? h_flex().items_start() : v_flex()).p(14).gap(16)
                  .children(cols.map(lane))
          )
      );
  }

  repoOptions(items) {
    const activeRepo = baseName(spaces().find((s) => s.active)?.folder || "").toLowerCase();
    const seen = new Set();
    for (const it of items) {
      if (it.repo) seen.add(it.repo);
    }
    const list = [...seen].sort((a, b) => {
      const am = activeRepo && (a.split("/").pop() || "").toLowerCase() === activeRepo;
      const bm = activeRepo && (b.split("/").pop() || "").toLowerCase() === activeRepo;
      if (am !== bm) return am ? -1 : 1;
      return a.localeCompare(b);
    });
    if (this.repoFilter !== "all" && !seen.has(this.repoFilter)) list.unshift(this.repoFilter);
    return list;
  }

  renderRepoStrip(t, items, idPrefix) {
    const repos = this.repoOptions(items);
    if (repos.length <= 1 && this.repoFilter === "all") return null;
    const pill = (k, label) => {
      const on = this.repoFilter === k;
      return h_flex().id(`${idPrefix}-${k.replace(/[^a-zA-Z0-9_-]/g, "_")}`).h(22).px(8).flex_none().items_center().rounded(4)
        .bg(on ? t.selected : t.chrome)
        .border_1().border_color(on ? t.accent : t.border)
        .font_family(mono()).text_size(10.5).text_color(on ? t.foreground : t.dim)
        .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => {
          this.repoFilter = k;
          setShared(UI_REPO_FILTER_KEY, k);
          cx.notify();
        })
        .child(label);
    };
    return h_flex().flex_none().px(14).pb(9).gap(5).items_center().flex_wrap()
      .child(pill("all", "All repos"))
      .children(repos.map((r) => pill(r, r.split("/").pop() || r)));
  }

  renderAssignPicker(t, kind, item, key) {
    if (this.openAssignKey !== key) return null;
    const targets = this.assignTargets();
    return h_flex().pt(4).gap(5).flex_wrap().children(targets.map((tgt) => {
      const live = Boolean(this.findWorkerTerm(tgt.id));
      return h_flex().id(`asg-${key}-${tgt.id}`).h(22).px(7).gap(4).items_center().rounded(4)
        .border_1().border_color(live ? t.accent : t.border)
        .bg(live ? "#241d12" : t.background)
        .text_size(11).text_color(live ? t.foreground : t.muted)
        .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => this.sendGhItem(kind, item, tgt.id, tgt.name, cx))
        .when(live, (el) => el.child(div().w(5).h(5).rounded_full().bg(t.working)))
        .child(tgt.name);
    }));
  }

  renderPRs(t, gh) {
    const all = gh?.prs ?? [];
    const prs = this.repoFilter === "all" ? all : all.filter((p) => p.repo === this.repoFilter);
    const repoStrip = this.renderRepoStrip(t, all, "prr");
    return v_flex().flex_1().min_h(0)
      .when(Boolean(repoStrip), (el) => el.child(div().pt(10).child(repoStrip)))
      .child(
        div().id("pr-scroll").flex_1().min_h(0).overflow_y_scrollbar()
          .child(
            v_flex().p(14).gap(10)
              .when(Boolean(gh?.error), (el) =>
                el.child(div().p(10).rounded(6).border_1().border_color("#472928").bg("#1f1414").text_size(12).text_color(t.blocked).child(gh.error))
              )
              .when(prs.length === 0, (el) =>
                el.child(div().p(14).rounded(6).border_1().border_color(t.border).text_size(12.5).text_color(t.dim).child(this.repoFilter === "all" ? "No open pull requests awaiting your review." : "No open pull requests for this repo."))
              )
              .children(prs.map((p) => {
                const akey = `pr-${p.repo.replace(/[^a-zA-Z0-9_-]/g, "_")}-${p.number}`;
                const picker = this.renderAssignPicker(t, "pr", p, akey);
                return v_flex().id(akey).p(12).gap(6).rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(
                    h_flex().gap(8).items_center()
                      .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11.5).text_color(t.dim).child(`${p.repo}#${p.number}`))
                      .when(p.draft, (el) => el.child(div().text_size(11).text_color(t.dim).child("draft")))
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(fmtAgo(p.updated_at)))
                  )
                  .child(div().text_size(13).font_medium().text_color(t.foreground).child(p.title))
                  .child(
                    h_flex().gap(6).pt(2).flex_wrap()
                      .child(
                        h_flex().id(`pr-send-${p.number}`).h(26).px(10).items_center().rounded(5).bg(t.solid)
                          .text_size(12).font_medium().text_color(t.solid_foreground).cursor_pointer()
                          .hover((s) => s.opacity(0.88)).on_mouse_down("left", stop)
                          .on_click((_e, cx) => this.sendGhItem("pr", p, "claire", "Claire", cx))
                          .child("Review → Claire")
                      )
                      .child(
                        h_flex().id(`pr-asg-${p.number}`).h(26).px(9).items_center().rounded(5)
                          .border_1().border_color(this.openAssignKey === akey ? t.accent : t.input)
                          .text_size(11.5).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
                          .on_mouse_down("left", stop)
                          .on_click((_e, cx) => { this.openAssignKey = this.openAssignKey === akey ? null : akey; cx.notify(); })
                          .child("Assign…")
                      )
                      .child(
                        h_flex().id(`pr-open-${p.number}`).h(26).px(10).items_center().rounded(5).border_1().border_color(t.input)
                          .text_size(12).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
                          .on_mouse_down("left", stop).on_click(() => this.openUrl(p.url))
                          .child("Open")
                      )
                  )
                  .when(Boolean(picker), (el) => el.child(picker));
              }))
          )
      );
  }

  renderIssues(t, gh) {
    const all = gh?.issues ?? [];
    const q = normQuery(this.issuesSearch.value());
    const byRepo = this.repoFilter === "all" ? all : all.filter((it) => it.repo === this.repoFilter);
    const byTab = byRepo.filter((it) => {
      if (this.issueFilter === "assigned") return it.bucket === "assigned";
      if (this.issueFilter === "created") return it.bucket === "created";
      if (this.issueFilter === "stale") return Boolean(it.stale);
      return true;
    });
    const list = q
      ? byTab.filter((it) => matchesQuery(q, [it.title, it.repo, String(it.number), `#${it.number}`, it.bucket, ...(it.labels ?? []).map(issueLabelName)]))
      : byTab;
    const staleCount = byRepo.filter((x) => x.stale).length;
    const filters = [
      ["all", `All ${byRepo.length}`],
      ["assigned", "Assigned"],
      ["created", "Created"],
      ["stale", `Stale ${staleCount}`],
    ];
    const repoStrip = this.renderRepoStrip(t, all, "isr");

    return v_flex().flex_1().min_h(0)
      .child(
        v_flex().flex_none().border_b(1).border_color(t.border)
          .child(
            h_flex().px(14).py(10).gap(6)
              .children(filters.map(([k, label]) => {
                const on = this.issueFilter === k;
                return h_flex().id(`isf-${k}`).h(24).px(9).items_center().rounded(5)
                  .bg(on ? t.selected : t.chrome)
                  .border_1().border_color(on ? t.input : t.border)
                  .text_size(11.5).text_color(on ? t.foreground : t.muted)
                  .cursor_pointer().hover((s) => s.bg(t.hover))
                  .on_mouse_down("left", stop)
                  .on_click((_e, cx) => {
                    this.issueFilter = k;
                    setShared(UI_ISSUE_FILTER_KEY, k);
                    cx.notify();
                  })
                  .child(label);
              }))
          )
          .child(
            div().px(14).pb(9)
              .child(this.renderSearchBar(t, "iss-q", this.issuesSearch, q ? `${list.length}/${byTab.length}` : ""))
          )
          .when(Boolean(repoStrip), (el) => el.child(repoStrip))
      )
      .child(
        div().id("issues-scroll").flex_1().min_h(0).overflow_y_scrollbar()
          .child(
            v_flex().p(14).gap(10)
              .when(Boolean(gh?.error), (el) =>
                el.child(div().p(10).rounded(6).border_1().border_color("#472928").bg("#1f1414").text_size(12).text_color(t.blocked).child(gh.error))
              )
              .when(list.length === 0, (el) =>
                el.child(div().p(14).rounded(6).border_1().border_color(t.border).text_size(12.5).text_color(t.dim).child(q ? `No issues match "${this.issuesSearch.value().trim()}".` : "No issues match this filter."))
              )
              .children(list.map((it) => {
                const akey = `iss-${it.repo.replace(/[^a-zA-Z0-9_-]/g, "_")}-${it.number}`;
                const picker = this.renderAssignPicker(t, "issue", it, akey);
                const coordName = this.state?.config?.coordinator_name || "Stella";
                const labels = (Array.isArray(it.labels) ? it.labels : []).map(issueLabelName).filter(Boolean);
                return v_flex().id(akey).p(12).gap(6).rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(
                    h_flex().gap(8).items_center()
                      .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11.5).text_color(t.dim).child(`${it.repo}#${it.number}`))
                      .when(Boolean(it.stale), (el) =>
                        el.child(h_flex().h(18).px(6).items_center().rounded(4).bg("#2a2216").text_size(11).text_color(t.accent).child("30d+"))
                      )
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(fmtAgo(it.updated_at)))
                  )
                  .child(div().text_size(13).font_medium().text_color(t.foreground).child(it.title))
                  .when(labels.length > 0, (el) =>
                    el.child(
                      h_flex().gap(4).flex_wrap().children(labels.map((lbl) => {
                        const lt = issueLabelTone(lbl, t);
                        return h_flex().h(17).px(5).flex_none().items_center().rounded(4)
                          .bg(lt.bg).border_1().border_color(lt.border)
                          .font_family(mono()).text_size(10).text_color(lt.color)
                          .child(lbl);
                      }))
                    )
                  )
                  .child(
                    h_flex().gap(6).pt(2).flex_wrap()
                      .child(
                        h_flex().id(`iss-work-${akey}`).h(26).px(10).items_center().rounded(5).bg(t.solid)
                          .text_size(12).font_medium().text_color(t.solid_foreground).cursor_pointer()
                          .hover((s) => s.opacity(0.88)).on_mouse_down("left", stop)
                          .on_click((_e, cx) => this.sendGhItem("issue", it, "stella", coordName, cx))
                          .child(`Work → ${coordName}`)
                      )
                      .child(
                        h_flex().id(`iss-asg-${akey}`).h(26).px(9).items_center().rounded(5)
                          .border_1().border_color(this.openAssignKey === akey ? t.accent : t.input)
                          .text_size(11.5).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
                          .on_mouse_down("left", stop)
                          .on_click((_e, cx) => { this.openAssignKey = this.openAssignKey === akey ? null : akey; cx.notify(); })
                          .child("Assign…")
                      )
                      .child(
                        h_flex().id(`iss-open-${akey}`).h(26).px(10).items_center().rounded(5).border_1().border_color(t.input)
                          .text_size(12).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
                          .on_mouse_down("left", stop).on_click(() => this.openUrl(it.url))
                          .child("Open")
                      )
                  )
                  .when(Boolean(picker), (el) => el.child(picker));
              }))
          )
      );
  }

  renderStats(t, usage) {
    const activeRange = this.statsRange || usage?.range || "14d";
    const filterBar = v_flex().flex_none().border_b(1).border_color(t.border)
      .child(
        h_flex().px(14).py(10).gap(5).items_center().flex_wrap()
          .children(RANGES.map(([k, label]) => {
            const on = activeRange === k || (k === "custom" && this.customOpen);
            return h_flex().id(`rng-${k}`).h(24).px(8).items_center().rounded(5)
              .bg(on ? t.selected : t.chrome)
              .border_1().border_color(on ? t.accent : t.border)
              .when(/^\d/.test(k), (el) => el.font_family(mono()))
              .text_size(11.5).text_color(on ? t.foreground : t.muted)
              .cursor_pointer().hover((s) => s.bg(t.hover))
              .on_mouse_down("left", stop)
              .on_click((_e, cx) => this.pickStatsRange(k, cx))
              .child(label);
          }))
          .child(div().flex_1())
          .when(this.statsScanning, (el) =>
            el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900))
          )
      )
      .when(this.customOpen, (el) =>
        el.child(
          h_flex().px(14).pb(10).gap(6).items_center()
            .child(h_flex().flex_1().min_w(0).h(28).px(8).items_center().rounded(5).border_1().border_color(t.input).bg(t.background)
              .child(Input.new(this.fromInput).flex_1().min_w(0).h_full().font_family(mono()).text_size(11.5).text_color(t.foreground)))
            .child(div().text_size(11.5).text_color(t.dim).child("→"))
            .child(h_flex().flex_1().min_w(0).h(28).px(8).items_center().rounded(5).border_1().border_color(t.input).bg(t.background)
              .child(Input.new(this.toInput).flex_1().min_w(0).h_full().font_family(mono()).text_size(11.5).text_color(t.foreground)))
            .child(
              h_flex().id("rng-apply").h(28).px(10).flex_none().items_center().rounded(5).bg(t.solid)
                .text_size(11.5).font_semibold().text_color(t.solid_foreground).cursor_pointer()
                .hover((s) => s.opacity(0.88)).on_mouse_down("left", stop)
                .on_click((_e, cx) => this.applyCustomRange(cx))
                .child("Apply")
            )
        )
      );

    if (!usage) {
      return v_flex().flex_1().min_h(0)
        .child(filterBar)
        .child(v_flex().p(14).child(div().p(14).rounded(6).border_1().border_color(t.border).text_size(12.5).text_color(t.dim).child("No usage snapshot yet. Click Refresh to scan local logs.")));
    }

    const bars = usage.chart_series ?? usage.series ?? [];
    const bySource = usage.by_source ?? [];
    const projects = usage.by_project ?? [];
    const models = usage.by_model ?? [];
    const byWorker = Array.isArray(usage.by_worker) ? usage.by_worker : [];
    const totals = usage.totals ?? {};

    const agentFilter = this.statsFilter?.kind === "agent" ? this.statsFilter.value : null;
    const projectFilter = this.statsFilter?.kind === "project" ? this.statsFilter.value : null;
    const modelFilter = this.statsFilter?.kind === "model" ? this.statsFilter : null;
    const isCostMode = this.chartMode === "cost";
    const barHasPerSourceCost = bars.some((d) => barPerSourceCost(d).hasAny);

    const tokenTopTick = (v) => {
      if (!Number.isFinite(v) || v <= 0) return 0;
      if (v >= 1_000_000) return Math.ceil(v / 1_000_000) * 1_000_000;
      if (v >= 100_000) return Math.ceil(v / 100_000) * 100_000;
      if (v >= 10_000) return Math.ceil(v / 10_000) * 10_000;
      if (v >= 1_000) return Math.ceil(v / 1_000) * 1_000;
      return Math.ceil(v / 100) * 100;
    };

    const barVals = bars.map((d) => barMetricValue(d, this.chartMode, agentFilter));
    const maxVal = Math.max(0, ...barVals);
    const topTick = isCostMode ? costTopTick(maxVal) : tokenTopTick(maxVal);
    const maxSource = Math.max(1, ...bySource.map((s) => Number(s.total ?? 0)));
    const maxProj = Math.max(0, ...projects.map((p) => (p.est_cost_usd == null ? 0 : Number(p.est_cost_usd))));
    const maxProjTok = Math.max(1, ...projects.map((p) => Number(p.total ?? 0)));
    const visibleModels = agentFilter ? models.filter((m) => m.source === agentFilter) : models;
    const maxModel = Math.max(1, ...visibleModels.map((m) => Number(m.total ?? 0)));

    const unpricedCount = (totals.unpriced_models ?? []).length;
    const costVal = totals.est_cost_usd;
    const costText = fmtUsd(costVal);
    const cacheRead = Number(totals.cache_read ?? totals.cache ?? 0);
    const cacheWrite = Number(totals.cache_write ?? 0);
    const hitText = fmtPct(totals.cache_hit_pct);
    const cacheSub = cacheWrite > 0 ? `${hitText} · w ${fmtNum(cacheWrite)}` : `${hitText} · r ${fmtNum(cacheRead)}`;
    const cacheSavings = totals.cache_savings_usd != null && Number.isFinite(Number(totals.cache_savings_usd)) ? Number(totals.cache_savings_usd) : 0;
    const cacheSavedSub = cacheSavings > 0 ? `saved ~${fmtUsd(cacheSavings)}` : null;
    const costSub = costText === "—" ? "unpriced" : (unpricedCount > 0 ? `API · +${unpricedCount} unpriced` : "API equiv.");
    const today = reconcileToday(this.state?.today, usage.today);
    const budget = this.state?.config?.daily_budget_usd ?? null;
    const spanLabel = usage.from_date && usage.to_date ? `${usage.from_date} → ${usage.to_date}` : `${usage.days ?? 14}d`;
    const firstLabel = bars[0]?.label ?? bars[0]?.date ?? "";
    const midItem = bars[Math.floor(bars.length / 2)];
    const midLabel = midItem?.label ?? midItem?.date ?? "";
    const lastItem = bars[bars.length - 1];
    const lastLabel = lastItem?.to ?? lastItem?.label ?? lastItem?.date ?? "";
    const selBar = (this.selectedBar !== null && this.selectedBar >= 0 && this.selectedBar < bars.length) ? bars[this.selectedBar] : null;
    const selSplitItems = selBar ? [
      selBar.claude_total > 0 ? ["claude", selBar.claude_total, barPerSourceCost(selBar).values.claude] : null,
      selBar.gemini_total > 0 ? ["gemini", selBar.gemini_total, barPerSourceCost(selBar).values.gemini] : null,
      selBar.opencode_total > 0 ? ["opencode", selBar.opencode_total, barPerSourceCost(selBar).values.opencode] : null,
    ].filter(Boolean).filter(([k]) => !agentFilter || k === agentFilter) : [];
    const selBarSavings = selBar?.cache_savings_usd != null && Number(selBar.cache_savings_usd) > 0 ? Number(selBar.cache_savings_usd) : 0;
    const selBarMixedNoCost = Boolean(isCostMode && agentFilter && selBar && !barPerSourceCost(selBar).hasAny && Number(selBar.total ?? 0) > 0 && Number(selBar[`${agentFilter}_total`] ?? 0) !== Number(selBar.total ?? 0));
    const mixedCostWarning = Boolean(isCostMode && agentFilter && !barHasPerSourceCost && bars.some((d) => Number(d.total ?? 0) > 0 && Number(d[`${agentFilter}_total`] ?? 0) > 0 && Number(d[`${agentFilter}_total`] ?? 0) !== Number(d.total ?? 0)));
    const legendSources = agentFilter ? [agentFilter] : (bySource.length > 0 ? bySource.map((s) => s.source) : ["claude", "gemini", "opencode"]);
    const overBudget = Boolean(budget && usage.range === "today" && costVal != null && Number(costVal) > Number(budget));
    const nearBudget = Boolean(budget && usage.range === "today" && costVal != null && !overBudget && Number(costVal) >= Number(budget) * 0.8);
    const costAccent = overBudget ? "#eb7e77" : ((unpricedCount > 0 || nearBudget) ? "#e6b45a" : "#74c995");
    const cacheHitTone = hitTone(totals.cache_hit_pct);

    const matchedProject = projectFilter ? (projects.find((p) => p.project === projectFilter) ?? null) : null;
    const filterInfo = (() => {
      if (!this.statsFilter) return null;
      if (agentFilter) {
        const s = bySource.find((x) => x.source === agentFilter);
        const sm = sourceMeta(agentFilter);
        return s
          ? { label: sm.label, turns: s.messages ?? 0, cost: s.est_cost_usd, hasUnpriced: s.has_unpriced, savings: s.cache_savings_usd, color: sm.color, bg: sm.bg, border: sm.border, found: true }
          : { label: sm.label, color: sm.color, bg: sm.bg, border: sm.border, found: false };
      }
      if (projectFilter) {
        const pt = projectTone(projectFilter);
        return matchedProject
          ? { label: matchedProject.project, turns: matchedProject.messages ?? 0, cost: matchedProject.est_cost_usd, hasUnpriced: matchedProject.has_unpriced, savings: matchedProject.cache_savings_usd, color: pt.color, bg: pt.bg, border: pt.border, found: true }
          : { label: projectFilter, color: pt.color, bg: pt.bg, border: pt.border, found: false };
      }
      if (modelFilter) {
        const m = models.find((x) => x.model === modelFilter.value && (!modelFilter.source || x.source === modelFilter.source));
        const mm = modelMeta(modelFilter.value, modelFilter.source);
        return m
          ? { label: m.model, turns: m.messages ?? 0, cost: m.est_cost_usd, hasUnpriced: !m.priced, savings: m.cache_savings_usd, color: mm.color, bg: mm.bg, border: mm.border, found: true }
          : { label: modelFilter.value, color: mm.color, bg: mm.bg, border: mm.border, found: false };
      }
      return null;
    })();

    const actionPill = (id, label, onClick, accent = false, tone = null) =>
      h_flex().id(id).h(22).px(8).flex_none().items_center().rounded(4)
        .border_1().border_color(accent ? (tone?.border ?? "#59431d") : t.border)
        .bg(accent ? (tone?.bg ?? "#241d12") : t.chrome)
        .text_size(11).text_color(accent ? (tone?.color ?? t.accent) : t.muted)
        .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop).on_click(onClick)
        .child(label);

    const kpi = (label, value, sub, borderLeft, accentColor, valueColor = null, subColor = null, sub2 = null, sub2Color = null) =>
      v_flex().flex_1().min_w(0)
        .when(borderLeft, (el) => el.border_l(1).border_color(t.border))
        .child(div().w_full().h(2).flex_none().bg(accentColor))
        .child(
          v_flex().px(11).py(9).gap(2)
            .child(
              h_flex().gap(5).items_center()
                .child(div().size(6).flex_none().rounded_full().bg(accentColor))
                .child(div().truncate().text_size(11).text_color(t.muted).child(label))
            )
            .child(div().font_family(mono()).text_size(16).font_semibold().text_color(valueColor ?? t.foreground).child(value))
            .when(Boolean(sub), (el) => el.child(div().truncate().font_family(mono()).text_size(10.5).text_color(subColor ?? t.dim).child(sub)))
            .when(Boolean(sub2), (el) => el.child(div().truncate().font_family(mono()).text_size(10).text_color(sub2Color ?? "#74c995").child(sub2)))
        );

    const workerById = new Map((this.state?.workers ?? []).map((w) => [w.id, w]));
    const shownWorkers = this.workersExpanded ? byWorker : byWorker.slice(0, 6);

    const chartModeBtn = (modeKey, label) => {
      const on = this.chartMode === modeKey;
      return h_flex().id(`cm-${modeKey}`).h(20).px(7).flex_none().items_center().rounded(3)
        .bg(on ? t.selected : t.background)
        .font_family(mono()).text_size(10).text_color(on ? t.foreground : t.dim)
        .when(on, (el) => el.font_medium())
        .cursor_pointer().hover((s) => s.text_color(t.foreground))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => {
          this.chartMode = modeKey;
          setShared(UI_CHART_MODE_KEY, modeKey);
          cx.notify();
        })
        .child(label);
    };

    const filterCostStr = filterInfo?.found
      ? `${filterInfo.cost != null ? `${fmtUsd(filterInfo.cost)}${filterInfo.hasUnpriced ? "+" : ""}` : "—"}`
      : "";
    const filterSavings = filterInfo?.found && filterInfo.savings != null && Number(filterInfo.savings) > 0 ? Number(filterInfo.savings) : 0;

    return v_flex().flex_1().min_h(0)
      .child(filterBar)
      .child(
        div().id("stats-scroll").flex_1().min_h(0).overflow_y_scrollbar()
          .child(
            v_flex().p(12).gap(10)
              // Color-accented KPI strip
              .child(
                h_flex().items_stretch().rounded(6).overflow_hidden().border_1().border_color(t.border).bg(t.surface)
                  .child(kpi(usage.range === "today" ? "Today in+out" : `${usage.days ?? 14}d in+out`, fmtNum(totals.tokens ?? 0), `${fmtNum(totals.input ?? 0)} / ${fmtNum(totals.output ?? 0)}`, false, "#e6b45a", t.foreground, "#a89879"))
                  .child(kpi("Cached", fmtNum(totals.cache ?? 0), cacheSub, true, "#5FD3BC", t.foreground, cacheHitTone.color, cacheSavedSub, "#74c995"))
                  .child(kpi("Est. cost", costText, costSub, true, costAccent, costAccent, overBudget ? "#eb7e77" : (unpricedCount > 0 ? "#e6b45a" : t.dim)))
              )
              // Export & pricing quick actions
              .child(
                h_flex().gap(6).items_center().flex_wrap()
                  .child(div().flex_1().min_w(0).text_size(11).text_color(t.dim).child("Export"))
                  .child(actionPill("exp-md", this.exporting === "md" ? "…" : "Copy MD", (_e, cx) => this.exportUsage("md", true, cx)))
                  .child(actionPill("exp-csv", this.exporting === "csv" ? "…" : "CSV", (_e, cx) => this.exportUsage("csv", false, cx)))
                  .child(actionPill("exp-json", this.exporting === "json" ? "…" : "JSON", (_e, cx) => this.exportUsage("json", false, cx)))
                  .child(actionPill("open-budget", budget ? `Budget ${fmtUsd(budget)}/day` : "Set budget", (_e, cx) => {
                    this.budgetOpen = !this.budgetOpen;
                    this.budgetInput.set_value(budget ? String(budget) : "");
                    cx.notify();
                  }, this.budgetOpen || Boolean(budget), { color: "#5FD3BC", bg: "#122421", border: "#224741" }))
                  .child(actionPill("open-pricing", unpricedCount > 0 ? `Pricing (${unpricedCount})` : "Pricing", () => this.openPricingEditor(totals.unpriced_models?.[0] || ""), true, unpricedCount > 0 ? { color: "#e6b45a", bg: "#241d12", border: "#59431d" } : { color: "#C9A5C2", bg: "#201920", border: "#3d2f3c" }))
              )
              .when(this.budgetOpen, (el) =>
                el.child(
                  h_flex().gap(6).items_center()
                    .child(div().flex_none().text_size(11.5).text_color(t.muted).child("Daily budget, USD"))
                    .child(h_flex().flex_1().min_w(0).h(28).px(8).items_center().rounded(5).border_1().border_color(t.input).bg(t.background)
                      .child(Input.new(this.budgetInput).flex_1().min_w(0).h_full().font_family(mono()).text_size(11.5).text_color(t.foreground)))
                    .child(
                      h_flex().id("budget-save").h(28).px(10).flex_none().items_center().rounded(5).bg(t.solid)
                        .text_size(11.5).font_semibold().text_color(t.solid_foreground).cursor_pointer()
                        .hover((s) => s.opacity(0.88)).on_mouse_down("left", stop)
                        .on_click((_e, cx) => this.saveBudget(cx))
                        .child("Save")
                    )
                )
              )
              // Active cross-filter pill banner
              .when(Boolean(filterInfo), (el) =>
                el.child(
                  h_flex().px(9).py(6).gap(6).items_center().rounded(5)
                    .bg(filterInfo.bg).border_1().border_color(filterInfo.border)
                    .child(div().size(6).flex_none().rounded_full().bg(filterInfo.color))
                    .child(
                      div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11).text_color(filterInfo.color)
                        .child(filterInfo.found
                          ? `Filtered: ${filterInfo.label} · ${filterInfo.turns} turns · ${filterCostStr}${filterSavings > 0 ? ` · saved ~${fmtUsd(filterSavings)}` : ""}`
                          : `Filtered: ${filterInfo.label} · no data in range`)
                    )
                    .child(
                      h_flex().id("stats-filter-clear").size(18).flex_none().items_center().justify_center().rounded(3)
                        .cursor_pointer().hover((s) => s.bg(t.hover))
                        .on_mouse_down("left", stop)
                        .on_click((_e, cx) => { this.statsFilter = null; cx.notify(); })
                        .child(svg("mods/workspace-chrome/x.svg").size(10).text_color(filterInfo.color))
                    )
                )
              )
              // Stacked multi-harness daily/bucketed columns — Tokens / Cost $ toggle & clickable breakdown
              .child(
                v_flex().p(12).gap(8).rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(
                    h_flex().gap(8).items_center()
                      .child(div().flex_1().min_w(0).truncate().text_size(13).font_medium().text_color(t.foreground).child(isCostMode ? "Est. cost ($)" : "Tokens (in + out)"))
                      .child(
                        h_flex().flex_none().p(2).gap(2).items_center().rounded(4).bg(t.background).border_1().border_color(t.border)
                          .child(chartModeBtn("tokens", "Tokens"))
                          .child(chartModeBtn("cost", "Cost $"))
                      )
                      .child(div().flex_none().font_family(mono()).text_size(10.5).text_color(t.dim).child(isCostMode ? `max ${fmtUsd(topTick)}` : `max ${fmtNum(topTick)}`))
                  )
                  .child(
                    div().font_family(mono()).text_size(11).text_color(t.dim)
                      .child(`${spanLabel}${bars.length !== (usage.series?.length ?? bars.length) ? ` · ${bars.length} buckets` : ""}${today ? ` · Today ${fmtNum(today.tokens)} (${fmtUsd(today.cost_usd)})` : ""}${mixedCostWarning ? " · mixed-bar agent cost n/a" : ""} · click bar`)
                  )
                  .child(
                    h_flex().gap(10).items_center().flex_wrap()
                      .when(!isCostMode || barHasPerSourceCost || Boolean(agentFilter), (el) =>
                        el.children(legendSources.map((srcKey) => {
                          const sm = sourceMeta(srcKey);
                          return h_flex().gap(4).items_center()
                            .child(renderMiniIcon(sm, 11))
                            .child(div().font_family(mono()).text_size(10.5).text_color(sm.color).child(sm.label));
                        }))
                      )
                      .when(isCostMode && !barHasPerSourceCost && !agentFilter, (el) =>
                        el.child(
                          h_flex().gap(8).items_center()
                            .child(h_flex().gap(4).items_center().child(div().size(7).rounded(2).bg("#34D399")).child(div().font_family(mono()).text_size(10.5).text_color("#74c995").child("priced")))
                            .when(bars.some((d) => d.has_unpriced || (!d.has_cost && Number(d.total ?? 0) > 0)), (x) =>
                              x.child(h_flex().gap(4).items_center().child(div().size(7).rounded(2).bg("#e6b45a")).child(div().font_family(mono()).text_size(10.5).text_color("#e6b45a").child("partial / unpriced")))
                            )
                        )
                      )
                  )
                  .child(
                    h_flex().h(108).gap(bars.length > 20 ? 3 : 5).items_end().border_b(1).border_color(t.input)
                      .children(bars.map((d, i) => {
                        const val = barVals[i];
                        const denom = topTick > 0 ? topTick : 1;
                        const pct = Math.max(0, Math.min(1, val / denom));
                        const barH = val > 0 ? Math.max(4, Math.round(pct * 96)) : 2;
                        const isSel = this.selectedBar === i;
                        const segs = stackedBarSegments(d, barH, this.chartMode, agentFilter);
                        return v_flex().id(`bar-${i}-${d.label ?? d.date}`).flex_1().h_full().justify_end().items_center().cursor_pointer()
                          .when(isSel, (el) => el.bg("#1e1e1e").rounded_t(3))
                          .on_mouse_down("left", stop)
                          .on_click((_e, cx) => { this.selectedBar = this.selectedBar === i ? null : i; cx.notify(); })
                          .when(isSel && val > 0, (el) => el.child(div().w_full().h(2).mb(2).rounded_full().bg(t.foreground)))
                          .child(
                            val <= 0
                              ? div().w_full().h(2).bg(t.border)
                              : v_flex().w_full().h(barH).rounded_t(2).overflow_hidden()
                                  .children(segs.map(([, h, col]) => div().w_full().h(h).bg(col)))
                          );
                      }))
                  )
                  .child(
                    bars.length <= 1
                      ? h_flex().justify_center()
                          .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(firstLabel)))
                      : (bars.length === 2
                          ? h_flex().justify_between()
                              .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(firstLabel)))
                              .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(lastLabel)))
                          : h_flex().justify_between()
                              .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(firstLabel)))
                              .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(midLabel)))
                              .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(lastLabel))))
                  )
                  .when(Boolean(selBar), (el) =>
                    el.child(
                      v_flex().p(9).gap(6).rounded(5).border_1().border_color(t.input).bg(t.background)
                        .child(
                          h_flex().gap(8).items_center()
                            .child(div().flex_1().font_family(mono()).text_size(11.5).font_medium().text_color(t.foreground).child(selBar.from && selBar.to && selBar.from !== selBar.to ? `${selBar.from} → ${selBar.to}` : (selBar.label ?? selBar.date)))
                            .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${selBar.messages ?? 0} turns`))
                            .child(div().font_family(mono()).text_size(11.5).font_semibold().text_color(selBarMixedNoCost ? t.dim : "#74c995").child(selBarMixedNoCost ? "split n/a" : fmtUsd(selBar.has_cost ? (agentFilter ? barMetricValue(selBar, "cost", agentFilter) : selBar.est_cost_usd) : null)))
                            .child(
                              h_flex().id("bar-det-x").size(18).items_center().justify_center().rounded(3).cursor_pointer()
                                .hover((s) => s.bg(t.hover)).on_mouse_down("left", stop)
                                .on_click((_e, cx) => { this.selectedBar = null; cx.notify(); })
                                .child(svg("mods/workspace-chrome/x.svg").size(10).text_color(t.dim))
                            )
                        )
                        .child(
                          h_flex().gap(6).items_center().flex_wrap()
                            .child(div().font_family(mono()).text_size(10.5).text_color("#82b3db").child(`in ${fmtNum(selBar.input ?? 0)}`))
                            .child(div().font_family(mono()).text_size(10.5).text_color("#c9a5c2").child(`out ${fmtNum(selBar.output ?? 0)}`))
                            .child(div().font_family(mono()).text_size(10.5).text_color("#7dc4bd").child(`cache r ${fmtNum(selBar.cache_read ?? 0)}${selBar.cache_write > 0 ? ` · w ${fmtNum(selBar.cache_write)}` : ""}`))
                            .child(renderHitBadge(selBar.cache_hit_pct))
                            .when(selBarSavings > 0, (x) =>
                              x.child(div().font_family(mono()).text_size(10).text_color("#74c995").child(`saved ~${fmtUsd(selBarSavings)}`))
                            )
                        )
                        .when(selSplitItems.length > 0, (x) =>
                          x.child(
                            h_flex().gap(6).flex_wrap().children(selSplitItems.map(([k, tokVal, costValItem]) => {
                              const sm = sourceMeta(k);
                              const splitText = isCostMode && costValItem != null && Number.isFinite(Number(costValItem))
                                ? `${sm.label} ${fmtUsd(costValItem)}`
                                : `${sm.label} ${fmtNum(tokVal)}`;
                              return h_flex().h(19).px(6).gap(4).items_center().rounded(4)
                                .bg(sm.bg).border_1().border_color(sm.border)
                                .child(renderMiniIcon(sm, 10))
                                .child(div().font_family(mono()).text_size(10).text_color(sm.color).child(splitText));
                            }))
                          )
                        )
                    )
                  )
              )
              // By agent / harness (claude / opencode / gemini) — clickable cross-filter
              .child(
                v_flex().p(12).gap(5).rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(
                    h_flex().pb(3).items_center()
                      .child(div().flex_1().text_size(13).font_medium().text_color(t.foreground).child("By agent"))
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${totals.messages ?? 0} turns`))
                  )
                  .children(bySource.map((s) => {
                    const sm = sourceMeta(s.source);
                    const isSel = agentFilter === s.source;
                    const isDim = (Boolean(agentFilter) && !isSel)
                      || (Boolean(modelFilter?.source) && modelFilter.source !== s.source)
                      || (Boolean(matchedProject?.sources?.length) && !matchedProject.sources.includes(s.source));
                    const ratio = s.total > 0 ? Math.max(0.03, Math.min(1, Number(s.total) / maxSource)) : 0;
                    const sCost = s.est_cost_usd != null ? `${fmtUsd(s.est_cost_usd)}${s.has_unpriced ? "+" : ""}` : "—";
                    const cwTag = s.cache_write > 0 ? ` (w ${fmtNum(s.cache_write)})` : "";
                    const showAgy = s.source === "gemini" && hasAntigravity(s);
                    return h_flex().id(`ag-${String(s.source).replace(/[^a-zA-Z0-9_-]/g, "_")}`)
                      .px(6).py(5).gap(9).items_start().rounded(5).border_1()
                      .border_color(isSel ? sm.color : t.surface)
                      .when(isSel, (el) => el.bg(sm.bg))
                      .when(isDim, (el) => el.opacity(0.42))
                      .cursor_pointer().hover((st) => st.bg(isSel ? sm.bg : t.hover))
                      .on_mouse_down("left", stop)
                      .on_click((_e, cx) => this.toggleStatsFilter("agent", s.source, null, cx))
                      .child(renderIconTile(sm, 24, 14))
                      .child(
                        v_flex().flex_1().min_w(0).gap(4)
                          .child(
                            h_flex().gap(5).items_center()
                              .child(div().min_w(0).truncate().font_family(mono()).text_size(12).font_semibold().text_color(sm.color).child(sm.label))
                              .when(showAgy, (el) => el.child(renderAgyBadge(true)))
                              .child(div().flex_1())
                              .child(renderHitBadge(s.cache_hit_pct))
                              .child(div().flex_none().font_family(mono()).text_size(10.5).text_color(t.dim).child(`${s.messages}t`))
                              .child(h_flex().w(62).flex_none().justify_end().font_family(mono()).text_size(12).font_medium().text_color(s.est_cost_usd != null ? t.foreground : t.dim).child(sCost))
                          )
                          .child(div().truncate().font_family(mono()).text_size(10.5).text_color(t.dim).child(`in ${fmtNum(s.input ?? 0)} · out ${fmtNum(s.output ?? 0)} · cache ${fmtNum(s.cache ?? 0)}${cwTag}`))
                          .child(
                            h_flex().w_full().h(3).rounded_full().overflow_hidden().bg(t.border)
                              .when(ratio > 0, (el) => el.child(div().w(`${Math.round(ratio * 100)}%`).h(3).rounded_full().bg(sm.bar)))
                          )
                      );
                  }))
              )
              // By project breakdown — clickable cross-filter
              .when(projects.length > 0, (el) =>
                el.child(
                  v_flex().p(12).gap(5).rounded(6).border_1().border_color(t.border).bg(t.surface)
                    .child(
                      h_flex().pb(3).items_center()
                        .child(div().flex_1().text_size(13).font_medium().text_color(t.foreground).child("By project"))
                        .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${projects.length} shown`))
                    )
                    .children(projects.map((p) => {
                      const pt = projectTone(p.project);
                      const isSel = projectFilter === p.project;
                      const pSources = p.sources ?? [];
                      const isDim = (Boolean(projectFilter) && !isSel)
                        || (Boolean(agentFilter) && pSources.length > 0 && !pSources.includes(agentFilter));
                      const denom = maxProj > 0 && p.est_cost_usd != null ? maxProj : maxProjTok;
                      const num = maxProj > 0 && p.est_cost_usd != null ? Number(p.est_cost_usd) : Number(p.total ?? 0);
                      const ratio = Math.max(0.03, Math.min(1, num / denom));
                      const pCost = p.est_cost_usd != null ? `${fmtUsd(p.est_cost_usd)}${p.has_unpriced ? "+" : ""}` : "—";
                      return h_flex().id(`prj-${String(p.project).replace(/[^a-zA-Z0-9_-]/g, "_")}`)
                        .px(6).py(5).gap(9).items_start().rounded(5).border_1()
                        .border_color(isSel ? pt.color : t.surface)
                        .when(isSel, (x) => x.bg(pt.bg))
                        .when(isDim, (x) => x.opacity(0.42))
                        .cursor_pointer().hover((st) => st.bg(isSel ? pt.bg : t.hover))
                        .on_mouse_down("left", stop)
                        .on_click((_e, cx) => this.toggleStatsFilter("project", p.project, null, cx))
                        .child(renderIconTile({ ...pt, icon: "mods/workspace-chrome/folder.svg", tint: true }, 24, 13))
                        .child(
                          v_flex().flex_1().min_w(0).gap(4)
                            .child(
                              h_flex().gap(6).items_center()
                                .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11.5).font_semibold().text_color(pt.color).child(p.project))
                                .child(renderHitBadge(p.cache_hit_pct))
                                .child(h_flex().w(62).flex_none().justify_end().font_family(mono()).text_size(11.5).font_medium().text_color(p.est_cost_usd != null ? t.foreground : t.dim).child(pCost))
                            )
                            .child(
                              h_flex().gap(6).items_center()
                                .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(10.5).text_color(t.dim).child(`in ${fmtNum(p.input ?? 0)} · out ${fmtNum(p.output ?? 0)} · cache ${fmtNum(p.cache ?? 0)}`))
                                .when(pSources.length > 0, (x) =>
                                  x.child(
                                    h_flex().gap(3).flex_none().items_center().children(pSources.map((srcKey) => {
                                      const sm = sourceMeta(srcKey);
                                      return h_flex().h(16).px(4).gap(3).items_center().rounded(3)
                                        .bg(sm.bg).border_1().border_color(sm.border)
                                        .child(renderMiniIcon(sm, 9))
                                        .child(div().font_family(mono()).text_size(9.5).text_color(sm.color).child(sm.label === "opencode" ? "oc" : sm.label === "claude" ? "cc" : sm.label === "gemini" ? "gm" : sm.label));
                                    }))
                                  )
                                )
                            )
                            .child(
                              h_flex().w_full().h(3).rounded_full().overflow_hidden().bg(t.border)
                                .child(div().w(`${Math.round(ratio * 100)}%`).h(3).rounded_full().bg(pt.color))
                            )
                        );
                    }))
                )
              )
              // Ranked models — clickable cross-filter, clean header (no workersDone)
              .child(
                v_flex().p(12).gap(5).rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(
                    h_flex().pb(3).gap(8).items_center()
                      .child(div().flex_1().text_size(13).font_medium().text_color(t.foreground).child("By model"))
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${visibleModels.length} model${visibleModels.length === 1 ? "" : "s"}`))
                  )
                  .when(visibleModels.length === 0, (el) => el.child(div().text_size(12).text_color(t.dim).child(agentFilter ? `No ${agentFilter} usage in this range.` : "No usage in this range.")))
                  .children(visibleModels.map((m) => {
                    const mm = modelMeta(m.model, m.source);
                    const sm = sourceMeta(m.source);
                    const isSel = Boolean(modelFilter && modelFilter.value === m.model && modelFilter.source === m.source);
                    const isDim = Boolean(modelFilter) && !isSel;
                    const ratio = Math.max(0.03, Math.min(1, Number(m.total) / maxModel));
                    const mCost = fmtUsd(m.est_cost_usd);
                    const cwTag = m.cache_write > 0 ? ` (w ${fmtNum(m.cache_write)})` : "";
                    const showAgy = m.source === "gemini" && hasAntigravity(m);
                    return h_flex().id(`mdl-${String(m.source).replace(/[^a-zA-Z0-9_-]/g, "_")}-${String(m.model).replace(/[^a-zA-Z0-9_-]/g, "_")}`)
                      .px(6).py(5).gap(9).items_start().rounded(5).border_1()
                      .border_color(isSel ? mm.color : t.surface)
                      .when(isSel, (el) => el.bg(mm.bg))
                      .when(isDim, (el) => el.opacity(0.42))
                      .cursor_pointer().hover((st) => st.bg(isSel ? mm.bg : t.hover))
                      .on_mouse_down("left", stop)
                      .on_click((_e, cx) => this.toggleStatsFilter("model", m.model, m.source, cx))
                      .child(renderIconTile(mm, 24, 14))
                      .child(
                        v_flex().flex_1().min_w(0).gap(4)
                          .child(
                            h_flex().gap(5).items_center()
                              .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11.5).font_semibold().text_color(mm.color).child(m.model))
                              .when(mm.isFree, (el) =>
                                el.child(h_flex().h(16).px(5).flex_none().items_center().rounded(3).bg("#13261b").border_1().border_color("#244a34").font_family(mono()).text_size(9.5).text_color("#74c995").child("free"))
                              )
                              .child(
                                h_flex().h(17).px(5).gap(3).flex_none().items_center().rounded(4)
                                  .bg(sm.bg).border_1().border_color(sm.border)
                                  .child(renderMiniIcon(sm, 9))
                                  .child(div().font_family(mono()).text_size(9.5).text_color(sm.color).child(sm.label))
                              )
                              .when(showAgy, (el) => el.child(renderAgyBadge(true)))
                              .child(h_flex().w(56).flex_none().justify_end().font_family(mono()).text_size(11.5).font_medium().text_color(m.priced ? t.foreground : t.dim).child(mCost))
                          )
                          .child(
                            h_flex().gap(6).items_center()
                              .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(10.5).text_color(t.dim).child(`in ${fmtNum(m.input ?? 0)} · out ${fmtNum(m.output ?? 0)} · cache ${fmtNum(m.cache ?? 0)}${cwTag}`))
                              .child(renderHitBadge(m.cache_hit_pct))
                          )
                          .child(
                            h_flex().w_full().h(3).rounded_full().overflow_hidden().bg(t.border)
                              .child(div().w(`${Math.round(ratio * 100)}%`).h(3).rounded_full().bg(mm.bar))
                          )
                      );
                  }))
              )
              // By worker compact mini-card (when usage.by_worker is non-empty)
              .when(byWorker.length > 0, (el) =>
                el.child(
                  v_flex().p(12).gap(5).rounded(6).border_1().border_color(t.border).bg(t.surface)
                    .child(
                      h_flex().pb(2).gap(8).items_center()
                        .child(div().flex_1().text_size(13).font_medium().text_color(t.foreground).child("By worker"))
                        .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${byWorker.length} tracked`))
                        .when(byWorker.length > 6, (x) =>
                          x.child(
                            h_flex().id("bw-more").h(18).px(6).flex_none().items_center().rounded(3)
                              .bg(t.background).border_1().border_color(t.border)
                              .font_family(mono()).text_size(10).text_color(t.muted)
                              .cursor_pointer().hover((s) => s.text_color(t.foreground))
                              .on_mouse_down("left", stop)
                              .on_click((_e, cx) => { this.workersExpanded = !this.workersExpanded; cx.notify(); })
                              .child(this.workersExpanded ? "Less" : `+${byWorker.length - 6} more`)
                          )
                        )
                    )
                    .children(shownWorkers.map((w, idx) => {
                      const wid = String(w.worker_id ?? w.id ?? idx);
                      const wName = String(w.name ?? w.worker_name ?? "").trim();
                      const wProj = String(w.project ?? "").trim();
                      const wLabel = wName && wProj && wName.toLowerCase() !== wProj.toLowerCase()
                        ? `${wName} · ${wProj}`
                        : (wName || wProj || wid);
                      const isRec = String(w.attribution ?? "").toLowerCase() === "recorded";
                      const wTok = w.total ?? ((Number(w.input ?? w.input_tokens ?? 0)) + (Number(w.output ?? w.output_tokens ?? 0)));
                      const wCostRaw = w.est_cost_usd ?? w.cost_usd;
                      const wCost = wCostRaw != null ? `${fmtUsd(wCostRaw)}${w.has_unpriced ? "+" : ""}` : "—";
                      const matchedWorker = workerById.get(wid) ?? null;
                      return h_flex().id(`bw-${wid.replace(/[^a-zA-Z0-9_-]/g, "_")}-${idx}`)
                        .h(24).px(6).gap(6).items_center().rounded(4)
                        .when(Boolean(matchedWorker), (x) =>
                          x.cursor_pointer().hover((s) => s.bg(t.hover))
                            .on_mouse_down("left", stop)
                            .on_click(() => this.openDetail(matchedWorker))
                        )
                        .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11).text_color(t.foreground).child(wLabel))
                        .child(div().flex_none().font_family(mono()).text_size(9.5).text_color(t.dim).child(wid))
                        .child(
                          h_flex().h(16).px(4).flex_none().items_center().rounded(3)
                            .bg(isRec ? "#13241a" : "#221f18").border_1().border_color(isRec ? "#234733" : "#3d3527")
                            .font_family(mono()).text_size(9.5).text_color(isRec ? "#74c995" : "#a89879")
                            .child(isRec ? "rec" : "proj")
                        )
                        .child(h_flex().w(46).flex_none().justify_end().font_family(mono()).text_size(10.5).text_color(t.muted).child(fmtNum(wTok)))
                        .child(h_flex().w(54).flex_none().justify_end().font_family(mono()).text_size(11).font_medium().text_color(wCostRaw != null ? t.foreground : t.dim).child(wCost));
                    }))
                )
              )
              .child(
                div().text_size(11).text_color(t.dim)
                  .child(`Est. cost uses config.json pricing (API equiv., USD/1M).${unpricedCount > 0 ? ` Unpriced (${unpricedCount}): ${totals.unpriced_models.slice(0, 6).join(", ")}${unpricedCount > 6 ? "…" : ""}.` : ""}`)
              )
          )
      );
  }

  renderTabs(t) {
    const { pending = 0, prs = 0, issues = 0 } = shared(SUMMARY_KEY) ?? {};
    const active = currentTab();
    const labels = {
      inbox: pending ? `Inbox ${pending}` : "Inbox",
      kanban: "Kanban",
      changes: "Changes",
      pr: prs ? `PR ${prs}` : "PR",
      issues: issues ? `Issues ${issues}` : "Issues",
      stats: "Stats",
    };
    // Underline tab bar on full-width 1px rule
    return h_flex().id("harness-board-tabs").track_focus(this.handle).size_full().px(14).gap(14).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .children(TABS.map((key) => {
        const on = active === key;
        return div().id(`btab-${key}`).h_full().flex().flex_none().items_center()
          .border_b(2).border_color(on ? t.accent : t.chrome)
          .text_size(12.5).text_color(on ? t.foreground : t.muted)
          .when(on, (el) => el.font_medium())
          .cursor_pointer().hover((s) => s.text_color(t.foreground))
          .on_mouse_down("left", stop)
          .on_click(() => selectTab(key))
          .child(labels[key]);
      }));
  }

  render(cx) {
    const t = theme();
    if (this.role === "tabs") return this.renderTabs(t);
    const reqRefresh = Number(shared(REFRESH_KEY) ?? 0);
    if (reqRefresh !== this.refreshKey) {
      this.refreshKey = reqRefresh;
      if (!checking()) cx.spawn(async (cx) => { await cx.sleep(0); this.load(cx); });
    }

    const tab = currentTab();
    const inbox = this.state?.inbox ?? [];
    const gh = this.state?.gh ?? { prs: [], issues: [], updated_at: null, error: null };

    let body;
    if (tab === "inbox") body = this.renderInbox(t, inbox);
    else if (tab === "kanban") body = this.renderKanban(t);
    else if (tab === "pr") body = this.renderPRs(t, gh);
    else if (tab === "issues") body = this.renderIssues(t, gh);
    else body = this.renderStats(t, this.state?.usage ?? null);

    return v_flex().id("harness-board").track_focus(this.handle).size_full().min_h(0).bg(t.chrome).text_color(t.foreground)
      .on_size_change((size, cx) => {
        const z = Number(settings().zoom) || 1;
        this.width = size.width / z;
        cx.notify();
      })
      .child(body)
      .when(Boolean(this.notice), (el) =>
        el.child(
          h_flex().h(30).flex_none().px(14).gap(6).items_center().border_t(1).border_color(t.border).bg(t.surface)
            .text_size(11.5).text_color(this.notice.kind === "error" ? t.blocked : (this.notice.kind === "done" ? t.done : t.muted))
            .child(div().flex_1().truncate().child(this.notice.text))
        )
      )
      .child(
        h_flex().h(40).flex_none().px(14).gap(8).items_center().border_t(1).border_color(t.border)
          .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11).text_color(t.dim).child(gh.updated_at ? `GitHub ${fmtAgo(gh.updated_at)}` : "Not synced yet"))
          .child(
            h_flex().id("board-refresh").h(26).px(10).flex_none().items_center().gap(5).rounded(5)
              .border_1().border_color(t.input).text_size(11.5).text_color(t.muted)
              .when(!this.syncing, (el) =>
                el.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
                  .on_mouse_down("left", stop).on_click((_e, cx) => this.syncGh(cx, false))
              )
              .when(this.syncing, (el) =>
                el.child(svg("mods/workspace-chrome/spinner.svg").size(11).text_color(t.working).spin(900))
              )
              .child(this.syncing ? "Syncing…" : "Refresh")
          )
      );
  }
}
