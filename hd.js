'use strict';

const { UserError } = require('../../src/lib/errors');

const isImage = (media) => media.type === 'image' || (media.type === 'document' && /^image\/(jpeg|png|webp)$/.test(media.mimetype));

module.exports = {
  name: 'hd',
  description: 'Perjelas gambar',
  detail: 'Pembesaran dan penajaman dasar (bukan AI); detail yang hilang tidak dapat dipulihkan.',
  category: 'media',
  order: 16,
  requires: ['ffmpeg'],
  timeoutMs: 0,
  async run({ msg, prefix, media, jobs, ffmpeg, reply }) {
    const source = media.pick(msg, isImage);
    if (!source) throw new UserError(`Kirim atau balas sebuah gambar dengan ${prefix}hd`);

    await jobs.run(msg.sender, async ({ dir, signal }) => {
      const input = await media.save(source, dir, { signal });
      const { file, before, after } = await ffmpeg.enhance(input, dir, { signal });
      const jpegThumbnail = await ffmpeg.thumbnail(file, dir, { signal });
      await reply({
        image: { url: file },
        jpegThumbnail,
        width: after.width,
        height: after.height,
        caption: `> ${before.width}x${before.height} -> ${after.width}x${after.height} • penajaman dasar`,
      });
    });
  },
};
