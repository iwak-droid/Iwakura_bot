'use strict';

const fs = require('node:fs');
const { removePlainBackground } = require('../../src/lib/media/background');
const { stickerMessage } = require('../../src/lib/media/sticker');
const { UserError } = require('../../src/lib/errors');

const isImage = (media) => media.type === 'image' || (media.type === 'document' && /^image\/(jpeg|png|webp)$/.test(media.mimetype));

const REASONS = {
  'tidak-polos': 'Latar tidak polos. Fitur ini hanya untuk latar satu warna.',
  'tanpa-objek': 'Objek tidak bisa dibedakan dari latar.',
  'tidak-berubah': 'Latar tidak terdeteksi. Coba gambar dengan latar satu warna yang kontras.',
};

module.exports = {
  name: 'rbg',
  description: 'Hapus latar polos',
  detail: 'Hanya untuk latar polos satu warna (bukan AI). Hasil: PNG transparan dan stiker.',
  category: 'media',
  order: 17,
  requires: ['ffmpeg'],
  timeoutMs: 0,
  async run({ msg, prefix, settings, media, jobs, ffmpeg, reply }) {
    const source = media.pick(msg, isImage);
    if (!source) throw new UserError(`Kirim atau balas sebuah gambar dengan ${prefix}rbg`);

    await jobs.run(msg.sender, async ({ dir, signal }) => {
      const input = await media.save(source, dir, { signal });
      const pixels = await ffmpeg.decodeRGBA(input, dir, { signal });
      const result = removePlainBackground(pixels);
      if (!result.ok) throw new UserError(REASONS[result.reason]);
      const png = await ffmpeg.encodePNG(pixels, dir, { signal });
      await reply({ document: fs.readFileSync(png), mimetype: 'image/png', fileName: 'iwakura-rbg.png' });
      const sticker = await ffmpeg.stickerFromImage(png, dir, { signal });
      await reply(stickerMessage(sticker, settings.sticker));
    });
  },
};
