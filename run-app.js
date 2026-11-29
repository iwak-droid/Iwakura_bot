'use strict';

// Dipakai shutdown.test.js: menjalankan aplikasi utuh dengan Baileys tiruan.
const path = require('node:path');
const { fakeBaileys, settingsFor, silent } = require('../helpers');
const { createApp } = require('../../src/core/app');

const dir = process.argv[2];
const settings = {
  ...settingsFor({ SESSION_DIR: path.join(dir, 'sessions') }),
  databasePath: path.join(dir, 'db.json'),
};
const baileys = fakeBaileys({ creds: { me: { id: 'a' }, account: {} }, writeDelayMs: 150 });
const app = createApp({
  settings,
  logger: silent,
  exit: (code) => process.exit(code),
  connectionOptions: { loadBaileys: async () => baileys },
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => app.shutdown(0));

app.start().then(() => {
  // Penulisan creds masih berjalan ketika sinyal datang.
  const { creds } = baileys.log.configs[0].auth;
  creds.runs = (creds.runs || 0) + 1;
  baileys.log.sockets[0].ev.emit('creds.update', {});
  process.stdout.write('READY\n');
});
