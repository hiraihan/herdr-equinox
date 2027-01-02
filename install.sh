#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HERDR_APP_HOME="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
HERDR_CORE_HOME="${HERDR_CORE_HOME:-$HOME/.config/herdr-core}"
HARNESS_HOME="${HARNESS_HOME:-$HOME/.local/share/herdr-harness}"

DRY_RUN=0
UNINSTALL=0
SKIP_CHECK=0

usage() {
    cat <<'EOF'
Usage: ./install.sh [options]

Install or uninstall the Equinox (harness) layout for Herdr.

Options:
  --dry-run     Print actions without writing or deleting any files
  --uninstall   Remove Equinox layout, theme, mods, templates, and harnessctl
                (preserves ~/.local/share/herdr-harness/ data and config.json)
  --skip-check  Skip running `herdr-app check` after installation
  -h, --help    Show this help message
EOF
}

for arg in "$@"; do
    case "$arg" in
        --dry-run) DRY_RUN=1 ;;
        --uninstall) UNINSTALL=1 ;;
        --skip-check) SKIP_CHECK=1 ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "error: unknown option: $arg" >&2
            usage >&2
            exit 1
            ;;
    esac
done

run_cmd() {
    if [[ "$DRY_RUN" -eq 1 ]]; then
        printf '[dry-run] %s\n' "$*"
    else
        "$@"
    fi
}

MODS=(harness-workers harness-board harness-detail harness-toast)
TEMPLATES=(
    alice.md axie.md ayla.md claire.md clara.md cleo.md coordinator.md
    eve.md luna.md may.md stella.md vallen.md veronica.md watson.md worker.md
)

if [[ "$UNINSTALL" -eq 1 ]]; then
    echo "Uninstalling Equinox..."
    run_cmd rm -f \
        "$HERDR_APP_HOME/layouts/harness.json" \
        "$HERDR_APP_HOME/layouts/harness.svg" \
        "$HERDR_APP_HOME/themes/harness.json" \
        "$HARNESS_HOME/bin/harnessctl"
    for m in "${MODS[@]}"; do
        run_cmd rm -rf "$HERDR_APP_HOME/mods/$m"
    done
    for tpl in "${TEMPLATES[@]}"; do
        run_cmd rm -f "$HERDR_CORE_HOME/templates/$tpl"
    done
    echo "Done. Local state and config in $HARNESS_HOME were preserved."
    echo "If you merged layout:harness into $HERDR_APP_HOME/keys.json, remove that section manually."
    exit 0
fi

echo "Installing Equinox into:"
echo "  herdr-app   : $HERDR_APP_HOME"
echo "  herdr-core  : $HERDR_CORE_HOME"
echo "  harnessctl  : $HARNESS_HOME"

if ! command -v python3 >/dev/null 2>&1; then
    echo "error: python3 is required for harnessctl" >&2
    exit 1
fi

run_cmd mkdir -p \
    "$HERDR_APP_HOME/layouts" \
    "$HERDR_APP_HOME/themes" \
    "$HERDR_APP_HOME/mods" \
    "$HERDR_CORE_HOME/templates" \
    "$HARNESS_HOME/bin"

run_cmd cp "$REPO_DIR/layouts/harness.json" "$HERDR_APP_HOME/layouts/harness.json"
run_cmd cp "$REPO_DIR/layouts/harness.svg" "$HERDR_APP_HOME/layouts/harness.svg"
run_cmd cp "$REPO_DIR/themes/harness.json" "$HERDR_APP_HOME/themes/harness.json"

for m in "${MODS[@]}"; do
    run_cmd mkdir -p "$HERDR_APP_HOME/mods/$m"
    for f in "$REPO_DIR/mods/$m/"*; do
        [[ -f "$f" ]] || continue
        run_cmd cp "$f" "$HERDR_APP_HOME/mods/$m/$(basename "$f")"
    done
done

for tpl in "${TEMPLATES[@]}"; do
    run_cmd cp "$REPO_DIR/templates/$tpl" "$HERDR_CORE_HOME/templates/$tpl"
done

run_cmd cp "$REPO_DIR/bin/harnessctl" "$HARNESS_HOME/bin/harnessctl"
run_cmd chmod +x "$HARNESS_HOME/bin/harnessctl"

if [[ ! -f "$HARNESS_HOME/config.json" ]]; then
    run_cmd cp "$REPO_DIR/config.example.json" "$HARNESS_HOME/config.json"
else
    echo "Keeping existing $HARNESS_HOME/config.json"
fi

if [[ "$DRY_RUN" -eq 0 ]]; then
    python3 "$HARNESS_HOME/bin/harnessctl" init >/dev/null
    echo "Initialized state store via harnessctl init."
fi

if [[ "$SKIP_CHECK" -eq 0 && "$DRY_RUN" -eq 0 ]]; then
    if command -v herdr-app >/dev/null 2>&1; then
        echo "Validating mods with herdr-app check..."
        for m in "${MODS[@]}"; do
            herdr-app check "$HERDR_APP_HOME/mods/$m"
        done
    else
        echo "warning: herdr-app not found in PATH; skipping mod checks."
    fi
fi

echo ""
echo "Optional dependencies:"
for tool in hc gh notify-send setsid; do
    if command -v "$tool" >/dev/null 2>&1; then
        echo "  [ok] $tool"
    else
        echo "  [missing] $tool"
    fi
done
for group in "open:xdg-open open" "clipboard:pbcopy wl-copy xclip xsel"; do
    label="${group%%:*}"
    candidates="${group#*:}"
    found=""
    for tool in $candidates; do
        if command -v "$tool" >/dev/null 2>&1; then
            found="$tool"
            break
        fi
    done
    if [[ -n "$found" ]]; then
        echo "  [ok] $label ($found)"
    else
        echo "  [missing] $label ($candidates)"
    fi
done

cat <<EOF

Next steps:
  1. Switch to Equinox:
       herdr-app do layout.switch '{"name":"harness"}'
  2. (Optional) Merge the "layout:harness" section from:
       $REPO_DIR/keys.json
     into:
       $HERDR_APP_HOME/keys.json
EOF
