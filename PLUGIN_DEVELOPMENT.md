# Membuat Command

Satu file di `commands/<kelompok>/` adalah satu command. File `.js` dimuat otomatis, termasuk dari subfolder. Mulai ulang bot setelah menambah atau mengubah file.

File pendukung (bukan command) wajib mengekspor `internal: true`.

## Contoh

`commands/system/halo.js`:

```js
'use strict';

const { frame, section, field } = require('../../src/lib/ui');

module.exports = {
  name: 'halo',
  description: 'Menyapa pengguna',
  usage: 'halo [nama]',
  category: 'system',
  order: 47,
  async run({ msg, argText, reply }) {
    await reply(frame('halo', [section('SAPA', [field('Untuk', argText || msg.pushName || 'Tamu')])]));
  },
};
```

## Properti

| Properti | Wajib | Aturan |
|---|---|---|
| `name` | ya | Huruf kecil, angka, `-`, `_`; maks. 32 |
| `description` | ya | Singkat (±24 karakter), tampil di `.menu` |
| `run(context)` | ya | Fungsi, boleh `async` |
| `category` | tidak | `media`, `creativity`, `entertainment`, `system` |
| `order` | tidak | Urutan di menu |
| `usage`, `detail` | tidak | Ditampilkan `.help` |
| `aliases` | tidak | Array nama |
| `ownerOnly` | tidak | `true` membatasi ke owner |
| `available` | tidak | `false` menandai belum tersedia |
| `requires` | tidak | `['ffmpeg', 'yt-dlp', 'font']`; diperiksa sebelum `run` |
| `timeoutMs` | tidak | Default 30000. `0` jika command memakai `jobs` |

## Context

| Nama | Isi |
|---|---|
| `reply(konten)` | Balas pesan. Teks, atau objek konten Baileys |
| `msg` | `chat`, `sender`, `isGroup`, `fromMe`, `pushName`, `text`, `media`, `quoted`, `raw` |
| `command`, `args`, `argText`, `prefix`, `settings` | Hasil parser dan konfigurasi |
| `media` | `pick(msg, filter)`, `save(media, dir, { signal })` |
| `jobs` | `run(msg.sender, async ({ dir, signal }) => {}, { timeoutMs })` |
| `ffmpeg` | `probe`, `convert`, `input`, `stickerFromImage`, `stickerFromVideo`, `thumbnail` |
| `tools` | `require([...])`, `missing([...])`, `paths` |
| `registry`, `db`, `status`, `ai`, `logger`, `sock`, `isOwner` | Layanan inti |

## Pekerjaan media

```js
timeoutMs: 0,
requires: ['ffmpeg'],
async run({ msg, media, jobs, ffmpeg, reply }) {
  const source = media.pick(msg, (m) => m.type === 'image');
  if (!source) throw new UserError('Balas sebuah gambar.');
  await jobs.run(msg.sender, async ({ dir, signal }) => {
    const input = await media.save(source, dir, { signal });
    const output = path.join(dir, 'hasil.jpg');
    await ffmpeg.convert([...ffmpeg.input(input), '-vf', 'hflip', output], { signal });
    await reply({ image: { url: output }, jpegThumbnail: await ffmpeg.thumbnail(output, dir, { signal }) });
  });
}
```

- Kirim hasil **di dalam** tugas: folder `dir` dihapus setelah tugas selesai.
- Selalu pakai `ffmpeg.input(file)` untuk file dari pengguna.
- Jalankan program lain hanya lewat `src/lib/proc.js` (tanpa shell). Jangan memasukkan teks pengguna ke string filter ffmpeg; tulis ke file.

## Error

- `throw new UserError('pesan')` (`src/lib/errors.js`): pesan dikirim ke pengguna, tidak dihitung sebagai error bot.
- Error lain dicatat di log; pengguna menerima pesan gagal umum.
- File yang rusak atau tidak valid **dilewati**; command lain tetap berjalan.
- Kode sinkron yang memblokir (loop tanpa akhir) tetap membekukan bot.
- Command berjalan dengan akses penuh ke proses dan sesi. Pasang hanya kode yang Anda percaya.

## Aturan

- Pakai `reply`, bukan `console.log`.
- Bentuk pesan dengan `frame`, `section`, `field`, `notice` dari `src/lib/ui.js`.
- Balasan jangan diawali prefix.
- Jangan mencatat isi pesan, nomor lengkap, atau kredensial.
- Jangan membuat fitur spam atau kirim massal.

## Menguji

```js
const { handlerSetup } = require('./helpers');

test('.halo', async () => {
  const t = handlerSetup();
  await t.run(t.message('.halo Rin'));
  assert.match(t.text(), /Rin/);
});
```

Setelah menambah command, perbarui daftar `NAMES` di `tests/plugins.test.js`, lalu `npm test`.
