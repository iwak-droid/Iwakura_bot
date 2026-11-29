# Changelog

## 1.1.0 r2 — 29 November 2026

### Ditambahkan
- Command `.s`, `.vs`, `.sp`, `.anime`, `.brat`, `.hd`, `.rbg`, `.dl`, `.mp3`, `.fc`, `.q`, `.game`.
- `.as` dan `.ai` terdaftar dengan status belum tersedia.
- Quote dari `quotes/quote.txt`.
- Antrean media, pemeriksaan alat, `npm run doctor`.
- Variabel `OWNER_ALIAS`, `STICKER_*`, `MAX_MEDIA_MB`, `MAX_DOWNLOAD_MB`, `MAX_DURATION_MIN`, `*_PATH`.

### Berubah
- Command pindah dari `src/plugins/` ke `commands/<kelompok>/`.
- `.menu` menampilkan info pengguna, status bot, dan kategori; banner memakai versi ringan (`banner-menu.jpg`, sekitar 125 KB).
- `.owner` menampilkan nama lain; `.status` menampilkan alat dan antrean; `.help` menampilkan detail.
- Pesan dalam satu paket diproses bersamaan agar tugas berat tidak menahan command lain.

### Diperbaiki setelah review (sebelum rilis)
- Gambar/video beresolusi ekstrem dan stiker rekayasa dapat menghabiskan RAM.
- Konversi video berlebar ganjil gagal.
- Batas durasi `.mp3` bisa terlewati jika durasi sumber tidak tertulis.
- Batas waktu ffmpeg tampil sebagai error umum.
- Antrean pengguna lain bisa menghalangi owner.

## 1.1.0 — 28 November 2026

### Diperbaiki
- **Bot tidak membalas di Termux.** Variabel shell `PREFIX` milik Termux menimpa `PREFIX` bot. Kini `PREFIX` hanya dibaca dari `.env` dan harus berupa simbol.
- Pesan bertipe `append` yang baru kini diproses (sebelumnya semua dibuang).
- Event pesan yang tertahan di Baileys dilepaskan oleh pemantau.
- Reset hitungan sambung ulang dan penanganan 515/500 diberi batas.
- Penyimpanan sesi berurutan dan ditunggu sebelum sambung ulang serta saat keluar.
- Pairing yang belum selesai tidak lagi dipakai untuk login (salah satu jalur menuju 401).
- Satuan waktu ditulis jelas (`hari`, `jam`, `mnt`, `dtk`).

### Ditambahkan
- Command `.info` (`.about`) dan `.status`.
- Kunci proses tunggal per folder sesi.
- `creds.backup.json`, pemulihan otomatis, dan `npm run session` (status, list, backup, restore, reset).
- Log diagnostik: alasan pesan dilewati, jenis konflik 401, balasan yang ditolak.
- Redaksi nomor dan kunci di log; dump sesi libsignal disembunyikan; logger Baileys membuang objek.
- Banner resmi, aset di `assets/brand/`, dan desain pesan yang seragam.
- Dukungan `SIGHUP`, batas waktu penutupan dan plugin.
- ID pesan yang sudah diproses disimpan agar tidak dijalankan ulang.
- Database: cadangan `.bak`, `fsync`, validasi, migrasi skema 2.
- Dokumentasi: INSTALLATION, UPGRADE, TROUBLESHOOTING, PLUGIN_DEVELOPMENT.

### Berubah
- Isi `.env` kini diutamakan daripada variabel shell.
- `MAX_RECONNECT_ATTEMPTS` 1–50 (default 15); tanpa batas dihapus. Ada batas 30 per jam.
- Batas umur pesan 60 → 120 detik, dapat diatur.
- Emoji dihapus dari tampilan pesan.
- `assets/banner.txt` diganti `assets/brand/`.

### Dihapus
- Saran `rm -rf sessions/*`, digantikan `npm run session -- reset`.

## 1.0.0
- Rilis awal: koneksi Baileys, QR/pairing, plugin loader, lima command, database JSON.
