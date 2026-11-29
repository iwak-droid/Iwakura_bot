# Troubleshooting

Untuk diagnosis, set `LOG_LEVEL=debug` di `.env` lalu jalankan ulang. Log tidak memuat isi pesan dan nomor disamarkan. Tetap periksa log sebelum membagikannya.

## Bot online tetapi tidak membalas

Ikuti urutan ini:

| Cek di log | Jika tidak sesuai |
|---|---|
| `Prefix aktif: "."` | Perbaiki `PREFIX` di `.env` |
| `21 command dimuat` | Ada file command rusak; baca baris `Command ... dilewati` |
| `Pesan masuk pertama diterima` setelah mengirim `.ping` | Pesan tidak sampai ke bot. Lihat di bawah |
| `.ping terkirim` | Lihat baris `Pesan dilewati [...]` atau `Plugin ... gagal` |
| `... ditolak: ...` | Command menolak input atau alatnya belum ada; bot sudah membalas alasannya |
| Tidak ada `menolak satu balasan bot` | WhatsApp menolak pengiriman; catat kodenya dan periksa status akun |

Arti `Pesan dilewati [alasan]` (sebagian hanya tampil pada `debug`):

| Alasan | Arti |
|---|---|
| `bukan-command` | Teks tidak diawali prefix, atau ada spasi setelah prefix |
| `command-tidak-dikenal` | Nama command salah |
| `lama` | Pesan terlalu tua. Jika baru dikirim, aktifkan waktu otomatis di HP |
| `duplikat` | Sudah pernah diproses |
| `cooldown` | Terlalu cepat (non-owner) |
| `belum-terdekripsi` | Kunci enkripsi belum sinkron |
| `balasan-sendiri` | Pesan buatan bot |

**Pesan tidak sampai sama sekali**
- Pastikan Anda mengirim ke nomor yang ada di `PAIRING_NUMBER`.
- Tunggu satu menit setelah online. Jika log menulis `Event pesan masih tertahan`, bot sedang melepaskannya.
- Hentikan (Ctrl+C), jalankan lagi.
- Jika tetap diam: backup, `npm run session -- reset`, hapus perangkat di WhatsApp Business, pairing ulang.

**`belum-terdekripsi` terus-menerus**: minta pengirim mengirim ulang setelah satu menit. Jika berlanjut, pairing ulang.

### Penyebab di v1.0.0

Termux mengatur variabel shell `PREFIX=/data/data/com.termux/files/usr` (cek: `echo $PREFIX`). v1.0.0 memakainya sebagai prefix command sehingga `.ping` tidak pernah cocok. v1.1.0 hanya membaca `PREFIX` dari `.env`.

## Error 401 (logout)

Bot **berhenti** dan **tidak menghapus** sesi. Log menampilkan jenisnya jika dikirim server, misalnya `401, device_removed`.

1. Di WhatsApp Business, cek **Perangkat tertaut**. Apakah perangkat bot masih ada?
2. Pastikan tidak ada bot lain berjalan: `pgrep -af node`.
3. Sisihkan sesi dan login ulang:
   ```bash
   npm run session -- reset
   npm start
   ```
4. Hapus perangkat lama di WhatsApp Business sebelum memasukkan kode baru.

