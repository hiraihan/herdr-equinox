# Equinox

A dark, amber-accented multi-agent command center for Herdr. A pinned coordinator (**Stella**) and a reusable 12-specialist dispatch rail sit on the left, the active agent or split tab occupies the center, and a 5-tab working board (**Inbox**, **Kanban**, **PR**, **Issues**, **Stats**) sits on the right backed by a local Python CLI (`harnessctl`).

![Equinox](preview.png)

This file is the brief: enough to build Equinox from an empty folder. The files next to it are one build of it. If they don't work on your Herdr, or you want it different, build it again from here.

## What you see

Three full-height columns filling a borderless window (`titlebar: "none"`, `traffic_lights: [12, 16]`):

1. **Left dispatch rail** (`workers-sidebar`, 272px, min 216px, max 420px, `#111111`):
   - **Product header** (42px, 1px `#222222` bottom border): `frame/welcome/herdr.png` (19×19, radius 4), bold title `Equinox` (14px), and monospace live-worker ratio `<live>/<maxWorkers>` (turns `#df6a63` when any worker is blocked/errored).
   - **Coordinator card** (`Stella`): section label `Coordinator` with terminal address on the right; when live, a 48px rounded card (`#141414`, border `#383838`, `#d99b38` when active) with status dot or spinner, name (13.5px semibold), status text, and an `Info` button; when offline, a 36px solid `#ededed` button (`#0c0c0c` text) labeled `Start Stella`.
   - **Global workers tree** (scrollable, zero close buttons): header `Global workers` (or `Workers · N waiting` in `#df6a63` when blocked), `Start all` amber action when any slot is offline and under cap, and `+ New`. Twelve persistent rows connected by 1px `#222222` tree lines: **Luna** (documents), **Veronica** (frontend), **Clara** (backend), **May** (qa), **Axie** (database), **Claire** (reviewer), **Eve** (security), **Cleo** (devops), **Watson** (debugger), **Ayla** (research), **Alice** (architect), **Vallen** (release). Offline slots show a hollow 7px ring, specialty tag, optional CLI tag (`cc`/`oc`) when overriding default, one-line summary, and a `Start` button. Live rows show status dot/spinner, name, address, and specialty/status. Below the roster appear **Extra workers** (ad-hoc workers) and **Other live agents** (with program logos).
   - **Footer** (40px, 1px `#222222` top border): three utility buttons — `Layout`, `CLI`, and `Settings`.

2. **Center column** (`center`, weight 3, min 420px, non-resizable, `#0c0c0c`):
   - **Header bar** (42px, `window_drag: true`, `#111111`): active agent status dot, name, monospace address, folder basename, status label; right actions `Detail`, `+ New`, conditional `Agent view` (when viewing `tab-view`), `Board` toggle, and Linux window buttons (`−`, `□`, `×`) when `window().buttons` is true.
   - **Center stack** (`center-view`): defaults to `agent-view` (`{ "agent": "focused" }`); switches to `tab-view` (`{ "tab": "active" }`) with 1px `#222222` pane borders (`#d99b38` on focus), `gap: 1`, `lone: false` when opening terminals/tabs from `+ New`.

