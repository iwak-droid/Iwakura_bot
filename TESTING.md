# Laporan Pengujian — IWAKURA v1.1.0 r2

Tanggal: 29 November 2026. Lingkungan: Linux (container), Node.js 22.23.5 dan 24.22.3, ffmpeg 6.1.1.

## Batasan utama

Akses paket dan jaringan tidak tersedia di lingkungan uji.

| Komponen | Dalam pengujian |
|---|---|
| Baileys dan WhatsApp | **Tiruan (mock)**. Library asli tidak dipasang, `npm install` tidak dijalankan |
| yt-dlp dan platform video | **Tiruan**. Tidak ada satu pun tautan asli yang diunduh |
| ffmpeg dan ffprobe | **Asli**, versi 6.1.1. Termux memakai versi mayor yang lebih baru (9.x saat diperiksa) |
| Termux / Android | **Tidak diuji** |

## Hasil

| Uji | Hasil |
|---|---|
| `npm test` / `node --test`, Node 22 | 163 lolos |
| `node --test`, Node 24 | 163 lolos |
| Tanpa ffmpeg di PATH | 142 lolos, 21 dilewati, 0 gagal |
| `index.js` utuh dengan paket Baileys tiruan (ESM) dan `PREFIX` shell ala Termux | Pairing, 515, online, `.menu .q .status .s .mp3 .brat .fc .owner`, `.dl` tanpa yt-dlp, Ctrl+C, start ulang tanpa pairing, Ctrl+C saat `.vs` berjalan: sesuai harapan; tidak ada file sementara, kunci sesi, atau proses ffmpeg tersisa |
| Memori: PNG 16000x16000 | Ditolak, puncak proses ffprobe 49 MB (sebelum perbaikan sekitar 1 GB) |
| Memori: video 8192x8192 | Ditolak, puncak 75 MB (sebelum perbaikan sekitar 800 MB) |
| Review kode oleh agen terpisah | Menemukan masalah RAM, konversi, batas durasi, dan antrean; diperbaiki dan diberi tes. Perbaikannya diverifikasi tes, tidak direview ulang |

## Cakupan

| Area | Berkas |
|---|---|
| Semua command terdaftar, router, isolasi file rusak, menu, owner | `plugins.test.js` |
| Command media dengan ffmpeg asli, validasi input | `media.test.js` |
| Router downloader, validasi URL, argumen, kegagalan, penghentian proses | `downloader.test.js` |
| Quote: file eksternal, baca ulang, hanya baca | `quotes.test.js` |
| Mini games | `games.test.js` |
| Antrean, proses, serializer media, WebP, hapus latar, teks | `libs.test.js` |
| Konfigurasi, database, serializer, parser, handler | `config`, `database`, `serializer`, `commandParser`, `handler` |
| Koneksi, pairing, sesi, penutupan, alur utuh | `reconnection`, `session`, `shutdown`, `errors`, `app` |

## Belum diuji

- `npm install` dan dependency turunan; `npm audit`
- API Baileys 7.0.0-rc14 asli, termasuk unduh media dan kirim stiker/video/audio/dokumen
- Tampilan stiker, stiker animasi, metadata paket, gambar, dan banner di aplikasi WhatsApp
- yt-dlp asli pada YouTube, TikTok, Instagram, dan platform lain
- ffmpeg versi Termux, font Android, kecepatan dan memori di HP
- Pairing, ketahanan sesi, grup dengan LID, pemakaian jangka panjang

## Daftar periksa di HP

- [ ] `npm install` selesai
- [ ] `npm run doctor`: semua `[ OK ]`
- [ ] `npm test` tanpa kegagalan
- [ ] Pairing, `515`, lalu `online`
- [ ] `.menu .ping .owner .status .q .game` dibalas
- [ ] Edit `quotes/quote.txt`, `.q` memakai isi baru tanpa restart
- [ ] `.s` dari foto, `.vs` dari video pendek, `.brat halo`, `.sp`, `.anime` tampil sebagai stiker
- [ ] `.hd`, `.rbg`, `.fc` mengirim gambar
- [ ] `.dl` dan `.mp3` dengan tautan publik pendek dari YouTube, TikTok, Instagram
- [ ] `.mp3` membalas video
- [ ] Ctrl+C, `npm start`: online **tanpa** pairing ulang
- [ ] Ulangi restart keesokan harinya

Jika ada yang gagal, kirimkan baris log terkait (periksa dulu sebelum membagikan).
