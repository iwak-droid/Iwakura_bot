'use strict';

// Downloader dengan yt-dlp TIRUAN (tanpa jaringan); ffmpeg sungguhan.
// Ini tidak membuktikan bahwa platform asli bisa diunduh.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { tempDir, tick, handlerSetup, settingsFor, silent } = require('./helpers');
const { parseTarget, buildArgs, explain, download } = require('../commands/downloader/utils');
const proc = require('../src/lib/proc');

const FAKE = path.join(__dirname, 'fixtures', 'fake-ytdlp.js');
const hasFFmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const unix = process.platform !== 'win32';
const options = { skip: hasFFmpeg && unix ? false : 'butuh ffmpeg dan sistem mirip Unix' };
// Di Termux tidak ada /usr/bin/env, jadi skrip dijalankan lewat Node saat ini.
const fakeBinary = (() => {
  const file = path.join(tempDir(), 'yt-dlp');
  fs.writeFileSync(file, fs.readFileSync(FAKE, 'utf8').replace(/^#!.*\n/, `#!${process.execPath}\n`), { mode: 0o755 });
  return file;
})();

test('platform dikenali otomatis', () => {
  const cases = {
    'https://www.youtube.com/watch?v=abc': 'youtube',
    'https://youtu.be/abc?si=1': 'youtube',
    'https://m.youtube.com/shorts/abc': 'youtube',
    'https://vt.tiktok.com/ZS123/': 'tiktok',
    'https://www.instagram.com/reel/Cx_1/': 'instagram',
    'https://x.com/a/status/1': 'x',
    'https://fb.watch/abc/': 'facebook',
    'https://vimeo.com/1': 'vimeo',
    'https://soundcloud.com/a/b': 'soundcloud',
  };
  for (const [url, id] of Object.entries(cases)) assert.equal(parseTarget(`lihat ${url} ya`).platform.id, id, url);
  assert.equal(parseTarget('tanpa tautan'), null);
  assert.equal(parseTarget('file:///etc/passwd'), null);
});

test('tautan berbahaya atau tidak didukung ditolak', () => {
  const bad = [
    'https://evil.com/watch?v=1',
    'https://youtube.com.evil.com/watch?v=1',
    'https://evilyoutube.com/watch?v=1',
    'http://127.0.0.1/a',
    'http://localhost:8080/',
    'https://user:pass@youtube.com/watch?v=1',
    'https://youtube.com:8443/watch?v=1',
    'https://youtube.com@evil.com/watch?v=1',
    'https://www.youtube.com/playlist?list=1',
    'https://www.youtube.com/@channel',
    'https://www.youtube.com/embed/videoseries?list=1',
    'https://www.instagram.com/namaakun/',
    `https://youtu.be/${'a'.repeat(3000)}`,
    'https://[::1',
  ];
  for (const url of bad) assert.throws(() => parseTarget(url), { name: 'UserError' }, url);
});

test('argumen yt-dlp: aman, tanpa cookie, URL setelah "--"', () => {
  const target = parseTarget('https://youtu.be/abc');
  const args = buildArgs({ ...target, kind: 'video', settings: settingsFor() });
  assert.deepEqual(args.slice(-2), ['--', 'https://youtu.be/abc']);
  for (const flag of ['--ignore-config', '--no-cookies', '--no-cookies-from-browser', '--no-plugin-dirs', '--no-remote-components', '--no-playlist']) {
    assert.ok(args.includes(flag), flag);
  }
  assert.equal(args[args.indexOf('--use-extractors') + 1], 'default,-generic');
  assert.equal(args[args.indexOf('--max-filesize') + 1], '50M');
  assert.equal(args[args.indexOf('--js-runtimes') + 1], `node:${process.execPath}`);
  assert.ok(!args.some((a) => /^--(cookies$|username|password|exec|external-downloader|geo-bypass$)/.test(a)));
  const audio = buildArgs({ ...parseTarget('https://vimeo.com/1'), kind: 'mp3', settings: settingsFor() });
  assert.ok(audio.includes('-x') && audio.includes('mp3') && !audio.includes('--js-runtimes'));
});

test('pesan kegagalan diklasifikasikan', () => {
  assert.match(explain('ERROR: Unsupported URL: x'), /tidak didukung/);
  assert.match(explain('ERROR: Unable to download webpage: <urlopen error timed out>'), /Koneksi/);
  assert.match(explain('ERROR: Unable to download webpage: HTTP Error 404: Not Found'), /tidak tersedia/);
  assert.match(explain('ERROR: apa saja'), /Unduhan gagal/);
});

test('yt-dlp belum terpasang: pesan pemasangan', options, async () => {
  const t = handlerSetup({ env: { YTDLP_PATH: '/tidak/ada' } });
  for (const command of ['.dl https://youtu.be/abc', '.mp3 https://youtu.be/abc']) {
    assert.equal(await t.run(t.message(command)), 'ditolak');
    t.advance(5000);
    assert.match(t.sent.at(-1).content.text, /pkg install python-yt-dlp/);
  }
});

function setup(env = {}) {
  const log = path.join(tempDir(), 'args.log');
  process.env.FAKE_YTDLP_LOG = log;
  const files = [];
  const t = handlerSetup({
    env: { YTDLP_PATH: fakeBinary, ...env },
    onSend: (content) => {
      const url = (content.video || content.audio)?.url;
      if (url) files.push({ path: url, data: fs.readFileSync(url) });
    },
  });
  const ask = async (text) => {
    const result = await t.run(t.message(text));
    t.advance(5000);
    return result;
  };
  const tmpEmpty = () => !fs.existsSync(t.settings.tmpDir) || fs.readdirSync(t.settings.tmpDir).length === 0;
  const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse) : []);
  return { ...t, ask, files, tmpEmpty, calls };
}
const link = (scenario) => `https://www.youtube.com/watch?v=${scenario}`;

