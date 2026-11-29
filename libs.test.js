'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir, tick, silent, settingsFor, handlerSetup, USER_JID } = require('./helpers');
const { serialize } = require('../src/core/serializer');
const { createJobs } = require('../src/lib/jobs');
const { createMediaSource } = require('../src/lib/mediaSource');
const { createTools } = require('../src/lib/tools');
const proc = require('../src/lib/proc');
const { sniffBuffer } = require('../src/lib/media/sniff');
const { setStickerMetadata, readStickerMetadata, isAnimated, readChunks } = require('../src/lib/media/webp');
const { removePlainBackground } = require('../src/lib/media/background');
const { sanitize, wrap } = require('../src/lib/media/text');
const { UserError } = require('../src/lib/errors');

const raw = (message) => ({ key: { id: '1', remoteJid: USER_JID }, message });

test('serializer: media langsung, dibalas, dokumen, dan sekali lihat', () => {
  const image = serialize(raw({ imageMessage: { caption: '.s', mimetype: 'image/jpeg', fileLength: { toNumber: () => 9 } } }));
  assert.deepEqual([image.media.type, image.media.size, image.media.viewOnce, image.text], ['image', 9, false, '.s']);
  const reply = serialize(
    raw({ extendedTextMessage: { text: '.vs', contextInfo: { stanzaId: 'a', quotedMessage: { ptvMessage: { seconds: 4 } } } } }),
  );
  assert.deepEqual([reply.quoted.media.type, reply.quoted.media.downloadType, reply.quoted.media.seconds], ['video', 'ptv', 4]);
  const doc = serialize(raw({ documentWithCaptionMessage: { message: { documentMessage: { caption: '.s', mimetype: 'image/png' } } } }));
  assert.equal(doc.media.type, 'document');
  for (const message of [
    { viewOnceMessageV2: { message: { imageMessage: { caption: '.s' } } } },
    { imageMessage: { caption: '.s', viewOnce: true } },
  ]) assert.equal(serialize(raw(message)).media.viewOnce, true);
  const quotedOnce = serialize(
    raw({ extendedTextMessage: { text: '.s', contextInfo: { quotedMessage: { viewOnceMessage: { message: { imageMessage: {} } } } } } }),
  );
  assert.equal(quotedOnce.quoted.media.viewOnce, true);
  assert.equal(serialize(raw({ conversation: 'x' })).media, null);
});

test('mediaSource: batas ukuran saat mengunduh dan kegagalan unduh', async () => {
  const { Readable } = require('node:stream');
  const make = (download) => createMediaSource({ maxBytes: 100, logger: silent, loadBaileys: async () => ({ downloadContentFromMessage: download }) });
  const media = { content: {}, downloadType: 'image', size: 1 };
  const dir = tempDir();
  await assert.rejects(make(async () => Readable.from([Buffer.alloc(80), Buffer.alloc(80)])).save(media, dir), /terlalu besar/);
  await assert.rejects(make(async () => { throw new Error('410'); }).save(media, dir), /gagal diunduh/);
  await assert.rejects(make(async () => Readable.from([])).save(media, dir), /kosong/);
  const file = await make(async () => Readable.from([Buffer.from('isi')])).save(media, dir);
  assert.equal(fs.readFileSync(file, 'utf8'), 'isi');
});

test('jobs: satu per satu, antrean terbatas, satu per pengguna, folder dibersihkan', async () => {
  const tmpDir = tempDir();
  const jobs = createJobs({ tmpDir, maxQueue: 1, logger: silent });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const order = [];
  const dirs = [];
  const task = (name, wait) => async ({ dir }) => {
    dirs.push(dir);
    fs.writeFileSync(path.join(dir, 'x'), 'x');
    order.push(`mulai ${name}`);
    await wait;
    order.push(`selesai ${name}`);
  };
  const first = jobs.run('a', task('a', gate));
  const queued = [];
  const second = jobs.run('b', task('b'), { onQueued: async (position) => { queued.push(position); throw new Error('gagal kirim'); } });
  await assert.rejects(jobs.run('a', task('a2')), /masih berjalan/);
  await assert.rejects(jobs.run('c', task('c')), /Antrean penuh/);
  assert.deepEqual(jobs.stats(), { running: 1, waiting: 1 });
  release();
  await Promise.all([first, second]);
  assert.deepEqual(order, ['mulai a', 'selesai a', 'mulai b', 'selesai b']);
  assert.deepEqual(queued, [1]);
  assert.ok(dirs.every((dir) => !fs.existsSync(dir)));
  assert.deepEqual(jobs.stats(), { running: 0, waiting: 0 });
});

