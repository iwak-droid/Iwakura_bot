'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { sanitize, wrap, useFont } = require('../../src/lib/media/text');
const { UserError } = require('../../src/lib/errors');

// Percakapan REKAAN bergaya terminal IWAKURA. Sengaja tidak meniru tampilan
// aplikasi chat dan selalu diberi label, agar tidak bisa dipakai sebagai bukti.
const LIMITS = { messages: 6, name: 20, text: 200 };
const WIDTH = 1080;
const MARGIN = 60;
const LABEL = 'PERCAKAPAN REKAAN - BUKAN CHAT ASLI';
const DEFAULT_THEME = { background: '0x041027', panel: '0x0A2D6A', accent: '0x38E7FB', text: '0xE8F6FF', muted: '0x38A7BE' };

function loadTheme(templateDir) {
  try {
    const custom = JSON.parse(fs.readFileSync(path.join(templateDir, 'fc.json'), 'utf8'));
    const valid = Object.entries(custom).filter(([key, value]) => key in DEFAULT_THEME && /^0x[0-9a-f]{6}$/i.test(value));
    return { ...DEFAULT_THEME, ...Object.fromEntries(valid) };
  } catch {
    return DEFAULT_THEME;
  }
}

/** Tiap baris: "Nama | pesan" atau "Nama: pesan" */
function parseScript(input) {
  const lines = String(input).split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  if (lines.length > LIMITS.messages) throw new UserError(`Maksimal ${LIMITS.messages} pesan.`);
  return lines.map((line) => {
    const separator = line.includes('|') ? '|' : ':';
    const index = line.indexOf(separator);
    const name = sanitize(line.slice(0, Math.max(index, 0)));
    const text = sanitize(line.slice(index + 1));
    if (index < 1 || !name || !text) throw new UserError('Format tiap baris: Nama | pesan');
    if ([...name].length > LIMITS.name) throw new UserError(`Nama maksimal ${LIMITS.name} karakter.`);
    if (/\d{5,}/.test(name.replace(/[\s+().-]/g, ''))) throw new UserError('Nama tidak boleh berupa nomor telepon.');
    if ([...text].length > LIMITS.text) throw new UserError(`Pesan maksimal ${LIMITS.text} karakter.`);
    return { name, text };
  });
}

/** Susun filter gambar. Semua teks pengguna dibaca ffmpeg dari file. */
function layout(messages, { dir, mono, theme }) {
  const filters = [];
  let counter = 0;
  const write = (value) => {
    const file = `t${counter++}.txt`;
    fs.writeFileSync(path.join(dir, file), value, 'utf8');
    return file;
  };
  const text = (value, { x = MARGIN, y, size, color }) =>
    filters.push(`drawtext=fontfile=font.ttf:textfile=${write(value)}:expansion=none:fontsize=${size}:fontcolor=${color}:x=${x}:y=${y}`);
  const box = (x, y, w, h, color) => filters.push(`drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${color}:t=fill`);

  const columns = mono ? 44 : 34;
  text('IWAKURA // TRANSMISI FIKSI', { y: 50, size: 40, color: theme.accent });
  text(LABEL, { y: 108, size: 28, color: theme.muted });
  box(MARGIN, 160, WIDTH - MARGIN * 2, 4, theme.accent);

  let y = 200;
  for (const message of messages) {
    const lines = wrap(message.text, columns);
    const height = 82 + lines.length * 46;
    box(MARGIN, y, WIDTH - MARGIN * 2, height, `${theme.panel}@0.55`);
    box(MARGIN, y, 6, height, theme.accent);
    text(`> ${message.name}`, { x: MARGIN + 30, y: y + 18, size: 32, color: theme.accent });
    lines.forEach((line, i) => text(line, { x: MARGIN + 30, y: y + 66 + i * 46, size: 34, color: theme.text }));
    y += height + 24;
  }

  const height = Math.max(y + 90, 720);
  box(MARGIN, height - 76, WIDTH - MARGIN * 2, 4, theme.accent);
  text(LABEL, { y: height - 52, size: 28, color: theme.muted });
  // Tanda air melintang di seluruh tinggi gambar, di atas isi pesan.
  for (let mark = 180; mark < height - 120; mark += 300) {
    text('FIKSI', { x: '(w-text_w)/2', y: mark, size: 220, color: `${theme.accent}@0.17` });
  }
  return { filters, height: height + (height % 2) };
}

module.exports = {
  name: 'fc',
  description: 'Chat fiksi berlabel',
  usage: 'fc Nama | pesan',
  detail: 'Gambar percakapan rekaan berlabel FIKSI. Satu baris per pesan (maks. 6).',
  category: 'creativity',
  order: 20,
  requires: ['ffmpeg', 'font'],
  timeoutMs: 0,
  parseScript,
  async run({ msg, argText, prefix, settings, jobs, ffmpeg, tools, reply }) {
    const messages = parseScript(argText);
    if (!messages.length) throw new UserError(`Contoh:\n${prefix}fc Rin | sudah makan?\nIwak | belum`);

    await jobs.run(msg.sender, async ({ dir, signal }) => {
      const { mono } = useFont(tools, dir, 'mono');
      const theme = loadTheme(settings.templateDir);
      const { filters, height } = layout(messages, { dir, mono, theme });
      const output = path.join(dir, 'chat.jpg');
      // Filter hanya berisi nama file relatif dan angka; teks pengguna ada di file.
      await ffmpeg.convert(
        ['-f', 'lavfi', '-i', `color=c=${theme.background}:s=${WIDTH}x${height}`, '-vf', filters.join(','), '-frames:v', '1', '-q:v', '3', '-update', '1', output],
        { cwd: dir, signal },
      );
      const jpegThumbnail = await ffmpeg.thumbnail(output, dir, { signal });
      await reply({ image: { url: output }, jpegThumbnail, width: WIDTH, height, caption: `> ${LABEL}` });
    });
  },
};
