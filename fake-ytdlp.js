#!/usr/bin/env node
'use strict';

// Tiruan yt-dlp untuk tes: perilaku ditentukan oleh URL, argumen dicatat.
// Tidak mengakses jaringan sama sekali.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

const args = process.argv.slice(2);
if (args[0] === '--version') {
  console.log('0000.00.00-tiruan');
  process.exit(0);
}
if (process.env.FAKE_YTDLP_LOG) fs.appendFileSync(process.env.FAKE_YTDLP_LOG, `${JSON.stringify(args)}\n`);

const url = args.at(-1);
const audio = args.includes('-x');
const ffmpeg = (extra) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...extra]);
const errors = {
  private: 'ERROR: [youtube] abc: Private video. Sign in if you have been granted access',
  age: 'ERROR: [youtube] abc: Sign in to confirm your age',
  bot: 'ERROR: [youtube] abc: Sign in to confirm you’re not a bot',
  gone: 'ERROR: [youtube] abc: Video unavailable',
  drm: 'ERROR: This video is DRM protected',
  old: 'yt-dlp: error: no such option: --no-plugin-dirs',
};
const scenario = new URL(url).searchParams.get('v');

if (errors[scenario]) {
  console.error('WARNING: pass --cookies for more formats');
  console.error(errors[scenario].replace('abc', url));
  process.exit(1);
}
if (scenario === 'big') console.log('[download] File is larger than max-filesize (99999999 bytes > 52428800 bytes). Aborting.');
else if (scenario === 'long') console.log('[download] judul does not pass filter (!is_live & duration<=?900), skipping ..');
else if (scenario === 'flood') {
  // Menulis terus-menerus dan punya anak proses: keduanya harus dimatikan.
  const child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' });
  fs.writeFileSync(process.env.FAKE_YTDLP_PID, String(child.pid));
  setInterval(() => fs.appendFileSync(path.join(process.cwd(), 'media.part'), Buffer.alloc(1024 * 1024)), 20);
} else if (scenario === 'huge') fs.writeFileSync('media.mp4', Buffer.alloc(6 * 1024 * 1024));
else if (scenario === 'odd') {
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=405x720:d=1', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-pix_fmt', 'yuv444p', 'media.mp4']);
} else if (audio) ffmpeg(['-f', 'lavfi', '-i', 'sine=d=3', 'media.mp3']);
else {
  const codec = scenario === 'vp9' ? ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-c:a', 'libopus'] : ['-c:v', 'libx264', '-c:a', 'aac'];
  const video = scenario === 'audioonly' ? [] : ['-f', 'lavfi', '-i', 'testsrc2=s=320x240:d=2'];
  ffmpeg([...video, '-f', 'lavfi', '-i', 'sine=d=2', ...codec, '-pix_fmt', 'yuv420p', '-shortest', '-strict', '-2', 'media.mp4']);
}
