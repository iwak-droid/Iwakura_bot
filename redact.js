'use strict';

const tail = (digits) => `***${digits.slice(-3)}`;

/** Samarkan nomor, JID, dan data biner/kunci sebelum ditulis ke log. */
function redact(text) {
  return String(text)
    .replace(/<Buffer [^>]*>/g, '<Buffer [disembunyikan]>')
    .replace(/(\d[\d-]{4,})(?::\d+)?@(s\.whatsapp\.net|c\.us|lid|g\.us|hosted(?:\.lid)?)/g, (_, id, domain) => `${tail(id)}@${domain}`)
    .replace(/(?<![\w.])\+?\d{8,16}(?![\w])/g, (digits) => tail(digits))
    .replace(/[A-Za-z0-9+]{40,}={0,2}/g, '[disembunyikan]');
}

/** "62812xxxx789@s.whatsapp.net" -> "***789" */
function maskId(jid) {
  const digits = String(jid || '').split('@')[0].split(':')[0];
  return digits ? tail(digits) : '***';
}

module.exports = { redact, maskId };