3. **Right board panel** (`board-panel`, 468px, min 360px, max 880px, `#111111`):
   - **Underline tab bar** (42px, 1px `#222222` bottom border): `Inbox`, `Kanban`, `PR`, `Issues`, `Stats` with pending/open counts and a 2px `#d99b38` bottom indicator on the active tab.
   - **Inbox**: quick-capture input bar + `Add` button (sends ideas to Stella when live), `Pending decisions` cards with source badge (`worker`, `PR`, `issue`, `idea`), dismiss `×`, and option buttons (primary `#ededed`, secondary `#1d1d1d`), plus up to 6 recent resolved items.
   - **Kanban**: four lanes (`Blocked`, `In Progress`, `Queued`, `Done`), stacked vertically below 720px width and side-by-side at `>= 720px`. Clicking a card opens its detail dialog.
   - **PR**: optional repo filter pills (when `> 1` repo), cards for review-requested PRs with `Review → Claire`, expandable `Assign…` picker (Stella + all 12 specialists, live slots highlighted in amber), and `Open` (`xdg-open`).
   - **Issues**: filter pills (`All`, `Assigned`, `Created`, `Stale`), optional repo filter pills, `30d+` amber badge on stale issues, `Work → Stella`, `Assign…`, and `Open`.
   - **Stats**: range pills (`7d`, `14d`, `30d`, `90d`, `All`, `Custom` with `YYYY-MM-DD` From/To inputs); 3-column divided KPI strip (`in+out`, `Cached`, `Est. cost`); export pills (`Copy MD`, `CSV`, `JSON`) + `Pricing` button (highlighted in amber with unpriced count when applicable); single-hue amber column chart (`#d99b38` peak/latest/selected, `#705324` others, up to 28 buckets) with clickable bar breakdown; `By agent`, `By project` (top 12), and `By model` (top 12) sections with thin 2px progress bars.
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
- **Keys** (`keys.json`, section `layout:harness`): `alt-c` focuses agent 1 (`agent.select:1`); `ctrl-shift-i` opens Inbox; `ctrl-shift-g` opens Kanban; `ctrl-shift-r` toggles `board-panel`. `Escape` closes every `harness-detail` dialog/popup.
- **Dialogs & popups** (`harness-detail`): `detail` (Overview + Lineage tabs, KPI strip, Kanban mover, prompt history, follow-up `hc send`, Peek/Focus/Stop), `start-coordinator`, `spawn-worker`, `confirm-kill`, `layout-picker`, `cli-settings` (global default & per-worker override for `agy`/`claude`/`opencode`), `pricing-editor` (add/edit USD/1M token rates and rescan), and `new-menu` (new terminal tab, split right, installed agents, new worker, new space).
- **Navigation order**: `harness-workers` calls `setAgentOrder(...)` on render in the order: coordinator, live global roster (roster order), extra workers, other live agents (sorted by status urgency then name).
- **Sync & watching**: Both `harness-workers` and `harness-board` watch `~/.local/share/herdr-harness` via `watchFolder` and coordinate refreshes through shared key `harness.refresh.v1`. `harness-workers` also reloads every 15s and `harness-board` runs `gh-sync` + `usage-scan` every 120s while the window is visible.

## Built from

- **Layout** (`layouts/harness.json`, preview `layouts/harness.svg`): root `row` with `workers-sidebar`, `center` (`center-header` + `center-view` stack), and `board-panel`.
- **Theme** (`themes/harness.json`): custom dark theme defining terminal ANSI 16 colors and all UI tokens.
- **Mods**:
  - `mods/harness-workers/` (`mod.json`, `main.js`, `mark.svg`): `props.role` is `"sidebar"` or `"header"`; optional `props.maxWorkers` (default `20`). Uses Herdr APIs `exec`, `hc`, `home`, `run`, `spaces`, `agents`, `terminals`, `focused`, `layout`, `window`, `theme`, `settings`, `shared`, `setShared`, `setAgentOrder`, `openOverlay`, `nextCommand`, `checking`, `props`, `watchFolder`, `readTextFile`.
  - `mods/harness-board/` (`mod.json`, `main.js`): `props.tabs` declares `["inbox", "kanban", "pr", "issues", "stats"]`. Uses `exec`, `hc`, `home`, `spaces`, `agents`, `terminals`, `window`, `theme`, `settings`, `shared`, `setShared`, `openOverlay`, `nextCommand`, `checking`, `props`, `watchFolder`.
  - `mods/harness-detail/` (`mod.json`, `main.js`): `props.role` selects `"detail"`, `"start-coordinator"`, `"spawn-worker"`, `"confirm-kill"`, `"layout-picker"`, `"cli-settings"`, `"pricing-editor"`, or `"new-menu"`. Uses `exec`, `hc`, `home`, `run`, `spaces`, `terminals`, `layouts`, `knownAgents`, `theme`, `settings`, `shared`, `setShared`, `openOverlay`, `closeOverlay`, `checking`, `props`, `readTextFile`.
