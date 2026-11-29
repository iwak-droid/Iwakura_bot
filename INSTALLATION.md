# Instalasi (Android + Termux)

Tidak membutuhkan root. Jalankan proyek di home Termux (`~`), **bukan** di `/sdcard` atau `~/storage`.

Sudah punya IWAKURA sebelumnya? Baca [UPGRADE.md](UPGRADE.md) **sebelum** mengekstrak ZIP.

## 1. Siapkan Termux

Pasang Termux dari [F-Droid](https://f-droid.org/packages/com.termux/) atau [rilis GitHub resmi](https://github.com/termux/termux-app/releases).

```bash
pkg update && pkg upgrade
pkg install nodejs-lts ffmpeg python-yt-dlp git unzip nano
node -v          # minimal v20.12.0; YouTube butuh v22+
```

`ffmpeg` dan `python-yt-dlp` cukup besar. Keduanya hanya diperlukan untuk command media dan downloader.

## 2. Ekstrak

Anggap ZIP ada di folder Download:

```bash
termux-setup-storage
cd ~
unzip ~/storage/downloads/IWAKURA-v1.1.0-r2.zip
cd IWAKURA
```

## 3. Pasang dependency dan periksa

```bash
npm install
npm test
npm run doctor
```

`npm run doctor` menandai `[ OK ]` atau `[ -- ]` untuk Node, paket npm, `.env`, ffmpeg, yt-dlp, font, command, dan quote. `.env` masih `[ -- ]` sebelum langkah 4. Tes yang membutuhkan ffmpeg dilewati jika ffmpeg belum ada.

## 4. Konfigurasi `.env`

```bash
cp .env.example .env
nano .env
```

Simpan: `Ctrl+O`, Enter, `Ctrl+X`.

```
OWNER_NAME=Nama Anda
OWNER_NUMBER=62811xxxxxxx
LOGIN_METHOD=pairing
PAIRING_NUMBER=62822xxxxxxx
PREFIX=.
```

| Variabel | Default | Keterangan |
|---|---|---|
| `OWNER_NAME` | `Owner` | Nama pada `.owner` |
| `OWNER_NUMBER` | kosong | WhatsApp utama, format internasional tanpa `+` |
| `OWNER_ALIAS` | `IWAKURA` | "Nama lain" pada `.owner`; kosongkan untuk menyembunyikan |
| `LOGIN_METHOD` | `qr` (contoh: `pairing`) | `pairing` atau `qr` |
| `PAIRING_NUMBER` | kosong | Nomor akun bot, wajib untuk pairing |
| `PREFIX` | `.` | 1–3 simbol. Hanya dibaca dari `.env` |
| `COOLDOWN_MS` | `1500` | Jeda command non-owner |
| `MAX_MESSAGE_AGE_SEC` | `120` | 30–600 |
| `MENU_BANNER` | `true` | Kirim banner pada `.menu` (sekitar 125 KB per kirim) |
| `STICKER_PACK`, `STICKER_AUTHOR` | `IWAKURA` | Nama paket stiker |
| `MAX_MEDIA_MB` | `20` | Media chat yang diproses (1–100) |
| `MAX_DOWNLOAD_MB` | `50` | Hasil `.dl`/`.mp3` (5–200) |
| `MAX_DURATION_MIN` | `15` | Durasi maksimal (1–60) |
| `FFMPEG_PATH`, `YTDLP_PATH`, `FONT_PATH` | kosong | Hanya jika tidak terdeteksi otomatis |
| `MAX_RECONNECT_ATTEMPTS` | `15` | 1–50 |
| `LOG_LEVEL` | `info` | `debug` untuk diagnosis |
| `BAILEYS_LOG_LEVEL` | `error` | Log library |
| `SESSION_DIR` | `sessions` | Folder sesi |
| `DATABASE_PATH` | `database/database.json` | File database |
| `AI_ENABLED` | `false` | Belum ada provider |

Isi `.env` diutamakan daripada variabel shell. Mulai ulang bot setelah mengubahnya.

## 5. Pairing WhatsApp Business

1. Jalankan `npm start`. Periksa baris `Prefix aktif: "."` dan `21 command dimuat`.
2. Tunggu `> KODE PAIRING: XXXX-XXXX`.
3. Buka **WhatsApp Business** > ⋮ > **Perangkat tertaut** > **Tautkan perangkat** > **Tautkan dengan nomor telepon**.
4. Masukkan kode.
5. Kode `515` setelah itu **normal**. Bot menyambung ulang sendiri sampai muncul `IWAKURA online`.
6. Dari WhatsApp **utama**, kirim `.ping` ke nomor Business.

Berpindah aplikasi di HP yang sama bisa membuat Android menidurkan Termux. Jalankan `termux-wake-lock` dulu, atau pakai layar terbagi.

Jika kode kedaluwarsa, bot membuat kode baru (maksimal 3 per sekali jalan). Pakai selalu kode yang paling akhir.

### Alternatif: QR

Set `LOGIN_METHOD=qr`, jalankan `npm start`, pindai dari **Perangkat tertaut**. QR tidak bisa dipindai oleh kamera HP yang menampilkannya.

## 6. Menjalankan

```bash
cd ~/IWAKURA
termux-wake-lock
npm start
```

Nonaktifkan optimasi baterai untuk Termux. Beberapa merek HP tetap bisa mematikan proses latar belakang.

Jalankan **satu** instance saja. Proses kedua pada folder sesi yang sama akan ditolak.

## 7. Menghentikan

Tekan **Ctrl+C** (tombol `CTRL` di baris tombol Termux, lalu `C`) dan tunggu `Selesai. Sesi tetap tersimpan.` Lalu `termux-wake-unlock`.

- Jangan memakai **Ctrl+Z**: proses hanya ditangguhkan. Kembalikan dengan `fg`, lalu Ctrl+C.
- Hindari mematikan paksa Termux saat bot berjalan.
- Menghentikan bot **tidak** logout. Login berikutnya tidak perlu pairing ulang.

## 8. Quote dan koleksi gambar

Semua bisa diubah saat bot berjalan.

```bash
cd ~/IWAKURA
nano quotes/quote.txt
```

Format tiap quote:

```
"Isi quote"
—Nama penulis
```

Tombol `—` ada di keyboard HP (tahan tombol `-`). `--Nama` juga diterima.

Koleksi stiker:

```bash
mkdir -p assets/stickers/kucing
cp ~/storage/downloads/*.jpg assets/stickers/kucing/    # lalu: .sp kucing
cp ~/storage/downloads/anime1.png assets/anime/         # lalu: .anime
```

- Nama paket: huruf kecil, angka, `-`, `_`.
- Format: JPG, PNG, WebP, GIF, MP4. WebP animasi harus 512x512 dan maksimal 1 MB.
- Koleksi dikirim kosong. Bot tidak mengambil gambar dari internet.

## 9. Backup dan pemulihan sesi

Hentikan bot lebih dulu.

```bash
npm run session -- status            # keadaan sesi
npm run session -- backup            # buat cadangan
npm run session -- list              # daftar cadangan
npm run session -- restore           # pulihkan cadangan manual terbaru
npm run session -- restore <nama>    # pulihkan cadangan tertentu
npm run session -- reset             # sisihkan sesi aktif untuk login ulang
```

- Cadangan disimpan di `session-backups/`. `reset` memindahkan, bukan menghapus permanen.
- Cadangan **tidak bisa** menghidupkan sesi yang sudah di-logout WhatsApp.
- Cadangan lama bisa membuat sebagian pesan gagal didekripsi. Pakai cadangan terbaru.
- Bot juga menyimpan `creds.backup.json` dan memakainya otomatis jika `creds.json` rusak.
- Cadangan berisi kredensial. Jangan dibagikan atau disimpan di folder umum.

## Di komputer

Pasang Node.js, ffmpeg, dan yt-dlp dengan cara sistem Anda, lalu ikuti langkah 3–6. Pengembangan hanya diuji di Linux.
