'use strict';

const path = require('node:path');
const { parseTarget, download } = require('./utils');
const { UserError } = require('../../src/lib/errors');

const hasAudio = (media) =>
  media.type === 'audio' || media.type === 'video' || (media.type === 'document' && /^(audio|video)\//.test(media.mimetype));

/** Ambil audio dari video/audio WhatsApp. */
async function fromMessage(source, { dir, signal, media, ffmpeg, maxDurationSec }) {
  const input = await media.save(source, dir, { signal });
  const info = await ffmpeg.probe(input, { signal });
  if (!info.audioCodec) throw new UserError('Media ini tidak memiliki audio.');
  const tooLong = () => new UserError(`Durasi maksimal ${maxDurationSec / 60} menit.`);
  if (info.duration > maxDurationSec) throw tooLong();
  const output = path.join(dir, 'audio.mp3');
  // Durasi sumber bisa tidak diketahui, jadi keluaran juga dibatasi lalu diperiksa.
  await ffmpeg.convert(
    [...ffmpeg.input(input), '-vn', '-t', String(maxDurationSec + 2), '-c:a', 'libmp3lame', '-q:a', '5', output],
    { signal, timeoutMs: 180_000 },
  );
  if ((await ffmpeg.probe(output, { signal })).duration > maxDurationSec + 1) throw tooLong();
  return output;
}

module.exports = {
  name: 'mp3',
  description: 'Ambil audio MP3',
  usage: 'mp3 URL',
  detail: 'Audio MP3 dari tautan, atau dari video/audio yang dibalas.',
  category: 'media',
  order: 19,
  requires: ['ffmpeg'],
  timeoutMs: 0,
  async run({ msg, argText, prefix, settings, media, jobs, ffmpeg, tools, logger, reply }) {
    const source = argText ? null : media.pick(msg, hasAudio);
    const target = source ? null : parseTarget(argText || msg.quoted?.text);
    if (!source && !target) throw new UserError(`Contoh: ${prefix}mp3 https://...\natau balas video/audio dengan ${prefix}mp3`);
    if (target) await tools.require(['yt-dlp']);

    await jobs.run(
      msg.sender,
      async ({ dir, signal }) => {
        if (target) await reply(`> mengunduh dari ${target.platform.label}...`);
        const file = target
          ? await download({ ...target, kind: 'mp3', dir, signal, settings, tools, logger })
          : await fromMessage(source, { dir, signal, media, ffmpeg, maxDurationSec: settings.media.maxDurationSec });
        const { duration } = await ffmpeg.probe(file, { signal });
        await reply({ audio: { url: file }, mimetype: 'audio/mpeg', seconds: Math.round(duration) });
      },
      { timeoutMs: 600_000, onQueued: (position) => reply(`> antrean ke-${position}`) },
    );
  },
};
