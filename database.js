'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { timestamp } = require('./format');

const MAX_RECENT = 300;
const MAX_USERS = 5000;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);

/** Rapikan data dari disk (termasuk skema v1.0.0) menjadi skema saat ini. */
function normalize(raw) {
  if (!isObject(raw)) throw new SyntaxError('isi database bukan objek');
  const users = {};
  for (const [id, user] of Object.entries(isObject(raw.users) ? raw.users : {})) {
    if (isObject(user)) users[id] = { ...user, commands: count(user.commands) };
  }
  const stats = isObject(raw.stats) ? raw.stats : {};
  return {
    ...raw,
    meta: { ...(isObject(raw.meta) ? raw.meta : {}), schema: 2 },
    stats: { ...stats, commandsExecuted: count(stats.commandsExecuted), starts: count(stats.starts) },
    users,
    recent: Array.isArray(raw.recent) ? raw.recent.filter((id) => typeof id === 'string').slice(-MAX_RECENT) : [],
  };
}

/** Baca satu file. Kembalikan null jika tidak ada, lempar SyntaxError jika rusak. */
function readData(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error; // izin/IO: jangan anggap rusak, jangan ditimpa
  }
  return normalize(JSON.parse(text));
}

function writeDurable(file, text) {
  const temp = `${file}.${process.pid}.tmp`;
  const handle = fs.openSync(temp, 'w', 0o600);
  try {
    fs.writeFileSync(handle, text, 'utf8');
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  fs.renameSync(temp, file);
}

/**
 * Database JSON: data di memori, ditulis atomik, dengan satu cadangan (.bak)
 * berisi versi baik sebelumnya.
 */
function createDatabase({ filePath, logger, saveDelayMs = 1000 }) {
  const backupPath = `${filePath}.bak`;
  let timer = null;
  let dirty = false;

  function load() {
    try {
      const data = readData(filePath);
      if (data) return { data, isNew: false };
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      const quarantine = `${filePath}.corrupt-${timestamp()}`;
      fs.renameSync(filePath, quarantine);
      logger?.warn(`Database rusak. File asli disimpan sebagai ${path.basename(quarantine)}.`);
    }
    try {
      const backup = readData(backupPath);
      if (backup) {
        logger?.warn('Database dipulihkan dari cadangan .bak');
        return { data: backup, isNew: true };
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      logger?.warn('Cadangan database juga rusak. Membuat database baru.');
    }
    return { data: normalize({}), isNew: true };
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const { data, isNew } = load();
  const recent = new Set(data.recent);

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!dirty) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    let previous = null;
    try {
      if (readData(filePath)) previous = fs.readFileSync(filePath, 'utf8');
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    if (previous !== null) writeDurable(backupPath, previous);
    writeDurable(filePath, `${JSON.stringify(data, null, 2)}\n`);
    dirty = false;
  }

  function scheduleSave() {
    dirty = true;
    if (timer) return;
    timer = setTimeout(() => {
      try {
        flush();
      } catch (error) {
        logger?.error(`Gagal menyimpan database: ${error.message}`);
      }
    }, saveDelayMs);
    timer.unref?.();
  }

  if (isNew) {
    dirty = true;
    flush();
  }

  return {
    data,
    flush,
    recordStart() {
      data.stats.starts += 1;
      scheduleSave();
    },
    recordCommand(userId, name) {
      const now = new Date().toISOString();
      if (!Object.hasOwn(data.users, userId)) {
        const ids = Object.keys(data.users);
        if (ids.length >= MAX_USERS) delete data.users[ids[0]];
        data.users[userId] = { firstSeen: now, commands: 0 };
      }
      const user = data.users[userId];
      user.name = name || user.name || '';
      user.lastSeen = now;
      user.commands += 1;
      data.stats.commandsExecuted += 1;
      scheduleSave();
    },
    /** ID pesan yang sudah diproses, agar tidak dijalankan ulang setelah restart. */
    hasProcessed: (id) => recent.has(id),
    markProcessed(id) {
      recent.add(id);
      if (recent.size > MAX_RECENT) recent.delete(recent.values().next().value);
      data.recent = [...recent];
      scheduleSave();
    },
  };
}

module.exports = { createDatabase };
