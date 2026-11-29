![IWAKURA — WhatsApp Bot • Serial Experiments](assets/brand/banner.jpg)

# IWAKURA v0.0.1

WhatsApp multifunctional bot yang modular. JavaScript (CommonJS), Node.js, Baileys, database JSON. Ditujukan untuk Android + Termux. Gratis, tanpa API key.

> **Status uji:** 163 tes otomatis lolos di Linux. WhatsApp ditiru (mock), yt-dlp ditiru, ffmpeg asli. Versi ini **belum** diuji dengan Baileys asli, akun WhatsApp asli, yt-dlp asli, atau Termux. Lihat [TESTING.md](TESTING.md).

> **Peringatan:** Baileys adalah library tidak resmi dan tidak berafiliasi dengan WhatsApp. Akun bot bisa dibatasi atau diblokir. Jangan dipakai untuk spam atau pesan massal.

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [INSTALLATION.md](INSTALLATION.md) | Termux, `.env`, pairing, menjalankan, quote, koleksi stiker |
| [UPGRADE.md](UPGRADE.md) | Pindah dari versi sebelumnya |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Bot diam, error 401/515, media, downloader |
| [PLUGIN_DEVELOPMENT.md](PLUGIN_DEVELOPMENT.md) | Susunan modul command |
| [TESTING.md](TESTING.md) | Hasil uji dan keterbatasan |
| [CHANGELOG.md](CHANGELOG.md) | Perubahan versi |
| [assets/brand/BRAND.md](assets/brand/BRAND.md) | Identitas visual |

## Mulai cepat

```bash
pkg install nodejs-lts ffmpeg python-yt-dlp unzip nano
npm install
cp .env.example .env     # isi OWNER_NUMBER dan PAIRING_NUMBER
npm run doctor           # periksa kelengkapan
npm start
```

`PAIRING_NUMBER` adalah akun yang **menjadi bot** (WhatsApp Business). `OWNER_NUMBER` adalah nomor **pemilik** (WhatsApp utama).

## Command

Prefix bawaan `.`

### Media & Sticker

| Command | Cara pakai | Fungsi | Butuh |
|---|---|---|---|
| `.s` | caption/balas gambar | Stiker dari gambar | ffmpeg |
| `.vs` | caption/balas video atau GIF | Stiker animasi (6 detik pertama, sumber maks. 60 detik) | ffmpeg |
| `.as` | | **Belum tersedia** (stiker bersuara belum didukung library) | |
| `.sp` | `.sp`, `.sp nama [hal]`, balas stiker `.sp Nama \| Pembuat` | Paket stiker lokal (5 per halaman) dan ganti nama paket | ffmpeg untuk gambar non-WebP |
| `.anime` | `.anime [folder]` | Stiker acak dari koleksi `assets/anime/` (kosong saat dikirim) | ffmpeg untuk gambar non-WebP |
| `.brat` | `.brat teks` atau balas teks | Stiker teks hitam di latar putih, maks. 200 karakter, tanpa emoji | ffmpeg, font |
| `.hd` | caption/balas gambar | Pembesaran dan penajaman **dasar, bukan AI** | ffmpeg |
| `.rbg` | caption/balas gambar | Hapus **latar polos satu warna saja** (bukan AI); hasil PNG dan stiker | ffmpeg |
| `.dl` | `.dl URL` | Video MP4 | ffmpeg, yt-dlp |
| `.mp3` | `.mp3 URL` atau balas video/audio | Audio MP3 | ffmpeg (+ yt-dlp untuk URL) |

### Creativity, Entertainment, System

| Command | Alias | Fungsi |
|---|---|---|
| `.fc Nama \| pesan` | | Gambar percakapan **rekaan**, maks. 6 baris (butuh ffmpeg, font) |
| `.q` | | Quote acak dari `quotes/quote.txt` |
| `.ai` | | **Belum tersedia** |
| `.game` | | `suit batu/gunting/kertas`, `angka`, `hitung`, `stop` |
| `.menu` | | Daftar command; `○` menandai yang belum tersedia |
| `.help [command]` | | Panduan |
| `.ping` | | Waktu kirim balasan |
| `.runtime` | `.uptime` | Uptime dan memori |
| `.status` | | Koneksi, alat media, antrean, statistik |
| `.info` | `.about` | Identitas dan komponen |
| `.owner` | | Operator dan kartu kontak |

