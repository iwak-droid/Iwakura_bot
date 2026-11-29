'use strict';

// Tes command media dengan ffmpeg SUNGGUHAN. Dilewati jika ffmpeg/font tidak ada.
// Unduhan media WhatsApp dan sendMessage ditiru.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { tempDir, handlerSetup, settingsFor, USER_JID } = require('./helpers');
const { createTools } = require('../src/lib/tools');
const { readStickerMetadata, isAnimated, readChunks } = require('../src/lib/media/webp');

const hasFFmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
const hasFont = Boolean(createTools({ settings: settingsFor() }).findFont());
const options = { skip: hasFFmpeg && hasFont ? false : 'ffmpeg atau font tidak tersedia' };

const workspace = tempDir();
function make(name, args) {
  const file = path.join(workspace, name);
  if (!fs.existsSync(file)) execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args, file]);
  return fs.readFileSync(file);
}
const source = (spec) => ['-f', 'lavfi', '-i', spec];
const photo = () => make('photo.jpg', [...source('testsrc2=s=640x360'), '-frames:v', '1']);
const logo = () => make('logo.png', [...source('color=c=white:s=400x400'), '-vf', 'drawbox=x=100:y=100:w=200:h=200:color=red:t=fill', '-frames:v', '1']);
const clip = () =>
  make('clip.mp4', [...source('testsrc2=s=320x240:r=24:d=8'), '-f', 'lavfi', '-i', 'sine=d=8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest']);
