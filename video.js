'use strict';

// Pastikan video dapat diputar WhatsApp (H.264 + AAC). Transkode hanya jika perlu.
const fs = require('node:fs');
const path = require('node:path');
const { UserError } = require('../../src/lib/errors');

async function ensurePlayable(file, { dir, signal, ffmpeg, maxBytes }) {
  const info = await ffmpeg.probe(file, { signal });
  if (!info.videoCodec) throw new UserError('Tautan ini tidak berisi video. Coba .mp3');
  if (info.videoCodec === 'h264' && (!info.audioCodec || info.audioCodec === 'aac')) return { file, info };
  await ffmpeg.checkVideo(file, { signal });

  const output = path.join(dir, 'playable.mp4');
  await ffmpeg.convert(
    [
      // libx264 (yuv420p) menolak lebar/tinggi ganjil.
      ...ffmpeg.input(file), '-vf', "scale='trunc(min(720,iw)/2)*2':-2", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-threads', '2', output,
    ],
    { signal, timeoutMs: 300_000 },
  );
  if (fs.statSync(output).size > maxBytes) throw new UserError('Video terlalu besar setelah dikonversi.');
  return { file: output, info: await ffmpeg.probe(output, { signal }) };
}

module.exports = { internal: true, ensurePlayable };
