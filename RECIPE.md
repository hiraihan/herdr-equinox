# Equinox

A dark, amber-accented multi-agent command center for Herdr. A pinned coordinator (**Stella**) and a reusable 12-specialist dispatch rail sit on the left, the active agent or split tab occupies the center, a 6-tab working board (**Inbox**, **Kanban**, **Changes**, **PR**, **Issues**, **Stats**) sits on the right, and **`harness-toast`** handles in-app and unfocused desktop notifications — all backed by a local Python CLI (`harnessctl`).

![Equinox](preview.png)

This file is the brief: enough to build Equinox from an empty folder. The files next to it are one build of it. If they don't work on your Herdr, or you want it different, build it again from here.

## What you see

Three full-height columns filling a borderless window (`titlebar: "none"`, `traffic_lights: [12, 16]`, `"toast": "harness-toast"`):

1. **Left dispatch rail** (`workers-sidebar`, 272px, min 216px, max 420px, `#111111`):
   - **Product header** (42px, 1px `#222222` bottom border): `frame/welcome/herdr.png` (19×19, radius 4), bold title `Equinox` (14px), daily spend/budget pill (from `harness.summary.v1`, `$X.XX / $Y.YY` when `daily_budget_usd` is set or `$X.XX today`), and monospace live-worker ratio `<live>/<maxWorkers>` (turns `#df6a63` when any worker is blocked/errored).
   - **Coordinator card** (`Stella`): section label `Coordinator` with terminal address on the right; when live, a 48px rounded card (`#141414`, border `#383838`, `#d99b38` when active) with status dot or spinner, name (13.5px semibold), status text, and an `Info` button; when offline, a 36px solid `#ededed` button (`#0c0c0c` text) labeled `Start Stella`.
   - **Global workers tree** (scrollable, zero close buttons): header `Global workers` (or `Workers · N waiting` in `#df6a63` when blocked), `Recipes` amber trigger (opens `harness-detail` `role: "recipe"` for `Redesign`, `New feature`, `Fix bug`, `Pre-release check`), `Start all` amber action when any slot is offline and under cap, and `+ New`. Twelve persistent rows connected by 1px `#222222` tree lines: **Luna** (documents), **Veronica** (frontend), **Clara** (backend), **May** (qa), **Axie** (database), **Claire** (reviewer), **Eve** (security), **Cleo** (devops), **Watson** (debugger), **Ayla** (research), **Alice** (architect), **Vallen** (release). Offline slots show a hollow 7px ring, specialty tag, optional CLI tag when overriding default, one-line summary, and a `Start` button. Live rows show status dot/spinner, name, address, and specialty/status. Below the roster appear **Extra workers** (ad-hoc workers) and **Other live agents** (with program logos).
   - **Footer** (40px, 1px `#222222` top border): three utility buttons — `Layout`, `CLI`, and `Settings`.

2. **Center column** (`center`, weight 3, min 420px, non-resizable, `#0c0c0c`):
   - **Header bar** (42px, `window_drag: true`, `#111111`): active agent status dot, name, monospace address, folder basename, status label; right actions `Detail`, `+ New`, conditional `Agent view` (when viewing `tab-view`), `Board` toggle, and Linux window buttons (`−`, `□`, `×`) when `window().buttons` is true.
   - **Center stack** (`center-view`): defaults to `agent-view` (`{ "agent": "focused" }`); switches to `tab-view` (`{ "tab": "active" }`) with 1px `#222222` pane borders (`#d99b38` on focus), `gap: 1`, `lone: false` when opening terminals/tabs from `+ New`.