`.about` dan `.uptime` adalah alias bawaan versi sebelumnya, dipertahankan.

### Catatan fitur

- **`.fc`** sengaja memakai tampilan terminal IWAKURA, tidak meniru aplikasi chat, dan selalu bertanda FIKSI. Tujuannya agar hasilnya tidak bisa dipakai sebagai bukti palsu. Nama berupa nomor telepon ditolak.
- **Downloader** menerima YouTube, TikTok, Instagram, X/Twitter, Facebook, Vimeo, Dailymotion, SoundCloud, dan Reddit. Daftar ini menyatakan tautan yang *diterima*; keberhasilan bergantung pada yt-dlp dan perubahan di platform, dan **belum diuji ke platform asli**. SoundCloud hanya berisi audio, jadi pakai `.mp3`.
- Bot tidak memakai cookie atau akun, tidak mengunduh konten privat, berbatas usia, DRM, atau siaran langsung. Unduh hanya konten yang Anda berhak simpan; ketentuan layanan platform dan hak cipta tetap berlaku.
- Media "sekali lihat" tidak diproses.

## Quote

```bash
nano quotes/quote.txt
```

```
"Isi quote"
—Nama penulis
```

File dibaca ulang setiap `.q`, jadi tidak perlu restart. Baris kosong diabaikan, quote boleh beberapa baris, dan setiap quote ditutup baris penulis yang diawali `—` (atau `--`). Bot hanya membaca file ini.

## Struktur

```
IWAKURA/
├── commands/                 satu folder per kelompok fitur
│   ├── sticker/              s, vs, as, sp, anime  (+ library, convert)
│   ├── media/                hd, rbg
│   ├── creativity/           brat, fc, ai
│   ├── downloader/           index (.dl), mp3, utils, video,
│   │                         youtube, tiktok, instagram, other
│   ├── quote/                index (.q)
│   ├── games/                index (.game), suit, angka, hitung
│   └── system/               menu, help, ping, runtime, status, info, owner
├── src/
│   ├── core/                 koneksi, handler, serializer, parser, loader
│   ├── config/               settings, env, brand, categories
│   └── lib/                  database, sesi, antrean, proses, media/
├── quotes/quote.txt          koleksi quote (edit bebas)
├── assets/                   brand/, stickers/, anime/, templates/
├── database/                 database.json
├── sessions/                 kredensial WhatsApp (rahasia)
├── scripts/                  session.js, doctor.js
├── tests/
└── index.js, package.json, .env.example, .gitignore, .npmrc
```

`config/` dan `lib/` pada rancangan awal tetap berada di `src/` agar kode koneksi yang sudah ada tidak dipindahkan.

## Fungsi modul

| Modul | Fungsi |
|---|---|
| `commands/<kelompok>/*.js` | Satu file per command. File bertanda `internal: true` adalah pendukung |
| `core/pluginLoader` | Router: memuat folder `commands/` dan melewati file yang rusak |
| `core/handler` | Alur pesan, cooldown, izin, pemeriksaan alat, isolasi error |
| `core/serializer` | Membaca teks, media, dan pesan yang dibalas |
| `core/connection`, `disconnect`, `shutdown`, `app` | Siklus koneksi dan aplikasi |
| `lib/jobs` | Antrean: satu pekerjaan media sekaligus, folder sementara selalu dihapus, owner didahulukan |
| `lib/proc` | Menjalankan ffmpeg/yt-dlp tanpa shell, dengan batas waktu |
| `lib/tools` | Memeriksa ffmpeg, yt-dlp, font |
| `lib/mediaSource` | Mengunduh media chat dengan batas ukuran |
| `lib/media/` | ffmpeg, pengenal format, metadata stiker, hapus latar, teks |
| `lib/quotes`, `database`, `session*`, `processLock` | Quote, penyimpanan, sesi |
| `lib/logger`, `redact`, `consoleGuard`, `ui` | Log tersamar dan format pesan |

