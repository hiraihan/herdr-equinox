# Contributing to Equinox

Thanks for helping improve Equinox! Contributions to the layout, mods, agent templates, `harnessctl` CLI, and documentation are welcome.

## Development Workflow

1. Clone this repository and install locally:
   ```bash
   ./install.sh
   ```
   (Use `./install.sh --dry-run` first to preview every file operation.)
2. Test your changes inside Herdr:
   ```bash
   herdr-app check ~/.config/herdr-app/mods/harness-workers
   herdr-app check ~/.config/herdr-app/mods/harness-board
   herdr-app check ~/.config/herdr-app/mods/harness-detail
   ```
3. Run the local validation checks before opening a pull request:
   ```bash
   python3 -m py_compile bin/harnessctl
   bash -n install.sh
   python3 -c 'import glob, json; [json.load(open(p)) for p in glob.glob("**/*.json", recursive=True)]'
   node --check mods/harness-workers/main.js
   node --check mods/harness-board/main.js
   node --check mods/harness-detail/main.js
   ```

## Guidelines

- **Never commit personal state or secrets**: Keep `config.json`, `state.jsonl`, `gh-cache.json`, `usage-cache.json`, `workers/`, `exports/`, and screenshots containing emails, IPs, or private repository names out of git.
- **Keep `RECIPE.md` in sync**: If you change layout geometry, theme tokens, status rules, commands, or external dependencies, update `RECIPE.md` so other agents can still rebuild Equinox accurately.
- **Match both READMEs when updating user-facing behavior**: Keep `README.md` (English) and `README.id.md` (Indonesian) aligned.
- **Respect Herdr conventions**: Do not modify shipped Herdr files or include auto-generated `gpui-kit.d.ts` files in pull requests.
- **Disclose external access**: Any new `exec`, `hc`, filesystem read outside a mod folder, or network call must be documented in `README.md`, `RECIPE.md`, and `SECURITY.md`.

## Pull Requests

- Use clear, scoped commits and describe what changed and how you verified it.
- Include a sanitized screenshot (`preview.png` or PR attachment) when changing visual UI.
- If a change affects `keys.json` or `config.example.json`, call it out explicitly as a migration note.

## License

By contributing, you agree that your contributions will be licensed under the [Apache License 2.0](LICENSE).
