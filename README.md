<div align="center">

# Equinox

**A dark, amber-accented multi-agent command center layout for [Herdr](https://herdr.dev).**

Coordinate a pinned orchestrator (**Stella**) and a reusable 12-specialist worker roster alongside an integrated Inbox, Kanban, GitHub PR/Issue queue, and local token usage dashboard.

[English](README.md) · [Bahasa Indonesia](README.id.md) · [Recipe](RECIPE.md)

[![License](https://img.shields.io/badge/license-Apache--2.0-d99b38?style=flat-square)](LICENSE)
[![Herdr Layout](https://img.shields.io/badge/herdr-layout-141414?style=flat-square&logoColor=ededed)](https://herdr.dev/layouts)
[![Tested on Herdr](https://img.shields.io/badge/herdr--app-0.1.21-222222?style=flat-square)](https://herdr.dev)
[![Platform](https://img.shields.io/badge/platform-Linux-222222?style=flat-square)](#requirements)

![Equinox Layout Preview](preview.png)

<sub>Sanitized UI preview illustrating the three-column Equinox layout (no personal data, IPs, or private repositories). Replace <code>preview.png</code> with your own <code>herdr-app shot</code> anytime.</sub>

</div>

---

## Why Equinox?

Running multiple coding agents in parallel quickly turns into terminal soup. Equinox structures Herdr around a single calm, high-contrast workspace (`#090909` canvas, `#111111` chrome, `#d99b38` amber accents):

- **Pinned Coordinator + 12 Reusable Specialists** — Keep **Stella** (orchestrator) pinned at the top and reuse persistent specialist workers (`Luna`, `Veronica`, `Clara`, `May`, `Axie`, `Claire`, `Eve`, `Cleo`, `Watson`, `Ayla`, `Alice`, `Vallen`) across projects before spawning ad-hoc workers (capped at `20` live workers).
- **Focused Center View** — Watch the active agent full-bleed in the center, or switch seamlessly to split tab terminals via `+ New` and `Agent view`.
- **5-Tab Working Board** — Triage decisions in **Inbox**, track worker status in **Kanban**, pull review-requested **PRs** and assigned/created/stale **Issues** via `gh`, and inspect real local token usage and API-equivalent cost estimates in **Stats**.
- **CLI-Agnostic Launch** — Launch Stella or any specialist with `agy` (Antigravity), `claude`, or `opencode` — configurable globally or per worker from the **CLI** dialog.
- **Local-First Backend (`harnessctl`)** — Pure Python 3 standard-library CLI managing JSON/JSONL state, GitHub sync caches, read-only token scanning, and MD/CSV/JSON exports. No custom servers, no telemetry.

---

## Workspace Overview

| Column | Width | Purpose |
| --- | --- | --- |
| **Dispatch Rail** (`workers-sidebar`) | `272px` (`216–420px`) | Equinox header + live worker cap (`N/20`), pinned Stella card, 12-specialist tree with `Start` / `Start all`, extra workers, other live agents, and `Layout` / `CLI` / `Settings` footer |
| **Center Stage** (`center`) | Flexible (`min 420px`) | `42px` draggable header (status, address, folder, `Detail`, `+ New`, `Agent view`, `Board`, window controls) over a stack of `agent: focused` and `tab: active` |
| **Working Board** (`board-panel`) | `468px` (`360–880px`) | Underline tabs for **Inbox**, **Kanban**, **PR**, **Issues**, and **Stats**, plus GitHub sync timestamp and `Refresh` |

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
  - `xdg-open` (Linux) for clicking **Open** on PR/Issue cards
  - `wl-copy` (Wayland) for **Copy MD** clipboard export in **Stats**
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
- `mods/harness-{workers,board,detail}/` → `~/.config/herdr-app/mods/`
- `templates/*.md` → `~/.config/herdr-core/templates/`
- `bin/harnessctl` → `~/.local/share/herdr-harness/bin/harnessctl`
- `config.example.json` → `~/.local/share/herdr-harness/config.json` (only if missing)

It then validates every mod with `herdr-app check` and initializes the local state store via `harnessctl init`.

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
| `Ctrl+Shift+I` | `harness-board.tab:inbox` | Jump to **Inbox** |
| `Ctrl+Shift+G` | `harness-board.tab:kanban` | Jump to **Kanban** |
| `Ctrl+Shift+R` | `layout.toggle:board-panel` | Show or hide the right working board |

---

## Using Equinox

1. **Start Stella (Coordinator)** — Click **Start Stella** in the left rail, pick `agy`, `claude`, or `opencode`, and choose a starting directory.
2. **Spin up specialists** — Click **Start** next to any worker (or **Start all**) to launch reusable `--bg --keep` sessions with role templates injected.
3. **Switch CLI backend anytime** — Click **CLI** at the bottom of the left rail to set the global default or override individual workers (e.g., `Claire` on `claude`, `Luna` on `agy`).
4. **Capture ideas & triage** — Add tasks in **Inbox** to queue and dispatch them to Stella. Review **PR** and **Issues** cards and send them straight to **Claire** (PR review), **Stella**, or any specialist via **Assign…**.
5. **Inspect token usage** — Open **Stats** to slice local usage by `7d`, `14d`, `30d`, `90d`, `All`, or a `Custom` date range across **Claude Code**, **OpenCode**, and **Gemini / Antigravity**. Click any amber bar for exact turn/token/cost splits, edit USD/1M rates in **Pricing**, or export **MD / CSV / JSON**.

### `harnessctl` CLI Quick Reference

```bash
CTL=~/.local/share/herdr-harness/bin/harnessctl

$CTL state                                # Full JSON state (config, inbox, workers, gh, usage)
$CTL gh-sync                              # Refresh PRs & Issues via gh CLI
$CTL usage-scan --range 30d               # Scan local token usage logs
$CTL usage-export --format md --copy      # Export summary (and copy via wl-copy on Wayland)
$CTL set-cli claude                       # Set default CLI for new & roster workers
$CTL set-worker-cli claire claude         # Override a single specialist's CLI
$CTL set-price --model my-model --input 1.0 --output 4.0 --cache-read 0.1
```

---

## Security & Data Disclosure

Equinox runs locally with **no custom backend or telemetry**. In line with Herdr's mod safety guidelines, here is what the mods and `harnessctl` access:

- **Programs executed**: `~/.local/share/herdr-harness/bin/harnessctl`, `hc`, `gh` (only `search prs` / `search issues`), `xdg-open` (Linux link opener), and `wl-copy` (optional Wayland clipboard copy).
- **Files read outside mod folders**: `~/.config/herdr-core/templates/*.md`, `~/.local/share/herdr-harness/*`, `~/.claude/projects/**/*.jsonl` (token metadata & `cwd` only), `~/.local/share/opencode/opencode.db` (strictly read-only `?mode=ro`), and `~/.gemini/*/brain/*/.system_generated/logs/transcript.jsonl` + `~/.gemini/antigravity-cli/history.jsonl` (token metadata & workspace mapping only).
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
├── install.sh                # Safe installer (--dry-run / --uninstall)
├── config.example.json       # Default roster & editable model pricing table
├── bin/
│   └── harnessctl            # Python 3 stdlib state, GitHub & usage CLI
├── layouts/
│   ├── harness.json          # Equinox 3-column window layout
│   └── harness.svg           # Compact layout icon for Herdr Settings
├── themes/
│   └── harness.json          # Dark graphite + amber (#d99b38) palette
├── mods/
│   ├── harness-workers/      # Dispatch rail & center header bar
│   ├── harness-board/        # Inbox, Kanban, PR, Issues & Stats panel
│   └── harness-detail/       # Worker detail, launch, CLI, pricing & menus
├── templates/                # 15 herdr-core templates (Stella, worker, 12 specialists)
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE                   # Apache License 2.0
```

---

## Troubleshooting & Notes

- **macOS / X11 link opening & clipboard**: `harness-board` invokes `xdg-open` and `harnessctl` invokes `wl-copy`. Adjust those commands if you are not on Linux/Wayland.
- **Unpriced models in Stats**: Custom/newer model IDs not listed in `~/.local/share/herdr-harness/config.json` are excluded from cost totals and flagged in **Stats → Pricing**.
- **Connectors on hold**: `held_connectors` (`slack`, `teams`, `jira`) in `config.example.json` are placeholders for future integrations and are not active.
- **Escape hatch**: `Ctrl+Alt+Shift+Escape` always resets Herdr back to its built-in `main` layout.

## Uninstall

```bash
./install.sh --uninstall
```

This removes Equinox's layout, theme, mods, templates, and `bin/harnessctl` while preserving your local `~/.local/share/herdr-harness/` history unless you delete it manually.

---

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks and guidelines.

## License

Licensed under the [Apache License 2.0](LICENSE). Note that Equinox reuses Herdr's shipped UI icons and follows Herdr's Apache-2.0 license.
