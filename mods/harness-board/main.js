// Harness Board mod: 5 anti-slop working views in one right rail —
// Inbox (decision queue + quick capture), Kanban (queued/in_progress/blocked/done),
// PR (review requested), Issues (assigned/created/stale >30d), Stats (real Claude + OpenCode usage).
// Office connectors (Slack, Teams, Jira) are intentionally on hold.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import {
  exec, hc, home, spaces, agents, terminals, window as appWindow,
  theme, settings, shared, setShared, openOverlay, nextCommand, checking,
  props as blockProps, watchFolder,
} from "herdr";

const CTL = () => `${home()}/.local/share/herdr-harness/bin/harnessctl`;
const STORE = () => `${home()}/.local/share/herdr-harness`;
const REFRESH_KEY = "harness.refresh.v1";
const UI_TAB_KEY = "harness.ui.tab.v1";
const UI_RANGE_KEY = "harness.ui.statsRange.v1";
const UI_FROM_KEY = "harness.ui.fromDate.v1";
const UI_TO_KEY = "harness.ui.toDate.v1";
const UI_ISSUE_FILTER_KEY = "harness.ui.issueFilter.v1";
const UI_REPO_FILTER_KEY = "harness.ui.repoFilter.v1";
const stop = (_e, cx) => cx.stop_propagation();
const mono = () => settings().font_family || "JetBrains Mono";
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

function findCoordinator() {
  const terms = terminals();
  return terms.find((x) => x.state === "live" && (x.labels?.["harness.role"] === "coordinator" || x.name === "stella" || x.name === "coordinator" || x.template === "stella" || x.template === "coordinator")) ?? null;
}

