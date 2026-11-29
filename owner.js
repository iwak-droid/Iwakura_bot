'use strict';

const { frame, section, field, clean } = require('../../src/lib/ui');

const escapeVCard = (text) => String(text).replace(/[\;,]/g, '\\$&').replace(/[\r\n]+/g, ' ');

module.exports = {
  name: 'owner',
  description: 'Kontak owner',
  category: 'system',
  order: 46,
  async run({ settings, reply }) {
    const { name, alias, number } = settings.owner;

    await reply(
      frame('owner', [
        section('OPERATOR', [field('Nama', name), ...(alias ? [field('Nama lain', alias)] : [])]),
        section('KONTAK', [field('Nomor', number ? `+${number}` : 'belum dikonfigurasi')]),
      ]),
    );

    if (!number) return;
    const safeName = escapeVCard(name);
    const vcard = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${safeName}`,
      `TEL;type=CELL;type=VOICE;waid=${number}:+${number}`,
      'END:VCARD',
    ].join('\n');
    await reply({ contacts: { displayName: clean(name), contacts: [{ vcard }] } });
  },
};