3. **Right board panel** (`board-panel`, 468px, min 360px, max 880px, `#111111`):
   - **Split layout**: `board-tabs` (42px block hosting `harness-board` `props.role: "tabs"`) above `board-stack` (`board` hosting `harness-board` `props.role: "body"`, and `changes` hosting Herdr's built-in `mod: "changes"` with `bare: true`).
   - **Underline tab bar**: `Inbox`, `Kanban`, `Changes`, `PR`, `Issues`, `Stats` with pending/open counts and a 2px `#d99b38` bottom indicator on the active tab.
   - **Inbox**: quick-search `InputState` filter bar (`search.svg` + `×`), quick-capture input bar + `Add` button (sends ideas to Stella when live), `Pending decisions` cards with source badge (`worker`, `PR`, `issue`, `idea`), dismiss `×`, and option buttons (primary `#ededed`, secondary `#1d1d1d`), plus up to 6 recent resolved items.
   - **Kanban**: quick-search filter bar, `<live> live · <done> done` summary in header, and four lanes (`Blocked`, `In Progress`, `Queued`, `Done`), stacked vertically below 720px width and side-by-side at `>= 720px`. Clicking a card opens its detail dialog.
   - **Changes**: Herdr's built-in `changes` mod rendered bare inside `board-stack`.
   - **PR**: optional repo filter pills (when `> 1` repo), cards for review-requested PRs with `Review → Claire`, expandable `Assign…` picker (Stella + all 12 specialists, live slots highlighted in amber), and `Open` (`xdg-open`, fallback `open`).
   - **Issues**: quick-search filter bar, filter pills (`All`, `Assigned`, `Created`, `Stale`), optional repo filter pills, `30d+` amber badge on stale issues, colored GitHub label pills (`bug` `#f28b82`, `security`/`sec:`/`cve` `#f472b6`, `enhancement`/`feat`/`feature` `#60a5fa`, `docs`/`doc` `#5fd3bc`, `perf`/`performance` `#e6b45a`, default muted), `Work → Stella`, `Assign…`, and `Open`.
   - **Stats**:
     - Range pills: `Today`, `7d`, `14d`, `30d`, `90d`, `All`, `Custom` (`YYYY-MM-DD` From/To inputs).
     - 3-column KPI strip (`.items_stretch()` so colored top stripes align flush): `Today/Nd in+out`, `Cached` (hit rate % + emerald `saved ~$X.XX` when `totals.cache_savings_usd > 0`), and `Est. cost` (reconciled with `state.today` / `today-cache.json`).
     - Action pills: `Copy MD`, `CSV`, `JSON`, `Set budget` / `Budget $X/day` (inline USD input calling `harnessctl set-budget`), and `Pricing` (highlighted in amber with unpriced count when applicable).
     - Stacked multi-harness column chart (Claude `#D97757`, Gemini `#5B93F5`, OpenCode `#3EC1AA`) with **`Tokens` / `Cost $`** segmented pill (`harness.ui.chartMode.v1`), clickable bar breakdown (including `cache_savings_usd`), and collapsed x-axis date ticks for 1-day/2-day ranges.
     - Cross-filterable **By agent**, **By project** (top 12), and **By model** (top 12, header shows `<N> model(s)`) with active `Filtered: <name> · <turns> turns · <cost>` banner (`×` clear), Herdr icons + bundled `mods/harness-board/model-{deepseek,glm,minimax}.svg`, and compact `antigravity` (`icons/antigravity.svg` + `agy`) badge on `gemini` rows when `clients` includes `"antigravity"`.
     - **By worker** compact mini-card (when `usage.by_worker` is non-empty, up to 12 ranked workers, expandable past 6) with `rec`/`proj` attribution pills, tokens, cost, and click-to-open detail.
   - **Optional notice bar** (30px) for timed toast feedback (4.5s) and **Footer** (40px, 1px `#222222` top border) showing last GitHub sync timestamp and `Refresh`.

**Palette** (`themes/harness.json`): canvas `#090909`, chrome `#111111`, background `#0c0c0c`, surface `#141414`, popover `#161616`, raised `#1d1d1d`, hover `#1a1a1a`, selected `#232323`, border `#222222`, input `#383838`, foreground `#ededed`, muted `#a8a8a8`, dim `#858585`, accent/working `#d99b38`, blocked `#df6a63`, done `#5bb47e`, idle `#858585`, unknown `#737373`, selection `#2a2419`.

**Typography**: terminals use `JetBrains Mono` 13.5px (weight 400, bold 600, line height 1.15, padding `[14, 16]`); UI uses `Space Grotesk` (falls back to Herdr's built-in `Geist` if unavailable).

## How it behaves

| Status | Dot / mark | Text label | Rail & Kanban behavior |
| --- | --- | --- | --- |
| `working` | Spinning `mods/workspace-chrome/spinner.svg` (900ms, `#d99b38`) | `working` (`#d99b38`) | Moves Kanban card to **In Progress** |
| `blocked` / `error` | Solid `#df6a63` dot | `needs reply` / `error` (`#df6a63`) | Header ratio & `Workers · N waiting` turn red; moves Kanban card to **Blocked** |
| `done` | Solid `#5bb47e` dot | `done` (`#5bb47e`) | Moves Kanban card to **Done** |
| `idle` | Solid `#858585` dot (hollow 7px ring when offline) | `idle` (`#858585`) | Uses stored `kanban_col` (default `queued`) |

- **Clicks**: Clicking Stella or any live row switches `center-view` to `agent-view` and runs `agent.focus`. Right-clicking a live row or clicking `Info` / `Detail` opens `harness-detail` (`role: "detail"`). Clicking `Start` launches that global specialist via `hc run --bg --keep` using its template frontmatter stripped and injected per CLI (`agy -i`, `opencode --prompt`, `claude <prompt>`). `Start all` sequentially starts every offline roster worker until the cap (`20`).
- **Toast notifications** (`harness-toast`): shows the styled in-app toast when Herdr is focused; when unfocused (`appWindow()?.active === false`), runs `setsid -f ~/.local/share/herdr-harness/bin/harnessctl desktop-notify` (`notify-send --action=default=Open`) and falls back to the in-app toast on error. Clicking either notification raises Herdr (`hyprctl` on Hyprland) and runs `layout.select` + `agent.focus`.
- **Keys** (`keys.json`, section `layout:harness`): `alt-c` (`agent.select:1`), `alt-n` (`harness-workers.next-waiting` — cycles `blocked`/`error`, or `done` if none blocked), `ctrl-shift-i` (Inbox), `ctrl-shift-g` (Kanban), `ctrl-shift-1..6` (`inbox`, `kanban`, `changes`, `pr`, `issues`, `stats`), and `ctrl-shift-r` (`layout.toggle:board-panel`). `Escape` closes every `harness-detail` dialog/popup.
- **Dialogs & popups** (`harness-detail`): `detail` (Overview + Lineage tabs, KPI strip, Kanban mover, prompt history, follow-up `hc send`, Peek/Focus/Stop), `start-coordinator`, `spawn-worker`, `confirm-kill`, `layout-picker`, `cli-settings` (global default & per-worker override for `agy`/`claude`/`opencode`), `pricing-editor` (add/edit USD/1M token rates and rescan), `recipe` (select & dispatch multi-step team recipes via Stella), and `new-menu` (new terminal tab, split right, installed agents, new worker, new space).
- **Navigation order**: `harness-workers` calls `setAgentOrder(...)` on render in the order: coordinator, live global roster (roster order), extra workers, other live agents (sorted by status urgency then name).
- **Pricing & reconciliation**: `estimate_cost()` supports optional `tiers` (`claude-haiku-5-5`: `<= 100K` prompt tokens `$0.10/$0.50/$0.01` vs `> 100K` `$0.50/$2.50/$0.05` with proportional 5m/1h cache write rates) and `peak_windows_utc` + `off_peak` (`deepseek-v4.1-flash`, `deepseek-v4-flash`: peak Mon–Fri `01:00–04:00` / `06:00–10:00 UTC` `$0.30/$1.20/$0.006`, off-peak `$0.15/$0.60/$0.003`, missing timestamp falls back to peak). `cache_savings_usd` is computed per priced record and aggregated across totals/sources/models/projects/series/exports. `scan_usage()` refreshes `today-cache.json` when the range covers today, and `build_state()` reconciles `today` with `usage.today`.
- **Sync & watching**: Both `harness-workers` and `harness-board` watch `~/.local/share/herdr-harness` via `watchFolder` and coordinate refreshes through `harness.refresh.v1` and `harness.summary.v1`. `harness-workers` reloads every 15s and `harness-board` runs `gh-sync` + `usage-scan` every 120s while the window is visible.

## Built from

- **Layout** (`layouts/harness.json`, preview `layouts/harness.svg`): root `row` with `"toast": "harness-toast"`, `workers-sidebar`, `center` (`center-header` + `center-view` stack), and `board-panel` (`board-tabs` + `board-stack` with `board` and `changes`).
- **Theme** (`themes/harness.json`): custom dark theme defining terminal ANSI 16 colors and all UI tokens.
- **Mods**:
  - `mods/harness-workers/` (`mod.json`, `main.js`, `mark.svg`): `props.role` is `"sidebar"` or `"header"`; optional `props.maxWorkers` (default `20`). Uses `exec`, `hc`, `home`, `run`, `spaces`, `agents`, `terminals`, `focused`, `layout`, `window`, `theme`, `settings`, `shared`, `setShared`, `setAgentOrder`, `openOverlay`, `nextCommand`, `notify`, `panes`, `checking`, `props`, `watchFolder`, `readTextFile`.
  - `mods/harness-board/` (`mod.json`, `main.js`, `model-deepseek.svg`, `model-glm.svg`, `model-minimax.svg`): `props.role` is `"tabs"` or `"body"`. Uses `exec`, `hc`, `home`, `spaces`, `agents`, `terminals`, `window`, `theme`, `settings`, `shared`, `setShared`, `openOverlay`, `nextCommand`, `checking`, `props`, `watchFolder`.
  - `mods/harness-detail/` (`mod.json`, `main.js`): `props.role` selects `"detail"`, `"start-coordinator"`, `"spawn-worker"`, `"confirm-kill"`, `"layout-picker"`, `"cli-settings"`, `"pricing-editor"`, `"recipe"`, or `"new-menu"`. Uses `exec`, `hc`, `home`, `run`, `spaces`, `terminals`, `layouts`, `knownAgents`, `theme`, `settings`, `shared`, `setShared`, `openOverlay`, `closeOverlay`, `checking`, `props`, `readTextFile`.
  - `mods/harness-toast/` (`mod.json`, `main.js`): layout toast overlay. Uses `props`, `closeOverlay`, `run`, `theme`, `exec`, `home`, `checking`, `window`.
- **Shipped Herdr assets reused**: `frame/welcome/herdr.png`, `icons/*.svg` (including `antigravity.svg`, `claude.svg`, `codex.svg`, `gemini.svg`, `grok.svg`, `kimi.svg`, `opencode.svg`, `agent.svg`, `shell.svg`), and `mods/workspace-chrome/{chevron-down,chevron-right,folder,folder-plus,layers,panel-right,plus,search,settings,spinner,x}.svg`.
- **Companion CLI & config**: `bin/harnessctl` (Python 3 stdlib only, installed to `~/.local/share/herdr-harness/bin/harnessctl`, using `fcntl.flock` on `workers/.lock`), `config.example.json` (copied to `~/.local/share/herdr-harness/config.json` on first setup, containing `recipes`, `pricing_meta`, `daily_budget_usd`, and `pricing`), and 15 `herdr-core` templates in `templates/*.md`.
- **Commands & external programs**: `harnessctl` subcommands (`init`, `state`, `gh-sync`, `usage-scan`, `usage-live`, `usage-export`, `set-cli`, `set-worker-cli`, `set-price`, `set-budget`, `desktop-notify`, `event`, `inbox-add`, `inbox-resolve`, `inbox-delete`, `worker-upsert`, `worker-log`, `worker-usage`); `hc` (`run`, `get`, `ls`, `send`, `kill`, `rm`); `gh` (`search prs`, `search issues`); `setsid` (`harness-toast`); `notify-send` (`desktop-notify`); `hyprctl` (optional Hyprland focus); `herdr-app do` (notification click steps); `xdg-open` / `open` (URL opening); `pbcopy` / `wl-copy` / `xclip` / `xsel` (clipboard fallback chain).
- **External files read**: `~/.config/herdr-core/templates/*.md`, `~/.local/share/herdr-harness/*` (incl. `today-cache.json`, `workers/.lock`), `~/.claude/projects/**/*.jsonl` (usage metadata only), `~/.claude/sessions/<pid>.json` + `/proc/<pid>/stat` (live session lookup), `/proc/<pid>/fd/*` symlink targets (Antigravity `presence/<conversation>.lock`), `~/.local/share/opencode/opencode.db` (`?mode=ro`), `~/.gemini/*/brain/*/.system_generated/logs/transcript.jsonl` + `~/.gemini/antigravity-cli/history.jsonl`.
- **Shared state keys**: `harness.refresh.v1`, `harness.summary.v1`, `harness.ui.tab.v1`, `harness.ui.fold.v1`, `harness.ui.statsRange.v1`, `harness.ui.chartMode.v1`, `harness.ui.fromDate.v1`, `harness.ui.toDate.v1`, `harness.ui.issueFilter.v1`, `harness.ui.repoFilter.v1`.

## Watch out

- **Companion files are required**: Copying only `layouts/` and `mods/` renders the layout shell, but you also need `bin/harnessctl` at `~/.local/share/herdr-harness/bin/harnessctl` and `templates/*.md` at `~/.config/herdr-core/templates/` for worker launch templates, Inbox, Kanban persistence, GitHub sync, notifications, and Stats.
- **Platform helpers**: `openUrl` tries `xdg-open` then `open`; `usage-export --copy` tries `pbcopy`, `wl-copy`, `xclip -selection clipboard`, `xsel --clipboard --input` in order; `desktop-notify` requires `notify-send` (and `setsid` for detached handoff) and raises Herdr via `hyprctl` on Hyprland.
- **Default CLI mismatch in fallback**: `harnessctl`'s built-in `DEFAULT_ROSTER` uses `"cli": "claude"`, whereas `config.example.json` and `harness-workers/main.js` default to `"agy"`. Installing `config.example.json` (or running `harnessctl set-cli <agy|claude|opencode>`) keeps both aligned.
- **Font fallback**: `layouts/harness.json` requests `Space Grotesk` for UI text; if not installed, Herdr falls back to its bundled `Geist`.
- **Network & auth**: PR/Issues tabs rely on an authenticated `gh` CLI; without `gh`, those tabs display the `gh` error while Inbox, Kanban, Changes, and Stats keep working locally.
- **Unfinished / held items**: `held_connectors: ["slack", "teams", "jira"]` in `config.example.json` are intentionally on hold and not implemented.
- **Do not hard-code or commit state**: Never symlink `~/.local/share/herdr-harness` into git—it stores live `state.jsonl`, `gh-cache.json`, `usage-cache.json`, `today-cache.json`, `workers/` (with `.lock`), and `exports/`.
- **Pricing estimates & legacy config**: `config.example.json` carries `pricing_meta` sources/caveats and editable USD/1M API-equivalent rates (Haiku `<=100K` vs `>100K` tiers, DeepSeek peak/off-peak UTC windows). Legacy flat `config.json` entries matching `DEFAULT_PRICING` base rates are enriched in memory without overwriting your file; unpriced model IDs are excluded from totals and flagged in Stats.
- **Tested versions**: Built and checked on `herdr-app 0.1.21` and `herdr-core (hc) 0.1.23`.

## Done when

- `herdr-app check` passes on `~/.config/herdr-app/mods/harness-{workers,board,detail,toast}`.
- Switching to `harness` (`Equinox`) shows the 3-column window with no `layout.error`: 272px dispatch rail (`Stella`, `Recipes`, 12 specialist rows), center terminal/agent view with 42px drag header, and 468px right board with all 6 tabs (`Inbox`, `Kanban`, `Changes`, `PR`, `Issues`, `Stats`).
- `python3 ~/.local/share/herdr-harness/bin/harnessctl state` returns valid JSON containing `config`, `inbox`, `workers`, `gh`, `usage`, `today`, and `summary`.
- Adding an item in **Inbox** persists it across restart and dispatches it via `hc send` when Stella is live; `alt-n` cycles waiting agents; `ctrl-shift-1..6` switch all 6 board tabs; `ctrl-shift-r` toggles the right board.
- Clicking `Start` on any offline specialist launches a labeled `--bg --keep` terminal (up to `20` live workers) and updates the sidebar status and Kanban lane.
- Clicking **Refresh** updates GitHub PRs/Issues (when `gh` is logged in) and populates **Stats** with stacked `Tokens`/`Cost $` bars, cache savings, cross-filters, `agy` badges, `by_worker`, daily budget controls, and working MD/CSV/JSON exports.
