// Harness Workers mod: the left rail (coordinator, live workers and agents first; offline roster
// and plain terminals folded) and the center header bar (active identity, today's cost, board badge).
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import {
  exec, hc, home, run, spaces, agents, terminals, focused, layout, window as appWindow,
  theme, settings, shared, setShared, setAgentOrder, openOverlay, nextCommand, notify, panes, checking,
  props as blockProps, watchFolder, readTextFile,
} from "herdr";

const CTL = () => `${home()}/.local/share/herdr-harness/bin/harnessctl`;
const STORE = () => `${home()}/.local/share/herdr-harness`;
const REFRESH_KEY = "harness.refresh.v1";
const SUMMARY_KEY = "harness.summary.v1"; // written by the sidebar, read by the header and the board tabs
const UI_TAB_KEY = "harness.ui.tab.v1";
const UI_FOLD_KEY = "harness.ui.fold.v1"; // { offline, terminals }: true = open
const STATUS_RANK = { blocked: 0, error: 0, working: 1, done: 2, idle: 3 };
const stripFrontmatter = (txt) => String(txt ?? "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "").trim();
// `hc run --json` prints one object; its address is the terminal's id.
const launchedAddress = (r) => {
  try { return JSON.parse(r.stdout).address || null; } catch { return null; }
};
async function buildLaunchArgs(cli, templateName, task) {
  let body = "";
  if (templateName) {
    try {
      body = stripFrontmatter(await readTextFile(`${home()}/.config/herdr-core/templates/${templateName}.md`));
    } catch {
      body = "";
    }
  }
  const full = [body, task].filter(Boolean).join("\n\n").trim();
  if (cli === "agy") return full ? ["--", "agy", "-i", full] : ["--", "agy"];
  if (cli === "opencode") return full ? ["--", "opencode", "--prompt", full] : ["--", "opencode"];
  return full ? ["--", cli, full] : ["--", cli];
}
const DEFAULT_ROSTER = [
  { id: "luna", name: "Luna", specialty: "documents", summary: "Docs, specs, ADRs, README", template: "luna", cli: "agy" },
  { id: "veronica", name: "Veronica", specialty: "frontend", summary: "UI, components, a11y, styling", template: "veronica", cli: "agy" },
  { id: "clara", name: "Clara", specialty: "backend", summary: "APIs, logic, auth, services", template: "clara", cli: "agy" },
  { id: "may", name: "May", specialty: "qa", summary: "Tests, edge cases, verification", template: "may", cli: "agy" },
  { id: "axie", name: "Axie", specialty: "database", summary: "Schemas, migrations, SQL, RLS", template: "axie", cli: "agy" },
  { id: "claire", name: "Claire", specialty: "reviewer", summary: "PR & code review (read-only)", template: "claire", cli: "agy" },
  { id: "eve", name: "Eve", specialty: "security", summary: "OWASP, auth, deps, secrets", template: "eve", cli: "agy" },
  { id: "cleo", name: "Cleo", specialty: "devops", summary: "Docker, CI/CD, deploy, logs", template: "cleo", cli: "agy" },
  { id: "watson", name: "Watson", specialty: "debugger", summary: "Root cause, profiling, CWV", template: "watson", cli: "agy" },
  { id: "ayla", name: "Ayla", specialty: "research", summary: "Docs lookup, spikes, compare", template: "ayla", cli: "agy" },
  { id: "alice", name: "Alice", specialty: "architect", summary: "Specs, contracts, task plans", template: "alice", cli: "agy" },
  { id: "vallen", name: "Vallen", specialty: "release", summary: "Git hygiene, tags, releases", template: "vallen", cli: "agy" },
];
const stop = (_e, cx) => cx.stop_propagation();
const mono = () => settings().font_family || "JetBrains Mono";
const fmtStatus = (s) => ({ blocked: "needs reply", working: "working", done: "done", idle: "idle", error: "error" }[s] ?? "running");
const baseName = (p) => String(p ?? "").split("/").filter(Boolean).pop() || "~";
const prettyCwd = (p) => {
  if (!p) return "";
  const h = home();
  return p === h ? "~" : baseName(p);
};
const fmtUsd = (v) => `$${Number(v).toFixed(2)}`;
const fmtSince = (ms) => {
  if (!ms) return "";
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  return m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
};
// What the agent is on, from its terminal title; "" when that is a path or only repeats the program or folder.
const taskTitle = (item) => {
  const title = String(item.title ?? "").replace(/^[^\p{L}\p{N}~/.]+/u, "").trim();
  const generic = [item.program?.name, item.app, item.name, item.address, item.cwd, baseName(item.cwd), prettyCwd(item.cwd)];
  return /^[~/]/.test(title) || generic.some((g) => g && String(g).toLowerCase() === title.toLowerCase()) ? "" : title;
};

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const f = findNode(child, id);
    if (f) return f;
  }
  return null;
}

const reportsStatus = (t) => Boolean(t.status && t.status !== "none");
// "done" turns into "idle" once seen; the time it finished stays.
const settled = (status) => (status === "done" ? "idle" : status);

// The agent or terminal on screen: a covered agent view still reports its agent.
function shownAddress() {
  const f = focused();
  const tabView = findNode(layout(), "center-view")?.active === "tab-view";
  return (tabView ? f?.terminal : f?.agent ?? f?.terminal) ?? null;
}

function isCoordinator(item) {
  return item.role === "coordinator" || item.name === "stella" || item.name === "coordinator" || item.template === "stella" || item.template === "coordinator";
}