export default class HarnessBoard extends View {
  init(_props, cx) {
    const savedTab = String(shared(UI_TAB_KEY) ?? "inbox");
    const savedRange = String(shared(UI_RANGE_KEY) ?? "14d");
    const savedIssueFilter = String(shared(UI_ISSUE_FILTER_KEY) ?? "all");
    const savedRepoFilter = String(shared(UI_REPO_FILTER_KEY) ?? "all");
    this.tab = ["inbox", "kanban", "pr", "issues", "stats"].includes(savedTab) ? savedTab : "inbox";
    this.issueFilter = ["all", "assigned", "created", "stale"].includes(savedIssueFilter) ? savedIssueFilter : "all";
    this.repoFilter = savedRepoFilter || "all";
    this.statsRange = ["7d", "14d", "30d", "90d", "all", "custom"].includes(savedRange) ? savedRange : "14d";
    this.customOpen = false;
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
    this.handle = cx.focus_handle();
    this.ideaInput = InputState.new({ placeholder: "Capture an idea or task for Coordinator…" });
    this.ideaInput.on("submit", (_e, cx) => this.submitIdea(cx));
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
        else if (cmd?.startsWith("tab:")) {
          const next = cmd.slice(4);
          if (["inbox", "kanban", "pr", "issues", "stats"].includes(next)) {
            this.tab = next;
            setShared(UI_TAB_KEY, next);
          }
        }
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
    if (url) exec("xdg-open", [url]).catch(() => {});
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
    const pending = inbox.filter((i) => i.status === "pending");
    const recent = inbox.filter((i) => i.status !== "pending").slice(0, 6);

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
        div().id("inbox-scroll").flex_1().min_h(0).overflow_y_scrollbar()
          .child(
            v_flex().p(14).gap(10)
              .child(div().text_size(12).text_color(t.muted).child(`Pending decisions · ${pending.length}`))
              .when(pending.length === 0, (el) =>
                el.child(
                  div().p(14).rounded(6).border_1().border_color(t.border).text_size(12.5).text_color(t.dim)
                    .child("Queue is clear. Capture an idea above or wait for Coordinator escalations.")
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
    const liveTerms = terminals().filter((x) => x.state === "live" && x.labels?.["harness.role"] === "worker");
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
            .when(c.release_state && c.release_state !== "none", (el) =>
              el.child(div().font_family(mono()).text_size(11).text_color(t.dim).child(c.release_state))
            )
        );

    const lane = ([key, label, dotColor]) => {
      const list = cards.filter((c) => c.col === key);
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

    return div().id("kanban-scroll").flex_1().min_h(0).overflow_y_scrollbar()
      .child(
        (wide ? h_flex().items_start() : v_flex()).p(14).gap(16)
          .children(cols.map(lane))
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
    const byRepo = this.repoFilter === "all" ? all : all.filter((it) => it.repo === this.repoFilter);
    const list = byRepo.filter((it) => {
      if (this.issueFilter === "assigned") return it.bucket === "assigned";
      if (this.issueFilter === "created") return it.bucket === "created";
      if (this.issueFilter === "stale") return Boolean(it.stale);
      return true;
    });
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
                el.child(div().p(14).rounded(6).border_1().border_color(t.border).text_size(12.5).text_color(t.dim).child("No issues match this filter."))
              )
              .children(list.map((it) => {
                const akey = `iss-${it.repo.replace(/[^a-zA-Z0-9_-]/g, "_")}-${it.number}`;
                const picker = this.renderAssignPicker(t, "issue", it, akey);
                const coordName = this.state?.config?.coordinator_name || "Stella";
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
    const ranges = [["7d", "7d"], ["14d", "14d"], ["30d", "30d"], ["90d", "90d"], ["all", "All"], ["custom", "Custom"]];
    const filterBar = v_flex().flex_none().border_b(1).border_color(t.border)
      .child(
        h_flex().px(14).py(10).gap(5).items_center().flex_wrap()
          .children(ranges.map(([k, label]) => {
            const on = activeRange === k || (k === "custom" && this.customOpen);
            return h_flex().id(`rng-${k}`).h(24).px(8).items_center().rounded(5)
              .bg(on ? t.selected : t.chrome)
              .border_1().border_color(on ? t.accent : t.border)
              .when(k !== "custom", (el) => el.font_family(mono()))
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
    const maxVal = Math.max(1, ...bars.map((s) => Number(s.total ?? 0)));
    const topTick = maxVal >= 1_000_000 ? Math.ceil(maxVal / 1_000_000) * 1_000_000 : (Math.ceil(maxVal / 100_000) * 100_000 || maxVal);
    const bySource = usage.by_source ?? [];
    const maxSource = Math.max(1, ...bySource.map((s) => Number(s.total ?? 0)));
    const projects = usage.by_project ?? [];
    const maxProj = Math.max(1, ...projects.map((p) => Number(p.est_cost_usd ?? 0) || 0), ...projects.map((p) => (p.est_cost_usd == null ? 0 : Number(p.est_cost_usd))));
    const maxProjTok = Math.max(1, ...projects.map((p) => Number(p.total ?? 0)));
    const models = usage.by_model ?? [];
    const maxModel = Math.max(1, ...models.map((m) => Number(m.total ?? 0)));
    const workersDone = (this.state?.workers ?? []).filter((w) => w.kanban_col === "done").length;
    const totals = usage.totals ?? {};
    const unpricedCount = (totals.unpriced_models ?? []).length;
    const costVal = totals.est_cost_usd;
    const costText = fmtUsd(costVal);
    const cacheRead = Number(totals.cache_read ?? totals.cache ?? 0);
    const cacheWrite = Number(totals.cache_write ?? 0);
    const hitText = fmtPct(totals.cache_hit_pct);
    const cacheSub = cacheWrite > 0 ? `${hitText} · w ${fmtNum(cacheWrite)}` : `${hitText} · r ${fmtNum(cacheRead)}`;
    const costSub = costText === "—" ? "unpriced" : (unpricedCount > 0 ? `API · +${unpricedCount} unpriced` : "API equiv.");
    const todayRec = usage.today ?? {};
    const spanLabel = usage.from_date && usage.to_date ? `${usage.from_date} → ${usage.to_date}` : `${usage.days ?? 14}d`;
    const firstLabel = bars[0]?.label ?? bars[0]?.date ?? "";
    const midItem = bars[Math.floor(bars.length / 2)];
    const midLabel = midItem?.label ?? midItem?.date ?? "";
    const lastItem = bars[bars.length - 1];
    const lastLabel = lastItem?.to ?? lastItem?.label ?? lastItem?.date ?? "";
    const selBar = (this.selectedBar !== null && this.selectedBar >= 0 && this.selectedBar < bars.length) ? bars[this.selectedBar] : null;
    const selSplits = selBar ? [
      selBar.claude_total > 0 ? `claude ${fmtNum(selBar.claude_total)}` : null,
      selBar.gemini_total > 0 ? `gemini ${fmtNum(selBar.gemini_total)}` : null,
      selBar.opencode_total > 0 ? `opencode ${fmtNum(selBar.opencode_total)}` : null,
    ].filter(Boolean).join(" · ") : "";

    const actionPill = (id, label, onClick, accent = false) =>
      h_flex().id(id).h(22).px(8).flex_none().items_center().rounded(4)
        .border_1().border_color(accent ? "#59431d" : t.border)
        .bg(accent ? "#241d12" : t.chrome)
        .text_size(11).text_color(accent ? t.accent : t.muted)
        .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop).on_click(onClick)
        .child(label);

    const kpi = (label, value, sub, borderLeft) =>
      v_flex().flex_1().min_w(0).px(11).py(10).gap(2)
        .when(borderLeft, (el) => el.border_l(1).border_color(t.border))
        .child(div().text_size(11).text_color(t.dim).child(label))
        .child(div().font_family(mono()).text_size(16).font_semibold().text_color(t.foreground).child(value))
        .when(Boolean(sub), (el) => el.child(div().truncate().font_family(mono()).text_size(10.5).text_color(t.dim).child(sub)));

    return v_flex().flex_1().min_h(0)
      .child(filterBar)
      .child(
        div().id("stats-scroll").flex_1().min_h(0).overflow_y_scrollbar()
          .child(
            v_flex().p(14).gap(14)
              // One divided KPI strip (no icon circles, no sparklines)
              .child(
                h_flex().rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(kpi(`${usage.days ?? 14}d in+out`, fmtNum(totals.tokens ?? 0), `${fmtNum(totals.input ?? 0)} / ${fmtNum(totals.output ?? 0)}`, false))
                  .child(kpi("Cached", fmtNum(totals.cache ?? 0), cacheSub, true))
                  .child(kpi("Est. cost", costText, costSub, true))
              )
              // Export & pricing quick actions
              .child(
                h_flex().gap(6).items_center().flex_wrap()
                  .child(div().flex_1().min_w(0).text_size(11).text_color(t.dim).child("Export"))
                  .child(actionPill("exp-md", this.exporting === "md" ? "…" : "Copy MD", (_e, cx) => this.exportUsage("md", true, cx)))
                  .child(actionPill("exp-csv", this.exporting === "csv" ? "…" : "CSV", (_e, cx) => this.exportUsage("csv", false, cx)))
                  .child(actionPill("exp-json", this.exporting === "json" ? "…" : "JSON", (_e, cx) => this.exportUsage("json", false, cx)))
                  .child(actionPill("open-pricing", unpricedCount > 0 ? `Pricing (${unpricedCount})` : "Pricing", () => this.openPricingEditor(totals.unpriced_models?.[0] || ""), unpricedCount > 0))
              )
              // Single-hue daily/bucketed token columns (#d99b38 amber) — clickable for exact breakdown
              .child(
                v_flex().p(14).gap(9).rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(
                    h_flex().gap(8).items_center()
                      .child(div().flex_1().min_w(0).truncate().text_size(13).font_medium().text_color(t.foreground).child("Tokens (in + out)"))
                      .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(`max ${fmtNum(topTick)}`))
                  )
                  .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${spanLabel}${bars.length !== (usage.series?.length ?? bars.length) ? ` · ${bars.length} buckets` : ""} · Today ${fmtNum(todayRec.total ?? 0)} (${fmtUsd(todayRec.has_cost ? todayRec.est_cost_usd : null)}) · click bar`))
                  .child(
                    h_flex().h(128).gap(bars.length > 20 ? 3 : 5).items_end().border_b(1).border_color(t.input)
                      .children(bars.map((d, i) => {
                        const pct = Math.max(0, Math.min(1, Number(d.total ?? 0) / topTick));
                        const barH = d.total > 0 ? Math.max(3, Math.round(pct * 118)) : 1;
                        const isSel = this.selectedBar === i;
                        const highlight = i === bars.length - 1 || d.total === maxVal;
                        return v_flex().id(`bar-${i}-${d.label ?? d.date}`).flex_1().h_full().justify_end().items_center().cursor_pointer()
                          .on_mouse_down("left", stop)
                          .on_click((_e, cx) => { this.selectedBar = this.selectedBar === i ? null : i; cx.notify(); })
                          .child(
                            div().w_full().h(barH)
                              .bg(isSel ? t.foreground : (d.total === 0 ? t.border : (highlight ? t.accent : "#705324")))
                          );
                      }))
                  )
                  .child(
                    h_flex().justify_between()
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(firstLabel)))
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(midLabel)))
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(shortDate(lastLabel)))
                  )
                  .when(Boolean(selBar), (el) =>
                    el.child(
                      v_flex().p(9).gap(3).rounded(5).border_1().border_color(t.input).bg(t.background)
                        .child(
                          h_flex().gap(8).items_center()
                            .child(div().flex_1().font_family(mono()).text_size(11.5).font_medium().text_color(t.foreground).child(selBar.from && selBar.to && selBar.from !== selBar.to ? `${selBar.from} → ${selBar.to}` : (selBar.label ?? selBar.date)))
                            .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${selBar.messages ?? 0} turns`))
                            .child(div().font_family(mono()).text_size(11.5).text_color(t.accent).child(fmtUsd(selBar.has_cost ? selBar.est_cost_usd : null)))
                            .child(
                              h_flex().id("bar-det-x").size(18).items_center().justify_center().rounded(3).cursor_pointer()
                                .hover((s) => s.bg(t.hover)).on_mouse_down("left", stop)
                                .on_click((_e, cx) => { this.selectedBar = null; cx.notify(); })
                                .child(svg("mods/workspace-chrome/x.svg").size(10).text_color(t.dim))
                            )
                        )
                        .child(div().font_family(mono()).text_size(10.5).text_color(t.muted).child(`in ${fmtNum(selBar.input ?? 0)} · out ${fmtNum(selBar.output ?? 0)} · cache r ${fmtNum(selBar.cache_read ?? 0)}${selBar.cache_write > 0 ? ` · w ${fmtNum(selBar.cache_write)}` : ""} · hit ${fmtPct(selBar.cache_hit_pct)}`))
                        .when(Boolean(selSplits), (x) => x.child(div().font_family(mono()).text_size(10.5).text_color(t.dim).child(selSplits)))
                    )
                  )
              )
              // By source (claude / opencode / gemini) with in / out / cache + hit % + est. cost
              .child(
                v_flex().p(14).gap(10).rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(
                    h_flex().items_center()
                      .child(div().flex_1().text_size(13).font_medium().text_color(t.foreground).child("By agent"))
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${totals.messages ?? 0} turns`))
                  )
                  .children(bySource.map((s) => {
                    const ratio = s.total > 0 ? Math.max(0.02, Math.min(1, Number(s.total) / maxSource)) : 0;
                    const sCost = s.est_cost_usd != null ? `${fmtUsd(s.est_cost_usd)}${s.has_unpriced ? "+" : ""}` : "—";
                    const cwTag = s.cache_write > 0 ? ` (w ${fmtNum(s.cache_write)})` : "";
                    return v_flex().gap(3)
                      .child(
                        h_flex().gap(8).items_center()
                          .child(div().flex_1().font_family(mono()).text_size(12).font_medium().text_color(t.foreground).child(s.source))
                          .child(div().font_family(mono()).text_size(10.5).text_color(t.dim).child(`hit ${fmtPct(s.cache_hit_pct)}`))
                          .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${s.messages} turns`))
                          .child(h_flex().w(68).flex_none().justify_end().font_family(mono()).text_size(12).text_color(t.muted).child(sCost))
                      )
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`in ${fmtNum(s.input ?? 0)} · out ${fmtNum(s.output ?? 0)} · cache ${fmtNum(s.cache ?? 0)}${cwTag}`))
                      .child(
                        h_flex().w_full().h(2).bg(t.border)
                          .when(ratio > 0, (el) => el.child(div().w(`${Math.round(ratio * 100)}%`).h(2).bg(s.total === maxSource ? t.accent : t.dim)))
                      );
                  }))
              )
              // By project breakdown
              .when(projects.length > 0, (el) =>
                el.child(
                  v_flex().p(14).gap(10).rounded(6).border_1().border_color(t.border).bg(t.surface)
                    .child(
                      h_flex().items_center()
                        .child(div().flex_1().text_size(13).font_medium().text_color(t.foreground).child("By project"))
                        .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${projects.length} shown`))
                    )
                    .children(projects.map((p, idx) => {
                      const denom = maxProj > 0 && p.est_cost_usd != null ? maxProj : maxProjTok;
                      const num = maxProj > 0 && p.est_cost_usd != null ? Number(p.est_cost_usd) : Number(p.total ?? 0);
                      const ratio = Math.max(0.02, Math.min(1, num / denom));
                      const pCost = p.est_cost_usd != null ? `${fmtUsd(p.est_cost_usd)}${p.has_unpriced ? "+" : ""}` : "—";
                      return v_flex().gap(3)
                        .child(
                          h_flex().gap(8).items_center()
                            .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11.5).text_color(t.foreground).child(p.project))
                            .child(div().flex_none().font_family(mono()).text_size(10.5).text_color(t.dim).child(`hit ${fmtPct(p.cache_hit_pct)}`))
                            .child(h_flex().w(66).flex_none().justify_end().font_family(mono()).text_size(11.5).text_color(p.est_cost_usd != null ? t.muted : t.dim).child(pCost))
                        )
                        .child(div().font_family(mono()).text_size(10.5).text_color(t.dim).child(`in ${fmtNum(p.input ?? 0)} · out ${fmtNum(p.output ?? 0)} · cache ${fmtNum(p.cache ?? 0)} · ${(p.sources ?? []).join("/")}`))
                        .child(
                          h_flex().w_full().h(2).bg(t.border)
                            .child(div().w(`${Math.round(ratio * 100)}%`).h(2).bg(idx === 0 ? t.accent : t.dim))
                        );
                    }))
                )
              )
              // Ranked models with in / out / cache + hit % + est. cost + thin 2px bar
              .child(
                v_flex().p(14).gap(10).rounded(6).border_1().border_color(t.border).bg(t.surface)
                  .child(
                    h_flex().gap(8).items_center()
                      .child(div().flex_1().text_size(13).font_medium().text_color(t.foreground).child("By model"))
                      .child(div().font_family(mono()).text_size(11).text_color(t.dim).child(`${workersDone} done workers`))
                  )
                  .when(models.length === 0, (el) => el.child(div().text_size(12).text_color(t.dim).child("No usage in this range.")))
                  .children(models.map((m, idx) => {
                    const ratio = Math.max(0.02, Math.min(1, Number(m.total) / maxModel));
                    const mCost = fmtUsd(m.est_cost_usd);
                    const cwTag = m.cache_write > 0 ? ` (w ${fmtNum(m.cache_write)})` : "";
                    return v_flex().gap(3)
                      .child(
                        h_flex().gap(8).items_center()
                          .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11.5).text_color(t.foreground).child(m.model))
                          .child(div().flex_none().font_family(mono()).text_size(10.5).text_color(t.dim).child(m.source))
                          .child(h_flex().w(66).flex_none().justify_end().font_family(mono()).text_size(11.5).text_color(m.priced ? t.muted : t.dim).child(mCost))
                      )
                      .child(div().font_family(mono()).text_size(10.5).text_color(t.dim).child(`in ${fmtNum(m.input ?? 0)} · out ${fmtNum(m.output ?? 0)} · cache ${fmtNum(m.cache ?? 0)}${cwTag} · hit ${fmtPct(m.cache_hit_pct)}`))
                      .child(
                        h_flex().w_full().h(2).bg(t.border)
                          .child(div().w(`${Math.round(ratio * 100)}%`).h(2).bg(idx === 0 ? t.accent : t.dim))
                      );
                  }))
              )
              .child(
                div().text_size(11).text_color(t.dim)
                  .child(`Est. cost uses config.json pricing (API equiv., USD/1M).${unpricedCount > 0 ? ` Unpriced (${unpricedCount}): ${totals.unpriced_models.slice(0, 6).join(", ")}${unpricedCount > 6 ? "…" : ""}.` : ""}`)
              )
          )
      );
  }

  render(cx) {
    const t = theme();
    const reqRefresh = Number(shared(REFRESH_KEY) ?? 0);
    if (reqRefresh !== this.refreshKey) {
      this.refreshKey = reqRefresh;
      if (!checking()) cx.spawn(async (cx) => { await cx.sleep(0); this.load(cx); });
    }

    const inbox = this.state?.inbox ?? [];
    const pendingCount = inbox.filter((i) => i.status === "pending").length;
    const gh = this.state?.gh ?? { prs: [], issues: [], updated_at: null, error: null };
    const prCount = gh.prs?.length ?? 0;
    const issueCount = gh.issues?.length ?? 0;
    const tabs = [
      ["inbox", pendingCount ? `Inbox ${pendingCount}` : "Inbox"],
      ["kanban", "Kanban"],
      ["pr", prCount ? `PR ${prCount}` : "PR"],
      ["issues", issueCount ? `Issues ${issueCount}` : "Issues"],
      ["stats", "Stats"],
    ];

    let body;
    if (this.tab === "inbox") body = this.renderInbox(t, inbox);
    else if (this.tab === "kanban") body = this.renderKanban(t);
    else if (this.tab === "pr") body = this.renderPRs(t, gh);
    else if (this.tab === "issues") body = this.renderIssues(t, gh);
    else body = this.renderStats(t, this.state?.usage ?? null);

    return v_flex().id("harness-board").track_focus(this.handle).size_full().min_h(0).bg(t.chrome).text_color(t.foreground)
      .on_size_change((size, cx) => {
        const z = Number(settings().zoom) || 1;
        this.width = size.width / z;
        cx.notify();
      })
      // Underline tab bar on full-width 1px rule
      .child(
        h_flex().h(42).flex_none().px(14).gap(16).items_center().border_b(1).border_color(t.border)
          .children(tabs.map(([key, label]) => {
            const on = this.tab === key;
            return div().id(`btab-${key}`).h_full().flex().flex_none().items_center()
              .border_b(2).border_color(on ? t.accent : t.chrome)
              .text_size(12.5).text_color(on ? t.foreground : t.muted)
              .when(on, (el) => el.font_medium())
              .cursor_pointer().hover((s) => s.text_color(t.foreground))
              .on_mouse_down("left", stop)
              .on_click((_e, cx) => {
                this.tab = key;
                setShared(UI_TAB_KEY, key);
                cx.notify();
              })
              .child(label);
          }))
          .child(div().flex_1())
      )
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
