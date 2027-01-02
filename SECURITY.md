# Security Policy

## Reporting a Vulnerability

If you discover a security issue in Equinox (such as unsafe command invocation, unintended data exposure, path traversal, or credential leakage), please report it privately rather than opening a public issue:

- Use GitHub **Private Vulnerability Reporting** on this repository (`Security` → `Report a vulnerability`), if enabled.
- Otherwise, open a minimal issue asking the maintainer for a private contact channel **without** posting exploit details or sensitive logs.

## Data Access & Trust Model

Equinox runs entirely locally on your machine with no custom backend or telemetry server. For transparency (and per Herdr's mod review rules), here is everything Equinox touches:

### Commands executed (`exec` / `hc` / `subprocess`)
- `~/.local/share/herdr-harness/bin/harnessctl` — manages local JSON/JSONL state, syncs GitHub search results, sends desktop notifications, and parses local token usage logs.
- `hc` (`herdr-core`) — launches, focuses, sends prompts to, inspects (`hc ls`, `hc get`), stops, and removes terminals/workers.
- `gh` — invoked by `harnessctl gh-sync` (`gh search prs` and `gh search issues`) using your existing GitHub CLI authentication.
- `setsid` — invoked by `harness-toast` (`setsid -f`) when the Herdr window is unfocused to hand off `harnessctl desktop-notify` detached from the overlay lifecycle.
- `notify-send` — invoked by `harnessctl desktop-notify` (`--action=default=Open`) for clickable desktop notifications on Linux; fails gracefully with `{"ok": false, "opened": false, "error": "notify-send unavailable"}` if missing.
- `hyprctl` — invoked optionally by `harnessctl desktop-notify` after a notification click to focus the `herdr-app` window on Hyprland (errors ignored if unavailable).
- `herdr-app do` — invoked by `harnessctl desktop-notify` after a notification click to replay the target command steps (e.g., `layout.select`, `agent.focus`).
- `xdg-open` with `open` fallback — invoked by `harness-board` when you click **Open** on a PR or Issue.
- Clipboard utilities (`pbcopy`, `wl-copy`, `xclip -selection clipboard`, `xsel --clipboard --input`) — tried in order by `harnessctl usage-export --copy` to copy usage summaries to the system clipboard.

### Files read outside mod folders
- `~/.config/herdr-core/templates/*.md` — role instructions injected when launching coordinator/workers.
- `~/.local/share/herdr-harness/` — local config, event log, worker metadata, caches (including `today-cache.json`), exports, and the `workers/.lock` advisory lock file (mode `0o600`, synchronized with `fcntl.flock(..., fcntl.LOCK_EX)` in `edit_worker`).
- `~/.claude/projects/**/*.jsonl` — reads only `cwd`, `timestamp`, `message.id`, `message.model`, and `message.usage` token counts. Message prompts/responses are not copied into the usage cache.
- `~/.claude/sessions/<pid>.json` and `/proc/<pid>/stat` — read by `harnessctl usage-live` to map a live worker's foreground PID to its Claude Code `sessionId` (checking `procStart` to guard against PID reuse).
- `/proc/<pid>/fd/*` symlink targets — inspected by `harnessctl usage-live` solely to match open `presence/<conversation>.lock` filenames for Antigravity live session attribution.
- `~/.local/share/opencode/opencode.db` — opened strictly read-only (`?mode=ro`); reads only `time_created`, `tokens`, `model`, `cost`, and `directory`.
- `~/.gemini/*/brain/*/.system_generated/logs/transcript.jsonl` and `~/.gemini/antigravity-cli/history.jsonl` — reads only token counts, model names, timestamps, and workspace mappings.

### Network access
- Equinox makes **no direct HTTP requests** from its mods or `harnessctl`.
- The only network traffic comes from `gh search prs` and `gh search issues` during `harnessctl gh-sync` (triggered manually via **Refresh** or every 2 minutes while the window is visible).

## Safety Practices

- Equinox never runs `hc send --force` on `blocked` workers (coordinator policy in `templates/stella.md`).
- Worker IDs passed to `harnessctl` are validated against `WORKER_ID_RE`, and concurrent worker metadata updates are serialized via `fcntl.flock` on `~/.local/share/herdr-harness/workers/.lock`.
- Live runtime files (`config.json`, `state.jsonl`, `gh-cache.json`, `usage-cache.json`, `workers/`, `exports/`) are excluded via `.gitignore`, and runtime state lives outside the repository in `~/.local/share/herdr-harness/` (including `today-cache.json` and `workers/.lock`).
- Before sharing screenshots or usage exports, double-check that they do not expose emails, local IPs, private repository names, or confidential prompts.
