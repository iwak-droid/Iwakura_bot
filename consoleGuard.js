'use strict';

// libsignal (dependency Baileys) mencetak objek sesi, termasuk kunci privat,
// langsung lewat console. Baris tersebut dicegat di sini.
const NOISY = /^(closing (open )?session|opening session|removing old closed session|session (error|already|entry)|failed to decrypt|decrypted message with closed session|v1 session|migrating session|closing stale)/i;
const METHODS = ['log', 'info', 'warn', 'error', 'debug'];

function isSensitive(args) {
  if (typeof args[0] === 'string' && NOISY.test(args[0])) return true;
  return args.some((arg) => arg?.constructor?.name === 'SessionEntry');
}

/** Pasang penjaga console. Mengembalikan fungsi untuk melepasnya. */
function installConsoleGuard(logger, target = console) {
  const originals = {};
  for (const method of METHODS) {
    const original = target[method];
    originals[method] = original;
    target[method] = (...args) => {
      if (isSensitive(args)) {
        logger.debug('libsignal: pesan diagnostik sesi disembunyikan.');
        return;
      }
      original.apply(target, args);
    };
  }
  return () => Object.assign(target, originals);
}

module.exports = { installConsoleGuard };
