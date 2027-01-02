<div align="center">

# Equinox

**A dark, amber-accented multi-agent command center layout for [Herdr](https://herdr.dev).**

Coordinate a pinned orchestrator (**Stella**) and a reusable 12-specialist worker roster alongside an integrated Inbox, Kanban, Changes diff view, GitHub PR/Issue queue, desktop/in-app toast notifications, and local token usage dashboard.

[English](README.md) · [Bahasa Indonesia](README.id.md) · [Recipe](RECIPE.md)

[![License](https://img.shields.io/badge/license-Apache--2.0-d99b38?style=flat-square)](LICENSE)
[![Herdr Layout](https://img.shields.io/badge/herdr-layout-141414?style=flat-square&logoColor=ededed)](https://herdr.dev/layouts)
[![Tested on Herdr](https://img.shields.io/badge/herdr--app-0.1.21-222222?style=flat-square)](https://herdr.dev)
[![Platform](https://img.shields.io/badge/platform-Linux%20%7C%20macOS-222222?style=flat-square)](#requirements)

![Equinox Layout Preview](preview.png)

<sub>Sanitized UI preview illustrating the three-column Equinox layout (no personal data, IPs, or private repositories). Replace <code>preview.png</code> with your own <code>herdr-app shot</code> anytime.</sub>

</div>

---

## Why Equinox?

Running multiple coding agents in parallel quickly turns into terminal soup. Equinox structures Herdr around a single calm, high-contrast workspace (`#090909` canvas, `#111111` chrome, `#d99b38` amber accents):

- **Pinned Coordinator + 12 Reusable Specialists** — Keep **Stella** (orchestrator) pinned at the top and reuse persistent specialist workers (`Luna`, `Veronica`, `Clara`, `May`, `Axie`, `Claire`, `Eve`, `Cleo`, `Watson`, `Ayla`, `Alice`, `Vallen`) across projects before spawning ad-hoc workers (capped at `20` live workers).
- **Team Recipes** — Launch repeatable multi-step specialist workflows (`Redesign`, `New feature`, `Fix bug`, `Pre-release check`) straight from the **Recipes** action in the left rail (customizable via `recipes` in `config.json`).
- **Focused Center View & Smart Notifications** — Watch the active agent full-bleed in the center, switch seamlessly to split terminals via `+ New` and `Agent view`, cycle waiting agents with `Alt+N`, and receive in-app or desktop notifications via **`harness-toast`**.
- **6-Tab Working Board** — Triage decisions in **Inbox**, track worker status in **Kanban**, inspect diffs in **Changes**, pull review-requested **PRs** and labeled **Issues** via `gh`, and analyze real local token usage and API-equivalent costs in **Stats**.
- **CLI-Agnostic Launch** — Launch Stella or any specialist with `agy` (Antigravity), `claude`, or `opencode` — configurable globally or per worker from the **CLI** dialog.
- **Local-First Backend (`harnessctl`)** — Pure Python 3 standard-library CLI managing JSON/JSONL state (guarded by `fcntl.flock`), GitHub sync caches, read-only token scanning, tiered/peak-window pricing, daily budgets, and MD/CSV/JSON exports. No custom servers, no telemetry.

---

## Workspace Overview

| Column | Width | Purpose |
| --- | --- | --- |
| **Dispatch Rail** (`workers-sidebar`) | `272px` (`216–420px`) | Equinox header + live worker cap (`N/20`) and daily spend/budget readout, pinned Stella card, **Recipes** trigger, 12-specialist tree with `Start` / `Start all`, extra workers, other live agents, and `Layout` / `CLI` / `Settings` footer |
| **Center Stage** (`center`) | Flexible (`min 420px`) | `42px` draggable header (status, address, folder, `Detail`, `+ New`, `Agent view`, `Board`, window controls) over a stack of `agent: focused` and `tab: active` |
| **Working Board** (`board-panel`) | `468px` (`360–880px`) | Split `board-tabs` (`42px`) and `board-stack` hosting **Inbox**, **Kanban**, **Changes** (Herdr's built-in `changes` mod, `bare: true`), **PR**, **Issues**, and **Stats**, plus GitHub sync timestamp and `Refresh` |

### The 12 Global Specialist Workers

| Worker | Template / ID | Specialty | Focus |
| --- | --- | --- | --- |
| **Luna** | `luna` | `documents` | PRDs, specs, ADRs, README, API docs, changelogs |
| **Veronica** | `veronica` | `frontend` | UI components, responsive layout, a11y, styling |
| **Clara** | `clara` | `backend` | APIs, services, business logic, auth, integrations |
| **May** | `may` | `qa` | Test strategy, unit/integration/e2e tests, verification |
| **Axie** | `axie` | `database` | Schemas, migrations, indexes, SQL/EXPLAIN, RLS |
| **Claire** | `claire` | `reviewer` | Read-only PR & code review against spec and standards |
| **Eve** | `eve` | `security` | OWASP, auth/RBAC, threat modeling, deps, secrets |
| **Cleo** | `cleo` | `devops` | Docker, CI/CD, GitHub Actions, deploy, monitoring |
| **Watson** | `watson` | `debugger` | Root-cause diagnosis, profiling, performance/CWV |
| **Ayla** | `ayla` | `research` | Docs lookup, library comparison, spikes, POCs |
| **Alice** | `alice` | `architect` | Requirement breakdown, API contracts, task plans |
| **Vallen** | `vallen` | `release` | Commit hygiene, rebases, semver tags, release notes |

---

## Requirements

- **Herdr desktop app** (`herdr-app` — tested on `0.1.21`) and **herdr-core** (`hc` — tested on `0.1.23`)
- **Python 3** (standard library only — used by `bin/harnessctl`)
- **At least one agent CLI**: `agy`, `claude`, or `opencode`
- **Optional**:
  - [`gh` CLI](https://cli.github.com/) (authenticated) for the **PR** and **Issues** tabs
  - `notify-send` and `setsid` (Linux) for clickable desktop notifications when Herdr is unfocused (`harness-toast` falls back to the in-app toast if unavailable)
  - `xdg-open` (Linux) or `open` (macOS fallback) for clicking **Open** on PR/Issue cards
  - Clipboard utility for **Copy MD** in **Stats**: `pbcopy` (macOS), `wl-copy` (Wayland), `xclip` (X11), or `xsel` (X11), tried in that order
  - `hyprctl` (optional, Hyprland) to focus the Herdr window when clicking a desktop notification
  - **Space Grotesk** font for UI text (Herdr falls back cleanly to built-in `Geist` if absent) and **JetBrains Mono** for terminals (bundled with Herdr)

---

## Installation

### Option 1: Install script (recommended)

```bash
git clone https://github.com/hiraihan/herdr-equinox.git
cd herdr-equinox

# Preview every operation without touching your system
./install.sh --dry-run

# Install layout, theme, mods, templates, harnessctl, and default config
./install.sh
```

What `./install.sh` installs (without overwriting your existing `keys.json` or existing `config.json`):

- `layouts/harness.json` & `layouts/harness.svg` → `~/.config/herdr-app/layouts/`
- `themes/harness.json` → `~/.config/herdr-app/themes/`
- `mods/harness-{workers,board,detail,toast}/` (including bundled `model-{deepseek,glm,minimax}.svg` in `harness-board`) → `~/.config/herdr-app/mods/`
- `templates/*.md` → `~/.config/herdr-core/templates/`
- `bin/harnessctl` → `~/.local/share/herdr-harness/bin/harnessctl`
- `config.example.json` → `~/.local/share/herdr-harness/config.json` (only if missing)

It initializes the local state store via `harnessctl init`, validates all four mods with `herdr-app check`, and reports optional dependency availability (`hc`, `gh`, `notify-send`, `setsid`, `open` group, `clipboard` group).

### Option 2: Install via your Herdr agent (Gallery recipe)

```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: herdr.dev/layouts/hiraihan/herdr-equinox
```

> **Important:** Equinox relies on `bin/harnessctl` and `templates/*.md` in addition to `layouts/`, `themes/`, and `mods/`. If installing manually, make sure to copy those companion files or run `./install.sh`.

### Switch to Equinox

```bash
herdr-app do layout.switch '{"name":"harness"}'
```

Or press `Ctrl+Shift+L` to cycle layouts.

### Optional: Merge Keybindings

Add the `layout:harness` section from [`keys.json`](keys.json) into `~/.config/herdr-app/keys.json` (never overwrite your entire file):

| Shortcut | Action | Description |
| --- | --- | --- |
| `Alt+C` | `agent.select:1` | Focus the coordinator (first item in agent order) |
| `Alt+N` | `harness-workers.next-waiting` | Cycle to the next `blocked`/`error` agent (or `done` if none are blocked) |
| `Ctrl+Shift+I` | `harness-board.tab:inbox` | Jump to **Inbox** |
| `Ctrl+Shift+G` | `harness-board.tab:kanban` | Jump to **Kanban** |
| `Ctrl+Shift+1` | `harness-board.tab:inbox` | Jump to **Inbox** |
| `Ctrl+Shift+2` | `harness-board.tab:kanban` | Jump to **Kanban** |
| `Ctrl+Shift+3` | `harness-board.tab:changes` | Jump to **Changes** |
| `Ctrl+Shift+4` | `harness-board.tab:pr` | Jump to **PR** |
| `Ctrl+Shift+5` | `harness-board.tab:issues` | Jump to **Issues** |
| `Ctrl+Shift+6` | `harness-board.tab:stats` | Jump to **Stats** |
| `Ctrl+Shift+R` | `layout.toggle:board-panel` | Show or hide the right working board |

---

## Using Equinox

1. **Start Stella (Coordinator)** — Click **Start Stella** in the left rail, pick `agy`, `claude`, or `opencode`, and choose a starting directory.
2. **Spin up specialists or run a recipe** — Click **Start** next to any worker (or **Start all**) to launch reusable `--bg --keep` sessions with role templates injected. Use **Recipes** to dispatch multi-step workflows (`Redesign`, `New feature`, `Fix bug`, `Pre-release check`) through Stella.
3. **Switch CLI backend anytime** — Click **CLI** at the bottom of the left rail to set the global default or override individual workers (e.g., `Claire` on `claude`, `Luna` on `agy`).
4. **Stay on top of waiting agents** — Press `Alt+N` to jump to the next agent needing input. While Herdr is focused, **`harness-toast`** shows an in-app toast; while unfocused, it hands off to `harnessctl desktop-notify` (`notify-send`) so clicking the desktop notification raises Herdr and focuses that agent.
5. **Triage, search, and inspect diffs** — Use the quick search bar in **Inbox**, **Kanban**, and **Issues** for instant client-side filtering. **Kanban** displays live/done counts in its header, **Changes** embeds Herdr's diff panel, **PR** assigns reviews to **Claire** or any specialist, and **Issues** renders colored label pills (`bug` coral, `security` rose, `enhancement`/`feat` sky, `docs` teal, `perf` amber, default muted).
6. **Analyze usage, cache savings, and daily budget** — Open **Stats** to slice local usage by **`Today`**, `7d`, `14d`, `30d`, `90d`, `All`, or a `Custom` date range across **Claude Code**, **OpenCode**, and **Gemini / Antigravity**:
   - **KPI strip** — Flush color-accented top stripes for `in+out`, `Cached` (hit rate % plus emerald `saved ~$X.XX` when `cache_savings_usd > 0`), and `Est. cost` (reconciled with `today-cache.json` so sidebar and Stats agree).
   - **Stacked multi-harness chart** — Stacked bars split by harness with a **`Tokens` / `Cost $`** segmented toggle (`harness.ui.chartMode.v1`), clickable per-bar breakdowns (including cache savings), and clean ticks for `Today`/2-day windows.
   - **Cross-filter** — Click any row in **By agent**, **By project**, or **By model** to toggle a `Filtered: <name> · <turns> turns · <cost>` banner (`×` to clear). Agent filtering slices chart bars and **By model** rows and dims non-matching projects.
   - **Icons & badges** — Model rows use Herdr icons plus bundled `mods/harness-board/model-{deepseek,glm,minimax}.svg`; `gemini` entries backed by Antigravity display an **`agy`** (`icons/antigravity.svg`) micro-badge alongside `gemini`.
   - **By worker** — When `usage.by_worker` is non-empty, a compact card lists up to 12 tracked workers (expandable past 6) with `rec` (recorded session/manual) vs `proj` (project rollup) attribution pills.
   - **Daily budget & exports** — Set or clear a daily USD cap with **Set budget** (or `harnessctl set-budget <usd>`, `0` removes it), edit rates in **Pricing**, or export **MD / CSV / JSON**.

### Pricing Model & Sources

`config.example.json` ships editable API-equivalent USD per 1M token rates along with `pricing_meta` (`updated_at: "2027-01-02"`, domain notes for Anthropic, Google AI, DeepSeek, Z.ai / LiteLLM, and OpenRouter, plus caveats):

- **Tiered context pricing (`claude-haiku-5-5`)**: prompt context (`input + cache_read + cache_write_5m + cache_write_1h`) `<= 100,000` tokens uses `$0.10 / $0.50 / $0.01` (`$0.125` 5m / `$0.20` 1h cache write); `> 100,000` tokens uses `$0.50 / $2.50 / $0.05` (`$0.625` 5m / `$1.00` 1h).
- **Peak vs off-peak UTC windows (`deepseek-v4.1-flash`, `deepseek-v4-flash`)**: peak (`Mon–Fri 01:00–04:00` and `06:00–10:00 UTC`) uses `$0.30 / $1.20 / $0.006` (`$0.30` cache write); off-peak outside those windows uses `$0.15 / $0.60 / $0.003` (`$0.15` cache write). Records without timestamps fall back to peak/standard rates.
- **Cache savings**: for every priced record, `cache_savings_usd = max(0, cache_read × (effective_input_rate − effective_cache_read_rate)) / 1,000,000`, aggregated across totals, sources, models, projects, chart bars, and Markdown exports.
- **Compatibility**: top-level flat `input`/`output`/`cache_read`/`cache_write_5m`/`cache_write_1h` keys remain intact for **Pricing** editor compatibility. Legacy `config.json` entries matching `DEFAULT_PRICING` base rates are enriched in memory with `tiers`/`peak_windows_utc`/`off_peak` without rewriting your file; running `set-price` replaces an entry with your custom flat rate.
- **Caveats**: `cache_write` falls back conservatively to `cache_write_5m` or the input rate when ephemeral TTL splits are absent. Estimates are API-equivalent USD values; subscriptions and routed provider aliases may differ.

### `harnessctl` CLI Quick Reference

```bash
CTL=~/.local/share/herdr-harness/bin/harnessctl

$CTL state                                # Full JSON state (config, inbox, workers, gh, usage, today, summary)
$CTL gh-sync                              # Refresh PRs & Issues via gh CLI
$CTL usage-scan --range today             # Scan usage logs (today|7d|14d|30d|90d|all or --from/--to/--days)
$CTL usage-live                           # Refresh today-cache.json & active worker session attribution
$CTL usage-export --format md --copy      # Export summary (pbcopy -> wl-copy -> xclip -> xsel)
$CTL set-cli claude                       # Set default CLI for new & roster workers (agy|claude|opencode)
$CTL set-worker-cli claire claude         # Override a single specialist's CLI
$CTL set-budget 15                        # Set daily spend target in USD (0 removes it)
$CTL set-price --model my-model --input 1.0 --output 4.0 --cache-read 0.1
$CTL desktop-notify --title "Ready" --body "Review needed" --steps-json '[]'
```

All 18 subcommands: `init`, `state`, `gh-sync`, `usage-scan`, `usage-live`, `usage-export`, `set-cli`, `set-worker-cli`, `set-price`, `set-budget`, `desktop-notify`, `event`, `inbox-add`, `inbox-resolve`, `inbox-delete`, `worker-upsert`, `worker-log`, `worker-usage`.

---

## Security & Data Disclosure

Equinox runs locally with **no custom backend or telemetry**. In line with Herdr's mod safety guidelines, here is what the mods and `harnessctl` access:

- **Programs executed**: `~/.local/share/herdr-harness/bin/harnessctl`, `hc`, `gh` (only `search prs` / `search issues`), `setsid` (from `harness-toast` when unfocused), `notify-send` (via `harnessctl desktop-notify`), `hyprctl` (optional Hyprland focus on notification click), `herdr-app do` (replay notification click actions), `xdg-open` with `open` fallback (PR/Issue links), and clipboard helpers (`pbcopy` / `wl-copy` / `xclip` / `xsel`).
- **Files read outside mod folders**: `~/.config/herdr-core/templates/*.md`, `~/.local/share/herdr-harness/*` (including `today-cache.json` and the `workers/.lock` advisory lock file used with `fcntl.flock`), `~/.claude/projects/**/*.jsonl` (token metadata & `cwd` only), `~/.claude/sessions/<pid>.json` + `/proc/<pid>/stat` (live session lookup in `usage-live`), `/proc/<pid>/fd/*` symlink names (Antigravity `presence/<conversation>.lock` lookup), `~/.local/share/opencode/opencode.db` (strictly read-only `?mode=ro`), and `~/.gemini/*/brain/*/.system_generated/logs/transcript.jsonl` + `~/.gemini/antigravity-cli/history.jsonl` (token metadata & workspace mapping only).
- **Network**: Only via your existing authenticated `gh` CLI during sync.

See [SECURITY.md](SECURITY.md) for the full trust model and vulnerability reporting instructions.

---

## Repository Structure

```text
herdr-equinox/
├── RECIPE.md                 # Herdr Gallery agent-readable build brief
├── preview.png               # Sanitized layout preview for herdr.dev/layouts
├── README.md                 # English documentation (this file)
├── README.id.md              # Indonesian documentation
├── keys.json                 # layout:harness keybinding snippet to merge
├── install.sh                # Safe installer (--dry-run / --uninstall / --skip-check)
├── config.example.json       # Default roster, recipes, pricing_meta & tiered model pricing
├── bin/
│   └── harnessctl            # Python 3 stdlib state, GitHub, notifications & usage CLI
├── layouts/
│   ├── harness.json          # Equinox 3-column window layout (with toast & Changes stack)
│   └── harness.svg           # Compact layout icon for Herdr Settings
├── themes/
│   └── harness.json          # Dark graphite + amber (#d99b38) palette
├── mods/
│   ├── harness-workers/      # Dispatch rail & center header bar
│   ├── harness-board/        # Inbox, Kanban, PR, Issues & Stats (+ model-*.svg icons)
│   ├── harness-detail/       # Worker detail, launch, recipes, CLI, pricing & menus
│   └── harness-toast/        # Active in-app toast & unfocused desktop-notify handoff
├── templates/                # 15 herdr-core templates (Stella, worker, coordinator, 12 specialists)
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE                   # Apache License 2.0
```

---

## Troubleshooting & Notes

- **Cross-platform URL opening & clipboard**: `harness-board` tries `xdg-open` and falls back to `open`; `harnessctl usage-export --copy` tries `pbcopy`, `wl-copy`, `xclip -selection clipboard`, and `xsel --clipboard --input` in order.
- **Desktop notifications**: `harnessctl desktop-notify` requires `notify-send` (and `setsid` for detached waiting from `harness-toast`). If unavailable, it fails gracefully and `harness-toast` falls back to the in-app toast. Clicking a notification raises the Herdr window on Hyprland via `hyprctl` and runs the target action via `herdr-app do`.
- **Unpriced models in Stats**: Custom/newer model IDs not listed in `~/.local/share/herdr-harness/config.json` are excluded from cost totals and flagged in **Stats → Pricing**.
- **Connectors on hold**: `held_connectors` (`slack`, `teams`, `jira`) in `config.example.json` are placeholders for future integrations and are not active.
- **Escape hatch**: `Ctrl+Alt+Shift+Escape` always resets Herdr back to its built-in `main` layout.

## Uninstall

```bash
./install.sh --uninstall
```

This removes Equinox's layout, theme, mods (including `harness-toast` and `model-*.svg`), templates, and `bin/harnessctl` while preserving your local `~/.local/share/herdr-harness/` history and `config.json` unless you delete them manually.

---

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks and guidelines.

## License

Licensed under the [Apache License 2.0](LICENSE). Note that Equinox reuses Herdr's shipped UI icons and follows Herdr's Apache-2.0 license.
