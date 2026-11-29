'use strict';

const fs = require('node:fs');
const path = require('node:path');
const youtube = require('./youtube');
const tiktok = require('./tiktok');
const instagram = require('./instagram');
const other = require('./other');
const proc = require('../../src/lib/proc');
const { UserError } = require('../../src/lib/errors');

const PLATFORMS = [youtube, tiktok, instagram, ...other.platforms];
const MB = 1024 * 1024;

const matchesHost = (hostname, host) => hostname === host || hostname.endsWith(`.${host}`);
const supportedNames = () => PLATFORMS.map((p) => p.label).join(', ');

/** Ambil dan validasi URL dari teks. Hanya http(s) ke platform terdaftar. */
function parseTarget(text) {
  const candidate = String(text || '').split(/\s+/).find((part) => /^https?:\/\//i.test(part));
  if (!candidate) return null;
  if (candidate.length > 2048) throw new UserError('Tautan terlalu panjang.');
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new UserError('Tautan tidak valid.');
  }
  if (url.username || url.password || url.port) throw new UserError('Tautan tidak diizinkan.');
  const platform = PLATFORMS.find((p) => p.hosts.some((host) => matchesHost(url.hostname, host)));
  if (!platform) throw new UserError(`Platform tidak didukung.\nDidukung: ${supportedNames()}.`);
  platform.validate?.(url);
  return { url: url.href, platform };
}

/** Argumen yt-dlp. URL selalu diletakkan setelah "--". */
function buildArgs({ url, platform, kind, settings }) {
  const { maxDownloadBytes, maxDurationSec } = settings.media;
  const ffmpegPath = settings.tools.ffmpeg;
  return [
    // Abaikan konfigurasi/plugin luar dan jangan memakai cookie atau akun apa pun.
    '--ignore-config', '--no-plugin-dirs', '--no-remote-components', '--no-cache-dir',
    '--no-cookies', '--no-cookies-from-browser',
    // Tanpa ekstraktor generik (mencegah akses alamat sembarang) dan tanpa pemalsuan lokasi.
    '--use-extractors', 'default,-generic', '--xff', 'never', '--age-limit', '17',
    '--no-playlist', '--playlist-items', '1',
    '--match-filters', `!is_live & duration<=?${maxDurationSec}`,
    '--max-filesize', `${Math.round(maxDownloadBytes / MB)}M`,
    '--socket-timeout', '20', '--retries', '3', '--fragment-retries', '3', '--no-progress',
    ...(path.basename(ffmpegPath) === ffmpegPath ? [] : ['--ffmpeg-location', ffmpegPath]),
    ...(platform.args?.() || []),
    ...(kind === 'mp3'
      ? ['-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '5']
      : ['-S', 'res:720,vcodec:h264,acodec:aac', '--merge-output-format', 'mp4', '--remux-video', 'mp4']),
    '-o', 'media.%(ext)s',
    '--', url,
  ];
}

// Urutan penting: pola yang lebih khusus diperiksa lebih dulu.
const FAILURES = [
  [/\bDRM\b/i, 'Konten dilindungi DRM dan tidak diunduh.'],
  [/no such option/i, 'yt-dlp terlalu lama. Perbarui: pkg upgrade'],
  [/unsupported url/i, 'Tautan ini tidak didukung.'],
  [/HTTP Error 429|too many requests|not a bot/i, 'Platform sedang membatasi permintaan. Coba lagi nanti.'],
  [/age.restrict|confirm your age|inappropriate for some users/i, 'Konten dibatasi usia dan tidak diunduh.'],
  [/log ?in|sign in|private|cookies|authenticat|members.only/i, 'Konten memerlukan login atau bersifat privat. Bot tidak menembus pembatasan itu.'],
  [/javascript runtime|n challenge|requested format is not available/i, 'yt-dlp gagal membaca video. Perbarui yt-dlp (pkg upgrade) lalu coba lagi.'],
  [/unavailable|not available|removed|404|does not exist/i, 'Konten tidak tersedia.'],
  [/timed out|network|resolve|connection|unable to download/i, 'Koneksi ke platform gagal. Coba lagi.'],
];

const explain = (stderr) => FAILURES.find(([pattern]) => pattern.test(stderr))?.[1] || 'Unduhan gagal.';

function folderSize(dir) {
  return fs.readdirSync(dir).reduce((total, name) => {
    try {
      return total + fs.statSync(path.join(dir, name)).size;
    } catch {
      return total; // file sementara bisa hilang di tengah pemeriksaan
    }
  }, 0);
}

function checkDiskSpace(dir, needed) {
  try {
    const info = fs.statfsSync(dir);
    if (info.bavail * info.bsize < needed) throw new UserError('Ruang penyimpanan HP tidak cukup.');
  } catch (error) {
    if (error instanceof UserError) throw error; // statfs tidak tersedia: lewati
  }
}

/** Unduh satu video (mp4) atau audio (mp3) ke folder kerja. */
async function download({ url, platform, kind, dir, signal, settings, tools, logger, exec = proc.run }) {
  const limit = settings.media.maxDownloadBytes;
  const limitText = `${Math.round(limit / MB)} MB`;
  checkDiskSpace(dir, limit * 3);

  let output;
  try {
    output = await exec(tools.paths.ytdlp, buildArgs({ url, platform, kind, settings }), {
      cwd: dir,
      signal,
      timeoutMs: 300_000,
      // Pagar tambahan jika ukuran tidak diketahui sebelumnya.
      watch: () => (folderSize(dir) > limit * 3 ? 'ukuran' : null),
    });
  } catch (error) {
    if (error.code === 'LIMIT') throw new UserError(`Media terlalu besar. Batas ${limitText}.`);
    if (error.code === 'TIMEOUT') throw new UserError('Unduhan terlalu lama dan dihentikan.');
    if (error.code !== 'EXIT') throw error;
    const reason = String(error.stderr).split('\n').filter((line) => line.startsWith('ERROR') || line.includes('error:')).at(-1) || '';
    logger.warn(`yt-dlp (${platform.id}) gagal: ${reason.replace(/https?:\/\/\S+/g, '[url]').slice(0, 300)}`);
    // Baris ERROR lebih akurat daripada peringatan lain di keluaran.
    throw new UserError(explain(reason || error.stderr));
  }

  const file = path.join(dir, `media.${kind === 'mp3' ? 'mp3' : 'mp4'}`);
  if (!fs.existsSync(file)) {
    const log = `${output.stdout}\n${output.stderr}`;
    if (/larger than max-filesize/i.test(log)) throw new UserError(`Media terlalu besar. Batas ${limitText}.`);
    if (/does not pass filter/i.test(log)) {
      throw new UserError(`Siaran langsung atau durasi lebih dari ${settings.media.maxDurationSec / 60} menit tidak diunduh.`);
    }
    if (/age.restrict/i.test(log)) throw new UserError('Konten dibatasi usia dan tidak diunduh.');
    throw new UserError(kind === 'mp3' ? 'Audio tidak ditemukan.' : 'Video MP4 tidak tersedia untuk tautan ini.');
  }
  if (fs.statSync(file).size > limit) throw new UserError(`Media terlalu besar. Batas ${limitText}.`);
  return file;
}

module.exports = { internal: true, PLATFORMS, parseTarget, buildArgs, explain, download, supportedNames };
