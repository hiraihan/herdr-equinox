// Harness Detail mod: dialogs for worker detail (prompts, lineage, usage, follow-up),
// starting Coordinator, spawning a Worker (enforcing MAX_WORKERS=20), team recipes, and safe kill confirmation.
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import {
  exec, hc, home, run, spaces, terminals, layouts, knownAgents, theme, settings, shared, setShared,
  openOverlay, closeOverlay, checking, props as blockProps, readTextFile,
} from "herdr";

const CTL = () => `${home()}/.local/share/herdr-harness/bin/harnessctl`;
const REFRESH_KEY = "harness.refresh.v1";
const UI_RANGE_KEY = "harness.ui.statsRange.v1";
const UI_FROM_KEY = "harness.ui.fromDate.v1";
const UI_TO_KEY = "harness.ui.toDate.v1";
const stop = (_e, cx) => cx.stop_propagation();
const mono = () => settings().font_family || "JetBrains Mono";
const baseName = (p) => {
  if (!p) return "";
  return String(p) === home() ? "~" : (String(p).split("/").filter(Boolean).pop() || "~");
};
const fmtUsd = (v) => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return "—";
  const n = Number(v);
  if (n === 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
};
const stripFrontmatter = (txt) => String(txt ?? "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "").trim();
// `hc run --json` prints one object; its address is the terminal's id.
const launchedAddress = (r) => {
  try { return JSON.parse(r.stdout).address || null; } catch { return null; }
};
const findCoordinator = () => terminals().find((x) => x.state === "live"
  && (x.labels?.["harness.role"] === "coordinator" || x.name === "stella" || x.name === "coordinator")) ?? null;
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
const fmtNum = (n) => {
  const v = Number(n ?? 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
};

export default class HarnessDetail extends View {
  init(_props, cx) {
    const p = blockProps() ?? {};
    this.role = p.role ?? "detail";
    this.handle = cx.focus_handle();
    this.tab = "overview";
    this.worker = null;
    this.storeState = null;
    this.cli = p.cli || "agy";
    this.defaultCli = p.cli || "agy";
    this.agentsList = [];
    this.error = null;
    this.notice = null;
    this.busy = false;

    this.msgInput = InputState.new({ placeholder: "Send follow-up message…" });
    this.slugInput = InputState.new({ placeholder: "project-slug" });
    this.folderInput = InputState.new({ placeholder: p.folder || home() });
    this.taskInput = InputState.new({ placeholder: "First task for this worker…" });
    this.goalInput = InputState.new({ placeholder: "What should the team achieve?" });
    this.recipeId = null;
    this.modelInput = InputState.new({ placeholder: "e.g. deepseek-v4-pro" });
    this.inPriceInput = InputState.new({ placeholder: "0.30" });
    this.outPriceInput = InputState.new({ placeholder: "1.20" });
    this.crPriceInput = InputState.new({ placeholder: "0.006" });
    this.cw5PriceInput = InputState.new({ placeholder: "same as input" });
    this.cw1PriceInput = InputState.new({ placeholder: "same as 5m" });
    if (p.folder) this.folderInput.set_value(p.folder);
    if (p.model) this.modelInput.set_value(String(p.model));

    if (checking()) return;
    this.handle.focus();
    if (this.role === "detail" && p.workerId) this.loadWorker(p.workerId, cx);
    if (this.role === "cli-settings" || this.role === "pricing-editor" || this.role === "new-menu" || this.role === "recipe") {
      this.loadState(cx);
    }
    if (this.role === "new-menu") {
      const sp = spaces().find((s) => s.active);
      cx.spawn(async (cx) => {
        try {
          const list = await knownAgents({ on: sp?.machine });
          this.agentsList = (list ?? []).filter((a) => a.installed);
        } catch {
          this.agentsList = [];
        }
        cx.notify();
      });
    }
  }

  bumpRefresh() {
    setShared(REFRESH_KEY, Number(shared(REFRESH_KEY) ?? 0) + 1);
  }

  loadState(cx) {
    cx.spawn(async (cx) => {
      try {
        const r = await exec(CTL(), ["state"], { timeout: 10000 });
        if (r.code === 0 && r.stdout) {
          const st = JSON.parse(r.stdout);
          this.storeState = st;
          this.defaultCli = st?.config?.default_cli || "agy";
          cx.notify();
        }
      } catch {
        // Keep last state.
      }
    });
  }

  loadWorker(workerId, cx) {
    cx.spawn(async (cx) => {
      try {
        const r = await exec(CTL(), ["state"], { timeout: 10000 });
        if (r.code === 0 && r.stdout) {
          const st = JSON.parse(r.stdout);
          this.storeState = st;
          this.worker = (st.workers ?? []).find((w) => w.id === workerId) ?? null;
          cx.notify();
        }
      } catch {
        // Leave null.
      }
    });
  }

  frame(t, id, title, sub, body, buttons, close) {
    return v_flex().id(id).track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") { close(); cx.stop_propagation(); }
      })
      .size_full().min_h(0).rounded(8).overflow_hidden()
      .border_1().border_color(t.input).bg(t.popover).text_color(t.foreground)
      .child(
        h_flex().h(52).flex_none().px(16).gap(10).items_center().border_b(1).border_color(t.border)
          .child(
            v_flex().flex_1().min_w(0).gap(1)
              .child(div().truncate().text_size(14.5).font_semibold().child(String(title ?? "")))
              .when(Boolean(sub), (el) => el.child(div().truncate().font_family(mono()).text_size(11).text_color(t.dim).child(String(sub ?? ""))))
          )
          .child(h_flex().h(20).px(6).items_center().rounded(4).border_1().border_color(t.border).font_family(mono()).text_size(11).text_color(t.dim).child("Esc"))
          .child(
            h_flex().id(`${id}-x`).size(26).items_center().justify_center().rounded(5).cursor_pointer()
              .hover((s) => s.bg(t.hover)).on_mouse_down("left", stop).on_click(() => close())
              .child(svg("mods/workspace-chrome/x.svg").size(14).text_color(t.muted))
          )
      )
      .child(v_flex().flex_1().min_h(0).p(16).gap(12).children(body.filter(Boolean)))
      .child(
        h_flex().h(50).flex_none().px(14).gap(8).items_center().border_t(1).border_color(t.border)
          .children(buttons.filter(Boolean))
      );
  }

  btn(id, label, t, onClick, kind = "secondary", enabled = true) {
    const primary = kind === "primary";
    const danger = kind === "danger";
    return h_flex().id(id).h(30).px(12).flex_none().items_center().rounded(6)
      .when(primary, (el) => el.bg(enabled ? t.solid : t.raised).text_color(enabled ? t.solid_foreground : t.dim).font_semibold())
      .when(danger, (el) => el.bg(enabled ? t.blocked : t.raised).text_color(enabled ? t.background : t.dim).font_semibold())
      .when(!primary && !danger, (el) => el.border_1().border_color(t.input).bg(t.surface).text_color(enabled ? t.foreground : t.dim))
      .text_size(12.5)
      .when(enabled, (el) => el.cursor_pointer().hover((s) => s.opacity(0.86)).on_mouse_down("left", stop).on_click(onClick))
      .child(label);
  }

  cliPicker(t) {
    const opts = [["claude", "claude"], ["opencode", "opencode"], ["agy", "agy"]];
    return h_flex().gap(6).children(opts.map(([k, label]) => {
      const on = this.cli === k;
      return h_flex().id(`cli-${k}`).h(28).px(12).items_center().rounded(5)
        .bg(on ? t.selected : t.surface).border_1().border_color(on ? t.accent : t.border)
        .font_family(mono()).text_size(12).text_color(on ? t.foreground : t.muted)
        .cursor_pointer().on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.cli = k; cx.notify(); })
        .child(label);
    }));
  }

  // Starts the coordinator with a first message. Returns an error text, or null when it runs.
  async launchCoordinator(coordName, folder, task) {
    const launch = await buildLaunchArgs(this.cli, "stella", task);
    const r = await hc([
      "run", "--json", "--bg", "--keep", "--name", "stella", "--cwd", folder,
      "--label", "harness.role=coordinator", "--label", `harness.project=${coordName}`,
      ...launch,
    ]);
    const addr = r.code === 0 ? launchedAddress(r) : null;
    if (!addr) return r.stderr.trim() || `Could not start ${coordName}`;
    await exec(CTL(), ["worker-upsert", "--id", addr, "--name", coordName, "--project", "coordinator", "--cwd", folder, "--kanban-col", "in_progress", "--lineage-event", "start_coordinator", "--lineage-actor", "user"]);
    this.bumpRefresh();
    this.showAgent(addr);
    return null;
  }

  showAgent(addr) {
    run("layout.select", { stack: "center-view", child: "agent-view" });
    run("agent.focus", { terminal: addr });
  }

  renderStartCoordinator(t, p, close) {
    const coordName = p.name || "Stella";
    const go = (cx) => {
      if (this.busy) return;
      const folder = this.folderInput.value().trim() || home();
      this.busy = true; this.error = null; cx.notify();
      cx.spawn(async (cx) => {
        const standby = `Stand by as ${coordName}, the Harness coordinator/orchestrator. Check hc ls, adopt your role strictly as ${coordName} (not generic assistant), and greet briefly in one line.`;
        this.error = await this.launchCoordinator(coordName, folder, standby);
        this.busy = false;
        if (this.error) { cx.notify(); return; }
        close();
      });
    };
    return this.frame(t, "start-coord", `Start ${coordName} (Coordinator)`, "Global orchestrator", [
      v_flex().gap(6).child(div().text_size(12).text_color(t.muted).child("Agent CLI")).child(this.cliPicker(t)),
      v_flex().gap(6).child(div().text_size(12).text_color(t.muted).child("Working directory"))
        .child(h_flex().h(34).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.background)
          .child(Input.new(this.folderInput).flex_1().min_w(0).h_full().font_family(mono()).text_size(12).text_color(t.foreground))),
      div().text_size(12).text_color(t.dim).child("Injects template 'stella' instructions into agy (-i), opencode (--prompt), or claude so Stella knows all 12 global workers."),
      this.error ? div().text_size(12).text_color(t.blocked).child(this.error) : null,
    ], [div().flex_1(), this.btn("sc-cancel", "Cancel", t, close), this.btn("sc-go", this.busy ? "Starting…" : "Start", t, (_e, cx) => go(cx), "primary", !this.busy)], close);
  }

  renderSpawnWorker(t, p, close) {
    const liveWorkers = terminals().filter((x) => x.state === "live" && x.labels?.["harness.role"] === "worker").length;
    const go = (cx) => {
      if (this.busy || liveWorkers >= 20) return;
      const slug = this.slugInput.value().trim().replace(/[^a-zA-Z0-9_-]/g, "-");
      const folder = this.folderInput.value().trim() || home();
      const task = this.taskInput.value().trim();
      if (!slug) { this.error = "Enter a short project/worker name."; cx.notify(); return; }
      this.busy = true; this.error = null; cx.notify();
      cx.spawn(async (cx) => {
        const launch = await buildLaunchArgs(this.cli, "worker", task || `Stand by as worker "${slug}". Confirm readiness in one line.`);
        const args = [
          "run", "--json", "--bg", "--keep", "--name", slug, "--cwd", folder,
          "--label", "harness.role=worker", "--label", `harness.project=${slug}`,
          ...launch,
        ];
        const r = await hc(args);
        this.busy = false;
        const addr = r.code === 0 ? launchedAddress(r) : null;
        if (!addr) { this.error = r.stderr.trim() || "Could not spawn worker"; cx.notify(); return; }
        await exec(CTL(), [
          "worker-upsert", "--id", addr, "--name", slug, "--project", slug, "--cwd", folder,
          "--kanban-col", task ? "in_progress" : "queued",
          ...(task ? ["--summary", task, "--prompt", task, "--prompt-from", "user"] : []),
          "--lineage-event", "spawn_worker", "--lineage-actor", "user",
        ]);
        this.bumpRefresh();
        this.showAgent(addr);
        close();
      });
    };
    return this.frame(t, "spawn-wk", "New worker", `${liveWorkers} / 20 active`, [
      v_flex().gap(6).child(div().text_size(12).text_color(t.muted).child("Worker name")).child(
        h_flex().h(34).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.background)
          .child(Input.new(this.slugInput).flex_1().min_w(0).h_full().font_family(mono()).text_size(12).text_color(t.foreground))
      ),
      v_flex().gap(6).child(div().text_size(12).text_color(t.muted).child("Agent CLI")).child(this.cliPicker(t)),
      v_flex().gap(6).child(div().text_size(12).text_color(t.muted).child("Repository / folder")).child(
        h_flex().h(34).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.background)
          .child(Input.new(this.folderInput).flex_1().min_w(0).h_full().font_family(mono()).text_size(12).text_color(t.foreground))
      ),
      v_flex().gap(6).child(div().text_size(12).text_color(t.muted).child("Initial task (optional)")).child(
        h_flex().h(34).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.background)
          .child(Input.new(this.taskInput).flex_1().min_w(0).h_full().text_size(12.5).text_color(t.foreground))
      ),
      this.error ? div().text_size(12).text_color(t.blocked).child(this.error) : null,
    ], [div().flex_1(), this.btn("sw-cancel", "Cancel", t, close), this.btn("sw-go", this.busy ? "Spawning…" : "Spawn", t, (_e, cx) => go(cx), "primary", !this.busy && liveWorkers < 20)], close);
  }

  renderRecipe(t, p, close) {
    const cfg = this.storeState?.config;
    const coordName = cfg?.coordinator_name || "Stella";
    const roster = cfg?.roster ?? [];
    const recipes = cfg?.recipes ?? [];
    const recipe = recipes.find((r) => r.id === this.recipeId) ?? recipes[0] ?? null;
    const coord = findCoordinator();
    const nameOf = (id) => roster.find((r) => r.id === id)?.name ?? id;

    const go = (cx) => {
      if (this.busy || !recipe) return;
      const goal = this.goalInput.value().trim();
      const folder = this.folderInput.value().trim() || home();
      if (!goal) { this.error = "Describe the goal first."; cx.notify(); return; }
      this.busy = true; this.error = null; cx.notify();
      const brief = [
        `Run the team recipe "${recipe.name}" in ${folder}.`,
        `Goal: ${goal}`,
        "Steps, in order. Pass each step's result to the next, and start the next step only when the previous one is done:",
        ...recipe.steps.map((s, i) => `${i + 1}. ${nameOf(s.worker)} (${s.worker}): ${s.task}`),
        "Track every step in Kanban. Escalate decisions to the Inbox. Finish with one short summary for the user.",
      ].join("\n");
      cx.spawn(async (cx) => {
        if (coord) {
          const r = await hc(["send", coord.address, brief]);
          this.error = r.code === 0 ? null : (r.stderr.trim() || `Could not reach ${coordName}`);
          if (!this.error) this.showAgent(coord.address);
        } else {
          this.error = await this.launchCoordinator(coordName, folder, brief);
        }
        this.busy = false;
        if (this.error) { cx.notify(); return; }
        await exec(CTL(), ["event", "recipe.run", JSON.stringify({ recipe: recipe.id, goal, folder })]);
        close();
      });
    };

    const field = (label, state, isMono) =>
      v_flex().gap(6).child(div().text_size(12).text_color(t.muted).child(label)).child(
        h_flex().h(34).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.background)
          .child(Input.new(state).flex_1().min_w(0).h_full().text_size(12.5).text_color(t.foreground).when(isMono, (el) => el.font_family(mono()).text_size(12)))
      );

    return this.frame(t, "team-recipe", "Run a team recipe", coord ? `${coordName} (${coord.address}) coordinates` : `Starts ${coordName} with this brief`, [
      h_flex().gap(6).flex_wrap().children(recipes.map((r) => {
        const on = r === recipe;
        return h_flex().id(`rcp-${r.id}`).h(28).px(11).items_center().rounded(5)
          .bg(on ? t.selected : t.surface).border_1().border_color(on ? t.accent : t.border)
          .text_size(12).text_color(on ? t.foreground : t.muted)
          .cursor_pointer().hover((s) => s.bg(t.hover)).on_mouse_down("left", stop)
          .on_click((_e, cx) => { this.recipeId = r.id; cx.notify(); })
          .child(r.name);
      })),
      field("Goal", this.goalInput, false),
      field("Repository / folder", this.folderInput, true),
      coord ? null : v_flex().gap(6).child(div().text_size(12).text_color(t.muted).child(`${coordName}'s CLI`)).child(this.cliPicker(t)),
      div().id("recipe-steps").flex_1().min_h(0).overflow_y_scrollbar().rounded(6).border_1().border_color(t.border).bg(t.background)
        .child(
          v_flex().p(12).gap(10).children((recipe?.steps ?? []).map((s, i) =>
            h_flex().gap(10).items_start()
              .child(div().w(14).flex_none().font_family(mono()).text_size(11.5).text_color(t.dim).child(String(i + 1)))
              .child(div().w(72).flex_none().text_size(12.5).font_medium().text_color(t.foreground).child(nameOf(s.worker)))
              .child(div().flex_1().min_w(0).text_size(12).text_color(t.muted).child(s.task))
          ))
        ),
      this.error ? div().text_size(12).text_color(t.blocked).child(this.error) : null,
    ], [
      div().text_size(11).text_color(t.dim).child("Edit recipes in config.json"),
      div().flex_1(),
      this.btn("rc-cancel", "Cancel", t, close),
      this.btn("rc-go", this.busy ? "Sending…" : (coord ? `Send to ${coordName}` : `Start ${coordName} & run`), t, (_e, cx) => go(cx), "primary", !this.busy && Boolean(recipe)),
    ], close);
  }

  renderConfirmKill(t, p, close) {
    const go = (cx) => {
      if (this.busy) return;
      this.busy = true; cx.notify();
      cx.spawn(async () => {
        // Link its session while the process still runs, so its cost stays known.
        await exec(CTL(), ["usage-live"], { timeout: 60000 }).catch(() => {});
        await exec(CTL(), ["worker-log", "--id", p.workerId, "--actor", "user", "--event", "killed", "Stopped from Harness detail dialog"]);
        await exec(CTL(), ["worker-upsert", "--id", p.workerId, "--kanban-col", "done"]);
        await hc(["kill", p.workerId]);
        await hc(["rm", p.workerId]);
        this.bumpRefresh();
        close();
      });
    };
    return this.frame(t, "confirm-kill", `Stop worker "${p.workerName}"?`, p.workerId, [
      div().text_size(13).text_color(t.foreground).child(
        p.isGlobalRoster
          ? "Stops the running session and removes its hc record. Its global template and roster slot stay pinned so you can Start it again anytime."
          : "This terminates the running terminal session and removes its hc record. Logged prompts and lineage remain saved in Harness."
      ),
    ], [div().flex_1(), this.btn("ck-cancel", "Cancel", t, close), this.btn("ck-go", this.busy ? "Stopping…" : "Stop worker", t, (_e, cx) => go(cx), "danger", !this.busy)], close);
  }

  renderDetail(t, p, close) {
    const w = this.worker;
    const isLive = terminals().some((x) => x.state === "live" && x.address === p.workerId);
    const liveStatus = terminals().find((x) => x.address === p.workerId)?.status ?? p.liveStatus ?? "idle";
    const usage = w?.usage;
    const prompts = w?.prompts ?? [];
    const lineage = w?.lineage ?? [];
    const cols = [["queued", "Queued"], ["in_progress", "In Progress"], ["blocked", "Blocked"], ["done", "Done"]];

    const moveCol = (col, cx) => {
      cx.spawn(async (cx) => {
        await exec(CTL(), ["worker-upsert", "--id", p.workerId, "--kanban-col", col, "--lineage-event", `kanban:${col}`, "--lineage-actor", "user"]);
        this.bumpRefresh();
        this.loadWorker(p.workerId, cx);
      });
    };

    const sendMsg = (cx) => {
      const txt = this.msgInput.value().trim();
      if (!txt) return;
      this.msgInput.set_value("");
      cx.spawn(async (cx) => {
        const r = await hc(["send", p.workerId, txt]);
        if (r.code !== 0) { this.error = r.stderr || "Could not send message (terminal may be blocked)"; cx.notify(); return; }
        await exec(CTL(), ["worker-upsert", "--id", p.workerId, "--prompt", txt, "--prompt-from", "user", "--lineage-event", "follow_up", "--lineage-actor", "user"]);
        this.error = null;
        this.bumpRefresh();
        this.loadWorker(p.workerId, cx);
      });
    };

    const tabBtn = (k, label) =>
      div().id(`dtab-${k}`).h(34).mr(18).flex().items_center().border_b(2)
        .border_color(this.tab === k ? t.accent : t.popover)
        .text_size(12.5).text_color(this.tab === k ? t.foreground : t.muted)
        .cursor_pointer().on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.tab = k; cx.notify(); }).child(label);

    const kpi = (label, val, leftBorder) =>
      v_flex().flex_1().px(12).py(8).gap(2)
        .when(leftBorder, (el) => el.border_l(1).border_color(t.border))
        .child(div().text_size(11).text_color(t.dim).child(label))
        .child(div().font_family(mono()).text_size(14).font_semibold().text_color(t.foreground).child(val));

    const projKey = baseName(p.cwd || w?.cwd || "");
    const projStats = projKey && this.storeState?.usage?.by_project
      ? this.storeState.usage.by_project.find((x) => x.project === projKey) ?? null
      : null;
    const hasOwnUsage = Boolean(usage && (usage.input_tokens || usage.output_tokens));
    const rangeLbl = this.storeState?.usage?.range || "14d";
    const tokLabel = hasOwnUsage ? "Tokens" : `Proj (${rangeLbl})`;
    const tokVal = hasOwnUsage
      ? fmtNum((usage.input_tokens || 0) + (usage.output_tokens || 0))
      : (projStats ? fmtNum(projStats.total) : "—");
    const costLabel = hasOwnUsage ? "Cost" : "Proj cost";
    const costVal = hasOwnUsage
      ? (usage.cost_usd != null ? `${fmtUsd(usage.cost_usd)}${usage.has_unpriced ? "+" : ""}` : "—")
      : (projStats ? `${fmtUsd(projStats.est_cost_usd)}${projStats.has_unpriced && projStats.est_cost_usd != null ? "+" : ""}` : "—");

    let content;
    if (this.tab === "overview") {
      content = v_flex().flex_1().min_h(0).gap(12)
        .child(
          h_flex().rounded(6).border_1().border_color(t.border).bg(t.surface)
            .child(kpi("Status", isLive ? liveStatus : "archived", false))
            .child(kpi("Release", w?.release_state || "none", true))
            .child(kpi(tokLabel, tokVal, true))
            .child(kpi(costLabel, costVal, true))
        )
        .when(!hasOwnUsage && Boolean(projStats), (el) =>
          el.child(div().text_size(11).text_color(t.dim).child(`Matched project "${projStats.project}" across ${projStats.messages} turns · cache hit ${projStats.cache_hit_pct != null ? `${projStats.cache_hit_pct.toFixed(1)}%` : "—"}.`))
        )
        .child(
          h_flex().gap(6).items_center()
            .child(div().text_size(12).text_color(t.muted).pr(4).child("Kanban"))
            .children(cols.map(([k, label]) => {
              const on = (w?.kanban_col || "queued") === k;
              return h_flex().id(`mc-${k}`).h(24).px(9).items_center().rounded(5)
                .bg(on ? t.selected : t.surface).border_1().border_color(on ? t.accent : t.border)
                .text_size(11.5).text_color(on ? t.foreground : t.muted)
                .cursor_pointer().on_mouse_down("left", stop).on_click((_e, cx) => moveCol(k, cx)).child(label);
            }))
        )
        .child(div().text_size(12).text_color(t.muted).child(`Prompts (${prompts.length})`))
        .child(
          div().id("det-prompts").flex_1().min_h(0).overflow_y_scrollbar().rounded(6).border_1().border_color(t.border).bg(t.background).p(10)
            .child(
              v_flex().gap(8)
                .when(prompts.length === 0, (el) => el.child(div().text_size(12).text_color(t.dim).child("No logged prompts yet.")))
                .children([...prompts].reverse().map((pr) =>
                  v_flex().gap(2).pb(8).border_b(1).border_color(t.border)
                    .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${pr.from} · ${pr.ts}`))
                    .child(div().text_size(12.5).text_color(t.foreground).child(pr.text))
                ))
            )
        )
        .when(isLive, (el) =>
          el.child(
            h_flex().gap(8).items_center()
              .child(h_flex().flex_1().h(32).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.background)
                .child(Input.new(this.msgInput).flex_1().min_w(0).h_full().text_size(12.5).text_color(t.foreground)))
              .child(this.btn("det-send", "Send", t, (_e, cx) => sendMsg(cx), "primary"))
          )
        )
        .when(Boolean(this.error), (el) => el.child(div().text_size(12).text_color(t.blocked).child(this.error)));
    } else {
      content = div().id("det-lineage").flex_1().min_h(0).overflow_y_scrollbar().rounded(6).border_1().border_color(t.border).bg(t.background).p(12)
        .child(
          v_flex().gap(10)
            .when(lineage.length === 0, (el) => el.child(div().text_size(12).text_color(t.dim).child("No lineage events logged yet.")))
            .children([...lineage].reverse().map((ev) =>
              h_flex().gap(10).items_start().pb(8).border_b(1).border_color(t.border)
                .child(div().w(6).h(6).mt(5).flex_none().rounded_full().bg(t.accent))
                .child(
                  v_flex().flex_1().min_w(0).gap(2)
                    .child(
                      h_flex().gap(8).items_center()
                        .child(div().text_size(12.5).font_medium().text_color(t.foreground).child(ev.event))
                        .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${ev.actor} · ${ev.ts}`))
                    )
                    .when(Boolean(ev.note || ev.ref), (el) => el.child(div().text_size(12).text_color(t.muted).child(ev.note || ev.ref)))
                )
            ))
        );
    }

    const buttons = [
      isLive ? this.btn("det-kill", "Stop…", t, () => {
        close();
        openOverlay({ mod: "harness-detail", kind: "dialog", frame: "none", width: 440, height: 220, props: { role: "confirm-kill", workerId: p.workerId, workerName: p.workerName, isGlobalRoster: Boolean(p.isGlobalRoster) } });
      }, "secondary") : null,
      div().flex_1(),
      isLive ? this.btn("det-peek", "Peek", t, () => { close(); run("terminal.peek", { terminal: p.workerId }); }) : null,
      isLive ? this.btn("det-focus", "Focus", t, () => { close(); run("agent.focus", { terminal: p.workerId }); }) : null,
      this.btn("det-close", "Close", t, close, "primary"),
    ];

    return this.frame(t, "worker-detail", p.workerName || p.workerId || "Worker", p.workerId ? `${p.workerId} · ${p.cwd || w?.cwd || ""}` : "", [
      h_flex().flex_none().border_b(1).border_color(t.border).child(tabBtn("overview", "Overview")).child(tabBtn("lineage", `Lineage ${lineage.length}`)),
      content,
    ], buttons, close);
  }

  renderLayoutPicker(t, p, close) {
    const list = layouts();
    const active = String(shared("layout") ?? "harness");
    const display = (name) => (name === "harness" ? "Equinox (harness)" : name);
    return v_flex().id("layout-picker").track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") { close(); cx.stop_propagation(); }
      })
      .w_full().p(5).gap(2).rounded(8).border_1().border_color(t.input).bg(t.popover).text_color(t.foreground)
      .child(div().px(9).pt(5).pb(4).text_size(11).text_color(t.dim).child("Switch layout"))
      .children(list.map((name) => {
        const on = name === active;
        return h_flex().id(`lp-${name}`).h(30).px(9).gap(8).items_center().rounded(5).cursor_pointer()
          .bg(on ? t.selected : t.popover)
          .hover((s) => s.bg(on ? t.selected : t.hover))
          .on_mouse_down("left", stop)
          .on_click(() => { close(); if (!on) run("layout.switch", { name }); })
          .child(div().w(6).h(6).flex_none().rounded_full().bg(on ? t.accent : t.border))
          .child(div().flex_1().min_w(0).truncate().text_size(12.5).font_medium().text_color(on ? t.foreground : t.muted).child(display(name)));
      }));
  }

  renderCliSettings(t, _p, close) {
    const cfg = this.storeState?.config;
    const defCli = cfg?.default_cli || this.defaultCli || "agy";
    const roster = Array.isArray(cfg?.roster) ? cfg.roster : [];
    const clis = ["agy", "claude", "opencode"];

    const setGlobal = (cli, cx) => {
      if (this.busy) return;
      this.busy = true; this.error = null; this.notice = null; cx.notify();
      cx.spawn(async (cx) => {
        const r = await exec(CTL(), ["set-cli", cli]);
        this.busy = false;
        if (r.code !== 0) { this.error = r.stderr || "Failed to update default CLI"; cx.notify(); return; }
        this.notice = `Global & all workers set to ${cli}`;
        this.bumpRefresh();
        this.loadState(cx);
      });
    };

    const setOne = (workerId, cli, cx) => {
      if (this.busy) return;
      this.busy = true; this.error = null; this.notice = null; cx.notify();
      cx.spawn(async (cx) => {
        const r = await exec(CTL(), ["set-worker-cli", workerId, cli]);
        this.busy = false;
        if (r.code !== 0) { this.error = r.stderr || "Failed to update worker CLI"; cx.notify(); return; }
        this.notice = `${workerId} → ${cli}`;
        this.bumpRefresh();
        this.loadState(cx);
      });
    };

    const pill = (id, label, on, onClick) =>
      h_flex().id(id).h(24).px(8).items_center().rounded(4)
        .bg(on ? t.selected : t.surface)
        .border_1().border_color(on ? t.accent : t.border)
        .font_family(mono()).text_size(11).text_color(on ? t.foreground : t.muted)
        .cursor_pointer().hover((s) => s.bg(t.hover))
        .on_mouse_down("left", stop).on_click(onClick)
        .child(label);

    return this.frame(t, "cli-settings", "CLI settings", "Global default & per-worker roster", [
      v_flex().gap(7)
        .child(div().text_size(12).text_color(t.muted).child("Default CLI (applies to new workers & resets all roster slots)"))
        .child(h_flex().gap(6).children(clis.map((c) => pill(`gcli-${c}`, c, defCli === c, (_e, cx) => setGlobal(c, cx))))),
      div().h(1).bg(t.border),
      div().text_size(12).text_color(t.muted).child("Per-worker override"),
      div().id("cli-roster-scroll").flex_1().min_h(0).overflow_y_scrollbar().rounded(6).border_1().border_color(t.border).bg(t.background)
        .child(
          v_flex().p(8).gap(2)
            .when(roster.length === 0, (el) => el.child(div().p(8).text_size(12).text_color(t.dim).child("Loading roster…")))
            .children(roster.map((spec) =>
              h_flex().h(34).px(8).gap(8).items_center().border_b(1).border_color(t.border)
                .child(div().w(84).flex_none().text_size(12.5).font_medium().text_color(t.foreground).child(spec.name))
                .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11).text_color(t.dim).child(spec.specialty))
                .child(h_flex().gap(4).flex_none().children(clis.map((c) => pill(`wcli-${spec.id}-${c}`, c === "opencode" ? "oc" : (c === "claude" ? "cc" : "agy"), (spec.cli || defCli) === c, (_e, cx) => setOne(spec.id, c, cx)))))
            ))
        ),
      this.notice ? div().text_size(12).text_color(t.done).child(this.notice) : null,
      this.error ? div().text_size(12).text_color(t.blocked).child(this.error) : null,
    ], [div().text_size(11).text_color(t.dim).child("agy = Antigravity · cc = Claude · oc = OpenCode"), div().flex_1(), this.btn("cs-done", "Done", t, close, "primary")], close);
  }

  renderPricingEditor(t, _p, close) {
    const pricing = this.storeState?.config?.pricing ?? {};
    const unpriced = this.storeState?.usage?.totals?.unpriced_models ?? [];
    const entries = Object.entries(pricing).sort((a, b) => a[0].localeCompare(b[0]));

    const fillModel = (name, rate, cx) => {
      this.modelInput.set_value(name);
      this.inPriceInput.set_value(rate?.input != null ? String(rate.input) : "");
      this.outPriceInput.set_value(rate?.output != null ? String(rate.output) : "");
      this.crPriceInput.set_value(rate?.cache_read != null ? String(rate.cache_read) : "");
      this.cw5PriceInput.set_value(rate?.cache_write_5m != null ? String(rate.cache_write_5m) : "");
      this.cw1PriceInput.set_value(rate?.cache_write_1h != null ? String(rate.cache_write_1h) : "");
      this.error = null;
      this.notice = null;
      cx.notify();
    };

    const usageScanArgs = () => {
      const r = String(shared(UI_RANGE_KEY) ?? "14d");
      if (r === "custom") {
        const f = String(shared(UI_FROM_KEY) ?? "").trim();
        const to = String(shared(UI_TO_KEY) ?? "").trim();
        const args = ["usage-scan"];
        if (/^\d{4}-\d{2}-\d{2}$/.test(f)) args.push("--from", f);
        if (/^\d{4}-\d{2}-\d{2}$/.test(to)) args.push("--to", to);
        return args.length > 1 ? args : ["usage-scan", "--range", "14d"];
      }
      return ["usage-scan", "--range", r];
    };

    const save = (cx) => {
      if (this.busy) return;
      const model = this.modelInput.value().trim();
      const inp = Number(this.inPriceInput.value().trim());
      const out = Number(this.outPriceInput.value().trim());
      const crRaw = this.crPriceInput.value().trim();
      const cr = crRaw === "" ? 0 : Number(crRaw);
      const cw5Raw = this.cw5PriceInput.value().trim();
      const cw1Raw = this.cw1PriceInput.value().trim();
      if (!model) { this.error = "Enter a model ID."; cx.notify(); return; }
      if (!Number.isFinite(inp) || inp < 0 || !Number.isFinite(out) || out < 0 || !Number.isFinite(cr) || cr < 0) {
        this.error = "Input, Output, and Cache read must be valid non-negative numbers."; cx.notify(); return;
      }
      const args = ["set-price", "--model", model, "--input", String(inp), "--output", String(out), "--cache-read", String(cr)];
      if (cw5Raw !== "") {
        const v = Number(cw5Raw);
        if (!Number.isFinite(v) || v < 0) { this.error = "Invalid Cache write 5m value."; cx.notify(); return; }
        args.push("--cache-write-5m", String(v));
      }
      if (cw1Raw !== "") {
        const v = Number(cw1Raw);
        if (!Number.isFinite(v) || v < 0) { this.error = "Invalid Cache write 1h value."; cx.notify(); return; }
        args.push("--cache-write-1h", String(v));
      }
      this.busy = true; this.error = null; this.notice = null; cx.notify();
      cx.spawn(async (cx) => {
        const r = await exec(CTL(), args);
        if (r.code !== 0) { this.busy = false; this.error = r.stderr || "Failed to save price"; cx.notify(); return; }
        await exec(CTL(), usageScanArgs(), { timeout: 30000 });
        this.busy = false;
        this.notice = `Saved ${model} & rescanned usage`;
        this.bumpRefresh();
        this.loadState(cx);
      });
    };

    const numField = (label, state) =>
      v_flex().flex_1().min_w(0).gap(4)
        .child(div().text_size(11).text_color(t.dim).child(label))
        .child(h_flex().h(30).px(8).items_center().rounded(5).border_1().border_color(t.input).bg(t.background)
          .child(Input.new(state).flex_1().min_w(0).h_full().font_family(mono()).text_size(11.5).text_color(t.foreground)));

    return this.frame(t, "pricing-editor", "Model pricing", "USD per 1M tokens · config.json", [
      unpriced.length > 0
        ? v_flex().gap(6)
            .child(div().text_size(11.5).text_color(t.accent).child(`Unpriced in current range (${unpriced.length}) — click to pre-fill`))
            .child(h_flex().gap(5).flex_wrap().children(unpriced.map((m) =>
              h_flex().id(`unp-${m.replace(/[^a-zA-Z0-9_-]/g, "_")}`).h(23).px(8).items_center().rounded(4)
                .border_1().border_color("#59431d").bg("#241d12")
                .font_family(mono()).text_size(11).text_color(t.accent)
                .cursor_pointer().hover((s) => s.bg("#312617"))
                .on_mouse_down("left", stop).on_click((_e, cx) => fillModel(m, null, cx))
                .child(m)
            )))
        : null,
      v_flex().gap(8).p(10).rounded(6).border_1().border_color(t.border).bg(t.surface)
        .child(
          v_flex().gap(4)
            .child(div().text_size(11).text_color(t.dim).child("Model ID (exact or prefix match)"))
            .child(h_flex().h(30).px(8).items_center().rounded(5).border_1().border_color(t.input).bg(t.background)
              .child(Input.new(this.modelInput).flex_1().min_w(0).h_full().font_family(mono()).text_size(12).text_color(t.foreground)))
        )
        .child(h_flex().gap(8).child(numField("Input", this.inPriceInput)).child(numField("Output", this.outPriceInput)).child(numField("Cache read", this.crPriceInput)))
        .child(h_flex().gap(8).child(numField("Cache w 5m", this.cw5PriceInput)).child(numField("Cache w 1h", this.cw1PriceInput)).child(div().flex_1())),
      this.notice ? div().text_size(12).text_color(t.done).child(this.notice) : null,
      this.error ? div().text_size(12).text_color(t.blocked).child(this.error) : null,
      div().text_size(11.5).text_color(t.muted).child(`Configured (${entries.length}) — click to edit`),
      div().id("price-list-scroll").flex_1().min_h(0).overflow_y_scrollbar().rounded(6).border_1().border_color(t.border).bg(t.background)
        .child(
          v_flex().p(6).gap(1)
            .children(entries.map(([name, r]) =>
              h_flex().id(`pr-${name.replace(/[^a-zA-Z0-9_-]/g, "_")}`).h(28).px(8).gap(8).items_center().rounded(4)
                .cursor_pointer().hover((s) => s.bg(t.hover))
                .on_mouse_down("left", stop).on_click((_e, cx) => fillModel(name, r, cx))
                .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11.5).text_color(t.foreground).child(name))
                .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(`in ${r.input} · out ${r.output} · r ${r.cache_read}`))
            ))
        ),
    ], [div().flex_1(), this.btn("pe-close", "Close", t, close), this.btn("pe-save", this.busy ? "Saving…" : "Save & rescan", t, (_e, cx) => save(cx), "primary", !this.busy)], close);
  }

  renderNewMenu(t, p, close) {
    const sp = spaces().find((s) => s.active);
    const installed = this.agentsList ?? [];
    const row = (id, iconEl, label, action, hint = "") =>
      h_flex().id(id).h(30).px(9).gap(9).items_center().rounded(5).cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_mouse_down("left", stop)
        .on_click(() => { close(); action(); })
        .child(iconEl)
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.foreground).child(label))
        .when(Boolean(hint), (el) => el.child(div().font_family(mono()).text_size(11).text_color(t.dim).child(hint)));

    const startTerminal = () => {
      run("layout.select", { stack: "center-view", child: "tab-view" });
      run("tab.new", { space: sp?.id });
    };
    const splitRight = () => {
      run("layout.select", { stack: "center-view", child: "tab-view" });
      run("pane.split", { direction: "right" });
    };
    const startAgent = (a) => {
      run("layout.select", { stack: "center-view", child: "tab-view" });
      run("tab.new", { space: sp?.id, argv: a.run });
    };
    const openWorkerDialog = () => {
      openOverlay({
        mod: "harness-detail",
        kind: "dialog",
        frame: "none",
        width: 480,
        height: 410,
        props: { role: "spawn-worker", folder: sp?.folder || home(), cli: this.defaultCli || "agy" },
      });
    };

    const openRecipes = () => {
      openOverlay({
        mod: "harness-detail",
        kind: "dialog",
        frame: "none",
        width: 560,
        height: 560,
        props: { role: "recipe", folder: sp?.folder || home(), cli: this.defaultCli || "agy" },
      });
    };

    return v_flex().id("eq-new-menu").track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") { close(); cx.stop_propagation(); }
      })
      .w_full().min_h(0).p(5).gap(2).rounded(8).border_1().border_color(t.input).bg(t.popover).text_color(t.foreground)
      .child(row("nm-term", svg("icons/shell.svg").size(14).text_color(t.muted), "Terminal (new tab)", startTerminal))
      .child(row("nm-split", svg("mods/workspace-chrome/panel-right.svg").size(14).text_color(t.muted), "Split terminal right", splitRight))
      .child(div().h(1).mx(6).my(4).bg(t.border))
      .child(div().px(9).pt(3).pb(3).text_size(11).text_color(t.dim).child("Start an agent"))
      .when(installed.length === 0, (el) =>
        el.child(div().px(9).py(5).text_size(12).text_color(t.dim).child("Checking installed agents…"))
      )
      .children(installed.slice(0, 6).map((a) =>
        row(`nm-ag-${a.key}`, a.icon ? (a.tint ? svg(a.icon).size(14).text_color(t.muted) : image(a.icon).size(14)) : svg("icons/agent.svg").size(14).text_color(t.muted), a.name, () => startAgent(a))
      ))
      .child(div().h(1).mx(6).my(4).bg(t.border))
      .child(row("nm-worker", svg("mods/workspace-chrome/plus.svg").size(14).text_color(t.accent), "New worker…", openWorkerDialog))
      .child(row("nm-recipe", svg("mods/workspace-chrome/layers.svg").size(14).text_color(t.accent), "Run a team recipe…", openRecipes))
      .child(row("nm-space", svg("mods/workspace-chrome/folder-plus.svg").size(14).text_color(t.muted), "New space", () => run("space.new")));
  }

  render() {
    const t = theme();
    const p = blockProps() ?? {};
    const close = () => closeOverlay(p.overlay);
    if (this.role === "layout-picker") return this.renderLayoutPicker(t, p, close);
    if (this.role === "cli-settings") return this.renderCliSettings(t, p, close);
    if (this.role === "pricing-editor") return this.renderPricingEditor(t, p, close);
    if (this.role === "new-menu") return this.renderNewMenu(t, p, close);
    if (this.role === "start-coordinator") return this.renderStartCoordinator(t, p, close);
    if (this.role === "spawn-worker") return this.renderSpawnWorker(t, p, close);
    if (this.role === "recipe") return this.renderRecipe(t, p, close);
    if (this.role === "confirm-kill") return this.renderConfirmKill(t, p, close);
    return this.renderDetail(t, p, close);
  }
}
