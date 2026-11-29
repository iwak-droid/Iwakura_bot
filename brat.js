'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { sanitize, wrap, boundingBox, useFont } = require('../../src/lib/media/text');
const { stickerMessage } = require('../../src/lib/media/sticker');
const { UserError } = require('../../src/lib/errors');

const MAX_CHARS = 200;
const MAX_LINES = 14;
const CANVAS = 2400;
const FONT_SIZE = 100;

/** Gambar teks pada kanvas besar, potong sesuai isinya, lalu paskan ke 512x512. */
async function renderText(text, { dir, signal, ffmpeg, tools }) {
  const length = [...text].length;
  const width = Math.min(20, Math.max(6, Math.round(Math.sqrt(length * 2.2))));
  const lines = wrap(text, width);
  if (lines.length > MAX_LINES) throw new UserError(`Teks terlalu banyak baris. Maksimal ${MAX_LINES}.`);

  useFont(tools, dir);
  fs.writeFileSync(path.join(dir, 'text.txt'), lines.join('\n'), 'utf8');
  const draw = `drawtext=fontfile=font.ttf:textfile=text.txt:expansion=none:fontsize=${FONT_SIZE}:fontcolor=black:line_spacing=8:x=60:y=60`;
  await ffmpeg.convert(
    ['-f', 'lavfi', '-i', `color=c=white:s=${CANVAS}x${CANVAS}`, '-vf', `${draw},format=gray`, '-frames:v', '1', '-f', 'rawvideo', 'canvas.gray'],
    { cwd: dir, signal },
  );
  const box = boundingBox(fs.readFileSync(path.join(dir, 'canvas.gray')), CANVAS, CANVAS);
  if (!box) throw new UserError('Teks tidak bisa digambar dengan font yang tersedia.');

  const output = path.join(dir, 'text.png');
  // rgb24 sebelum pad agar latar putih tetap putih murni.
  const filter = `crop=${box.width}:${box.height}:${box.x}:${box.y},format=rgb24,scale=464:464:force_original_aspect_ratio=decrease:flags=lanczos,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=white`;
  await ffmpeg.convert(
    ['-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${CANVAS}x${CANVAS}`, '-i', 'canvas.gray', '-vf', filter, '-frames:v', '1', '-update', '1', output],
    { cwd: dir, signal },
  );
  return output;
}

module.exports = {
  name: 'brat',
  description: 'Stiker teks',
  usage: 'brat teks',
  detail: 'Stiker teks hitam di latar putih. Bisa juga membalas pesan teks. Emoji tidak didukung.',
  category: 'media',
  order: 15,
  requires: ['ffmpeg', 'font'],
  timeoutMs: 0,
  async run({ msg, argText, prefix, settings, jobs, ffmpeg, tools, reply }) {
    const text = sanitize(argText || msg.quoted?.text || '');
    if (!text) throw new UserError(`Contoh: ${prefix}brat halo dunia`);
    if ([...text].length > MAX_CHARS) throw new UserError(`Teks maksimal ${MAX_CHARS} karakter.`);

    await jobs.run(msg.sender, async ({ dir, signal }) => {
      const image = await renderText(text, { dir, signal, ffmpeg, tools });
      const output = await ffmpeg.stickerFromImage(image, dir, { signal });
      await reply(stickerMessage(output, settings.sticker));
    });
  },
};
