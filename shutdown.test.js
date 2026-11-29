'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { silent, tempDir, tick } = require('./helpers');
const { createShutdown } = require('../src/core/shutdown');

test('langkah berurutan, sekali saja, tetap lanjut saat gagal', async () => {
  const order = [];
  const exits = [];
  const shutdown = createShutdown({
    logger: silent,
    exit: (code) => exits.push(code),
    steps: [
      { name: 'a', run: async () => { await tick(10); order.push('a'); } },
      { name: 'b', run: () => { throw new Error('x'); } },
      { name: 'c', run: () => order.push('c') },
    ],
  });
  await Promise.all([shutdown(0), shutdown(0)]);
  assert.deepEqual(order, ['a', 'c']);
  assert.deepEqual(exits, [1]);
});

test('langkah macet dipaksa keluar', async () => {
  let resolveExit;
  const exited = new Promise((resolve) => { resolveExit = resolve; });
  const keep = setTimeout(() => {}, 1000);
  createShutdown({ logger: silent, exit: resolveExit, timeoutMs: 20, steps: [{ name: 'macet', run: () => new Promise(() => {}) }] })();
  assert.equal(await exited, 1);
  clearTimeout(keep);
});

// Proses sungguhan dengan Baileys tiruan: sinyal -> sesi tersimpan, kunci dilepas.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  test(`proses nyata: ${signal} menutup dengan aman, lalu bisa dijalankan lagi`, { skip: process.platform === 'win32' }, async () => {
    const dir = tempDir();
    const runOnce = async () => {
      const child = spawn(process.execPath, [path.join(__dirname, 'fixtures', 'run-app.js'), dir]);
      let output = '';
      const ready = new Promise((resolve, reject) => {
        child.stdout.on('data', (chunk) => { output += chunk; if (output.includes('READY')) resolve(); });
        child.stderr.on('data', (chunk) => { output += chunk; });
        child.once('exit', () => reject(new Error(output)));
      });
      await ready;
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill(signal);
      child.kill(signal); // sinyal ganda (npm meneruskan sinyal) harus aman
      return { code: await exited, output };
    };

    for (const round of [1, 2]) {
      const { code, output } = await runOnce();
      assert.equal(code, 0, output);
      assert.equal(fs.existsSync(path.join(dir, 'sessions', '.iwakura.lock')), false);
      const creds = JSON.parse(fs.readFileSync(path.join(dir, 'sessions', 'creds.json'), 'utf8'));
      assert.equal(creds.runs, round, 'creds dipertahankan dan tersimpan');
      const db = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
      assert.equal(db.stats.starts, round);
    }
  });
}