test('jobs: batas waktu, error, shutdown, dan sisa file lama', async () => {
  const tmpDir = tempDir();
  fs.mkdirSync(path.join(tmpDir, 'job-lama'));
  fs.mkdirSync(path.join(tmpDir, 'milik-pengguna'));
  const jobs = createJobs({ tmpDir, logger: silent });
  jobs.cleanStale();
  assert.deepEqual(fs.readdirSync(tmpDir), ['milik-pengguna']);

  const sleepy = ({ signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('x'))));
  await assert.rejects(jobs.run('a', sleepy, { timeoutMs: 30 }), /batas waktu/);
  await assert.rejects(jobs.run('a', async () => { throw new Error('rusak'); }), /rusak/);
  const running = jobs.run('a', sleepy);
  const waiting = jobs.run('b', sleepy);
  const results = Promise.allSettled([running, waiting]);
  await tick(20);
  await jobs.shutdown();
  assert.ok((await results).every((r) => r.status === 'rejected' && r.reason instanceof UserError));
  await assert.rejects(jobs.run('c', sleepy), /dimatikan/);
  assert.deepEqual(fs.readdirSync(tmpDir), ['milik-pengguna']);
});

test('proses: tanpa shell, batas waktu, pembatalan, keluaran dibatasi', async () => {
  const node = process.execPath;
  const echo = await proc.run(node, ['-e', 'process.stdout.write(process.argv[1])', '$(whoami); `id` | x']);
  assert.equal(echo.stdout, '$(whoami); `id` | x');
  await assert.rejects(proc.run(node, ['-e', 'setInterval(()=>{},1000)'], { timeoutMs: 100 }), { code: 'TIMEOUT' });
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 50);
  await assert.rejects(proc.run(node, ['-e', 'setInterval(()=>{},1000)'], { signal: controller.signal }), { code: 'ABORTED' });
  await assert.rejects(proc.run(node, ['-e', 'process.exit(3)']), { code: 'EXIT', exitCode: 3 });
  await assert.rejects(proc.run('/tidak/ada', []), { code: 'ENOENT' });
  const long = await proc.run(node, ['-e', 'process.stdout.write("a".repeat(100000))'], { maxOutput: 100 });
  assert.equal(long.stdout.length, 100);
});

test('tools: alat yang hilang dilaporkan dengan cara pasang', async () => {
  const settings = settingsFor({ FFMPEG_PATH: '/x/ffmpeg', YTDLP_PATH: '/x/yt-dlp', FONT_PATH: '/x/font.ttf' });
  const tools = createTools({ settings });
  assert.deepEqual(await tools.missing(['ffmpeg', 'yt-dlp', 'font']), ['ffmpeg', 'yt-dlp', 'font']);
  await assert.rejects(tools.require(['ffmpeg']), /pkg install ffmpeg/);
});

test('sniff: hanya format media dikenal', () => {
  const pad = (...bytes) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(16)]);
  assert.equal(sniffBuffer(pad(0xff, 0xd8, 0xff)).demuxer, 'jpeg_pipe');
  assert.equal(sniffBuffer(Buffer.from('RIFF0000WEBPVP8 ')).demuxer, 'webp_pipe');
  assert.equal(sniffBuffer(Buffer.from('0000ftypisom0000')).demuxer, 'mov');
  for (const text of ['#EXTM3U\n#EXTINF:1,\n', 'ffconcat version 1.0\nfile x', '<?xml version="1.0"?><svg/>', 'abc']) {
    assert.equal(sniffBuffer(Buffer.from(text)), null);
  }
});