const silentClip = () => make('mute.mp4', [...source('testsrc2=s=160x120:d=1'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p']);
const voice = () => make('voice.ogg', [...source('sine=d=2'), '-c:a', 'libopus']);

const media = (kind, data, extra = {}) => ({ [`${kind}Message`]: { data, fileLength: data.length, mimetype: '', ...extra } });

function setup(env = {}, overrides = {}) {
  const files = [];
  const t = handlerSetup({
    env,
    overrides,
    onSend: (content) => {
      const url = (content.image || content.video || content.audio)?.url;
      if (url) files.push(fs.readFileSync(url));
    },
  });
  let id = 0;
  const raw = (message) => ({ key: { id: `m${++id}`, remoteJid: USER_JID }, messageTimestamp: Math.floor(t.now() / 1000), message });
  const captioned = (kind, data, caption, extra) => raw(media(kind, data, { caption, ...extra }));
  const replyTo = (kind, data, text, extra) =>
    raw({ extendedTextMessage: { text, contextInfo: { stanzaId: 'q', quotedMessage: media(kind, data, extra) } } });
  const run = async (message) => {
    const result = await t.run(message);
    t.advance(5000);
    return result;
  };
  const tmpEmpty = () => !fs.existsSync(t.settings.tmpDir) || fs.readdirSync(t.settings.tmpDir).length === 0;
  return { ...t, files, captioned, replyTo, run, tmpEmpty, textMessage: t.message };
}

const canvas = (webp) => {
  const header = readChunks(webp).find((c) => c.id === 'VP8X').data;
  return [header.readUIntLE(4, 3) + 1, header.readUIntLE(7, 3) + 1];
};

test('.s dari gambar berkaption dan dari balasan: WebP 512x512 bermetadata', options, async () => {
  const t = setup({ STICKER_PACK: 'Paket Uji', STICKER_AUTHOR: 'Penguji' });
  assert.equal(await t.run(t.captioned('image', photo(), '.s')), 'ok');
  assert.equal(await t.run(t.replyTo('image', logo(), '.s')), 'ok');
  for (const { content } of t.sent) {
    assert.deepEqual(canvas(content.sticker), [512, 512]);
    assert.ok(content.sticker.length <= 100 * 1024, `${content.sticker.length}`);
    assert.equal(content.isAnimated, false);
    assert.equal(readStickerMetadata(content.sticker)['sticker-pack-name'], 'Paket Uji');
  }
  assert.ok(t.tmpEmpty());
});

test('.vs menghasilkan stiker animasi dalam batas ukuran', options, async () => {
  const t = setup();
  assert.equal(await t.run(t.replyTo('video', clip(), '.vs', { seconds: 8 })), 'ok');
  const { content } = t.sent[0];
  assert.equal(content.isAnimated, true);
  assert.ok(isAnimated(content.sticker));
  assert.deepEqual(canvas(content.sticker), [512, 512]);
  assert.ok(content.sticker.length <= 1024 * 1024);
  assert.ok(t.tmpEmpty());
});

test('validasi input media: salah jenis, terlalu panjang/besar, rusak, sekali lihat, menyamar', options, async () => {
  const t = setup({ MAX_MEDIA_MB: '1' });
  const cases = [
    [t.textMessage('.s'), /Kirim atau balas sebuah gambar/],
    [t.replyTo('sticker', photo(), '.s'), /sudah stiker/],
    [t.replyTo('video', clip(), '.vs', { seconds: 200 }), /terlalu panjang/],
    [t.replyTo('image', Buffer.alloc(2 * 1024 * 1024, 1), '.s'), /terlalu besar/],
    // ukuran yang dilaporkan palsu tetap dibatasi saat mengunduh
    [t.replyTo('image', Buffer.alloc(2 * 1024 * 1024, 1), '.hd', { fileLength: 10 }), /terlalu besar/],
    [t.replyTo('image', Buffer.from('bukan gambar sama sekali'), '.s'), /Format file tidak didukung/],
    [t.replyTo('image', Buffer.concat([photo().subarray(0, 20), Buffer.alloc(40)]), '.s'), /tidak bisa (diproses|dibaca)/],
    [t.replyTo('image', photo(), '.s', { viewOnce: true }), /sekali lihat/],
    [t.replyTo('video', Buffer.from('#EXTM3U\n#EXTINF:1,\nfile:///etc/passwd\n'), '.vs'), /Format file tidak didukung/],
  ];
  for (const [message, expected] of cases) {
    const before = t.sent.length;
    assert.equal(await t.run(message), 'ditolak', String(expected));
    assert.match(t.text(before), expected);
  }
  assert.equal(t.status.errors, 0, 'penolakan bukan error bot');
  assert.ok(t.tmpEmpty());
});

test('.brat: teks, balasan teks, teks panjang, karakter berbahaya, batas', options, async () => {
  const t = setup();
  const inputs = ['.brat halo', `.brat ${'iwakura serial experiments '.repeat(7)}`, ".brat %{pts} 'x':y=0,drawbox \\ ; [a]", '.brat satu\ndua'];
  for (const input of inputs) assert.equal(await t.run(t.textMessage(input)), 'ok', input);
  const reply = { extendedTextMessage: { text: '.brat', contextInfo: { quotedMessage: { conversation: 'dari balasan' } } } };
  assert.equal(await t.run({ ...t.textMessage(''), message: reply }), 'ok');
  assert.ok(t.sent.every(({ content }) => canvas(content.sticker)[0] === 512));
  // Pojok stiker harus putih murni (bukan abu-abu akibat rentang warna terbatas).
  const sample = path.join(workspace, 'brat.webp');
  fs.writeFileSync(sample, t.sent[0].content.sticker);
  const rgb = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', sample, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
  assert.ok(rgb[0] >= 252 && rgb[1] >= 252 && rgb[2] >= 252, `pojok ${rgb[0]},${rgb[1]},${rgb[2]}`);
  assert.equal(await t.run(t.textMessage('.brat')), 'ditolak');
  assert.equal(await t.run(t.textMessage(`.brat ${'a'.repeat(201)}`)), 'ditolak');
  assert.equal(await t.run(t.textMessage('.brat \u{1F600}\u{1F600}')), 'ditolak');
  assert.ok(t.tmpEmpty());
});

test('.fc: gambar berlabel; format dan nama nomor telepon ditolak', options, async () => {
  const t = setup();
  const script = '.fc Rin | sudah makan?\nIwak: belum, "nanti" ya; 100% \'serius\'';
  assert.equal(await t.run(t.textMessage(script)), 'ok');
  assert.match(t.sent[0].content.caption, /REKAAN - BUKAN|PERCAKAPAN REKAAN/);
  assert.equal(t.files[0].readUInt16BE(0), 0xffd8);
  const long = `.fc ${Array.from({ length: 6 }, (_, i) => `Nama${i} | ${'kata '.repeat(39)}`).join('\n')}`;
  assert.equal(await t.run(t.textMessage(long)), 'ok');
  for (const bad of ['.fc', '.fc tanpa pemisah', '.fc +62 812-3456-7890 | halo', `.fc ${'a | b\n'.repeat(7)}`]) {
    assert.equal(await t.run(t.textMessage(bad)), 'ditolak', bad);
  }
  assert.ok(t.tmpEmpty());
});

test('.hd memperbesar gambar dan menyertakan thumbnail', options, async () => {
  const t = setup();
  assert.equal(await t.run(t.captioned('image', photo(), '.hd')), 'ok');
  const { content } = t.sent[0];
  assert.deepEqual([content.width, content.height], [1280, 720]);
  assert.match(content.caption, /640x360 -> 1280x720/);
  assert.ok(content.jpegThumbnail.length > 100);
  assert.ok(t.tmpEmpty());
});

test('.rbg: latar polos jadi transparan; latar ramai ditolak', options, async () => {
  const t = setup();
  assert.equal(await t.run(t.captioned('image', logo(), '.rbg')), 'ok');
  assert.equal(t.sent[0].content.mimetype, 'image/png');
  const png = path.join(workspace, 'rbg-out.png');
  fs.writeFileSync(png, t.sent[0].content.document);
  const pixels = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', png, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 });
  const alpha = (x, y) => pixels[(y * 400 + x) * 4 + 3];
  assert.equal(alpha(5, 5), 0);
  assert.equal(alpha(200, 200), 255);
  assert.ok(t.sent[1].content.sticker);
  assert.equal(await t.run(t.captioned('image', photo(), '.rbg')), 'ditolak');
  assert.match(t.text(2), /tidak polos/);
  assert.ok(t.tmpEmpty());
});

test('.mp3 dari video dan voice note; video tanpa suara ditolak', options, async () => {
  const t = setup();
  assert.equal(await t.run(t.replyTo('video', clip(), '.mp3')), 'ok');
  assert.equal(await t.run(t.replyTo('audio', voice(), '.mp3')), 'ok');
  for (const [i, seconds] of [8, 2].entries()) {
    assert.equal(t.sent[i].content.mimetype, 'audio/mpeg');
    assert.equal(t.sent[i].content.seconds, seconds);
    assert.ok(t.files[i].length > 1000);
  }
  assert.equal(await t.run(t.replyTo('video', silentClip(), '.mp3')), 'ditolak');
  assert.match(t.text(2), /tidak memiliki audio/);
  assert.ok(t.tmpEmpty());
});

test('.sp: daftar, kirim per halaman, dan ganti metadata stiker', options, async () => {
  const stickerDir = tempDir();
  fs.mkdirSync(path.join(stickerDir, 'uji'));
  for (let i = 1; i <= 6; i += 1) fs.writeFileSync(path.join(stickerDir, 'uji', `${i}.jpg`), photo());
  const t = setup({}, { stickerDir });
  await t.run(t.textMessage('.sp'));
  assert.match(t.text(0), /`uji` \(6 stiker\)/);
  assert.equal(await t.run(t.textMessage('.sp uji')), 'ok');
  assert.equal(t.sent.filter((m) => m.content.sticker).length, 5);
  assert.match(t.sent.at(-1).content.text, /Halaman 1\/2/);
  const webp = t.sent[1].content.sticker;
  assert.equal(await t.run(t.replyTo('sticker', webp, '.sp Milikku | Saya')), 'ok');
  const meta = readStickerMetadata(t.sent.at(-1).content.sticker);
  assert.deepEqual([meta['sticker-pack-name'], meta['sticker-pack-publisher']], ['Milikku', 'Saya']);
  for (const bad of ['.sp ../..', '.sp uji 9', '.sp uji x']) assert.equal(await t.run(t.textMessage(bad)), 'ditolak', bad);
});

test('.anime: koleksi lokal, termasuk stiker WebP animasi apa adanya', options, async () => {
  const animeDir = tempDir();
  const empty = setup({}, { animeDir });
  assert.equal(await empty.run(empty.textMessage('.anime')), 'ditolak');
  assert.match(empty.text(), /Koleksi masih kosong/);

  const maker = setup();
  await maker.run(maker.replyTo('video', clip(), '.vs', { seconds: 8 }));
  fs.writeFileSync(path.join(animeDir, 'a.webp'), maker.sent[0].content.sticker);
  fs.symlinkSync('/etc/hostname', path.join(animeDir, 'jebakan.png'));
  const t = setup({}, { animeDir });
  for (let i = 0; i < 4; i += 1) assert.equal(await t.run(t.textMessage('.anime')), 'ok');
  assert.ok(t.sent.every(({ content }) => content.isAnimated));
});

test('tanpa ffmpeg: pesan pemasangan yang jelas, bukan error', async () => {
  const t = setup({ FFMPEG_PATH: '/tidak/ada/ffmpeg' });
  assert.equal(await t.run(t.captioned('image', Buffer.alloc(10), '.s')), 'ditolak');
  assert.match(t.text(), /pkg install ffmpeg/);
});

// PNG besar dengan isi seragam: kecil di disk, sangat besar saat didekode.
const hugePng = () => make('huge.png', [...source('color=c=black:s=8000x8000'), '-frames:v', '1']);

test('dimensi ekstrem ditolak (gambar dan video)', options, async () => {
  const t = setup();
  for (const command of ['.s', '.hd', '.rbg']) {
    assert.equal(await t.run(t.replyTo('document', hugePng(), command, { mimetype: 'image/png' })), 'ditolak', command);
    assert.match(t.sent.at(-1).content.text, /resolusi|Resolusi/);
  }
  const wide = make('wide.mp4', [...source('color=s=5000x2400:d=0.2'), '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p']);
  assert.equal(await t.run(t.replyTo('video', wide, '.vs', { seconds: 1 })), 'ditolak');
  assert.match(t.sent.at(-1).content.text, /Resolusi video/);
  assert.equal(t.status.errors, 0);
  assert.ok(t.tmpEmpty());
});

test('.mp3: durasi tidak tertulis tetap dibatasi', options, async () => {
  // WebM mode siaran langsung tidak mencantumkan durasi.
  const endless = make('live.webm', [...source('sine=d=75'), '-c:a', 'libopus', '-b:a', '16k', '-f', 'webm', '-live', '1']);
  const base = setup().settings.media;
  const t = setup({}, { media: { ...base, maxDurationSec: 60 } });
  assert.equal(await t.run(t.replyTo('video', endless, '.mp3')), 'ditolak');
  assert.match(t.text(), /Durasi maksimal 1 menit/);
});

test('.sp dan .anime menolak stiker berbahaya atau tidak sesuai ukuran', options, async () => {
  const header = Buffer.from('RIFF....WEBP', 'latin1');
  const chunk = Buffer.from('JUNK\0\0\0\0', 'latin1');
  const bomb = Buffer.concat([header, ...Array(5000).fill(chunk)]);
  bomb.writeUInt32LE(bomb.length - 8, 4);
  const t = setup();
  assert.equal(await t.run(t.replyTo('sticker', bomb, '.sp a|b')), 'ditolak');
  assert.equal(await t.run(t.replyTo('sticker', Buffer.alloc(2 * 1024 * 1024), '.sp a|b')), 'ditolak');
  assert.match(t.sent.at(-1).content.text, /terlalu besar/);

  const animeDir = tempDir();
  fs.writeFileSync(path.join(animeDir, 'lebar.webp'), make('lebar.webp', [...source('testsrc2=s=900x300'), '-frames:v', '1', '-c:v', 'libwebp']));
  const library = setup({}, { animeDir });
  assert.equal(await library.run(library.textMessage('.anime')), 'ok');
  assert.deepEqual(canvas(library.sent[0].content.sticker), [512, 512]);
});
