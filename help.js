'use strict';

const { frame, section, field } = require('../../src/lib/ui');

module.exports = {
  name: 'help',
  description: 'Panduan penggunaan',
  usage: 'help [perintah]',
  category: 'system',
  order: 41,
  async run({ args, prefix, registry, reply }) {
    let requested = (args[0] || '').toLowerCase();
    if (requested.startsWith(prefix)) requested = requested.slice(prefix.length);

    if (!requested) {
      return reply(
        frame('manual', [
          section('CARA PAKAI', [
            `Ketik ${prefix} diikuti nama perintah,`,
            'tanpa spasi.',
            `Contoh: \`${prefix}ping\``,
          ]),
          section('BANTUAN', [`\`${prefix}menu\` daftar perintah`, `\`${prefix}help s\` detail perintah`]),
        ]),
      );
    }

    const plugin = registry.commands.get(requested);
    if (!plugin) return reply(frame('manual', [`Perintah tidak ditemukan. Ketik \`${prefix}menu\`.`]));

    return reply(
      frame('manual', [
        section(plugin.name.toUpperCase(), [
          field('Fungsi', plugin.description),
          ...(plugin.detail ? [plugin.detail.replaceAll(' .', ` ${prefix}`)] : []),
          ...(plugin.available === false ? [field('Keadaan', 'belum tersedia')] : []),
          ...(plugin.requires ? [field('Butuh', plugin.requires.join(', '))] : []),
          field('Format', `${prefix}${plugin.usage || plugin.name}`),
          field('Alias', (plugin.aliases || []).map((a) => prefix + a).join(', ') || '-'),
          field('Akses', plugin.ownerOnly ? 'owner' : 'semua'),
        ]),
      ]),
    );
  },
};
