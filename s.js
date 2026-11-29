'use strict';

const { stickerMessage } = require('../../src/lib/media/sticker');
const { UserError } = require('../../src/lib/errors');

const isImage = (media) => media.type === 'image' || (media.type === 'document' && /^image\/(jpeg|png|webp)$/.test(media.mimetype));

module.exports = {
  name: 's',
  description: 'Stiker dari gambar',
  detail: 'Kirim gambar dengan caption .s, atau balas gambar dengan .s',
  category: 'media',
  order: 10,
  requires: ['ffmpeg'],
  timeoutMs: 0,
  async run({ msg, prefix, settings, media, jobs, ffmpeg, reply }) {
    const source = media.pick(msg, isImage);
    if (!source) {
      if (msg.quoted?.media?.type === 'sticker') {
        throw new UserError(`Itu sudah stiker. Ganti nama paketnya: ${prefix}sp Nama | Pembuat`);
      }
      throw new UserError(`Kirim atau balas sebuah gambar dengan ${prefix}s\nUntuk video/GIF gunakan ${prefix}vs`);
    }

    await jobs.run(msg.sender, async ({ dir, signal }) => {
      const input = await media.save(source, dir, { signal });
      const output = await ffmpeg.stickerFromImage(input, dir, { signal });
      await reply(stickerMessage(output, settings.sticker));
    });
  },
};