function classifyTerminals(allAgents, allTerms, roster) {
  const rosterIds = new Set(roster.map((r) => r.id));
  const byAddr = new Map();
  for (const a of allAgents) byAddr.set(a.address, { ...a, source: "agent" });
  for (const t of allTerms) {
    if (t.state !== "live") continue;
    const labels = t.labels ?? {};
    const prev = byAddr.get(t.address);
    const workerId = labels["harness.worker_id"] ?? (rosterIds.has(t.name) ? t.name : (rosterIds.has(t.template) ? t.template : null));
    const role = labels["harness.role"]
      ?? (t.name === "stella" || t.name === "coordinator" || t.template === "stella" || t.template === "coordinator" ? "coordinator"
        : (workerId || t.template === "worker" ? "worker" : null));
    const rSpec = workerId ? roster.find((r) => r.id === workerId) : null;
    const reports = reportsStatus(t);
    const known = shared(SUMMARY_KEY)?.since?.[t.address];
    const merged = {
      ...(prev ?? {}),
      address: t.address,
      name: t.name ?? prev?.name ?? t.address,
      template: t.template ?? null,
      status: prev?.status ?? (reports ? t.status : "idle"),
      cwd: t.foreground?.cwd ?? t.cwd ?? prev?.cwd ?? "",
      labels,
      program: prev?.program ?? t.program ?? null,
      app: prev?.app ?? t.app ?? null,
      title: prev?.title || t.title || "",
      msg: t.report?.msg || null,
      since: prev?.since ?? (known && settled(known.status) === settled(t.status) ? known.ms : null),
      isAgent: Boolean(prev) || reports, // agents() leaves out agents without a pane
      role,
      workerId,
      specialty: labels["harness.specialty"] ?? rSpec?.specialty ?? null,
      project: rSpec?.name ?? labels["harness.project"] ?? (t.name && t.name !== t.address && t.name !== "antigravity" ? t.name : null) ?? prev?.program?.name ?? prettyCwd(t.foreground?.cwd ?? t.cwd ?? ""),
      taskId: labels["harness.task_id"] ?? null,
    };
    byAddr.set(t.address, merged);
  }
  const all = [...byAddr.values()];
  const coordinator = all.find(isCoordinator) ?? null;
  const sortFn = (a, b) => ((STATUS_RANK[a.status] ?? 4) - (STATUS_RANK[b.status] ?? 4)) || String(a.project || a.name).localeCompare(String(b.project || b.name));
  const liveWorkers = all.filter((x) => x.role === "worker" && x.address !== coordinator?.address);
  const rosterLive = new Map(); // in roster order
  for (const r of roster) {
    const w = liveWorkers.find((x) => x.workerId === r.id);
    if (w) rosterLive.set(r.id, w);
  }
  const extraWorkers = liveWorkers.filter((w) => !w.workerId || rosterLive.get(w.workerId)?.address !== w.address).sort(sortFn);
  const others = all.filter((x) => x.isAgent && x.address !== coordinator?.address && x.role !== "worker").sort(sortFn);
  // Terminals without an agent: named or busy ones before idle shells.
  const plain = (x) => (x.program?.shell !== false && x.name === x.address ? 1 : 0);
  const shells = all.filter((x) => !x.isAgent && !x.role && x.address !== coordinator?.address)
    .sort((a, b) => plain(a) - plain(b) || String(a.cwd).localeCompare(String(b.cwd)));
  return { coordinator, rosterLive, liveWorkers, extraWorkers, others, shells };
}

function statusDot(t, status, size = 7, hollow = false) {
  const c = status === "blocked" || status === "error" ? t.blocked : status === "working" ? t.working : status === "done" ? t.done : t.idle;
  if (hollow) return div().w(size).h(size).flex_none().rounded_full().border_1().border_color(t.dim);
  return div().w(size).h(size).flex_none().rounded_full().bg(c);
}

function statusColor(t, status) {
  if (status === "blocked" || status === "error") return t.blocked;
  if (status === "working") return t.working;
  if (status === "done") return t.done;
  return t.dim;
}

const AGENT_LOGOS = [
  { test: (k) => k === "antigravity" || k === "agy", icon: "icons/antigravity.svg", tint: false },
  { test: (k) => k.includes("claude"), icon: "icons/claude.svg", tint: false },
  { test: (k) => k.includes("opencode"), icon: "icons/opencode.svg", tint: true },
  { test: (k) => k.includes("codex"), icon: "icons/codex.svg", tint: false },
  { test: (k) => k.includes("gemini"), icon: "icons/gemini.svg", tint: true },
  { test: (k) => k.includes("copilot"), icon: "icons/copilot.svg", tint: true },
  { test: (k) => k.includes("cursor"), icon: "icons/cursor.svg", tint: true },
  { test: (k) => k.includes("hermes"), icon: "icons/hermes.svg", tint: true },
  { test: (k) => k.includes("grok"), icon: "icons/grok.svg", tint: true },
  { test: (k) => k.includes("goose"), icon: "icons/goose.svg", tint: true },
  { test: (k) => k.includes("kimi"), icon: "icons/kimi.svg", tint: false },
  { test: (k) => k === "amp", icon: "icons/amp.svg", tint: false },
  { test: (k) => k.includes("crush"), icon: "icons/crush.svg", tint: false },
  { test: (k) => k === "pi" || k === "pi-agent", icon: "icons/pi.svg", tint: true },
];

