'use strict';

const fs = require('node:fs');
const path = require('node:path');
const proc = require('../proc');
const { sniffFile } = require('./sniff');
const { UserError } = require('../errors');

const BASE = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y'];
const THREADS = ['-threads', '2'];
const MAX_PIXELS = 40_000_000; // gambar
const MAX_VIDEO_PIXELS = 4096 * 2304; // video (setara 4K)
const TOO_SLOW = 'Pemrosesan terlalu lama dan dihentikan. Coba media yang lebih pendek atau kecil.';
const KB = 1024;

const size = (file) => fs.statSync(file).size;
const fit = (box) => `scale=${box}:${box}:force_original_aspect_ratio=decrease:flags=lanczos`;
const SQUARE = `${fit(512)},format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;

function createFFmpeg({ tools, exec = proc.run }) {
  /** Argumen input yang aman untuk file dari pengguna. */
  function input(file) {
    const type = sniffFile(file);
    if (!type) throw new UserError('Format file tidak didukung.');
    // -max_pixels menolak dimensi ekstrem di decoder, SEBELUM memori dipakai.
    return ['-max_pixels', String(MAX_PIXELS), '-protocol_whitelist', 'file', '-f', type.demuxer, '-i', file];
  }

  async function ffmpeg(args, { cwd, signal, timeoutMs = 90_000 } = {}) {
    try {
      return await exec(tools.paths.ffmpeg, [...BASE, ...args], { cwd, signal, timeoutMs });
    } catch (error) {
      if (error.code !== 'EXIT') throw error;
      const detail = String(error.stderr).trim().split('\n').slice(-3).join(' | ').slice(0, 300);
      throw Object.assign(new Error(`ffmpeg gagal: ${detail}`), { code: 'FFMPEG' });
    }
  }

  /** Ubah kegagalan ffmpeg pada media pengguna menjadi pesan yang jelas. */
  async function convert(args, options) {
    try {
      await ffmpeg(args, options);
    } catch (error) {
      if (error.code === 'TIMEOUT') throw new UserError(TOO_SLOW);
      if (error.code === 'FFMPEG') {
        const failure = new UserError('Media tidak bisa diproses (rusak atau formatnya tidak didukung).');
        failure.cause = error;
        throw failure;
      }
      throw error;
    }
  }

  async function probe(file, { signal } = {}) {
    const args = ['-v', 'error', ...input(file), '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height', '-of', 'json'];
    let stdout;
    try {
      ({ stdout } = await exec(tools.paths.ffprobe, args, { signal, timeoutMs: 30_000 }));
    } catch (error) {
      if (error.code === 'TIMEOUT') throw new UserError(TOO_SLOW);
      if (error.code === 'EXIT') throw new UserError('Media tidak bisa dibaca (rusak, tidak didukung, atau resolusinya terlalu besar).');
      throw error;
    }
    const data = JSON.parse(stdout);
    const video = data.streams?.find((s) => s.codec_type === 'video');
    const audio = data.streams?.find((s) => s.codec_type === 'audio');
    return {
      duration: Number(data.format?.duration) || 0,
      width: video?.width || 0,
      height: video?.height || 0,
      videoCodec: video?.codec_name || '',
      audioCodec: audio?.codec_name || '',
    };
  }

  /** Tolak gambar berdimensi ekstrem sebelum didekode (hemat RAM). */
  async function checkImage(file, options) {
    const info = await probe(file, options);
    // Decoder tidak melaporkan dimensi jika file rusak atau melewati -max_pixels.
    if (!info.width || !info.height) {
      throw new UserError('Gambar tidak bisa dibaca atau resolusinya terlalu besar. Kirim sebagai foto JPG/PNG.');
    }
    if (info.width * info.height > MAX_PIXELS) throw new UserError('Resolusi gambar terlalu besar.');
    return info;
  }

  /** Tolak video beresolusi ekstrem (dekode 8K menghabiskan RAM HP). */
  async function checkVideo(file, options) {
    const info = await probe(file, options);
    if (!info.width || !info.height) throw new UserError('Video tidak bisa dibaca atau resolusinya terlalu besar.');
    if (info.width * info.height > MAX_VIDEO_PIXELS) throw new UserError('Resolusi video terlalu besar (maksimal 4K).');
    return info;
  }

  /** Coba beberapa tingkat kualitas sampai ukuran sesuai target. */
  async function encodeWithin(attempts, target, hardLimit, output) {
    for (const attempt of attempts) {
      await attempt();
      if (size(output) <= target) return output;
    }
    if (size(output) > hardLimit) throw new UserError('Hasil stiker terlalu besar. Pakai media yang lebih pendek/sederhana.');
    return output;
  }

  async function stickerFromImage(file, dir, options = {}) {
    await checkImage(file, options);
    const output = path.join(dir, `${path.basename(file)}.sticker.webp`);
    const attempts = [80, 60, 40, 20].map((quality) => () =>
      convert(
        [...input(file), '-vf', SQUARE, '-frames:v', '1', '-c:v', 'libwebp', '-pix_fmt', 'yuva420p', '-q:v', String(quality), ...THREADS, output],
        options,
      ),
    );
    return encodeWithin(attempts, 100 * KB, 1024 * KB, output);
  }

  async function stickerFromVideo(file, dir, options = {}) {
    await checkVideo(file, options);
    const output = path.join(dir, `${path.basename(file)}.sticker.webp`);
    const levels = [
      { fps: 12, quality: 50, seconds: 6 },
      { fps: 10, quality: 30, seconds: 6 },
      { fps: 8, quality: 20, seconds: 4 },
    ];
    const attempts = levels.map(({ fps, quality, seconds }) => () =>
      convert(
        [
          ...input(file), '-t', String(seconds), '-vf', `fps=${fps},${SQUARE}`, '-an',
          '-c:v', 'libwebp_anim', '-pix_fmt', 'yuva420p', '-q:v', String(quality), '-compression_level', '3',
          '-loop', '0', ...THREADS, output,
        ],
        options,
      ),
    );
    return encodeWithin(attempts, 500 * KB, 1024 * KB, output);
  }

  /** Thumbnail JPEG kecil (base64) agar Baileys tidak memerlukan sharp/jimp. */
  async function thumbnail(file, dir, options = {}) {
    const output = path.join(dir, 'thumb.jpg');
    await convert([...input(file), '-frames:v', '1', '-vf', 'scale=72:-2', '-q:v', '8', '-update', '1', output], options);
    return fs.readFileSync(output).toString('base64');
  }

  /** Peningkatan dasar: pembesaran Lanczos, pengurangan noise ringan, penajaman. */
  async function enhance(file, dir, options = {}) {
    const info = await checkImage(file, options);
    const longest = Math.max(info.width, info.height);
    const target = Math.max(Math.min(longest * 2, 2560), Math.min(longest, 4096));
    const filter = `${fit(target)},hqdn3d=1.5:1.5:0:0,unsharp=5:5:0.8:5:5:0.0`;
    const output = path.join(dir, 'enhanced.jpg');
    await convert([...input(file), '-frames:v', '1', '-vf', filter, '-q:v', '2', '-update', '1', ...THREADS, output], options);
    const result = await probe(output, options);
    return { file: output, before: info, after: result };
  }

  /** Dekode gambar menjadi piksel RGBA (format PAM menyertakan dimensinya). */
  async function decodeRGBA(file, dir, { maxSide = 1600, ...options } = {}) {
    await checkImage(file, options);
    const output = path.join(dir, 'pixels.pam');
    const filter = `scale='min(${maxSide},iw)':'min(${maxSide},ih)':force_original_aspect_ratio=decrease,format=rgba`;
    await convert([...input(file), '-frames:v', '1', '-vf', filter, '-c:v', 'pam', '-f', 'image2pipe', output], options);
    return parsePAM(fs.readFileSync(output));
  }

  async function encodePNG({ width, height, data }, dir, options = {}) {
    const raw = path.join(dir, 'pixels.rgba');
    const output = path.join(dir, 'result.png');
    fs.writeFileSync(raw, data);
    await convert(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', raw, '-frames:v', '1', '-update', '1', output], options);
    return output;
  }

  return { input, ffmpeg, convert, probe, checkVideo, stickerFromImage, stickerFromVideo, thumbnail, enhance, decodeRGBA, encodePNG };
}

function parsePAM(buffer) {
  const marker = buffer.indexOf('ENDHDR\n');
  const header = buffer.subarray(0, marker).toString('latin1');
  const width = Number(/WIDTH (\d+)/.exec(header)?.[1]);
  const height = Number(/HEIGHT (\d+)/.exec(header)?.[1]);
  const data = buffer.subarray(marker + 7);
  if (marker < 0 || !width || !height || data.length < width * height * 4) throw new Error('Data piksel tidak valid.');
  return { width, height, data: data.subarray(0, width * height * 4) };
}

module.exports = { createFFmpeg, parsePAM };
