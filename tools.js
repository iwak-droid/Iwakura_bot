'use strict';

const fs = require('node:fs');
const path = require('node:path');
const proc = require('./proc');
const { UserError } = require('./errors');

const TERMUX_FONTS = '/data/data/com.termux/files/usr/share/fonts/TTF';

const FONTS = {
  regular: [
    '/system/fonts/Roboto-Regular.ttf',
    '/system/fonts/DroidSans.ttf',
    `${TERMUX_FONTS}/DejaVuSans.ttf`,
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/TTF/DejaVuSans.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
    'C:/Windows/Fonts/arial.ttf',
  ],
  mono: [
    '/system/fonts/DroidSansMono.ttf',
    '/system/fonts/CutiveMono.ttf',
    `${TERMUX_FONTS}/DejaVuSansMono.ttf`,
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
    '/usr/share/fonts/TTF/DejaVuSansMono.ttf',
    'C:/Windows/Fonts/consola.ttf',
  ],
};

const HINTS = {
  ffmpeg: 'pkg install ffmpeg',
  'yt-dlp': 'pkg install python-yt-dlp',
  font: 'isi FONT_PATH di .env dengan lokasi file font .ttf',
};

/** Pemeriksaan program eksternal. Hasil "ada" disimpan; "tidak ada" diperiksa ulang. */
function createTools({ settings, exec = proc.run }) {
  const found = new Set();
  const configured = settings.tools.ffmpeg;
  const ffprobe = path.basename(configured) === configured ? 'ffprobe' : path.join(path.dirname(configured), 'ffprobe');
  const commands = { ffmpeg: [[configured, '-version'], [ffprobe, '-version']], 'yt-dlp': [[settings.tools.ytdlp, '--version']] };

  function findFont(kind = 'regular') {
    if (settings.tools.font) return fs.existsSync(settings.tools.font) ? settings.tools.font : null;
    return FONTS[kind].find((file) => fs.existsSync(file)) || null;
  }

  async function has(name) {
    if (name === 'font') return Boolean(findFont());
    if (found.has(name)) return true;
    if (!commands[name]) return false;
    try {
      for (const [command, flag] of commands[name]) await exec(command, [flag], { timeoutMs: 20_000 });
      found.add(name);
      return true;
    } catch {
      return false;
    }
  }

  async function missing(names = []) {
    const results = await Promise.all(names.map(async (name) => ((await has(name)) ? null : name)));
    return results.filter(Boolean);
  }

  return {
    has,
    missing,
    findFont,
    hint: (name) => HINTS[name] || name,
    paths: { ffmpeg: configured, ffprobe, ytdlp: settings.tools.ytdlp },
    async require(names) {
      const absent = await missing(names);
      if (absent.length) {
        throw new UserError(`Fitur ini membutuhkan ${absent.join(', ')}.\nPasang di Termux: ${absent.map((n) => HINTS[n]).join(' ; ')}`);
      }
    },
  };
}

module.exports = { createTools, FONTS };
