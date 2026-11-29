'use strict';

const util = require('node:util');
const { redact } = require('./redact');

const WEIGHT = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60, silent: 100 };
// Palet biru/cyan (ANSI 256) mengikuti banner; kuning/merah hanya untuk masalah.
const COLOR = { trace: '38;5;60', debug: '38;5;68', info: '38;5;87', warn: '38;5;221', error: '38;5;203', fatal: '38;5;203' };
const LEVELS = Object.keys(COLOR);

function createLogger({ level = 'info', scope = 'IWAKURA', stream = process.stdout } = {}) {
  const useColor = Boolean(stream.isTTY) && !process.env.NO_COLOR;
  const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);

  const logger = {
    level,
    child(bindings = {}) {
      const name = bindings.class || bindings.scope;
      return createLogger({ level: logger.level, scope: name ? `${scope}:${name}` : scope, stream });
    },
  };

  for (const name of LEVELS) {
    logger[name] = (...args) => {
      if (WEIGHT[name] < (WEIGHT[logger.level] ?? WEIGHT.info)) return;
      const time = new Date().toTimeString().slice(0, 8);
      const label = paint(COLOR[name], name.toUpperCase().padEnd(5));
      const message = redact(util.formatWithOptions({ colors: false, depth: 2, breakLength: Infinity }, ...args));
      stream.write(`${paint('38;5;60', time)} ${label} ${paint('38;5;33', `[${scope}]`)} ${message}\n`);
    };
  }

  return logger;
}

/**
 * Logger untuk Baileys: hanya meneruskan teks pesan dan pesan error.
 * Objek lain dibuang karena bisa berisi kredensial atau isi chat.
 */
function createBaileysLogger(options) {
  const wrap = (base) => {
    const safe = {
      get level() {
        return base.level;
      },
      set level(value) {
        base.level = value;
      },
      child: (bindings) => wrap(base.child(bindings)),
    };
    for (const name of LEVELS) {
      safe[name] = (...args) => {
        const parts = [];
        for (const arg of args) {
          if (typeof arg === 'string') parts.push(arg);
          else {
            const reason = (arg?.err || arg?.error || arg)?.message;
            if (typeof reason === 'string') parts.push(`(${reason})`);
          }
        }
        if (parts.length) base[name](parts.join(' '));
      };
    }
    return safe;
  };
  return wrap(createLogger({ scope: 'baileys', ...options }));
}

module.exports = { createLogger, createBaileysLogger };