test('webp: metadata ditulis ulang tanpa menumpuk; file rusak ditolak', () => {
  // WebP lossless 1x1 minimal.
  const tiny = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
  const first = setStickerMetadata(tiny, { packName: 'satu', author: 'a' });
  const second = setStickerMetadata(first, { packName: 'dua "x" é', author: 'b' });
  assert.equal(readStickerMetadata(second)['sticker-pack-name'], 'dua "x" é');
  assert.equal(readChunks(second).filter((c) => c.id === 'EXIF').length, 1);
  assert.equal(second.readUInt32LE(4), second.length - 8);
  assert.equal(isAnimated(second), false);
  for (const bad of [Buffer.from('bukan webp'), tiny.subarray(0, 24), Buffer.alloc(40)]) {
    assert.throws(() => setStickerMetadata(bad, { packName: 'x', author: 'y' }), { name: 'UserError' });
  }
});

test('latar polos: hanya latar yang terhubung ke tepi yang dihapus', () => {
  const side = 20;
  const data = Buffer.alloc(side * side * 4, 255);
  const paint = (x, y, rgb) => data.set([...rgb, 255], (y * side + x) * 4);
  for (let y = 5; y < 15; y += 1) for (let x = 5; x < 15; x += 1) paint(x, y, [200, 0, 0]);
  paint(10, 10, [255, 255, 255]); // putih di dalam objek harus tetap ada
  assert.equal(removePlainBackground({ data, width: side, height: side }).ok, true);
  assert.equal(data[3], 0);
  assert.equal(data[(10 * side + 10) * 4 + 3], 255);
  const flat = Buffer.alloc(side * side * 4, 200);
  assert.equal(removePlainBackground({ data: flat, width: side, height: side }).reason, 'tanpa-objek');
});

test('teks: emoji dan kontrol dibuang; pembungkusan baris', () => {
  assert.equal(sanitize('  halo \u{1F600}\u0007 dunia‮  '), 'halo dunia');
  assert.deepEqual(wrap('satu dua tiga empat', 8), ['satu dua', 'tiga', 'empat']);
  assert.deepEqual(wrap('abcdefghij k', 4), ['abcd', 'efgh', 'ij k']);
});

test('perintah berat tidak menahan perintah lain dalam satu paket pesan', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = { name: 'lambat', description: 'd', timeoutMs: 0, run: () => gate };
  const fast = { name: 'cepat', description: 'd', run: ({ reply }) => reply('ok') };
  const registry = { plugins: [slow, fast], commands: new Map([['lambat', slow], ['cepat', fast]]), errors: [] };
  const t = handlerSetup({ registry });
  const done = t.handler.handleUpsert(t.sock, { type: 'notify', messages: [t.message('.lambat', { fromMe: true }), t.message('.cepat', { fromMe: true })] });
  await tick(30);
  assert.equal(t.sent.length, 1);
  release();
  await done;
});

test('jobs: owner didahulukan dan tidak terkena batas antrean', async () => {
  const jobs = createJobs({ tmpDir: tempDir(), maxQueue: 1, logger: silent });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const order = [];
  const task = (name, wait) => async () => { order.push(name); await wait; };
  const all = [jobs.run('a', task('a', gate)), jobs.run('b', task('b'))];
  await assert.rejects(jobs.run('c', task('c')), /Antrean penuh/);
  all.push(jobs.run('owner', task('owner'), { priority: true }));
  release();
  await Promise.all(all);
  assert.deepEqual(order, ['a', 'owner', 'b']);
});

test('ffmpeg: batas waktu menjadi pesan yang jelas', async () => {
  const { createFFmpeg } = require('../src/lib/media/ffmpeg');
  const exec = async () => { throw Object.assign(new Error('x'), { code: 'TIMEOUT' }); };
  const ffmpeg = createFFmpeg({ tools: { paths: {} }, exec });
  await assert.rejects(ffmpeg.convert([]), { name: 'UserError', message: /terlalu lama/ });
});
