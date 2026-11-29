'use strict';

const brand = require('../../src/config/brand');
const { frame, section, field } = require('../../src/lib/ui');

module.exports = {
  name: 'info',
  aliases: ['about'],
  description: 'Tentang IWAKURA',
  category: 'system',
  order: 45,
  async run({ prefix, registry, ai, reply }) {
    await reply(
      frame('info', [
        section('IDENTITY', [field('Nama', brand.name), field('Jenis', 'Multifunctional Bot'), field('Versi', brand.version)]),
        section('CORE', [
          field('Runtime', `Node.js ${process.version}`),
          field('Library', `Baileys ${brand.baileysVersion}`),
          field('Database', 'JSON'),
          field('Modules', registry.plugins.length),
          `Prefix : \`${prefix}\``,
          field('AI', ai.status()),
        ]),
      ]),
    );
  },
};
