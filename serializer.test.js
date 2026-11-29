'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { serialize } = require('../src/core/serializer');

const PN = '6281234567890@s.whatsapp.net';
const base = (message, key = {}) => serialize({ key: { id: 'a', remoteJid: PN, ...key }, message });

test('semua jenis teks dan pembungkus', () => {
  const text = { conversation: '.ping' };
  const cases = {
    conversation: text,
    extended: { extendedTextMessage: { text: '.ping' } },
    imageCaption: { imageMessage: { caption: '.ping' } },
    videoCaption: { videoMessage: { caption: '.ping' } },
    ephemeral: { ephemeralMessage: { message: text } },
    viewOnce: { viewOnceMessage: { message: { imageMessage: { caption: '.ping' } } } },
    viewOnceV2: { viewOnceMessageV2: { message: { imageMessage: { caption: '.ping' } } } },
    nested: { deviceSentMessage: { message: { ephemeralMessage: { message: text } } } },
    document: { documentWithCaptionMessage: { message: { documentMessage: { caption: '.ping' } } } },
  };
  for (const [name, message] of Object.entries(cases)) assert.equal(base(message).text, '.ping', name);
});

test('durasi pesan sementara dibaca', () => {
  const msg = base({ ephemeralMessage: { message: { extendedTextMessage: { text: 'x', contextInfo: { expiration: 86400 } } } } });
  assert.equal(msg.expiration, 86400);
});

test('LID dengan remoteJidAlt', () => {
  const msg = base({ conversation: 'x' }, { remoteJid: '999888@lid', remoteJidAlt: PN });
  assert.equal(msg.chat, '999888@lid', 'balasan tetap ke chat asal');
  assert.equal(msg.phone, '6281234567890');
  assert.equal(msg.sender, PN);
});

test('digit LID tidak dianggap nomor telepon', () => {
  const msg = base({ conversation: 'x' }, { remoteJid: '6281234567890@lid' });
  assert.equal(msg.phone, '');
});

test('grup: participant dan participantAlt', () => {
  const key = { remoteJid: '1-2@g.us', participant: '77:3@lid', participantAlt: '62899:12@s.whatsapp.net' };
  const msg = base({ conversation: 'x' }, key);
  assert.equal(msg.isGroup, true);
  assert.equal(msg.sender, '62899@s.whatsapp.net');
});

test('fromMe memakai identitas akun bot', () => {
  const msg = serialize({ key: { id: 'a', remoteJid: PN, fromMe: true }, message: { conversation: 'x' } }, { id: '628000:4@s.whatsapp.net' });
  assert.equal(msg.phone, '628000');
});

test('timestamp Long dan pesan yang diabaikan', () => {
  assert.equal(serialize({ key: { id: 'a', remoteJid: PN }, message: {}, messageTimestamp: { toNumber: () => 42 } }).timestamp, 42);
  assert.equal(base({ conversation: 'x' }, { remoteJid: 'status@broadcast' }), null);
  assert.equal(base({ conversation: 'x' }, { remoteJid: '1@newsletter' }), null);
  assert.equal(base(undefined), null);
  assert.equal(serialize(undefined), null);
});
