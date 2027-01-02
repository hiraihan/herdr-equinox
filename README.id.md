<div align="center">

# Equinox

**Layout command center multi-agent bernuansa gelap dengan aksen amber untuk [Herdr](https://herdr.dev).**

Koordinasikan orkestrator tersemat (**Stella**) dan 12 pekerja spesialis yang reusable bersama board kerja terintegrasi: Inbox, Kanban, tampilan diff Changes, antrean PR/Issue GitHub, notifikasi toast in-app/desktop, dan analitik pemakaian token lokal.

[English](README.md) · [Bahasa Indonesia](README.id.md) · [Recipe](RECIPE.md)

[![License](https://img.shields.io/badge/license-Apache--2.0-d99b38?style=flat-square)](LICENSE)
[![Herdr Layout](https://img.shields.io/badge/herdr-layout-141414?style=flat-square&logoColor=ededed)](https://herdr.dev/layouts)
[![Tested on Herdr](https://img.shields.io/badge/herdr--app-0.1.21-222222?style=flat-square)](https://herdr.dev)
[![Platform](https://img.shields.io/badge/platform-Linux%20%7C%20macOS-222222?style=flat-square)](#kebutuhan)

![Preview Layout Equinox](preview.png)

<sub>Preview UI yang telah disanitasi untuk menggambarkan layout tiga kolom Equinox (tanpa data pribadi, IP lokal, atau nama repo privat). Anda dapat mengganti <code>preview.png</code> kapan saja dengan hasil <code>herdr-app shot</code> bersih milik Anda.</sub>

</div>

---

## Mengapa Equinox?

Menjalankan banyak coding agent secara paralel sering berakhir menjadi tumpukan terminal yang sulit dipantau. Equinox menyusun Herdr ke dalam satu ruang kerja kontras tinggi yang tenang (`#090909` canvas, `#111111` chrome, aksen amber `#d99b38`):

- **Koordinator Tersemat + 12 Spesialis Reusable** — **Stella** (orkestrator) selalu tersemat di atas, didukung 12 pekerja spesialis persisten (`Luna`, `Veronica`, `Clara`, `May`, `Axie`, `Claire`, `Eve`, `Cleo`, `Watson`, `Ayla`, `Alice`, `Vallen`) yang dipakai ulang lintas proyek sebelum spawn pekerja tambahan (batas `20` pekerja aktif).
- **Team Recipes** — Jalankan alur kerja multi-spesialis yang berulang (`Redesign`, `New feature`, `Fix bug`, `Pre-release check`) langsung dari tombol **Recipes** di panel kiri (dapat dikustomisasi lewat `recipes` di `config.json`).
- **Area Tengah Fokus & Notifikasi Pintar** — Pantau agent aktif secara penuh di tengah, berpindah mulus ke terminal split lewat `+ New` dan `Agent view`, lompat ke agent yang menunggu dengan `Alt+N`, serta terima notifikasi in-app atau desktop melalui **`harness-toast`**.
- **Board Kerja 6 Tab** — Kelola keputusan di **Inbox**, pantau status pekerja di **Kanban**, tinjau diff di **Changes**, sinkronkan **PR** (menunggu review) dan **Issues** berlabel lewat `gh`, serta analisis penggunaan token lokal & estimasi biaya API di **Stats**.
- **Fleksibel Lintas CLI** — Jalankan Stella maupun setiap spesialis memakai `agy` (Antigravity), `claude`, atau `opencode` — diatur secara global atau per pekerja dari dialog **CLI**.
- **Lokal-First (`harnessctl`)** — Backend CLI murni Python 3 stdlib untuk state JSON/JSONL (diamankan dengan `fcntl.flock`), cache GitHub, pemindaian log token secara read-only, harga berjenjang/peak-window, anggaran harian, dan ekspor MD/CSV/JSON. Tanpa server tambahan dan tanpa telemetri.

---

## Gambaran Ruang Kerja

| Kolom | Lebar | Fungsi |
| --- | --- | --- |
| **Dispatch Rail** (`workers-sidebar`) | `272px` (`216–420px`) | Header Equinox + rasio pekerja aktif (`N/20`) dan ringkasan biaya/anggaran harian, kartu Stella, tombol **Recipes**, tree 12 spesialis dengan `Start` / `Start all`, extra workers, agent aktif lain, serta footer `Layout` / `CLI` / `Settings` |
| **Area Tengah** (`center`) | Fleksibel (`min 420px`) | Header draggable `42px` (status, alamat, folder, `Detail`, `+ New`, `Agent view`, `Board`, kontrol jendela) di atas stack `agent: focused` dan `tab: active` |
| **Board Kerja** (`board-panel`) | `468px` (`360–880px`) | Terbagi atas `board-tabs` (`42px`) dan `board-stack` untuk **Inbox**, **Kanban**, **Changes** (mod bawaan Herdr `changes`, `bare: true`), **PR**, **Issues**, dan **Stats**, lengkap dengan waktu sinkronisasi GitHub dan tombol `Refresh` |

### Daftar 12 Spesialis Global

| Pekerja | Template / ID | Spesialisasi | Fokus |
| --- | --- | --- | --- |
| **Luna** | `luna` | `documents` | PRD, spesifikasi, ADR, README, dokumentasi API, changelog |
| **Veronica** | `veronica` | `frontend` | Komponen UI, layout responsif, aksesibilitas, styling |
| **Clara** | `clara` | `backend` | API, service, logika bisnis, autentikasi, integrasi |
| **May** | `may` | `qa` | Strategi tes, unit/integration/e2e test, verifikasi |
| **Axie** | `axie` | `database` | Skema, migrasi, indeks, tuning SQL/EXPLAIN, RLS |
| **Claire** | `claire` | `reviewer` | Review PR & kode (read-only) terhadap spek dan standar repo |
| **Eve** | `eve` | `security` | OWASP, auth/RBAC, threat modeling, audit dep & secret |
| **Cleo** | `cleo` | `devops` | Docker, CI/CD, GitHub Actions, deploy, monitoring |
| **Watson** | `watson` | `debugger` | Root-cause analysis, profiling, performa/CWV |
| **Ayla** | `ayla` | `research` | Riset docs/API, perbandingan library, spike/POC |
| **Alice** | `alice` | `architect` | Pemecahan kebutuhan, kontrak API, rencana tugas |
| **Vallen** | `vallen` | `release` | Kerapian commit, rebase, tag semver, release notes |

---

## Kebutuhan

- **Aplikasi desktop Herdr** (`herdr-app` — diuji pada `0.1.21`) dan **herdr-core** (`hc` — diuji pada `0.1.23`)
- **Python 3** (hanya standard library — digunakan oleh `bin/harnessctl`)
- **Minimal satu agent CLI**: `agy`, `claude`, atau `opencode`
- **Opsional**:
  - [`gh` CLI](https://cli.github.com/) (sudah login) untuk tab **PR** dan **Issues**
  - `notify-send` dan `setsid` (Linux) untuk notifikasi desktop interaktif saat Herdr tidak fokus (`harness-toast` otomatis fallback ke toast in-app bila tidak tersedia)
  - `xdg-open` (Linux) atau fallback `open` (macOS) untuk membuka tautan PR/Issue lewat tombol **Open**
  - Utilitas clipboard untuk **Copy MD** di **Stats**: `pbcopy` (macOS), `wl-copy` (Wayland), `xclip` (X11), atau `xsel` (X11), dicoba berurutan
  - `hyprctl` (opsional, Hyprland) untuk memfokuskan jendela Herdr saat notifikasi desktop diklik
  - Font **Space Grotesk** untuk teks UI (otomatis fallback ke `Geist` bawaan Herdr jika tidak terpasang) dan **JetBrains Mono** untuk terminal (sudah bundled di Herdr)

---

## Instalasi

### Opsi 1: Script installer (disarankan)

```bash
git clone https://github.com/hiraihan/herdr-equinox.git
cd herdr-equinox

# Pratinjau seluruh operasi tanpa mengubah sistem
./install.sh --dry-run

# Pasang layout, tema, mods, template, harnessctl, dan config default
./install.sh
```

File yang dipasang oleh `./install.sh` (tanpa menimpa `keys.json` maupun `config.json` yang sudah ada):

- `layouts/harness.json` & `layouts/harness.svg` → `~/.config/herdr-app/layouts/`
- `themes/harness.json` → `~/.config/herdr-app/themes/`
- `mods/harness-{workers,board,detail,toast}/` (termasuk ikon bundled `model-{deepseek,glm,minimax}.svg` di `harness-board`) → `~/.config/herdr-app/mods/`
- `templates/*.md` → `~/.config/herdr-core/templates/`
- `bin/harnessctl` → `~/.local/share/herdr-harness/bin/harnessctl`
- `config.example.json` → `~/.local/share/herdr-harness/config.json` (hanya jika belum ada)

Installer otomatis menginisialisasi state lewat `harnessctl init`, memvalidasi keempat mod memakai `herdr-app check`, dan memeriksa dependensi opsional (`hc`, `gh`, `notify-send`, `setsid`, grup `open`, grup `clipboard`).

### Opsi 2: Melalui agent Herdr (Galeri)

```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: herdr.dev/layouts/hiraihan/herdr-equinox
```

> **Catatan:** Selain `layouts/`, `themes/`, dan `mods/`, Equinox membutuhkan `bin/harnessctl` dan `templates/*.md`. Jika memasang manual, pastikan kedua folder tersebut ikut disalin atau jalankan `./install.sh`.

### Aktifkan Layout Equinox

```bash
herdr-app do layout.switch '{"name":"harness"}'
```

Atau tekan `Ctrl+Shift+L` untuk berpindah antar layout.

### Opsional: Gabungkan Keybindings

Tambahkan blok `layout:harness` dari [`keys.json`](keys.json) ke dalam `~/.config/herdr-app/keys.json` (jangan menimpa seluruh file Anda):

| Pintasan | Aksi | Keterangan |
| --- | --- | --- |
| `Alt+C` | `agent.select:1` | Fokus ke koordinator (urutan agent pertama) |
| `Alt+N` | `harness-workers.next-waiting` | Lompat ke agent `blocked`/`error` berikutnya (atau `done` bila tidak ada yang terblokir) |
| `Ctrl+Shift+I` | `harness-board.tab:inbox` | Buka tab **Inbox** |
| `Ctrl+Shift+G` | `harness-board.tab:kanban` | Buka tab **Kanban** |
| `Ctrl+Shift+1` | `harness-board.tab:inbox` | Buka tab **Inbox** |
| `Ctrl+Shift+2` | `harness-board.tab:kanban` | Buka tab **Kanban** |
| `Ctrl+Shift+3` | `harness-board.tab:changes` | Buka tab **Changes** |
| `Ctrl+Shift+4` | `harness-board.tab:pr` | Buka tab **PR** |
| `Ctrl+Shift+5` | `harness-board.tab:issues` | Buka tab **Issues** |
| `Ctrl+Shift+6` | `harness-board.tab:stats` | Buka tab **Stats** |
| `Ctrl+Shift+R` | `layout.toggle:board-panel` | Tampilkan / sembunyikan board kerja kanan |

---

## Cara Pakai

1. **Jalankan Stella (Koordinator)** — Klik **Start Stella** di panel kiri, pilih `agy`, `claude`, atau `opencode`, lalu tentukan direktori kerja.
2. **Aktifkan spesialis atau jalankan recipe** — Klik **Start** di baris spesialis mana pun (atau **Start all**) untuk membuka sesi persisten `--bg --keep` dengan instruksi template terinjeksi. Gunakan **Recipes** untuk mengirim alur kerja multi-spesialis (`Redesign`, `New feature`, `Fix bug`, `Pre-release check`) melalui Stella.
3. **Ganti CLI kapan saja** — Klik **CLI** di footer kiri untuk mengganti CLI default global atau melakukan override per pekerja (misalnya `Claire` di `claude`, `Luna` di `agy`).
4. **Pantau agent yang menunggu** — Tekan `Alt+N` untuk langsung beralih ke agent berikutnya yang butuh balasan. Saat Herdr aktif, **`harness-toast`** menampilkan toast di dalam aplikasi; saat tidak fokus, ia menyerahkan ke `harnessctl desktop-notify` (`notify-send`) agar klik notifikasi mengangkat Herdr dan memfokuskan agent terkait.
5. **Triage, cari cepat, dan tinjau diff** — Gunakan kolom pencarian cepat di **Inbox**, **Kanban**, dan **Issues** untuk filter instan di sisi klien. **Kanban** menampilkan ringkasan jumlah `live`/`done` di header, **Changes** menampilkan panel diff bawaan Herdr, **PR** menugaskan review ke **Claire** atau spesialis lain, dan **Issues** menampilkan pill label berwarna (`bug` coral, `security` rose, `enhancement`/`feat` sky, `docs` teal, `perf` amber, default muted).
6. **Analisis token, penghematan cache, dan anggaran harian** — Buka **Stats** untuk melihat statistik lokal pada rentang **`Today`**, `7d`, `14d`, `30d`, `90d`, `All`, atau `Custom` dari **Claude Code**, **OpenCode**, dan **Gemini / Antigravity**:
   - **Strip KPI** — Garis atas berwarna sejajar untuk `in+out`, `Cached` (persentase hit + sub-label hijau `saved ~$X.XX` saat `cache_savings_usd > 0`), dan `Est. cost` (disinkronkan dengan `today-cache.json` agar sidebar dan Stats selalu konsisten).
   - **Grafik tumpuk multi-harness** — Batang bertumpuk per harness dengan toggle segmen **`Tokens` / `Cost $`** (`harness.ui.chartMode.v1`), rincian per batang yang bisa diklik (termasuk penghematan cache), serta label tanggal rapi untuk rentang `Today`/2 hari.
   - **Cross-filter** — Klik baris di **By agent**, **By project**, atau **By model** untuk menampilkan banner `Filtered: <nama> · <turns> turns · <biaya>` (`×` untuk reset). Filter agent memotong batang grafik dan daftar **By model** serta meredupkan proyek lain.
   - **Ikon & badge** — Baris model memakai ikon Herdr plus file bundled `mods/harness-board/model-{deepseek,glm,minimax}.svg`; entri `gemini` dari Antigravity menampilkan micro-badge **`agy`** (`icons/antigravity.svg`) di samping `gemini`.
   - **By worker** — Saat `usage.by_worker` tersedia, kartu ringkas menampilkan hingga 12 pekerja terlacak (dapat diperluas di atas 6 baris) dengan pill atribusi `rec` (sesi/manual tercatat) vs `proj` (rollup proyek).
   - **Anggaran harian & ekspor** — Atur atau hapus batas harian USD lewat **Set budget** (atau `harnessctl set-budget <usd>`, `0` menghapusnya), ubah tarif di **Pricing**, atau ekspor **MD / CSV / JSON**.

### Model Harga & Sumber

`config.example.json` menyertakan tarif estimasi USD per 1M token yang dapat diedit beserta `pricing_meta` (`updated_at: "2027-01-02"`, catatan sumber domain untuk Anthropic, Google AI, DeepSeek, Z.ai / LiteLLM, dan OpenRouter, serta batasan/caveats):

- **Harga konteks berjenjang (`claude-haiku-5-5`)**: konteks prompt (`input + cache_read + cache_write_5m + cache_write_1h`) `<= 100.000` token memakai tarif `$0.10 / $0.50 / $0.01` (`$0.125` 5m / `$0.20` 1h cache write); `> 100.000` token memakai `$0.50 / $2.50 / $0.05` (`$0.625` 5m / `$1.00` 1h).
- **Jendela UTC Peak vs Off-Peak (`deepseek-v4.1-flash`, `deepseek-v4-flash`)**: peak (`Sen–Jum 01:00–04:00` dan `06:00–10:00 UTC`) memakai `$0.30 / $1.20 / $0.006` (`$0.30` cache write); off-peak di luar jam tersebut memakai `$0.15 / $0.60 / $0.003` (`$0.15` cache write). Catatan tanpa timestamp jatuh kembali ke tarif peak/standar.
- **Penghematan cache**: untuk setiap record bertarif, `cache_savings_usd = max(0, cache_read × (tarif_input_efektif − tarif_cache_read_efektif)) / 1.000.000`, diagregasi ke total, per sumber, per model, per proyek, batang grafik, dan ekspor Markdown.
- **Kompatibilitas**: kunci flat tingkat atas `input`/`output`/`cache_read`/`cache_write_5m`/`cache_write_1h` tetap dipertahankan agar editor **Pricing** tetap berjalan mulus. Entri `config.json` lama yang cocok dengan tarif dasar `DEFAULT_PRICING` diperkaya di memori dengan `tiers`/`peak_windows_utc`/`off_peak` tanpa menulis ulang file Anda; `set-price` mengganti entri dengan tarif flat kustom Anda.
- **Catatan/caveats**: `cache_write` jatuh kembali secara konservatif ke `cache_write_5m` atau tarif input saat rincian TTL tidak tersedia. Estimasi bersifat setara API USD; paket langganan dan alias provider kustom bisa berbeda.

### Referensi Cepat `harnessctl`

```bash
CTL=~/.local/share/herdr-harness/bin/harnessctl

$CTL state                                # State JSON lengkap (config, inbox, workers, gh, usage, today, summary)
$CTL gh-sync                              # Sinkronkan PR & Issues lewat gh CLI
$CTL usage-scan --range today             # Pindai log token (today|7d|14d|30d|90d|all atau --from/--to/--days)
$CTL usage-live                           # Segarkan today-cache.json & atribusi sesi pekerja aktif
$CTL usage-export --format md --copy      # Ekspor ringkasan (pbcopy -> wl-copy -> xclip -> xsel)
$CTL set-cli claude                       # Atur CLI default global & roster (agy|claude|opencode)
$CTL set-worker-cli claire claude         # Override CLI satu spesialis saja
$CTL set-budget 15                        # Atur anggaran harian USD (0 untuk menghapus)
$CTL set-price --model my-model --input 1.0 --output 4.0 --cache-read 0.1
$CTL desktop-notify --title "Siap" --body "Perlu review" --steps-json '[]'
```

Ke-18 subcommand: `init`, `state`, `gh-sync`, `usage-scan`, `usage-live`, `usage-export`, `set-cli`, `set-worker-cli`, `set-price`, `set-budget`, `desktop-notify`, `event`, `inbox-add`, `inbox-resolve`, `inbox-delete`, `worker-upsert`, `worker-log`, `worker-usage`.

---

## Keamanan & Keterbukaan Akses Data

Equinox berjalan sepenuhnya lokal **tanpa backend khusus dan tanpa telemetri**. Sesuai pedoman keamanan Herdr, berikut akses eksternal yang dilakukan:

- **Program yang dijalankan**: `~/.local/share/herdr-harness/bin/harnessctl`, `hc`, `gh` (`search prs` / `search issues`), `setsid` (dari `harness-toast` saat tidak fokus), `notify-send` (melalui `harnessctl desktop-notify`), `hyprctl` (opsional, fokus jendela Hyprland saat klik notifikasi), `herdr-app do` (menjalankan aksi klik notifikasi), `xdg-open` dengan fallback `open` (tautan PR/Issue), serta utilitas clipboard (`pbcopy` / `wl-copy` / `xclip` / `xsel`).
- **File di luar folder mod**: `~/.config/herdr-core/templates/*.md`, `~/.local/share/herdr-harness/*` (termasuk `today-cache.json` dan file kunci advisory `workers/.lock` dengan `fcntl.flock`), `~/.claude/projects/**/*.jsonl` (hanya metadata token & `cwd`), `~/.claude/sessions/<pid>.json` + `/proc/<pid>/stat` (lookup sesi aktif pada `usage-live`), nama symlink `/proc/<pid>/fd/*` (lookup `presence/<conversation>.lock` Antigravity), `~/.local/share/opencode/opencode.db` (read-only `?mode=ro`), serta `~/.gemini/*/brain/*/.system_generated/logs/transcript.jsonl` + `~/.gemini/antigravity-cli/history.jsonl` (hanya metadata token & pemetaan workspace).
- **Jaringan**: Hanya melalui autentikasi `gh` CLI milik Anda saat sinkronisasi GitHub.

Detail lengkap dan cara pelaporan kerentanan tersedia di [SECURITY.md](SECURITY.md).

---

## Struktur Repository

```text
herdr-equinox/
├── RECIPE.md                 # Brief build untuk galeri Herdr (Bahasa Inggris)
├── preview.png               # Preview bersih untuk herdr.dev/layouts
├── README.md                 # Dokumentasi Bahasa Inggris
├── README.id.md              # Dokumentasi Bahasa Indonesia (file ini)
├── keys.json                 # Snippet keybinding layout:harness
├── install.sh                # Installer aman (--dry-run / --uninstall / --skip-check)
├── config.example.json       # Roster default, recipes, pricing_meta & harga model berjenjang
├── bin/
│   └── harnessctl            # CLI Python 3 stdlib (state, GitHub, notifikasi & usage)
├── layouts/
│   ├── harness.json          # Konfigurasi layout 3 kolom Equinox (+ toast & stack Changes)
│   └── harness.svg           # Ikon pratinjau layout untuk Settings Herdr
├── themes/
│   └── harness.json          # Tema gelap + aksen amber (#d99b38)
├── mods/
│   ├── harness-workers/      # Rail dispatch kiri & header tengah
│   ├── harness-board/        # Panel Inbox, Kanban, PR, Issues & Stats (+ ikon model-*.svg)
│   ├── harness-detail/       # Dialog detail, launch, recipes, CLI, pricing & menu
│   └── harness-toast/        # Toast in-app aktif & handoff desktop-notify saat tidak fokus
├── templates/                # 15 template herdr-core (Stella, worker, coordinator, 12 spesialis)
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE                   # Apache License 2.0
```

---

## Catatan & Troubleshooting

- **Pembuka tautan & clipboard lintas platform**: `harness-board` mencoba `xdg-open` lalu fallback ke `open`; `harnessctl usage-export --copy` mencoba `pbcopy`, `wl-copy`, `xclip -selection clipboard`, dan `xsel --clipboard --input` berurutan.
- **Notifikasi desktop**: `harnessctl desktop-notify` memerlukan `notify-send` (dan `setsid` untuk dijalankan terpisah dari `harness-toast`). Bila tidak tersedia, ia gagal dengan aman dan `harness-toast` kembali ke toast in-app. Saat diklik, jendela Herdr difokuskan lewat `hyprctl` (di Hyprland) lalu aksi dijalankan via `herdr-app do`.
- **Model belum punya tarif**: Model baru/kustom yang belum tercantum di `~/.local/share/herdr-harness/config.json` tidak dihitung ke total biaya dan ditandai di **Stats → Pricing**.
- **Konektor ditunda**: Entri `held_connectors` (`slack`, `teams`, `jira`) di `config.example.json` sengaja belum diaktifkan.
- **Tombol darurat**: `Ctrl+Alt+Shift+Escape` selalu mengembalikan Herdr ke layout bawaan `main`.

## Uninstall

```bash
./install.sh --uninstall
```

Menghapus layout, tema, mod (termasuk `harness-toast` dan `model-*.svg`), template, dan `bin/harnessctl` tanpa menghapus riwayat lokal maupun `config.json` di `~/.local/share/herdr-harness/` (kecuali Anda hapus manual).

---

## Kontribusi & Lisensi

Kontribusi sangat terbuka — lihat [CONTRIBUTING.md](CONTRIBUTING.md). Dirilis di bawah lisensi [Apache License 2.0](LICENSE) (selaras dengan Herdr).
