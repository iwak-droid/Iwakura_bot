'use strict';

// Representasi identitas banner dalam format teks WhatsApp.
// WhatsApp tidak mendukung warna/efek, jadi yang dipakai: tipografi monospace,
// garis tipis, dan baris status ">" seperti pada banner.
const brand = require('../config/brand');

const RULE = '▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀';

/** Buang karakter format dan baris baru dari teks milik pengguna. */
const clean = (value) => String(value).replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

const header = (title) => [`*I W A K U R A*`, `\`${brand.tagline}\``, RULE, `*// ${title.toUpperCase()}*`].join('\n');

function section(title, lines) {
  const body = lines.flatMap((line) => line.split('\n')).map((line) => `│ ${line}`);
  return [`┌ *${title}*`, ...body, '└'].join('\n');
}

const field = (label, value) => `${label} : ${clean(value)}`;

const footer = (note = 'SYSTEM ONLINE') => `> ${note} • v${brand.version}`;

/** Susun satu pesan: header, blok isi, lalu baris status. */
const frame = (title, blocks, note) => [header(title), ...blocks, footer(note)].join('\n\n');

/** Pesan singkat (penolakan, kesalahan, petunjuk) dengan identitas yang sama. */
const notice = (title, message) => frame(title, [section('NOTICE', [message])]);

module.exports = { frame, section, field, clean, notice };
