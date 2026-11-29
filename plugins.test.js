'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { PLUGIN_DIR, silent, tempDir, handlerSetup } = require('./helpers');
const { loadPlugins } = require('../src/core/pluginLoader');
const brand = require('../src/config/brand');

// Daftar command resmi, dalam urutan tampil di menu.
const NAMES = [
  's', 'vs', 'as', 'sp', 'anime', 'brat', 'hd', 'rbg', 'dl', 'mp3',
  'fc', 'q', 'ai',
  'game',
  'menu', 'help', 'ping', 'runtime', 'status', 'info', 'owner',
];
const SYSTEM = ['help', 'info', 'menu', 'owner', 'ping', 'runtime', 'status'];

test('hanya command resmi yang terdaftar, berurutan, dengan alias lama', () => {
  const { plugins, commands, errors } = loadPlugins(PLUGIN_DIR, silent);
  assert.deepEqual(errors, []);
  assert.deepEqual(plugins.map((p) => p.name), NAMES);
  assert.deepEqual([...commands.keys()].sort(), [...NAMES, 'uptime', 'about'].sort());
  assert.equal(commands.get('uptime').name, 'runtime');
  assert.equal(commands.get('about').name, 'info');
  assert.ok(plugins.every((p) => p.category && p.description));
});

test('plugin rusak, tidak valid, dan duplikat dilewati', () => {
  const dir = tempDir();
  const write = (file, code) => fs.writeFileSync(path.join(dir, file), code);
  write('a.js', "module.exports={name:'a',description:'d',run(){}}");
  write('b.js', "module.exports={name:'a',description:'d',run(){}}");
  write('c.js', 'syntax error(');
  write('d.js', 'module.exports={}');
  write('e.js', "module.exports={name:'e',description:'d',category:5,run(){}}");
  write('f.js', "module.exports={name:'f',description:'d',aliases:['f'],run(){}}");
  write('g.js', "throw new Error('saat dimuat')");
  write('catatan.txt', 'abaikan');
  const result = loadPlugins(dir, silent);
  assert.equal(result.plugins.length, 1);
  assert.equal(result.errors.length, 6);
});