- **Shipped Herdr assets reused**: `frame/welcome/herdr.png`, `icons/*.svg` (agent logos + `shell.svg`), and `mods/workspace-chrome/{plus,x,spinner,panel-right,layers,settings,folder-plus}.svg`.
- **Companion CLI & config**: `bin/harnessctl` (Python 3 stdlib only, installed to `~/.local/share/herdr-harness/bin/harnessctl`), `config.example.json` (copied to `~/.local/share/herdr-harness/config.json` on first setup), and 15 `herdr-core` templates in `templates/*.md` (installed to `~/.config/herdr-core/templates/`).
- **Commands & external programs**: `harnessctl` subcommands (`init`, `state`, `gh-sync`, `usage-scan`, `usage-export`, `set-cli`, `set-worker-cli`, `set-price`, `event`, `inbox-add`, `inbox-resolve`, `inbox-delete`, `worker-upsert`, `worker-log`, `worker-usage`); `hc` (`run`, `send`, `kill`, `rm`); `gh` (`search prs`, `search issues`); `xdg-open` (Linux URL opening); `wl-copy` (optional Wayland clipboard copy).
- **External files read**: `~/.config/herdr-core/templates/*.md`, `~/.local/share/herdr-harness/*`, `~/.claude/projects/**/*.jsonl` (usage metadata only), `~/.local/share/opencode/opencode.db` (read-only), `~/.gemini/*/brain/*/.system_generated/logs/transcript.jsonl` + `~/.gemini/antigravity-cli/history.jsonl` (usage metadata and workspace map only).
- **Shared state keys**: `harness.refresh.v1`, `harness.ui.tab.v1`, `harness.ui.statsRange.v1`, `harness.ui.fromDate.v1`, `harness.ui.toDate.v1`, `harness.ui.issueFilter.v1`, `harness.ui.repoFilter.v1`.

## Watch out

- **Companion files are required**: Copying only `layouts/` and `mods/` renders the layout shell, but you also need `bin/harnessctl` at `~/.local/share/herdr-harness/bin/harnessctl` and `templates/*.md` at `~/.config/herdr-core/templates/` for worker launch templates, Inbox, Kanban persistence, GitHub sync, and Stats.
- **Linux-specific helpers**: `harness-board` opens PR/Issue URLs with `xdg-open`, and `harnessctl usage-export --copy` uses `wl-copy` (Wayland). On macOS or X11, replace those calls (`open` / `pbcopy` / `xclip`).
- **Default CLI mismatch in fallback**: `harnessctl`'s built-in `DEFAULT_ROSTER` uses `"cli": "claude"`, whereas `config.example.json` and `harness-workers/main.js` default to `"agy"`. Installing `config.example.json` (or running `harnessctl set-cli <agy|claude|opencode>`) keeps both aligned.
- **Font fallback**: `layouts/harness.json` requests `Space Grotesk` for UI text; if not installed, Herdr falls back to its bundled `Geist`.
- **Network & auth**: PR/Issues tabs rely on an authenticated `gh` CLI; without `gh`, those tabs display the `gh` error while Inbox, Kanban, and Stats keep working locally.
- **Unfinished / held items**: `held_connectors: ["slack", "teams", "jira"]` in `config.example.json` are intentionally on hold and not implemented. `harness-board` accepts `props.tabs` in `layouts/harness.json`, but currently renders all five tabs in fixed order.
- **Do not hard-code or commit state**: Never symlink `~/.local/share/herdr-harness` into git—it stores live `state.jsonl`, `gh-cache.json`, `usage-cache.json`, `workers/`, and `exports/`.
- **Cost estimates**: `config.example.json` contains editable USD/1M pricing entries (API-equivalent estimates); unpriced model IDs are excluded from totals and flagged in Stats so you can add them in **Pricing**.
- **Tested versions**: Built and checked on `herdr-app 0.1.21` and `herdr-core (hc) 0.1.23`.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/harness-workers`, `harness-board`, and `harness-detail` all exit with `check passed`.
- Switching to `harness` (`Equinox`) shows the 3-column window with no `layout.error`: 272px dispatch rail (`Stella` + 12 specialist rows), center terminal/agent view with 42px drag header, and 468px right board.
- `python3 ~/.local/share/herdr-harness/bin/harnessctl state` returns valid JSON containing `config`, `inbox`, `workers`, `gh`, `usage`, and `summary`.
- Adding an item in **Inbox** persists it across restart and dispatches it via `hc send` when Stella is live; `ctrl-shift-i`, `ctrl-shift-g`, and `ctrl-shift-r` switch to Inbox, switch to Kanban, and toggle the right board.
- Clicking `Start` on any offline specialist launches a labeled `--bg --keep` terminal (up to `20` live workers) and updates the sidebar status and Kanban lane.
- Clicking **Refresh** updates GitHub PRs/Issues (when `gh` is logged in) and populates **Stats** from available local logs with clickable bars and working MD/CSV/JSON exports.
