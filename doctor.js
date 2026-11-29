'use strict';

// Pemeriksaan lingkungan: npm run doctor
const fs = require('node:fs');
const path = require('node:path');
const { buildEnv } = require('../src/config/env');
const { loadSettings, ROOT } = require('../src/config/settings');
const { createTools } = require('../src/lib/tools');
const { loadQuotes } = require('../src/lib/quotes');
const { loadPlugins } = require('../src/core/pluginLoader');
const proc = require('../src/lib/proc');

const line = (ok, label, note = '') => console.log(`${ok ? '[ OK ]' : '[ -- ]'} ${label}${note ? `: ${note}` : ''}`);

async function main() {
  const envFile = path.join(ROOT, '.env');
  const settings = loadSettings(buildEnv({ filePath: envFile }));
  const [major] = process.versions.node.split('.').map(Number);
  let required = true;

  line(major >= 22, 'Node.js', `${process.version}${major >= 22 ? '' : ' (yt-dlp YouTube butuh 22+)'}`);
  for (const name of ['@whiskeysockets/baileys', 'qrcode-terminal']) {
    const installed = fs.existsSync(path.join(ROOT, 'node_modules', name, 'package.json'));
    required &&= installed;
    line(installed, name, installed ? '' : 'jalankan: npm install');
  }
  line(fs.existsSync(envFile), '.env', fs.existsSync(envFile) ? '' : 'salin dari .env.example');
  settings.warnings.forEach((warning) => line(false, 'konfigurasi', warning));

  const tools = createTools({ settings });
  for (const name of ['ffmpeg', 'yt-dlp', 'font']) {
    const ok = await tools.has(name);
    line(ok, name, ok ? '' : tools.hint(name));
  }
  if (await tools.has('ffmpeg')) {
    const list = async (flag) => (await proc.run(tools.paths.ffmpeg, ['-hide_banner', flag], { maxOutput: 1024 * 1024 })).stdout;
    const encoders = await list('-encoders');
    for (const encoder of ['libwebp', 'libwebp_anim', 'libmp3lame', 'libx264']) line(encoders.includes(` ${encoder} `), `ffmpeg ${encoder}`);
    line((await list('-filters')).includes(' drawtext '), 'ffmpeg drawtext');
  }

  if (await tools.has('yt-dlp')) {
    // Komponen JavaScript yt-dlp untuk YouTube (bot tidak mengunduh komponen dari internet).
    let ejs = false;
    for (const python of ['python', 'python3']) {
      ejs = await proc.run(python, ['-c', 'import yt_dlp_ejs'], { timeoutMs: 20_000 }).then(() => true, () => false);
      if (ejs) break;
    }
    line(ejs, 'yt-dlp-ejs (YouTube)', ejs ? '' : 'tidak terdeteksi; jika YouTube gagal: pkg upgrade');
  }

  const registry = loadPlugins(settings.pluginDir);
  line(!registry.errors.length, 'command', `${registry.plugins.length} dimuat${registry.errors.map((e) => `, GAGAL ${e.file}`).join('')}`);
  try {
    const quotes = await loadQuotes(settings.quotesFile);
    line(quotes.length > 0, 'quotes/quote.txt', `${quotes.length} quote`);
  } catch (error) {
    line(false, 'quotes/quote.txt', error.code || error.message);
  }
  if (!required) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
