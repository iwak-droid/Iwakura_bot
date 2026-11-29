'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { silent, tempDir, tick, fakeBaileys } = require('./helpers');
const { createSessionStore, isIncompletePairing, isPaired } = require('../src/lib/session');
const { acquireLock, lockPath } = require('../src/lib/processLock');
const files = require('../src/lib/sessionFiles');

const PAIRED = { me: { id: 'a' }, account: { x: 1 } };
const readCreds = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'creds.json'), 'utf8'));
const write = (dir, name, data) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), typeof data === 'string' ? data : JSON.stringify(data));
};

test('klasifikasi kredensial', () => {
  assert.equal(isIncompletePairing({ me: {}, registered: false }), true);
  assert.equal(isIncompletePairing(PAIRED), false);
  assert.equal(isIncompletePairing({}), false);
  assert.equal(isPaired(PAIRED), true);
  assert.equal(isPaired({ me: {} }), false);
});

test('sesi bertahan setelah restart dan cadangan creds dibuat', async () => {
  const dir = tempDir();
  const baileys = fakeBaileys({ creds: PAIRED });
  const first = createSessionStore({ dir, logger: silent });
  const auth = await first.open(baileys);
  auth.saveCreds();
  assert.equal(await first.drain(), true);
  assert.ok(fs.existsSync(path.join(dir, 'creds.backup.json')));
  const again = await createSessionStore({ dir, logger: silent }).open(fakeBaileys());
  assert.deepEqual(again.state.creds.account, { x: 1 });
});

test('drain menunggu penulisan creds dan kunci', async () => {
  const dir = tempDir();
  const store = createSessionStore({ dir, logger: silent });
  const auth = await store.open(fakeBaileys({ creds: PAIRED, writeDelayMs: 30 }));
  auth.saveCreds();
  auth.state.keys.set({ k: 1 });
  assert.equal(await store.drain(), true);
  assert.ok(fs.existsSync(path.join(dir, 'creds.json')));
  assert.ok(fs.existsSync(path.join(dir, 'keys.json')));
});

test('drain melaporkan batas waktu', async () => {
  const store = createSessionStore({ dir: tempDir(), logger: silent });
  (await store.open(fakeBaileys({ writeDelayMs: 100 }))).saveCreds();
  assert.equal(await store.drain(5), false);
  await tick(120);
});

test('creds dari pembukaan lama tidak menimpa yang baru', async () => {
  const dir = tempDir();
  const store = createSessionStore({ dir, logger: silent });
  const old = await store.open(fakeBaileys({ creds: { marker: 'lama' } }));
  const fresh = await store.open(fakeBaileys({ creds: { marker: 'baru' } }));
  fresh.saveCreds();
  old.saveCreds();
  await store.drain();
  assert.equal(readCreds(dir).marker, 'baru');
});

test('creds.json terpotong dipulihkan dari cadangan', async () => {
  const dir = tempDir();
  write(dir, 'creds.backup.json', PAIRED);
  write(dir, 'creds.json', '{"me":');
  const auth = await createSessionStore({ dir, logger: silent }).open(fakeBaileys());
  assert.deepEqual(auth.state.creds.account, { x: 1 });
  assert.ok(fs.readdirSync(dir).some((f) => f.startsWith('creds.corrupt-')));
});

test('creds.json rusak tanpa cadangan: berhenti, file dibiarkan', async () => {
  const dir = tempDir();
  write(dir, 'creds.json', '');
  await assert.rejects(createSessionStore({ dir, logger: silent }).open(fakeBaileys()), { code: 'ESESSIONCORRUPT' });
  assert.equal(fs.readFileSync(path.join(dir, 'creds.json'), 'utf8'), '');
});

test('kunci: proses lain yang hidup ditolak, kunci basi diambil alih', async () => {
  const file = lockPath(tempDir());
  const child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)']);
  await new Promise((resolve) => child.once('spawn', resolve));
  await tick(100);
  fs.writeFileSync(file, JSON.stringify({ pid: child.pid }));
  assert.throws(() => acquireLock(file), { code: 'ESESSIONLOCKED' });
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGKILL');
  await exited;
  const lock = acquireLock(file);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).pid, process.pid);
  lock.release();
  assert.equal(fs.existsSync(file), false);
});

test('kunci rusak diabaikan; release tidak menghapus kunci milik lain', () => {
  const file = lockPath(tempDir());
  fs.writeFileSync(file, 'sampah');
  const lock = acquireLock(file);
  fs.writeFileSync(file, JSON.stringify({ pid: 1 }));
  lock.release();
  assert.equal(fs.existsSync(file), true);
});

test('backup, reset, restore', () => {
  const dir = path.join(tempDir(), 'sessions');
  const backups = path.join(tempDir(), 'backups');
  assert.equal(files.describeSession(dir).state, 'kosong');
  assert.throws(() => files.backupSession(dir, backups), /Tidak ada sesi/);
  write(dir, 'creds.json', PAIRED);
  write(dir, 'pre-key-1.json', { a: 1 });
  write(dir, '.gitkeep', '');
  const name = files.backupSession(dir, backups);
  const reset = files.resetSession(dir, backups);
  assert.equal(files.describeSession(dir).state, 'kosong');
  assert.ok(fs.existsSync(path.join(dir, '.gitkeep')));
  assert.ok(fs.existsSync(path.join(backups, reset, 'creds.json')), 'reset tidak menghapus permanen');
  assert.equal(files.restoreSession(dir, backups).name, name);
  assert.match(files.describeSession(dir).state, /^tertaut/);
  assert.ok(files.restoreSession(dir, backups, reset).saved);
  assert.throws(() => files.restoreSession(dir, backups, '../..'), /tidak ditemukan/);
});

test('CLI sesi berjalan', () => {
  const script = path.join(__dirname, '..', 'scripts', 'session.js');
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  assert.match(run().stdout, /Penggunaan/);
  const status = run('status');
  assert.equal(status.status, 0);
  assert.match(status.stdout, /Sesi:/);
});
