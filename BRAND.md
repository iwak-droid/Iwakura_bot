# Identitas visual IWAKURA

Sumber utama: `banner.jpg` (file asli yang diberikan pemilik proyek, tidak diubah).

| Elemen | Nilai |
|---|---|
| Nama | IWAKURA |
| Tagline | WHATSAPP BOT • SERIAL EXPERIMENTS |
| Midnight blue | `#041027` |
| Electric blue | `#0A2D6A` |
| Cyan neon | `#38E7FB` |
| Teal | `#38A7BE` |

| File | Kegunaan |
|---|---|
| `banner.jpg` | Banner utama proyek (asli) |
| `banner-menu.jpg` | Salinan 1280x696 yang lebih ringan untuk `.menu` |
| `banner-thumb.jpg` | Versi kecil dari banner untuk pratinjau pesan WhatsApp |
| `terminal.txt` | Logo teks di terminal |
| `palette.json` | Warna hasil sampling banner |

## Penerapan di WhatsApp

WhatsApp tidak mendukung warna, font kustom, atau efek glitch pada teks. Padanannya:

- Judul berjarak: `*I W A K U R A*`
- Tagline monospace
- Garis `▀▀▀` sebagai aksen digital
- Blok `┌ │ └` seperti jendela terminal
- Baris status `> SYSTEM ONLINE • v1.1.0` (tampil sebagai kutipan)
- Tanpa emoji

Semua pesan dibentuk lewat `src/lib/ui.js` agar konsisten.

## Catatan

- Teks "v2.1.7" dan "LAYER_04" pada banner adalah bagian gambar. Versi perangkat lunak yang berlaku adalah yang tercantum di `package.json`.
- Karakter pada banner tampaknya berasal dari karya anime berhak cipta. Pastikan Anda berhak memakainya sebelum menyebarkan proyek atau menjalankan bot untuk umum. Set `MENU_BANNER=false` untuk tidak mengirimnya lewat bot.
