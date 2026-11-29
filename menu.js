'use strict';

const CATEGORIES = require('../../src/config/categories');
const { frame, section, field } = require('../../src/lib/ui');
const { formatDuration } = require('../../src/lib/format');
const { bannerMessage } = require('../../src/lib/brandAssets');

const CAPTION_LIMIT = 1024;

/** Kelompokkan command sesuai urutan kategori resmi. */
function grouped(plugins) {
  const titles = new Map(CATEGORIES.map((c) => [c.id, c.title]));
  const groups = new Map(CATEGORIES.map((c) => [c.title, []]));
  for (const plugin of plugins) {
    const title = titles.get(plugin.category) || (plugin.category || 'lainnya').toUpperCase();
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push(plugin);
  }
  return [...groups].filter(([, items]) => items.length);
}

/** Tanda "○" untuk command ditunda atau yang alatnya belum terpasang. */
async function unavailable(plugins, tools) {
  const absent = new Set(tools ? await tools.missing([...new Set(plugins.flatMap((p) => p.requires || []))]) : []);
  return new Set(plugins.filter((p) => p.available === false || (p.requires || []).some((n) => absent.has(n))));
}

module.exports = {
  name: 'menu',
  description: 'Daftar command',
  category: 'system',
  order: 40,
  async run({ msg, prefix, settings, registry, status, tools, isOwner, logger, reply }) {
    const off = await unavailable(registry.plugins, tools);
    const uptime = status.connectedAt ? formatDuration((Date.now() - status.connectedAt) / 1000) : '-';

    const text = frame('command interface', [
      section('USER', [field('Nama', msg.pushName || 'Tamu'), field('Akses', isOwner ? 'owner' : 'pengguna')]),
      section('BOT', [field('Status', status.state.toUpperCase()), field('Online', uptime), `Prefix : \`${prefix}\``]),
      ...grouped(registry.plugins).map(([title, items]) =>
        section(title, items.map((p) => `\`${prefix}${p.name}\` ${p.description}${off.has(p) ? ' ○' : ''}`)),
      ),
      `${off.size ? '○ belum tersedia\n' : ''}Detail: \`${prefix}help s\``,
    ]);

    const banner = settings.menuBanner ? bannerMessage(text) : null;
    if (banner) {
      try {
        if (text.length <= CAPTION_LIMIT) {
          await reply(banner);
        } else {
          // Terlalu panjang untuk caption: kirim banner lalu teks.
          await reply(bannerMessage('> IWAKURA'));
          await reply(text);
        }
        return;
      } catch (error) {
        logger.warn(`Banner gagal dikirim (${error.message}). Mengirim teks saja.`);
      }
    }
    await reply(text);
  },
};