for (const name of [...SYSTEM, 'uptime', 'about', 'help ping', 'help dl', 'ai', 'as', 'game', 'q', 'sp']) {
  test(`command .${name} membalas dengan identitas IWAKURA`, async () => {
    const t = handlerSetup();
    assert.equal(await t.run(t.message(`.${name}`)), 'ok');
    const output = name === 'ping' ? t.text(1) : t.text(0);
    assert.match(output, /\*I W A K U R A\*/);
    assert.ok(output.includes(brand.tagline));
    assert.ok(output.trimEnd().endsWith(`v${brand.version}`));
    assert.doesNotMatch(output, /\p{Extended_Pictographic}/u, 'tanpa emoji');
    assert.ok(!output.startsWith('.'), 'balasan tidak boleh terbaca sebagai command');
    assert.doesNotMatch(output, /undefined|NaN|\[object/);
  });
}

test('.menu mengirim banner asli beserta thumbnail', async () => {
  const t = handlerSetup();
  await t.run(t.message('.menu'));
  const { content } = t.sent[0];
  assert.deepEqual(content.image, fs.readFileSync(brand.assets.menuBanner));
  assert.ok(content.caption.length <= 1024, `caption ${content.caption.length}`);
  assert.ok(content.jpegThumbnail.length > 100);
  for (const command of NAMES) assert.ok(content.caption.includes(`\`.${command}\``), command);
});

test('.menu jatuh ke teks jika gambar gagal atau dimatikan', async () => {
  const failing = handlerSetup({ failSend: (content) => Boolean(content.image) });
  assert.equal(await failing.run(failing.message('.menu')), 'ok');
  assert.match(failing.sent[0].content.text, /COMMAND INTERFACE/);

  const off = handlerSetup({ env: { MENU_BANNER: 'false' } });
  await off.run(off.message('.menu'));
  assert.equal(off.sent[0].content.image, undefined);
});

test('menu dan help mengikuti prefix', async () => {
  const t = handlerSetup({ env: { PREFIX: '!' } });
  await t.run(t.message('!help !ping'));
  assert.match(t.text(), /Format : !ping/);
});

test('.help untuk perintah tak dikenal', async () => {
  const t = handlerSetup();
  await t.run(t.message('.help zzz'));
  assert.match(t.text(), /tidak ditemukan/);
});

test('.ping mengedit pesan awal; jika gagal mengirim pesan baru', async () => {
  const t = handlerSetup();
  await t.run(t.message('.ping'));
  assert.equal(t.sent[1].content.edit.id, 'out-1');
  const noEdit = handlerSetup({ failSend: (content) => Boolean(content.edit) });
  assert.equal(await noEdit.run(noEdit.message('.ping')), 'ok');
  assert.match(noEdit.sent[1].content.text, /PONG/);
});

test('.owner: kartu kontak dan nomor kosong', async () => {
  const t = handlerSetup();
  await t.run(t.message('.owner'));
  assert.match(t.sent[1].content.contacts.contacts[0].vcard, /waid=6281234567890/);
  const empty = handlerSetup({ env: { OWNER_NUMBER: '' } });
  await empty.run(empty.message('.owner'));
  assert.equal(empty.sent.length, 1);
  assert.match(empty.text(), /belum dikonfigurasi/);
});

test('.status tidak membocorkan nomor dan menandai kondisi menurun', async () => {
  const t = handlerSetup();
  t.status.state = 'reconnecting';
  await t.run(t.message('.status'));
  assert.match(t.text(), /SYSTEM DEGRADED/);
  assert.doesNotMatch(t.text(), /628/);
});

test('nama pengguna tidak bisa merusak format', async () => {
  const t = handlerSetup({ env: { MENU_BANNER: 'false' } });
  await t.run(t.message('.menu', {}, { pushName: '*x*\n> palsu' }));
  assert.match(t.text(), /Nama : x > palsu/);
});

test('.menu: kategori, versi, info pengguna, dan penanda belum tersedia', async () => {
  const t = handlerSetup({ env: { MENU_BANNER: 'false' } });
  await t.run(t.message('.menu'));
  const output = t.text();
  const order = ['USER', 'BOT', 'MEDIA & STICKER', 'CREATIVITY', 'ENTERTAINMENT', 'SYSTEM'].map((title) => output.indexOf(`┌ *${title}*`));
  assert.ok(order.every((position, i) => position > (order[i - 1] ?? -1)), order.join());
  assert.match(output, /Nama : Budi/);
  assert.match(output, /Akses : pengguna/);
  assert.match(output, /`\.as` [^\n]*○/);
  assert.match(output, /`\.ai` [^\n]*○/);
  assert.doesNotMatch(output, /`\.q` [^\n]*○/);
});

test('.menu menandai command yang alatnya belum terpasang', async () => {
  const t = handlerSetup({ env: { MENU_BANNER: 'false', YTDLP_PATH: '/tidak/ada/yt-dlp' } });
  await t.run(t.message('.menu'));
  assert.match(t.text(), /`\.dl` [^\n]*○/);
  assert.doesNotMatch(t.text(), /`\.q` [^\n]*○/);
});

test('.owner menampilkan nama lain dari konfigurasi', async () => {
  const t = handlerSetup();
  await t.run(t.message('.owner'));
  assert.match(t.text(), /Nama lain : IWAKURA/);
  const hidden = handlerSetup({ env: { OWNER_ALIAS: '' } });
  await hidden.run(hidden.message('.owner'));
  assert.doesNotMatch(hidden.text(), /Nama lain/);
});

test('.ai dan .as jujur belum tersedia', async () => {
  const t = handlerSetup();
  for (const command of ['.ai halo', '.as']) {
    await t.run(t.message(command));
    t.advance(5000);
  }
  assert.match(t.text(0), /Belum tersedia/);
  assert.match(t.text(1), /Belum tersedia/);
});

test('modul internal tidak menjadi command; subfolder dimuat; satu file rusak terisolasi', () => {
  const dir = tempDir();
  fs.mkdirSync(path.join(dir, 'satu', 'dua'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'satu', 'dua', 'a.js'), "module.exports={name:'a',description:'d',run(){}}");
  fs.writeFileSync(path.join(dir, 'satu', 'bantu.js'), 'module.exports={internal:true}');
  fs.writeFileSync(path.join(dir, 'satu', 'rusak.js'), "require('modul-yang-tidak-ada')");
  const result = loadPlugins(dir, silent);
  assert.deepEqual(result.plugins.map((p) => p.name), ['a']);
  assert.deepEqual(result.errors.map((e) => e.file), ['satu/rusak.js']);
});