## Dependency

| Komponen | Versi | Cara pasang |
|---|---|---|
| Node.js | >= 20.12 (22+ untuk YouTube) | `pkg install nodejs-lts` |
| @whiskeysockets/baileys | 7.0.0-rc14 | `npm install` |
| qrcode-terminal | 0.12.0 | `npm install` |
| ffmpeg (termasuk ffprobe) | dari Termux | `pkg install ffmpeg` |
| yt-dlp | terbaru | `pkg install python-yt-dlp` |
| Font `.ttf` | bawaan Android | biasanya tidak perlu apa-apa |

Tidak ada paket npm baru dibanding versi sebelumnya. Tanpa ffmpeg atau yt-dlp bot tetap berjalan; command terkait menjawab dengan cara pemasangannya.

Jangan menurunkan Baileys di bawah 7.0.0-rc12: versi lama terdampak [GHSA-qvv5-jq5g-4cgg](https://github.com/WhiskeySockets/Baileys/security/advisories/GHSA-qvv5-jq5g-4cgg). `.npmrc` (`legacy-peer-deps=true`) mencegah `sharp` ikut dipasang; jangan dihapus.

## Keamanan dan privasi

- **Siapa pun** yang mengirim pesan ke bot dapat memakai command, termasuk downloader (memakai kuota dan penyimpanan HP Anda). Belum ada pengaturan daftar pengguna yang diizinkan.
- Batas: media masuk `MAX_MEDIA_MB`, unduhan `MAX_DOWNLOAD_MB` dan `MAX_DURATION_MIN`, resolusi gambar 40 MP dan video 4K, satu pekerjaan per pengguna, antrean 3.
- Downloader hanya memeriksa tautan awal terhadap daftar platform; pengalihan selanjutnya ditangani yt-dlp (ekstraktor generik dimatikan).
- `.env`, `sessions/`, `session-backups/`, database, quote, dan koleksi gambar ada di `.gitignore`.
- Isi `sessions/` setara akses ke akun WhatsApp Anda. Jangan dibagikan.
- Database menyimpan nomor/ID, nama tampilan, waktu, jumlah command, dan hash ID pesan terbaru. Isi pesan tidak disimpan.

## Integrasi AI (nanti)

`.ai` hanya menjawab "belum tersedia". Modul `src/lib/ai.js` tetap nonaktif dan tidak memanggil layanan apa pun.



 ##Platform Support

IWAKURA is designed to run on:

- Android: Termux
- Linux: Ubuntu, Debian, Fedora, Arch Linux, and other compatible distributions.

Linux Requirements

- Node.js and npm
- FFmpeg
- Python 3
- yt-dlp

Installation on Linux

Install the required dependencies first.

Ubuntu / Debian:

sudo apt update
sudo apt install -y curl git ffmpeg python3 python3-pip

Install Node.js LTS using the official installation guidance:
https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/

Install yt-dlp using its official installation guidance:
https://github.com/yt-dlp/yt-dlp#installation

Download IWAKURA:

git clone https://github.com/iwak-droid/Iwakura_BOT.git

cd Iwakura_BOT

Install dependencies:

npm install     

Configure the bot:

cp .env.example .env     
nano .env    

Run checks:

npm test.   
npm run doctor.    

Start IWAKURA:

npm start

Note: Linux compatibility depends on the installed dependencies, system architecture, and WhatsApp connection requirements. Not every distribution or feature has been independently tested.

##Image issue.

For the banner, it's from another anime, Serial Experiments, I edited it myself to make it a bit better. I got the source from the internet and the anime.


##note 
Bisa dipilih pairing atau qrcode 
