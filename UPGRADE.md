# Upgrade

Berlaku untuk pindah dari **v1.1.0 sebelumnya** (7 command) maupun **v1.0.0**. Nomor versi tetap 1.1.0; paket ini ditandai `r2`.

Nama folder di dalam ZIP sama (`IWAKURA`), jadi **pindahkan folder lama dulu**. Jangan mengekstrak di atas folder lama.

## 1. Hentikan bot lama

Ctrl+C. Pastikan tidak ada yang tersisa:

```bash
pgrep -af "node index.js"
pkill -f "node index.js"      # hanya jika masih ada
```

## 2. Simpan folder lama dan ekstrak yang baru

```bash
cd ~
mv IWAKURA IWAKURA-lama
unzip ~/storage/downloads/IWAKURA-v1.1.0-r2.zip
cd IWAKURA
```

## 3. Salin konfigurasi dan data

```bash
cp ../IWAKURA-lama/.env .
cp ../IWAKURA-lama/database/database.json database/
```

`.env` lama tetap berlaku. Variabel baru bersifat opsional (lihat `.env.example`).

Jika Anda pernah mengubah `quotes/quote.txt` atau mengisi koleksi di folder lama, salin juga:

```bash
cp ../IWAKURA-lama/quotes/quote.txt quotes/
cp -r ../IWAKURA-lama/assets/stickers/. assets/stickers/
cp -r ../IWAKURA-lama/assets/anime/. assets/anime/
```

Lewati baris yang sumbernya tidak ada.

**Plugin buatan sendiri** di `src/plugins/` pindah ke `commands/<kelompok>/`, dan baris `require('../lib/...')` diubah menjadi `require('../../src/lib/...')`.

## 4. Sesi

**Sesi lama masih bisa online:**

```bash
cp ../IWAKURA-lama/sessions/*.json sessions/
```

**Sesi lama ditolak dengan 401:** jangan disalin. Di WhatsApp Business, buka **Perangkat tertaut**, hapus perangkat lama, lalu pairing baru.

Jangan pernah menjalankan folder lama dan baru dengan sesi yang sama.

## 5. Pasang dan jalankan

```bash
pkg update && pkg upgrade
pkg install ffmpeg python-yt-dlp
npm install
npm test
npm run doctor
npm start
```

Periksa log: `21 command dimuat` dan `Prefix aktif: "."`.

Dari v1.0.0: database diubah ke skema 2 secara otomatis, dan `MAX_RECONNECT_ATTEMPTS=0` tidak lagi didukung (gunakan 1–50).

## Kembali ke versi lama

Hentikan bot baru, lalu jalankan `~/IWAKURA-lama`. Jika sesi sudah dipakai versi baru, salin kembali `sessions/*.json` yang terbaru ke folder lama. Hapus folder yang tidak dipakai karena masih berisi kredensial.
