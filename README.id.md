<div align="center">

# Equinox

**Layout command center multi-agent bernuansa gelap dengan aksen amber untuk [Herdr](https://herdr.dev).**

Koordinasikan orkestrator tersemat (**Stella**) dan 12 pekerja spesialis yang reusable bersama board kerja terintegrasi: Inbox, Kanban, antrean PR/Issue GitHub, dan analitik pemakaian token lokal.

[English](README.md) · [Bahasa Indonesia](README.id.md) · [Recipe](RECIPE.md)

[![License](https://img.shields.io/badge/license-Apache--2.0-d99b38?style=flat-square)](LICENSE)
[![Herdr Layout](https://img.shields.io/badge/herdr-layout-141414?style=flat-square&logoColor=ededed)](https://herdr.dev/layouts)
[![Tested on Herdr](https://img.shields.io/badge/herdr--app-0.1.21-222222?style=flat-square)](https://herdr.dev)
[![Platform](https://img.shields.io/badge/platform-Linux-222222?style=flat-square)](#kebutuhan)

![Preview Layout Equinox](preview.png)

<sub>Preview UI yang telah disanitasi untuk menggambarkan layout tiga kolom Equinox (tanpa data pribadi, IP lokal, atau nama repo privat). Anda dapat mengganti <code>preview.png</code> kapan saja dengan hasil <code>herdr-app shot</code> bersih milik Anda.</sub>

</div>

---

## Mengapa Equinox?

Menjalankan banyak coding agent secara paralel sering berakhir menjadi tumpukan terminal yang sulit dipantau. Equinox menyusun Herdr ke dalam satu ruang kerja kontras tinggi yang tenang (`#090909` canvas, `#111111` chrome, aksen amber `#d99b38`):

- **Koordinator Tersemat + 12 Spesialis Reusable** — **Stella** (orkestrator) selalu tersemat di atas, didukung 12 pekerja spesialis persisten (`Luna`, `Veronica`, `Clara`, `May`, `Axie`, `Claire`, `Eve`, `Cleo`, `Watson`, `Ayla`, `Alice`, `Vallen`) yang dipakai ulang lintas proyek sebelum spawn pekerja tambahan (batas `20` pekerja aktif).
- **Area Tengah Fokus** — Menampilkan agent aktif secara penuh di tengah, dan bisa berpindah mulus ke terminal tab/split lewat menu `+ New` dan tombol `Agent view`.
- **Board Kerja 5 Tab** — Kelola keputusan di **Inbox**, pantau status pekerja di **Kanban**, sinkronkan **PR** (menunggu review) dan **Issues** (assigned/created/stale `30d+`) lewat `gh`, serta analisis penggunaan token lokal & estimasi biaya API di **Stats**.
- **Fleksibel Lintas CLI** — Jalankan Stella maupun setiap spesialis memakai `agy` (Antigravity), `claude`, atau `opencode` — diatur secara global atau per pekerja dari dialog **CLI**.
- **Lokal-First (`harnessctl`)** — Backend CLI murni Python 3 stdlib untuk state JSON/JSONL, cache GitHub, pemindaian log token secara read-only, dan ekspor MD/CSV/JSON. Tanpa server tambahan dan tanpa telemetri.

---

## Gambaran Ruang Kerja

| Kolom | Lebar | Fungsi |
| --- | --- | --- |
| **Dispatch Rail** (`workers-sidebar`) | `272px` (`216–420px`) | Header Equinox + rasio pekerja aktif (`N/20`), kartu Stella, tree 12 spesialis dengan `Start` / `Start all`, extra workers, agent aktif lain, serta footer `Layout` / `CLI` / `Settings` |
| **Area Tengah** (`center`) | Fleksibel (`min 420px`) | Header draggable `42px` (status, alamat, folder, `Detail`, `+ New`, `Agent view`, `Board`, kontrol jendela) di atas stack `agent: focused` dan `tab: active` |
| **Board Kerja** (`board-panel`) | `468px` (`360–880px`) | Tab underline **Inbox**, **Kanban**, **PR**, **Issues**, dan **Stats**, lengkap dengan waktu sinkronisasi GitHub dan tombol `Refresh` |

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
  - `xdg-open` (Linux) untuk membuka tautan PR/Issue lewat tombol **Open**
  - `wl-copy` (Wayland) untuk menyalin ringkasan **Copy MD** di tab **Stats**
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
- `mods/harness-{workers,board,detail}/` → `~/.config/herdr-app/mods/`
- `templates/*.md` → `~/.config/herdr-core/templates/`
- `bin/harnessctl` → `~/.local/share/herdr-harness/bin/harnessctl`
- `config.example.json` → `~/.local/share/herdr-harness/config.json` (hanya jika belum ada)

Installer otomatis memvalidasi semua mod memakai `herdr-app check` dan menjalankan `harnessctl init`.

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
| `Ctrl+Shift+I` | `harness-board.tab:inbox` | Buka tab **Inbox** |
| `Ctrl+Shift+G` | `harness-board.tab:kanban` | Buka tab **Kanban** |
| `Ctrl+Shift+R` | `layout.toggle:board-panel` | Tampilkan / sembunyikan board kerja kanan |

---

## Cara Pakai

1. **Jalankan Stella (Koordinator)** — Klik **Start Stella** di panel kiri, pilih `agy`, `claude`, atau `opencode`, lalu tentukan direktori kerja.
2. **Aktifkan spesialis** — Klik **Start** di baris spesialis mana pun (atau **Start all**) untuk membuka sesi persisten `--bg --keep` dengan instruksi template yang sudah diinjeksi.
3. **Ganti CLI kapan saja** — Klik **CLI** di footer kiri untuk mengganti CLI default global atau melakukan override per pekerja.
4. **Triage pekerjaan** — Catat ide/tugas di **Inbox** agar langsung tercatat dan diteruskan ke Stella. Di tab **PR** dan **Issues**, kirim tugas langsung ke **Claire** (review PR), **Stella**, atau spesialis lain melalui **Assign…**.
5. **Pantau token & biaya** — Buka **Stats** untuk melihat statistik lokal (`7d`, `14d`, `30d`, `90d`, `All`, atau rentang `Custom`) dari **Claude Code**, **OpenCode**, dan **Gemini / Antigravity**. Klik batang amber untuk rincian per hari/bucket, atur tarif USD/1M di **Pricing**, atau ekspor **MD / CSV / JSON**.

### Referensi Cepat `harnessctl`

```bash
CTL=~/.local/share/herdr-harness/bin/harnessctl

$CTL state                                # State JSON lengkap (config, inbox, workers, gh, usage)
$CTL gh-sync                              # Sinkronkan PR & Issues lewat gh CLI
$CTL usage-scan --range 30d               # Pindai log pemakaian token lokal
$CTL usage-export --format md --copy      # Ekspor ringkasan (+ salin via wl-copy di Wayland)
$CTL set-cli claude                       # Atur CLI default global & seluruh roster
$CTL set-worker-cli claire claude         # Override CLI satu spesialis saja
$CTL set-price --model my-model --input 1.0 --output 4.0 --cache-read 0.1
```

---

## Keamanan & Keterbukaan Akses Data

Equinox berjalan sepenuhnya lokal **tanpa backend khusus dan tanpa telemetri**. Sesuai pedoman keamanan Herdr, berikut akses eksternal yang dilakukan:

- **Program yang dijalankan**: `~/.local/share/herdr-harness/bin/harnessctl`, `hc`, `gh` (`search prs` / `search issues`), `xdg-open` (pembuka tautan Linux), dan `wl-copy` (opsional, clipboard Wayland).
- **File di luar folder mod**: `~/.config/herdr-core/templates/*.md`, `~/.local/share/herdr-harness/*`, `~/.claude/projects/**/*.jsonl` (hanya metadata token & `cwd`), `~/.local/share/opencode/opencode.db` (read-only `?mode=ro`), serta `~/.gemini/*/brain/*/.system_generated/logs/transcript.jsonl` + `~/.gemini/antigravity-cli/history.jsonl` (hanya metadata token & pemetaan workspace).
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
├── install.sh                # Installer aman (--dry-run / --uninstall)
├── config.example.json       # Roster default & tabel harga model editable
├── bin/
│   └── harnessctl            # CLI Python 3 stdlib (state, GitHub & usage)
├── layouts/
│   ├── harness.json          # Konfigurasi layout 3 kolom Equinox
│   └── harness.svg           # Ikon pratinjau layout untuk Settings Herdr
├── themes/
│   └── harness.json          # Tema gelap + aksen amber (#d99b38)
├── mods/
│   ├── harness-workers/      # Rail dispatch kiri & header tengah
│   ├── harness-board/        # Panel Inbox, Kanban, PR, Issues & Stats
│   └── harness-detail/       # Dialog detail, launch, CLI, pricing & menu
├── templates/                # 15 template herdr-core (Stella, worker, 12 spesialis)
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE                   # Apache License 2.0
```

---

## Catatan & Troubleshooting

- **Pengguna macOS / X11**: `harness-board` memakai `xdg-open` dan `harnessctl` memakai `wl-copy`. Sesuaikan perintah tersebut bila tidak menggunakan Linux/Wayland.
- **Model belum punya tarif**: Model baru/kustom yang belum tercantum di `~/.local/share/herdr-harness/config.json` tidak dihitung ke total biaya dan ditandai di **Stats → Pricing**.
- **Konektor ditunda**: Entri `held_connectors` (`slack`, `teams`, `jira`) di `config.example.json` sengaja belum diaktifkan.
- **Tombol darurat**: `Ctrl+Alt+Shift+Escape` selalu mengembalikan Herdr ke layout bawaan `main`.

## Uninstall

```bash
./install.sh --uninstall
```

Menghapus layout, tema, mod, template, dan `bin/harnessctl` tanpa menghapus riwayat lokal di `~/.local/share/herdr-harness/` (kecuali Anda hapus manual).

---

## Kontribusi & Lisensi

Kontribusi sangat terbuka — lihat [CONTRIBUTING.md](CONTRIBUTING.md). Dirilis di bawah lisensi [Apache License 2.0](LICENSE) (selaras dengan Herdr).
