'use strict';

// .dl — router: mendeteksi platform dari tautan lalu menjalankan unduhan.
const { parseTarget, download, supportedNames } = require('./utils');
const { ensurePlayable } = require('./video');
const { UserError } = require('../../src/lib/errors');

module.exports = {
  name: 'dl',
  description: 'Unduh video',
  usage: 'dl URL',
  detail: `Video MP4 dari ${supportedNames()}. Unduh hanya konten yang boleh Anda simpan.`,
  category: 'media',
  order: 18,
  requires: ['ffmpeg', 'yt-dlp'],
  timeoutMs: 0,
  async run({ msg, argText, prefix, settings, jobs, ffmpeg, tools, logger, reply }) {
    const target = parseTarget(argText || msg.quoted?.text);
    if (!target) throw new UserError(`Contoh: ${prefix}dl https://...`);

    await jobs.run(
      msg.sender,
      async ({ dir, signal }) => {
        await reply(`> mengunduh dari ${target.platform.label}...`);
        const raw = await download({ ...target, kind: 'video', dir, signal, settings, tools, logger });
        const { file, info } = await ensurePlayable(raw, { dir, signal, ffmpeg, maxBytes: settings.media.maxDownloadBytes });
        const jpegThumbnail = await ffmpeg.thumbnail(file, dir, { signal });
        await reply({
          video: { url: file },
          mimetype: 'video/mp4',
          jpegThumbnail,
          seconds: Math.round(info.duration),
          width: info.width,
          height: info.height,
          caption: `> IWAKURA • ${target.platform.label}`,
        });
      },
      { timeoutMs: 600_000, onQueued: (position) => reply(`> antrean ke-${position}`) },
    );
  },
};