test('.dl mengirim MP4 lalu membersihkan file sementara', options, async () => {
  const t = setup();
  assert.equal(await t.ask(`.dl ${link('ok')}`), 'ok');
  const { content } = t.sent.at(-1);
  assert.equal(content.mimetype, 'video/mp4');
  assert.equal(content.seconds, 2);
  assert.ok(content.jpegThumbnail && t.files[0].data.length > 1000);
  assert.ok(!fs.existsSync(t.files[0].path));
  assert.ok(t.tmpEmpty());
});

test('.dl mengonversi codec yang tidak didukung WhatsApp menjadi H.264', options, async () => {
  const t = setup();
  assert.equal(await t.ask(`.dl ${link('vp9')}`), 'ok');
  assert.ok(t.files[0].path.endsWith('playable.mp4'));
  assert.ok(t.files[0].data.includes(Buffer.from('avc1')));
});

test('.dl mengonversi video berlebar ganjil', options, async () => {
  const t = setup();
  assert.equal(await t.ask(`.dl ${link('odd')}`), 'ok');
  assert.equal(t.sent.at(-1).content.width % 2, 0);
});

test('.mp3 dari tautan', options, async () => {
  const t = setup();
  assert.equal(await t.ask(`.mp3 ${link('ok')}`), 'ok');
  const { content } = t.sent.at(-1);
  assert.equal(content.mimetype, 'audio/mpeg');
  assert.equal(content.seconds, 3);
});

test('kegagalan downloader memberi pesan jelas tanpa menjatuhkan bot', options, async () => {
  const t = setup({ MAX_DOWNLOAD_MB: '5' });
  const cases = {
    private: /login atau bersifat privat/,
    age: /dibatasi usia/,
    bot: /membatasi permintaan/,
    gone: /tidak tersedia/,
    drm: /DRM/,
    old: /terlalu lama/,
    big: /terlalu besar/,
    huge: /terlalu besar/,
    long: /durasi lebih dari 15 menit/,
    audioonly: /tidak berisi video/,
  };
  for (const [scenario, expected] of Object.entries(cases)) {
    assert.equal(await t.ask(`.dl ${link(scenario)}`), 'ditolak', scenario);
    assert.match(t.sent.at(-1).content.text, expected, scenario);
  }
  assert.equal(t.status.errors, 0);
  assert.ok(t.tmpEmpty());
});

test('input pengguna tidak pernah menjadi opsi atau perintah shell', options, async () => {
  const t = setup();
  const marker = path.join(tempDir(), 'tercemar');
  await t.ask(`.dl --exec touch ${marker} https://youtu.be/x?v=ok;touch${marker}`);
  await t.ask(`.dl https://www.youtube.com/watch?v=ok&x=$(touch\${IFS}${marker})`);
  assert.ok(!fs.existsSync(marker));
  for (const args of t.calls()) {
    assert.ok(!args.includes('--exec'));
    assert.equal(args.indexOf('--'), args.length - 2);
  }
});

test('unduhan yang membengkak dihentikan beserta anak prosesnya', options, async () => {
  const dir = tempDir();
  const pidFile = path.join(tempDir(), 'pid');
  process.env.FAKE_YTDLP_PID = pidFile;
  const settings = settingsFor({ MAX_DOWNLOAD_MB: '5' });
  await assert.rejects(
    download({
      ...parseTarget(link('flood')), kind: 'video', dir, settings, logger: silent,
      tools: { paths: { ytdlp: fakeBinary } },
      exec: (command, args, opts) => proc.run(command, args, { ...opts, watchMs: 100 }),
    }),
    /terlalu besar/,
  );
  const pid = Number(fs.readFileSync(pidFile, 'utf8'));
  await tick(200);
  const alive = () => {
    try {
      // Zombie (sudah mati, menunggu dipungut) dianggap mati.
      return !/\) Z /.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8'));
    } catch {
      return false;
    }
  };
  assert.equal(alive(), false);
});