Jika 401 muncul lagi setelah restart pada sesi yang baru: ada [laporan serupa pada Baileys 7.0.0-rc14](https://github.com/WhiskeySockets/Baileys/issues/2248) yang belum punya perbaikan pasti. Jangan pairing berulang-ulang dalam waktu singkat. Tunggu sehari, lalu cek [rilis Baileys](https://github.com/WhiskeySockets/Baileys/releases). Catat baris log `Koneksi tertutup (...)` untuk pelaporan.

## Error 515

Normal sesaat setelah pairing atau QR berhasil. Bot menyambung ulang otomatis. Jika berulang terus, jeda akan membesar dan bot berhenti setelah batas percobaan; periksa internet.

## Kode lain

| Kode | Arti | Tindakan bot | Yang Anda lakukan |
|---|---|---|---|
| 403 | Akses ditolak | Berhenti | Periksa status akun di WhatsApp |
| 405 | Versi protokol/library ditolak | Coba ulang, ambil versi baru | Cek rilis Baileys |
| 408 | Waktu habis / jaringan | Coba ulang | Periksa internet; masukkan kode lebih cepat |
| 411 | Sesi tidak cocok | Berhenti | Reset sesi, login ulang |
| 428 | Koneksi ditutup | Coba ulang | Periksa internet |
| 440 | Digantikan koneksi lain | Berhenti | Matikan instance lain |
| 500 | Error sesi/stream | Coba ulang maks. 3 kali | Backup, lalu jalankan ulang; reset jika menetap |
| 503 | Layanan sementara | Coba ulang | Tunggu |

Batas: `MAX_RECONNECT_ATTEMPTS` berturut-turut, dan 30 sambung ulang per jam.

## Pairing

| Gejala | Solusi |
|---|---|
| Kode ditolak | Pakai kode terbaru; pastikan `PAIRING_NUMBER` adalah nomor Business |
| `Sudah 3 kode pairing dibuat` | Periksa nomor dan internet, tunggu beberapa menit |
| `Gagal meminta kode pairing` | Periksa internet, tunggu, jalankan ulang |
| `Pairing sebelumnya belum selesai` | Informasi saja; pendaftaran diulang otomatis |

## Sesi dan proses

| Pesan | Solusi |
|---|---|
| `Sesi sedang dipakai proses lain (PID n)` | `kill n`. Jika yakin tidak ada bot: `rm sessions/.iwakura.lock` |
| `creds.json rusak dan tidak ada cadangan` | `npm run session -- restore`, atau `reset` |
| `penyimpanan sesi belum selesai` saat berhenti | Penyimpanan lambat; cek ruang penyimpanan |

## Instalasi

| Gejala | Solusi |
|---|---|
| `Dependency belum terpasang` | `npm install` di folder `IWAKURA` |
| `npm install` gagal | `pkg upgrade`, lalu `rm -rf node_modules package-lock.json && npm install` |
| Error `sharp` | Pastikan `.npmrc` ada (`ls -a`) |
| Error `git` | `pkg install git` |
| `membutuhkan Node.js >= 20.12.0` | `pkg install nodejs-lts` |
| `EACCES` / error symlink | Pindahkan proyek ke `~` |

## Media, stiker, dan downloader

Mulai dengan `npm run doctor`.

| Gejala | Solusi |
|---|---|
| `Fitur ini membutuhkan ffmpeg` / `yt-dlp` | `pkg install ffmpeg python-yt-dlp` |
| ffmpeg error `library ... not found` / `CANNOT LINK EXECUTABLE` | `pkg upgrade` (paket Termux harus seragam) |
| `Font tidak ditemukan` | Isi `FONT_PATH` di `.env`, contoh `/system/fonts/Roboto-Regular.ttf` |
| `.brat` / `.fc` / media gagal diproses | Set `LOG_LEVEL=debug`, ulangi, cari baris `ditolak:` yang memuat pesan ffmpeg |
| `Media gagal diunduh` | Media sudah kedaluwarsa; kirim ulang |
| `Media terlalu besar` | Kirim yang lebih kecil atau naikkan `MAX_MEDIA_MB` / `MAX_DOWNLOAD_MB` |
| `Antrean penuh` / `Proses sebelumnya masih berjalan` | Tunggu; bot mengerjakan satu media sekaligus |
| `.dl` gagal membaca YouTube | `pkg upgrade`; pastikan `node -v` minimal 22 |
| `memerlukan login atau bersifat privat` | Disengaja: bot tidak memakai akun atau cookie |
| `Platform sedang membatasi permintaan` | Tunggu beberapa jam; jangan mengulang terus |
| Platform tertentu selalu gagal | Perubahan di platform; perbarui yt-dlp. Sebagian platform sewaktu-waktu menolak unduhan tanpa login |
| `.hd` hasilnya tidak jauh beda | Hanya pembesaran dan penajaman dasar; detail yang hilang tidak bisa dipulihkan |
| `.rbg` menolak gambar | Hanya untuk latar satu warna yang kontras dengan objek |
| `.menu` menandai `○` | Command ditunda, atau alatnya belum terpasang (lihat `.status`) |

File sementara ada di `tmp/` dan dihapus setiap selesai; sisa akibat proses dimatikan paksa dibersihkan saat bot dijalankan lagi.

## Quote

| Gejala | Solusi |
|---|---|
| `quotes/quote.txt belum ada` | `nano quotes/quote.txt` dari folder `IWAKURA` |
| Dua quote tergabung | Setiap quote harus ditutup baris `—Penulis` atau `--Penulis` |

## Tampilan

| Gejala | Solusi |
|---|---|
| `.menu` hanya teks, ada `Banner gagal dikirim` | Periksa internet; file di `assets/brand/` harus ada |
| `.menu` lambat atau boros kuota | `MENU_BANNER=false` |
| `.ping` berhenti di "mengukur sinyal" | Aplikasi WhatsApp belum menampilkan hasil edit; perbarui aplikasi |
