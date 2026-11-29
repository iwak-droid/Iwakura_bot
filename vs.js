'use strict';

const { stickerMessage } = require('../../src/lib/media/sticker');
const { UserError } = require('../../src/lib/errors');

const MAX_SOURCE_SECONDS = 60;
const isMoving = (media) => media.type === 'video' || (media.type === 'document' && /^(video\/|image\/gif)/.test(media.mimetype));

module.exports = {
  name: 'vs',
  description: 'Stiker dari video',
  detail: 'Balas video atau GIF dengan .vs. Hanya 6 detik pertama yang dipakai.',
  category: 'media',
  order: 11,
  requires: ['ffmpeg'],
  timeoutMs: 0,
  async run({ msg, prefix, settings, media, jobs, ffmpeg, reply }) {
    const source = media.pick(msg, isMoving);
    if (!source) throw new UserError(`Kirim atau balas video/GIF dengan ${prefix}vs`);
    if (source.seconds > MAX_SOURCE_SECONDS) throw new UserError(`Video terlalu panjang. Maksimal ${MAX_SOURCE_SECONDS} detik.`);

    await jobs.run(
      msg.sender,
      async ({ dir, signal }) => {
        const input = await media.save(source, dir, { signal });
        const output = await ffmpeg.stickerFromVideo(input, dir, { signal });
        await reply(stickerMessage(output, settings.sticker));
      },
      { timeoutMs: 180_000 },
    );
  },
};