function agentLogo(t, item, size = 16, selected = false) {
  const prog = item?.program;
  if (prog?.icon) {
    return prog.tint
      ? svg(prog.icon).size(size).flex_none().text_color(selected ? t.foreground : t.muted)
      : image(prog.icon).size(size).flex_none();
  }
  const keys = [item?.app, prog?.key, prog?.name, item?.name]
    .filter(Boolean)
    .map((s) => String(s).trim().toLowerCase());
  const hit = AGENT_LOGOS.find((entry) => keys.some(entry.test));
  if (hit) {
    return hit.tint
      ? svg(hit.icon).size(size).flex_none().text_color(selected ? t.foreground : t.muted)
      : image(hit.icon).size(size).flex_none();
  }
  return svg("icons/agent.svg").size(size).flex_none().text_color(selected ? t.foreground : t.dim);
}

export default class HarnessWorkers extends View {
  init(_props, cx) {
    this.role = blockProps()?.role ?? "sidebar";
    this.maxWorkers = Number(blockProps()?.maxWorkers ?? 20);
    this.store = null;
    this.starting = new Set();
    this.confirmStartAll = false;
    this.scanning = false;
    this.refreshKey = 0;
    this.handle = cx.focus_handle();
    if (checking()) return;
    if (this.role === "sidebar") {
      this.loadStore(cx);
      this.scanUsage(cx);
      cx.timer.every(15000, (cx) => {
        if (appWindow()?.visible === false) return;
        this.loadStore(cx);
      });
      cx.timer.every(120000, (cx) => {
        if (appWindow()?.visible === false) return;
        this.scanUsage(cx);
      });
      this.watch = null;
      cx.spawn(async (cx) => {
        try {
          for (;;) {
            this.watch = watchFolder(STORE());
            const changed = await this.watch;
            if (!changed || !changed.length) break;
            this.loadStore(cx);
          }
        } catch {
          // Fallback timer handles updates when watchFolder isn't available.
        }
      });
    }
    cx.spawn(async (cx) => {
      for (;;) {
        const cmd = await nextCommand();
        if (cmd === "focus") this.handle.focus();
        else if (cmd === "next-waiting" && this.role === "sidebar") this.focusNextWaiting();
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

  loadStore(cx) {
    cx.spawn(async (cx) => {
      try {
        const r = await exec(CTL(), ["state"], { timeout: 10000 });
        if (r.code === 0 && r.stdout) {
          this.store = JSON.parse(r.stdout);
          this.publishSummary(await this.statusTimes());
          cx.notify();
        }
      } catch {
        // Keep last good state.
      }
    });
  }

  getRoster() {
    const r = this.store?.config?.roster;
    return Array.isArray(r) && r.length ? r : DEFAULT_ROSTER;
  }

  // When agents without a pane last changed state: agents() leaves them out, and the
  // status_ms in terminals() doesn't follow live changes, so ask the core.
  async statusTimes() {
    const inPane = new Set(agents().map((a) => a.address));
    const rest = terminals().filter((x) => x.state === "live" && reportsStatus(x) && !inPane.has(x.address));
    const since = {};
    await Promise.all(rest.map(async ({ address }) => {
      const r = await hc(["get", address, "--json"]);
      if (r.code !== 0) return; // It ended meanwhile.
      const { status, status_ms } = JSON.parse(r.stdout);
      if (status?.state && status_ms) since[address] = { status: status.state, ms: status_ms };
    }));
    return Object.fromEntries(Object.entries(since).sort());
  }

  publishSummary(since) {
    const { summary, today, config } = this.store;
    const next = {
      pending: summary?.inbox_pending ?? 0,
      prs: summary?.prs_open ?? 0,
      issues: summary?.issues_open ?? 0,
      cost: today?.cost_usd ?? null,
      budget: config?.daily_budget_usd ?? null,
      since,
    };
    // Setting a shared value redraws every mod, so only when it changed.
    if (JSON.stringify(shared(SUMMARY_KEY)) !== JSON.stringify(next)) setShared(SUMMARY_KEY, next);
  }

  // Today's cost and each worker's own usage; the store watch picks up what it writes.
  scanUsage(cx) {
    if (this.scanning) return;
    this.scanning = true;
    cx.spawn(async () => {
      try {
        await exec(CTL(), ["usage-live"], { timeout: 60000 });
      } catch {
        // Keep the last numbers; the next tick retries.
      } finally {
        this.scanning = false;
      }
    });
  }

  focusAgent(addr) {
    run("layout.select", { stack: "center-view", child: "agent-view" });
    run("agent.focus", { terminal: addr });
  }

  openTerminal(item) {
    if (!panes().some((p) => p.terminal === item.address)) {
      run("terminal.peek", { terminal: item.address });
      return;
    }
    run("layout.select", { stack: "center-view", child: "tab-view" });
    run("pane.focus", { terminal: item.address });
  }

  openBoard(tab) {
    setShared(UI_TAB_KEY, tab);
    run("layout.show", { id: "board-panel" });
    run("layout.select", { stack: "board-stack", child: tab === "changes" ? "changes" : "board" });
  }

  // Agents that need a reply first, else ones that finished unseen; again goes to the next one.
  focusNextWaiting() {
    const { coordinator, rosterLive, extraWorkers, others } = classifyTerminals(agents(), terminals(), this.getRoster());
    const all = [coordinator, ...rosterLive.values(), ...extraWorkers, ...others].filter(Boolean);
    const blocked = all.filter((x) => x.status === "blocked" || x.status === "error");
    const waiting = blocked.length ? blocked : all.filter((x) => x.status === "done");
    if (!waiting.length) {
      notify({ title: "No agent is waiting for you", level: "info", timeout: 2000 });
      return;
    }
    const shown = shownAddress();
    const at = waiting.findIndex((x) => x.address === shown);
    this.focusAgent(waiting[(at + 1) % waiting.length].address);
  }

  toggleFold(key) {
    const fold = shared(UI_FOLD_KEY) ?? {};
    setShared(UI_FOLD_KEY, { ...fold, [key]: !fold[key] });
  }

  async launchRosterWorker(spec, cwd) {
    const coordName = this.store?.config?.coordinator_name || "Stella";
    const cli = spec.cli || this.store?.config?.default_cli || "agy";
    const task = `Stand by as ${spec.name} (${spec.specialty}) for Harness coordinator ${coordName}. Adopt this role strictly, confirm readiness in one line, and wait for tasks.`;
    const launch = await buildLaunchArgs(cli, spec.template || spec.id, task);
    const r = await hc([
      "run", "--json", "--bg", "--keep", "--name", spec.id, "--cwd", cwd,
      "--label", "harness.role=worker",
      "--label", `harness.worker_id=${spec.id}`,
      "--label", `harness.specialty=${spec.specialty}`,
      "--label", `harness.project=${spec.specialty}`,
      ...launch,
    ]);
    const addr = r.code === 0 ? launchedAddress(r) : null;
    if (!addr) {
      notify({ title: `Could not start ${spec.name}`, body: r.stderr.trim(), level: "error" });
      return null;
    }
    await exec(CTL(), [
      "worker-upsert", "--id", addr, "--name", spec.name,
      "--project", spec.specialty, "--cwd", cwd, "--kanban-col", "queued",
      "--summary", spec.summary || spec.specialty,
      "--lineage-event", "start_global_worker", "--lineage-actor", "user",
    ]);
    this.bumpRefresh();
    return addr;
  }

  // Starts them one after another; a single one is shown once it runs.
  startRoster(specs, cx) {
    const todo = specs.filter((s) => !this.starting.has(s.id));
    if (!todo.length) return;
    for (const s of todo) this.starting.add(s.id);
    this.confirmStartAll = false;
    cx.notify();
    const cwd = focused()?.cwd || spaces().find((s) => s.active)?.folder || home();
    cx.spawn(async (cx) => {
      try {
        for (const spec of todo) {
          const addr = await this.launchRosterWorker(spec, cwd);
          if (addr && todo.length === 1) this.focusAgent(addr);
          this.starting.delete(spec.id);
          cx.notify();
        }
      } finally {
        for (const s of todo) this.starting.delete(s.id);
        cx.notify();
      }
    });
  }

  openDetail(worker, meta) {
    openOverlay({
      mod: "harness-detail",
      kind: "dialog",
      frame: "none",
      width: 760,
      height: 580,
      props: {
        role: "detail",
        workerId: worker.address,
        workerName: worker.project || worker.name || worker.address,
        cwd: worker.cwd || "",
        liveStatus: worker.status || "idle",
        taskId: worker.taskId || meta?.task_id || null,
        isCoordinator: isCoordinator(worker),
        isGlobalRoster: Boolean(worker.workerId && this.getRoster().some((r) => r.id === worker.workerId)),
      },
    });
  }

  openStartCoordinator() {
    const sp = spaces().find((s) => s.active);
    const f = focused();
    openOverlay({
      mod: "harness-detail",
      kind: "dialog",
      frame: "none",
      width: 480,
      height: 360,
      props: {
        role: "start-coordinator",
        name: this.store?.config?.coordinator_name || "Stella",
        folder: f?.cwd || sp?.folder || home(),
        cli: this.store?.config?.default_cli || "agy",
      },
    });
  }

  openSpawnWorker() {
    const sp = spaces().find((s) => s.active);
    const f = focused();
    openOverlay({
      mod: "harness-detail",
      kind: "dialog",
      frame: "none",
      width: 480,
      height: 410,
      props: {
        role: "spawn-worker",
        folder: f?.cwd || sp?.folder || home(),
        cli: this.store?.config?.default_cli || "agy",
      },
    });
  }

  openRecipes() {
    openOverlay({
      mod: "harness-detail",
      kind: "dialog",
      frame: "none",
      width: 560,
      height: 560,
      props: {
        role: "recipe",
        folder: focused()?.cwd || spaces().find((s) => s.active)?.folder || home(),
        cli: this.store?.config?.default_cli || "agy",
      },
    });
  }

  openNewMenu() {
    openOverlay({
      mod: "harness-detail",
      kind: "popup",
      frame: "none",
      width: 260,
      height: 360,
      props: { role: "new-menu" },
    });
  }

  openLayoutPicker() {
    openOverlay({
      mod: "harness-detail",
      kind: "popup",
      frame: "none",
      width: 220,
      height: 220,
      props: { role: "layout-picker" },
    });
  }

  openCliSettings() {
    openOverlay({
      mod: "harness-detail",
      kind: "dialog",
      frame: "none",
      width: 540,
      height: 520,
      props: { role: "cli-settings" },
    });
  }

  renderHeader(t) {
    const roster = this.getRoster();
    const { coordinator, liveWorkers, others, shells } = classifyTerminals(agents(), terminals(), roster);
    const activeAddr = shownAddress();
    const live = [coordinator, ...liveWorkers, ...others].filter(Boolean);
    const current = [...live, ...shells].find((x) => x.address === activeAddr) ?? live[0] ?? null;
    const isShell = shells.includes(current);
    const needReply = live.filter((x) => x.status === "blocked" || x.status === "error").length;
    const summary = shared(SUMMARY_KEY) ?? {};
    const badge = needReply + (summary.pending ?? 0);
    const spent = summary.budget && summary.cost != null ? summary.cost / summary.budget : 0;
    const root = layout();
    const boardNode = findNode(root, "board-panel");
    const boardOpen = Boolean(boardNode && !boardNode.hidden);
    const centerView = findNode(root, "center-view");
    const showTab = centerView?.active === "tab-view";
    const w = appWindow();
    const coordName = this.store?.config?.coordinator_name || "Stella";

    const headerBtn = (id, label, onClick, opts = {}) =>
      h_flex().id(id).h(26).px(opts.px ?? 9).gap(5).flex_none().items_center().rounded(6)
        .border_1().border_color(opts.active ? t.input : t.border)
        .bg(opts.active ? t.selected : t.chrome)
        .text_size(12).text_color(opts.active ? t.foreground : t.muted)
        .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop).on_click(onClick)
        .when(Boolean(opts.icon), (el) => el.child(svg(opts.icon).size(13).flex_none().text_color(opts.active ? t.foreground : t.muted)))
        .when(Boolean(label), (el) => el.child(label))
        .when(Boolean(opts.badge), (el) =>
          el.child(
            h_flex().h(16).min_w(16).px(4).flex_none().items_center().justify_center().rounded_full()
              .bg(opts.badgeColor).font_family(mono()).text_size(10.5).font_semibold().text_color(t.background)
              .child(String(opts.badge))
          )
        );

    const winBtn = (id, iconChild, onClick, danger = false) =>
      div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6)
        .text_color(t.dim).hover((s) => s.bg(danger ? t.blocked : t.hover).text_color(danger ? t.background : t.foreground))
        .on_mouse_down("left", stop).on_click(onClick).child(iconChild);

    return h_flex().id("harness-header").size_full().min_w(0).px(12).gap(10).items_center().bg(t.chrome)
      .child(
        h_flex().flex_1().min_w(0).gap(8).items_center()
          .when(Boolean(current), (el) =>
            el.child(statusDot(t, current.status, 7, isShell))
              .child(div().min_w(0).truncate().text_size(13.5).font_semibold().text_color(t.foreground).child(isCoordinator(current) ? coordName : this.label(current)))
              .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(current.address))
              .child(div().flex_none().text_size(12).text_color(t.muted).child(current.cwd ? prettyCwd(current.cwd) : ""))
              .when(!isShell, (x) =>
                x.child(div().flex_none().text_size(11).text_color(statusColor(t, current.status)).child([fmtStatus(current.status), fmtSince(current.since)].filter(Boolean).join(" · ")))
              )
          )
          .when(!current, (el) => el.child(div().text_size(13).text_color(t.muted).child("No active agent terminal")))
      )
      .when(summary.cost != null, (el) =>
        el.child(
          h_flex().id("hdr-cost").h(26).px(7).flex_none().items_center().rounded(6)
            .font_family(mono()).text_size(11.5)
            .text_color(spent >= 1 ? t.blocked : (spent >= 0.8 ? t.working : t.muted))
            .tooltip(summary.budget ? `Today's API-equivalent cost, ${Math.round(spent * 100)}% of your daily budget` : "Today's API-equivalent cost. Set a daily budget in Stats.")
            .cursor_pointer().hover((s) => s.bg(t.hover))
            .on_mouse_down("left", stop).on_click(() => this.openBoard("stats"))
            .child(summary.budget ? `${fmtUsd(summary.cost)} / ${fmtUsd(summary.budget)}` : `${fmtUsd(summary.cost)} today`)
        )
      )
      .when(Boolean(current) && !isShell, (el) =>
        el.child(headerBtn("hdr-detail", "Detail", () => this.openDetail(current, null)))
      )
      .child(
        headerBtn(
          "hdr-new",
          "New",
          () => this.openNewMenu(),
          { icon: "mods/workspace-chrome/plus.svg" }
        )
      )
      .when(showTab, (el) =>
        el.child(
          headerBtn(
            "hdr-agent-view",
            "Agent view",
            () => run("layout.select", { stack: "center-view", child: "agent-view" }),
            { active: true }
          )
        )
      )
      .child(
        headerBtn(
          "hdr-board",
          "Board",
          () => run("layout.toggle", { id: "board-panel" }),
          { active: boardOpen, icon: "mods/workspace-chrome/panel-right.svg", badge, badgeColor: needReply ? t.blocked : t.accent }
        )
      )
      .when(Boolean(w?.buttons), (el) =>
        el.child(div().w(1).h(16).flex_none().bg(t.border))
          .child(winBtn("hdr-min", "−", () => run("window.minimize")))
          .child(winBtn("hdr-max", "□", () => run("window.maximize")))
          .child(winBtn("hdr-close", svg("mods/workspace-chrome/x.svg").size(13).text_color(t.muted), () => run("window.close"), true))
      );
  }

  // Workers go by name; other agents by what they're working on; terminals by name, program or folder.
  label(item) {
    if (item.role === "worker") return item.project || item.name;
    if (item.isAgent && taskTitle(item)) return taskTitle(item);
    if (item.name !== item.address) return item.name;
    if (item.isAgent) return item.program?.name || item.address;
    return item.program?.shell === false ? item.program.name : prettyCwd(item.cwd) || item.address;
  }

  renderSidebar(t, cx) {
    const reqRefresh = Number(shared(REFRESH_KEY) ?? 0);
    if (reqRefresh !== this.refreshKey) {
      this.refreshKey = reqRefresh;
      if (!checking()) cx.spawn(async (cx) => { await cx.sleep(0); this.loadStore(cx); });
    }

    const roster = this.getRoster();
    const { coordinator, rosterLive, liveWorkers, extraWorkers, others, shells } = classifyTerminals(agents(), terminals(), roster);
    const fold = shared(UI_FOLD_KEY) ?? {};
    const ordered = [coordinator, ...rosterLive.values(), ...extraWorkers, ...others].filter(Boolean);
    setAgentOrder(ordered.map((x) => x.address));

    const activeAddr = shownAddress();
    const workerMeta = new Map((this.store?.workers ?? []).map((w) => [w.id, w]));
    const maxW = this.store?.config?.max_workers ?? this.maxWorkers;
    const coordName = this.store?.config?.coordinator_name || "Stella";
    const blockedCount = liveWorkers.filter((x) => x.status === "blocked" || x.status === "error").length;
    const offlineRoster = roster.filter((r) => !rosterLive.has(r.id));
    const startable = offlineRoster.filter((r) => !this.starting.has(r.id)).slice(0, Math.max(0, maxW - liveWorkers.length));
    const busyShells = shells.filter((x) => x.program?.shell === false).length;

    const railPrefix = (isLast) =>
      h_flex().w(24).h_full().flex_none().items_center().pl(14)
        .child(
          v_flex().w(1).h_full().flex_none()
            .child(div().w(1).flex_1().bg(t.border))
            .child(div().w(1).flex_1().bg(isLast ? t.chrome : t.border))
        )
        .child(div().w(9).h(1).flex_none().bg(t.border));

    const liveRow = (item, meta, isWorker, isLast, tagText = null) => {
      const selected = activeAddr === item.address;
      const msg = item.status === "idle" ? null : item.msg;
      const summary = item.status === "blocked" || item.status === "error"
        ? [fmtStatus(item.status), item.msg].filter(Boolean).join(" · ")
        : (isWorker
          ? (msg || taskTitle(item) || tagText || meta?.summary || prettyCwd(item.cwd))
          : [prettyCwd(item.cwd), msg].filter(Boolean).join(" · ")) || item.address;
      const col = statusColor(t, item.status);
      const statusMark = item.status === "working"
        ? svg("mods/workspace-chrome/spinner.svg").size(11).flex_none().text_color(t.working).spin(900)
        : statusDot(t, item.status, 7);
      return h_flex().id(`wk-${item.address}`).h(44).pr(10).gap(0).items_center().cursor_pointer()
        .bg(selected ? t.selected : t.chrome)
        .hover((s) => s.bg(selected ? t.selected : t.hover))
        .on_mouse_down("left", stop)
        .on_click(() => this.focusAgent(item.address))
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.openDetail(item, meta); })
        .when(isWorker, (el) => el.child(railPrefix(isLast)))
        .when(!isWorker, (el) => el.child(div().w(14).flex_none()))
        .child(
          h_flex().flex_1().min_w(0).gap(8).items_center()
            .child(
              isWorker
                ? statusMark
                : div().w(18).h(18).flex_none().flex().items_center().justify_center().child(agentLogo(t, item, 16, selected))
            )
            .child(
              v_flex().flex_1().min_w(0).gap(1)
                .child(
                  h_flex().gap(6).items_center()
                    .child(div().flex_1().min_w(0).truncate().text_size(13).font_medium().text_color(selected ? t.foreground : (item.status === "idle" ? t.muted : t.foreground)).child(this.label(item)))
                    .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(item.address))
                    .when(!isWorker, (el) => el.child(div().w(11).flex_none().flex().items_center().justify_center().child(statusMark)))
                )
                .child(
                  h_flex().gap(6).items_center()
                    .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(item.status === "blocked" ? col : t.dim).child(summary))
                    .child(div().flex_none().font_family(mono()).text_size(10.5).text_color(t.dim).child(fmtSince(item.since)))
                )
            )
        );
    };

    const shellRow = (item) => {
      const selected = activeAddr === item.address;
      const busy = item.program?.shell === false;
      const folder = prettyCwd(item.cwd);
      return h_flex().id(`sh-${item.address}`).h(28).px(14).gap(8).items_center().cursor_pointer()
        .bg(selected ? t.selected : t.chrome).hover((s) => s.bg(selected ? t.selected : t.hover))
        .on_mouse_down("left", stop).on_click(() => this.openTerminal(item))
        .child(div().w(18).flex_none().flex().items_center().justify_center().child(statusDot(t, busy ? "working" : "idle", 6, !busy)))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(selected ? t.foreground : t.muted).child(this.label(item)))
        .when(this.label(item) !== folder, (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(folder)))
        .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(item.address));
    };

    const foldHead = (key, label) =>
      h_flex().id(`fold-${key}`).h(24).flex_1().min_w(0).gap(5).items_center().rounded(4).cursor_pointer()
        .text_size(11.5).text_color(t.dim).hover((s) => s.text_color(t.foreground))
        .on_mouse_down("left", stop).on_click(() => this.toggleFold(key))
        .child(svg(fold[key] ? "mods/workspace-chrome/chevron-down.svg" : "mods/workspace-chrome/chevron-right.svg").size(11).flex_none().text_color(t.dim))
        .child(label);

    const textBtn = (id, label, color, onClick) =>
      h_flex().id(id).h(22).px(6).flex_none().items_center().rounded(4)
        .text_size(11).text_color(color).cursor_pointer().hover((s) => s.bg(t.hover))
        .on_mouse_down("left", stop).on_click(onClick).child(label);

    const offlineRow = (spec, isLast) => {
      const busy = this.starting.has(spec.id);
      const defCli = this.store?.config?.default_cli || "agy";
      const cliTag = spec.cli && spec.cli !== defCli ? (spec.cli === "opencode" ? "oc" : (spec.cli === "claude" ? "cc" : spec.cli)) : null;
      return h_flex().id(`rst-${spec.id}`).h(44).pr(10).gap(0).items_center()
        .bg(t.chrome).hover((s) => s.bg(t.hover))
        .child(railPrefix(isLast))
        .child(
          h_flex().flex_1().min_w(0).gap(8).items_center()
            .child(busy ? svg("mods/workspace-chrome/spinner.svg").size(11).flex_none().text_color(t.working).spin(900) : statusDot(t, "idle", 7, true))
            .child(
              v_flex().flex_1().min_w(0).gap(1)
                .child(
                  h_flex().gap(6).items_center()
                    .child(div().flex_1().min_w(0).truncate().text_size(13).font_medium().text_color(t.muted).child(spec.name))
                    .when(Boolean(cliTag), (el) => el.child(div().flex_none().font_family(mono()).text_size(10).text_color(t.accent).child(cliTag)))
                    .child(div().flex_none().font_family(mono()).text_size(10.5).text_color(t.dim).child(spec.specialty))
                )
                .child(div().truncate().text_size(11.5).text_color(t.dim).child(busy ? "starting…" : (spec.summary || "standby")))
            )
            .when(!busy, (el) =>
              el.child(
                h_flex().id(`start-${spec.id}`).h(22).px(7).flex_none().items_center().rounded(4)
                  .border_1().border_color(t.input).bg(t.surface)
                  .text_size(11).text_color(t.muted).cursor_pointer()
                  .hover((s) => s.bg(t.raised).text_color(t.foreground))
                  .on_mouse_down("left", stop)
                  .on_click((_e, cx) => this.startRoster([spec], cx))
                  .child("Start")
              )
            )
        );
    };

    const utilBtn = (id, label, onClick, iconPath) =>
      h_flex().id(id).h(28).px(8).gap(6).flex_1().min_w(0).items_center().justify_center().rounded(6)
        .text_size(12).text_color(t.muted).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop).on_click(onClick)
        .when(Boolean(iconPath), (el) => el.child(svg(iconPath).size(13).flex_none().text_color(t.muted)))
        .child(label);

    return v_flex().id("harness-sidebar").track_focus(this.handle).size_full().min_h(0).bg(t.chrome).text_color(t.foreground)
      // Product mark & title
      .child(
        h_flex().h(42).flex_none().px(14).gap(9).items_center().border_b(1).border_color(t.border)
          .child(image("frame/welcome/herdr.png").size(19).rounded(4).flex_none())
          .child(div().text_size(14).font_semibold().text_color(t.foreground).child("Equinox"))
          .child(div().flex_1())
          .child(
            div().font_family(mono()).text_size(11).text_color(blockedCount ? t.blocked : t.dim)
              .child(`${liveWorkers.length}/${maxW}`)
          )
      )
      // Pinned Coordinator (Stella)
      .child(
        v_flex().flex_none().px(10).pt(12).pb(6).gap(6)
          .child(
            h_flex().px(4).items_center()
              .child(div().flex_1().text_size(11.5).text_color(t.dim).child("Coordinator"))
              .when(Boolean(coordinator), (el) =>
                el.child(div().font_family(mono()).text_size(11).text_color(t.dim).child(coordinator.address))
              )
          )
          .when(Boolean(coordinator), (el) =>
            el.child(
              h_flex().id("coord-card").h(48).px(10).gap(9).items_center().rounded(6)
                .border_1().border_color(activeAddr === coordinator.address ? t.accent : t.input)
                .bg(activeAddr === coordinator.address ? t.selected : t.surface)
                .cursor_pointer().hover((s) => s.bg(t.hover))
                .on_mouse_down("left", stop)
                .on_click(() => this.focusAgent(coordinator.address))
                .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.openDetail(coordinator, workerMeta.get(coordinator.address)); })
                .child(
                  coordinator.status === "working"
                    ? svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)
                    : statusDot(t, coordinator.status, 8)
                )
                .child(
                  v_flex().flex_1().min_w(0).gap(1)
                    .child(div().truncate().text_size(13.5).font_semibold().text_color(t.foreground).child(coordName))
                    .child(div().truncate().text_size(11.5).text_color(statusColor(t, coordinator.status)).child([fmtStatus(coordinator.status), fmtSince(coordinator.since), coordinator.status === "idle" ? null : coordinator.msg].filter(Boolean).join(" · ")))
                )
                .child(
                  div().id("coord-det").px(6).py(2).rounded(4).text_size(11).text_color(t.muted)
                    .hover((s) => s.bg(t.raised).text_color(t.foreground))
                    .on_mouse_down("left", stop)
                    .on_click((_e, cx) => { cx.stop_propagation(); this.openDetail(coordinator, workerMeta.get(coordinator.address)); })
                    .child("Info")
                )
            )
          )
          .when(!coordinator, (el) =>
            el.child(
              h_flex().id("coord-start").h(36).px(10).gap(7).items_center().justify_center().rounded(6)
                .bg(t.solid).text_color(t.solid_foreground).text_size(12.5).font_semibold().cursor_pointer()
                .hover((s) => s.opacity(0.9)).on_mouse_down("left", stop)
                .on_click(() => this.openStartCoordinator())
                .child(svg("mods/workspace-chrome/plus.svg").size(13).flex_none().text_color(t.solid_foreground))
                .child(`Start ${coordName}`)
            )
          )
      )
      // Persistent Global Roster + Extra Workers Dispatch Rail (zero close buttons)
      .child(
        div().id("workers-scroll").flex_1().min_h(0).overflow_y_scrollbar()
          .child(
            v_flex().pb(12)
              .child(
                h_flex().px(14).pt(10).pb(4).gap(6).items_center()
                  .child(div().flex_1().text_size(11.5).text_color(blockedCount ? t.blocked : t.dim).child(blockedCount ? `Workers · ${blockedCount} waiting` : "Workers"))
                  .child(textBtn("open-recipes", "Recipes", t.accent, () => this.openRecipes()))
                  .child(
                    h_flex().id("spawn-worker").h(22).px(5).gap(2).items_center().rounded(4)
                      .text_size(11).text_color(liveWorkers.length >= maxW ? t.dim : t.muted)
                      .when(liveWorkers.length < maxW, (el) =>
                        el.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
                          .on_mouse_down("left", stop).on_click(() => this.openSpawnWorker())
                      )
                      .child(svg("mods/workspace-chrome/plus.svg").size(11).text_color(liveWorkers.length >= maxW ? t.dim : t.muted))
                      .child("New")
                  )
              )
              .when(liveWorkers.length === 0, (el) => el.child(div().px(14).pb(4).text_size(11.5).text_color(t.dim).child("None running")))
              .children([...rosterLive.values()].map((w, i) =>
                liveRow(w, workerMeta.get(w.address), true, i === rosterLive.size - 1 && extraWorkers.length === 0, w.specialty)
              ))
              .children(extraWorkers.map((w, i) => liveRow(w, workerMeta.get(w.address), true, i === extraWorkers.length - 1)))
              .when(others.length > 0, (el) =>
                el.child(div().px(14).pt(10).pb(4).text_size(11.5).text_color(t.dim).child("Other agents"))
                  .children(others.map((o) => liveRow(o, workerMeta.get(o.address), false, false)))
              )
              .child(div().h(1).mx(14).mt(10).mb(6).bg(t.border))
              .when(shells.length > 0, (el) =>
                el.child(h_flex().px(12).child(foldHead("terminals", `Terminals · ${shells.length}${busyShells ? ` (${busyShells} running)` : ""}`)))
                  .when(Boolean(fold.terminals), (x) => x.children(shells.map(shellRow)))
              )
              .when(offlineRoster.length > 0, (el) =>
                el.child(
                  h_flex().px(12).items_center()
                    .child(foldHead("offline", `Offline workers · ${offlineRoster.length}`))
                    .when(startable.length > 0 && !this.confirmStartAll, (x) =>
                      x.child(textBtn("start-all-roster", "Start all…", t.muted, (_e, cx) => { this.confirmStartAll = true; cx.notify(); }))
                    )
                )
                  .when(this.confirmStartAll && startable.length > 0, (x) =>
                    x.child(
                      v_flex().mx(12).my(4).p(10).gap(8).rounded(6).border_1().border_color(t.input).bg(t.surface)
                        .child(div().text_size(12).text_color(t.foreground).child(`Start ${startable.length} agents? Each one begins with a prompt and uses tokens right away.`))
                        .child(
                          h_flex().gap(6)
                            .child(
                              h_flex().id("start-all-go").h(24).px(9).items_center().rounded(5).bg(t.solid)
                                .text_size(11.5).font_semibold().text_color(t.solid_foreground).cursor_pointer().hover((s) => s.opacity(0.88))
                                .on_mouse_down("left", stop).on_click((_e, cx) => this.startRoster(startable, cx))
                                .child(`Start ${startable.length}`)
                            )
                            .child(textBtn("start-all-cancel", "Cancel", t.muted, (_e, cx) => { this.confirmStartAll = false; cx.notify(); }))
                        )
                    )
                  )
                  .when(Boolean(fold.offline), (x) => x.children(offlineRoster.map((spec, i) => offlineRow(spec, i === offlineRoster.length - 1))))
              )
          )
      )
      // Footer utilities
      .child(
        h_flex().h(40).flex_none().px(6).gap(2).items_center().border_t(1).border_color(t.border)
          .child(utilBtn("sb-layout", "Layout", () => this.openLayoutPicker(), "mods/workspace-chrome/layers.svg"))
          .child(utilBtn("sb-cli", "CLI", () => this.openCliSettings(), "icons/agent.svg"))
          .child(utilBtn("sb-settings", "Settings", () => run("app.settings"), "mods/workspace-chrome/settings.svg"))
      );
  }

  render(cx) {
    const t = theme();
    if (this.role === "header") return this.renderHeader(t);
    return this.renderSidebar(t, cx);
  }
}
