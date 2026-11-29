'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { loadSettings } = require('../src/config/settings');
const { createDatabase } = require('../src/lib/database');
const { createHandler } = require('../src/core/handler');
const { loadPlugins } = require('../src/core/pluginLoader');
const { createAI } = require('../src/lib/ai');
const { createServices } = require('../src/core/app');
const { Readable } = require('node:stream');

const PLUGIN_DIR = path.join(__dirname, '..', 'commands');
const OWNER = '6281234567890';
const USER_JID = '6289999999999@s.whatsapp.net';

const silent = { debug() {}, info() {}, warn() {}, error() {}, fatal() {}, trace() {} };

/** Logger yang menyimpan semua baris untuk diperiksa. */
function recorder() {
  const lines = [];
  const logger = Object.fromEntries(
    ['trace', 'debug', 'info', 'warn', 'error', 'fatal'].map((level) => [level, (m) => lines.push(`${level} ${m}`)]),
  );
  return { logger, lines, text: () => lines.join('\n') };
}

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'iwakura-'));
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function settingsFor(env = {}) {
  return loadSettings({ OWNER_NUMBER: OWNER, OWNER_NAME: 'Tester', ...env });
}

const newStatus = () => ({
  state: 'online', startedAt: Date.now(), connectedAt: Date.now() - 5000, lastUpsertAt: null,
  lastDisconnect: null, reconnects: 0, inbound: 0, commands: 0, errors: 0,
});

/** Unduhan media tiruan: "isi" media adalah Buffer pada content.data. */
const fakeMediaBaileys = async () => ({
  downloadContentFromMessage: async (content) => Readable.from([content.data || Buffer.alloc(0)]),
});

/**
 * Handler lengkap dengan socket tiruan dan jam yang bisa dimajukan.
 * Layanan media memakai program sungguhan (ffmpeg) dan folder sementara.
 */
function handlerSetup({ env, registry, logger = silent, failSend, dbPath, timeoutMs, overrides = {}, onSend } = {}) {
  const sent = [];
  let outId = 0;
  const sock = {
    user: { id: '6280000000000:1@s.whatsapp.net', lid: '111:1@lid' },
    async sendMessage(jid, content, options) {
      if (failSend?.(content)) throw new Error('kirim gagal');
      sent.push({ jid, content, options });
      // File sementara dihapus setelah perintah selesai, jadi dibaca saat dikirim.
      await onSend?.(content, sent.at(-1));
      return { key: { id: `out-${++outId}`, remoteJid: jid, fromMe: true } };
    },
  };
  const db = createDatabase({ filePath: dbPath || path.join(tempDir(), 'db.json'), logger: silent });
  const status = newStatus();
  let clock = 1_800_000_000_000;
  const base = settingsFor(env);
  const settings = { ...base, tmpDir: tempDir(), ...(timeoutMs ? { pluginTimeoutMs: timeoutMs } : {}), ...overrides };
  const services = createServices({ settings, logger, loadBaileys: fakeMediaBaileys });
  const handler = createHandler({
    settings, registry: registry || loadPlugins(PLUGIN_DIR, silent), db, logger, ai: createAI(), status, services, now: () => clock,
  });
  let counter = 0;
  const message = (text, key = {}, extra = {}) => ({
    key: { id: `in-${++counter}`, remoteJid: USER_JID, ...key },
    pushName: 'Budi',
    messageTimestamp: Math.floor(clock / 1000),
    message: { conversation: text },
    ...extra,
  });
  const send = (raw, type = 'notify') => handler.handleUpsert(sock, { type, messages: [raw] });
  const run = (raw, type = 'notify') => handler.handleMessage(sock, raw, type);
  const text = (index = 0) => sent[index].content.text ?? sent[index].content.caption;
  return { sock, sent, db, status, handler, settings, services, message, send, run, text, now: () => clock, advance: (ms) => { clock += ms; } };
}

/** Baileys tiruan. useMultiFileAuthState menulis file sungguhan di folder sesi. */
function fakeBaileys({ creds: initial = {}, writeDelayMs = 0 } = {}) {
  const log = { sockets: [], configs: [], pairing: [], ended: 0, saves: 0 };
  const api = {
    log,
    default(config) {
      const ev = new EventEmitter();
      let buffering = false;
      ev.isBuffering = () => buffering;
      ev.setBuffering = (value) => { buffering = value; };
      ev.flushed = 0;
      ev.flush = () => { ev.flushed += 1; buffering = false; };
      const sock = {
        ev,
        user: { id: '6280000000000@s.whatsapp.net' },
        sent: [],
        async sendMessage(jid, content) {
          this.sent.push({ jid, content });
          const id = `S${this.sent.length}`;
          return { key: { id, remoteJid: jid, fromMe: true }, message: { conversation: id } };
        },
        async requestPairingCode(number) {
          log.pairing.push(number);
          config.auth.creds.me = { id: `${number}@s.whatsapp.net` };
          config.auth.creds.pairingCode = 'ABCD1234';
          ev.emit('creds.update', {});
          return 'ABCD1234';
        },
        end() { log.ended += 1; },
      };
      log.sockets.push(sock);
      log.configs.push(config);
      return sock;
    },
    async useMultiFileAuthState(dir) {
      const file = path.join(dir, 'creds.json');
      const creds = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { registered: false, ...initial };
      return {
        state: {
          creds,
          keys: {
            get: async () => ({}),
            set: async (data) => {
              await tick(writeDelayMs);
              fs.writeFileSync(path.join(dir, 'keys.json'), JSON.stringify(data));
            },
          },
        },
        saveCreds: async () => {
          await tick(writeDelayMs);
          log.saves += 1;
          fs.writeFileSync(file, JSON.stringify(creds));
        },
      };
    },
    makeCacheableSignalKeyStore: (keys) => keys,
    fetchLatestBaileysVersion: async () => ({ version: [2, 3000, 1], isLatest: true }),
    Browsers: { macOS: (name) => ['Mac OS', name, '1'] },
  };
  return api;
}

module.exports = {
  PLUGIN_DIR, OWNER, USER_JID, silent, recorder, tempDir, tick, settingsFor, newStatus, handlerSetup, fakeBaileys,
};
