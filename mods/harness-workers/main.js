// Harness Workers mod: renders the left Dispatch Rail (Stella + Global Specialist Roster
// Luna, Veronica, Clara, May, Axie + any extra ad-hoc workers, zero close buttons)
// and the compact center header bar (window drag + active identity + Linux window controls).
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import {
  exec, hc, home, run, spaces, agents, terminals, focused, layout, window as appWindow,
  theme, settings, shared, setShared, setAgentOrder, openOverlay, nextCommand, checking,
  props as blockProps, watchFolder, readTextFile,
} from "herdr";

const CTL = () => `${home()}/.local/share/herdr-harness/bin/harnessctl`;
const STORE = () => `${home()}/.local/share/herdr-harness`;
const REFRESH_KEY = "harness.refresh.v1";
const STATUS_RANK = { blocked: 0, error: 0, working: 1, done: 2, idle: 3 };
const stripFrontmatter = (txt) => String(txt ?? "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "").trim();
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

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const f = findNode(child, id);
    if (f) return f;
  }
  return null;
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
    const merged = {
      ...(prev ?? {}),
      address: t.address,
      name: t.name ?? prev?.name ?? t.address,
      template: t.template ?? null,
      status: prev?.status ?? (t.status && t.status !== "none" ? t.status : "idle"),
      cwd: t.foreground?.cwd ?? t.cwd ?? prev?.cwd ?? "",
      labels,
      program: prev?.program ?? t.program ?? null,
      app: prev?.app ?? t.app ?? null,
      isAgent: Boolean(prev),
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
  const rosterLive = new Map();
  for (const w of liveWorkers) {
    if (w.workerId && rosterIds.has(w.workerId) && !rosterLive.has(w.workerId)) rosterLive.set(w.workerId, w);
  }
  const extraWorkers = liveWorkers.filter((w) => !w.workerId || rosterLive.get(w.workerId)?.address !== w.address).sort(sortFn);
  const others = all.filter((x) => x.isAgent && x.address !== coordinator?.address && x.role !== "worker").sort(sortFn);
  return { coordinator, rosterLive, liveWorkers, extraWorkers, others };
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
    this.refreshKey = 0;
    this.handle = cx.focus_handle();
    if (checking()) return;
    if (this.role === "sidebar") {
      this.loadStore(cx);
      cx.timer.every(15000, (cx) => {
        if (appWindow()?.visible === false) return;
        this.loadStore(cx);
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

  startRosterWorker(spec, cx, focusAfter = true) {
    if (this.starting.has(spec.id)) return;
    this.starting.add(spec.id);
    cx.notify();
    const coordName = this.store?.config?.coordinator_name || "Stella";
    const sp = spaces().find((s) => s.active);
    const f = focused();
    const cwd = f?.cwd || sp?.folder || home();
    cx.spawn(async (cx) => {
      try {
        const cli = spec.cli || this.store?.config?.default_cli || "agy";
        const task = `Stand by as ${spec.name} (${spec.specialty}) for Harness coordinator ${coordName}. Adopt this role strictly, confirm readiness in one line, and wait for tasks.`;
        const launch = await buildLaunchArgs(cli, spec.template || spec.id, task);
        const r = await hc([
          "run", "--bg", "--keep", "--name", spec.id, "--cwd", cwd,
          "--label", "harness.role=worker",
          "--label", `harness.worker_id=${spec.id}`,
          "--label", `harness.specialty=${spec.specialty}`,
          "--label", `harness.project=${spec.specialty}`,
          ...launch,
        ]);
        if (r.code === 0) {
          const addr = r.stdout.trim().split(/\s+/).pop();
          if (addr) {
            await exec(CTL(), [
              "worker-upsert", "--id", addr, "--name", spec.name,
              "--project", spec.specialty, "--cwd", cwd, "--kanban-col", "queued",
              "--summary", spec.summary || spec.specialty,
              "--lineage-event", "start_global_worker", "--lineage-actor", "user",
            ]);
            this.bumpRefresh();
            if (focusAfter) {
              run("layout.select", { stack: "center-view", child: "agent-view" });
              run("agent.focus", { terminal: addr });
            }
          }
        }
      } finally {
        this.starting.delete(spec.id);
        cx.notify();
      }
    });
  }

  startAllRoster(offlineSpecs, cx) {
    const todo = offlineSpecs.filter((s) => !this.starting.has(s.id));
    if (!todo.length) return;
    for (const s of todo) this.starting.add(s.id);
    cx.notify();
    const coordName = this.store?.config?.coordinator_name || "Stella";
    const sp = spaces().find((s) => s.active);
    const f = focused();
    const cwd = f?.cwd || sp?.folder || home();
    cx.spawn(async (cx) => {
      try {
        for (const spec of todo) {
          const cli = spec.cli || this.store?.config?.default_cli || "agy";
          const task = `Stand by as ${spec.name} (${spec.specialty}) for Harness coordinator ${coordName}. Adopt this role strictly, confirm readiness in one line, and wait for tasks.`;
          const launch = await buildLaunchArgs(cli, spec.template || spec.id, task);
          const r = await hc([
            "run", "--bg", "--keep", "--name", spec.id, "--cwd", cwd,
            "--label", "harness.role=worker",
            "--label", `harness.worker_id=${spec.id}`,
            "--label", `harness.specialty=${spec.specialty}`,
            "--label", `harness.project=${spec.specialty}`,
            ...launch,
          ]);
          if (r.code === 0) {
            const addr = r.stdout.trim().split(/\s+/).pop();
            if (addr) {
              await exec(CTL(), [
                "worker-upsert", "--id", addr, "--name", spec.name,
                "--project", spec.specialty, "--cwd", cwd, "--kanban-col", "queued",
                "--summary", spec.summary || spec.specialty,
                "--lineage-event", "start_global_worker", "--lineage-actor", "user",
              ]);
            }
          }
          this.starting.delete(spec.id);
          this.bumpRefresh();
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
    const { coordinator, liveWorkers, others } = classifyTerminals(agents(), terminals(), roster);
    const f = focused();
    const activeAddr = f?.agent ?? f?.terminal ?? null;
    const current = [coordinator, ...liveWorkers, ...others].filter(Boolean).find((x) => x.address === activeAddr)
      ?? coordinator ?? liveWorkers[0] ?? others[0] ?? null;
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
        .when(Boolean(label), (el) => el.child(label));

    const winBtn = (id, iconChild, onClick, danger = false) =>
      div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6)
        .text_color(t.dim).hover((s) => s.bg(danger ? t.blocked : t.hover).text_color(danger ? t.background : t.foreground))
        .on_mouse_down("left", stop).on_click(onClick).child(iconChild);

    return h_flex().id("harness-header").size_full().min_w(0).px(12).gap(10).items_center().bg(t.chrome)
      .child(
        h_flex().flex_1().min_w(0).gap(8).items_center()
          .when(Boolean(current), (el) =>
            el.child(statusDot(t, current.status, 7))
              .child(div().flex_none().text_size(13.5).font_semibold().text_color(t.foreground).child(isCoordinator(current) ? coordName : (current.project || current.name)))
              .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(current.address))
              .child(div().min_w(0).truncate().text_size(12).text_color(t.muted).child(current.cwd ? prettyCwd(current.cwd) : ""))
              .child(div().flex_none().text_size(11).text_color(statusColor(t, current.status)).child(fmtStatus(current.status)))
          )
          .when(!current, (el) => el.child(div().text_size(13).text_color(t.muted).child("No active agent terminal")))
      )
      .when(Boolean(current), (el) =>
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
          { active: boardOpen, icon: "mods/workspace-chrome/panel-right.svg" }
        )
      )
      .when(Boolean(w?.buttons), (el) =>
        el.child(div().w(1).h(16).flex_none().bg(t.border))
          .child(winBtn("hdr-min", "−", () => run("window.minimize")))
          .child(winBtn("hdr-max", "□", () => run("window.maximize")))
          .child(winBtn("hdr-close", svg("mods/workspace-chrome/x.svg").size(13).text_color(t.muted), () => run("window.close"), true))
      );
  }

  renderSidebar(t, cx) {
    const reqRefresh = Number(shared(REFRESH_KEY) ?? 0);
    if (reqRefresh !== this.refreshKey) {
      this.refreshKey = reqRefresh;
      if (!checking()) cx.spawn(async (cx) => { await cx.sleep(0); this.loadStore(cx); });
    }

    const roster = this.getRoster();
    const { coordinator, rosterLive, liveWorkers, extraWorkers, others } = classifyTerminals(agents(), terminals(), roster);
    const ordered = [coordinator, ...roster.map((r) => rosterLive.get(r.id)).filter(Boolean), ...extraWorkers, ...others].filter(Boolean);
    setAgentOrder(ordered.map((x) => x.address));

    const f = focused();
    const activeAddr = f?.agent ?? f?.terminal ?? null;
    const workerMeta = new Map((this.store?.workers ?? []).map((w) => [w.id, w]));
    const maxW = this.store?.config?.max_workers ?? this.maxWorkers;
    const coordName = this.store?.config?.coordinator_name || "Stella";
    const blockedCount = liveWorkers.filter((x) => x.status === "blocked" || x.status === "error").length;
    const offlineRoster = roster.filter((r) => !rosterLive.has(r.id));

    const focusAddr = (addr) => {
      run("layout.select", { stack: "center-view", child: "agent-view" });
      run("agent.focus", { terminal: addr });
    };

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
      const summary = item.status === "blocked" ? "needs reply" : (tagText || meta?.summary || (item.cwd ? prettyCwd(item.cwd) : item.address));
      const col = statusColor(t, item.status);
      const statusMark = item.status === "working"
        ? svg("mods/workspace-chrome/spinner.svg").size(11).flex_none().text_color(t.working).spin(900)
        : statusDot(t, item.status, 7);
      return h_flex().id(`wk-${item.address}`).h(44).pr(10).gap(0).items_center().cursor_pointer()
        .bg(selected ? t.selected : t.chrome)
        .hover((s) => s.bg(selected ? t.selected : t.hover))
        .on_mouse_down("left", stop)
        .on_click(() => focusAddr(item.address))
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
                    .child(div().flex_1().min_w(0).truncate().text_size(13).font_medium().text_color(selected ? t.foreground : (item.status === "idle" ? t.muted : t.foreground)).child(item.project || item.name))
                    .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(item.address))
                    .when(!isWorker, (el) => el.child(div().w(11).flex_none().flex().items_center().justify_center().child(statusMark)))
                )
                .child(div().truncate().text_size(11.5).text_color(item.status === "blocked" ? col : t.dim).child(summary))
            )
        );
    };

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
                  .on_click((_e, cx) => this.startRosterWorker(spec, cx, true))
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
                .on_click(() => focusAddr(coordinator.address))
                .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.openDetail(coordinator, workerMeta.get(coordinator.address)); })
                .child(
                  coordinator.status === "working"
                    ? svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)
                    : statusDot(t, coordinator.status, 8)
                )
                .child(
                  v_flex().flex_1().min_w(0).gap(1)
                    .child(div().truncate().text_size(13.5).font_semibold().text_color(t.foreground).child(coordName))
                    .child(div().truncate().text_size(11.5).text_color(statusColor(t, coordinator.status)).child(fmtStatus(coordinator.status)))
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
                  .child(div().flex_1().text_size(11.5).text_color(blockedCount ? t.blocked : t.dim).child(blockedCount ? `Workers · ${blockedCount} waiting` : "Global workers"))
                  .when(offlineRoster.length > 0 && liveWorkers.length < maxW, (el) =>
                    el.child(
                      h_flex().id("start-all-roster").h(22).px(6).items_center().rounded(4)
                        .text_size(11).text_color(t.accent).cursor_pointer()
                        .hover((s) => s.bg(t.hover))
                        .on_mouse_down("left", stop)
                        .on_click((_e, cx) => this.startAllRoster(offlineRoster, cx))
                        .child("Start all")
                    )
                  )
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
              .children(roster.map((spec, i) => {
                const live = rosterLive.get(spec.id);
                const isLast = i === roster.length - 1 && extraWorkers.length === 0;
                return live ? liveRow(live, workerMeta.get(live.address), true, isLast, spec.specialty) : offlineRow(spec, isLast);
              }))
              .when(extraWorkers.length > 0, (el) =>
                el.child(div().px(14).pt(10).pb(4).text_size(11.5).text_color(t.dim).child("Extra workers"))
                  .children(extraWorkers.map((w, i) => liveRow(w, workerMeta.get(w.address), true, i === extraWorkers.length - 1)))
              )
              .when(others.length > 0, (el) =>
                el.child(div().h(1).mx(14).my(10).bg(t.border))
                  .child(div().px(14).pb(4).text_size(11.5).text_color(t.dim).child("Other live agents"))
                  .children(others.map((o, i) => liveRow(o, workerMeta.get(o.address), false, i === others.length - 1)))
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
