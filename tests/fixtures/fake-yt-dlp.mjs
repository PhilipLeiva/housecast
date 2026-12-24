// Stand-in for yt-dlp in server tests. Behaviour is chosen by the URL it is given.
import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (args.includes('--version')) {
  console.log('2026.01.01');
  process.exit(0);
}
const url = args[args.length - 1];
if (args.includes('--dump-single-json')) {
  if (url.includes('signin') && !args.includes('--cookies')) {
    console.error('ERROR: [youtube] x: Sign in to confirm you are not a bot');
    process.exit(1);
  }
  if (url.includes('fail')) {
    console.error('ERROR: boom with /secret/path');
    process.exit(1);
  }
  // "pic=<address>" in the link is what the site gives as its picture.
  const thumbnail = new URL(url).searchParams.get('pic') ?? undefined;
  const cookies = args.includes('--cookies') ? { cookies: true } : {};
  if (url.includes('playlist'))
    console.log(JSON.stringify({ _type: 'playlist', title: 'Mix', uploader: 'DJ', entries: [{}, {}, {}], ...cookies }));
  else
    console.log(
      JSON.stringify({
        title: 'A song',
        channel: 'The Band',
        duration: 215.4,
        thumbnail,
        formats: [{ big: 'x'.repeat(5000) }],
        ...cookies,
      }),
    );
  process.exit(0);
}
console.log(`ARGS ${args.join(' ')}`);
// "v=<id>" in the link is one song, which the download archive can skip.
const song = url.includes('onesong') ? new URL(url).searchParams.get('v') : null;
if (song) {
  const at = args.indexOf('--download-archive');
  const archive = at < 0 ? '' : args[at + 1];
  let held = [];
  try {
    held = readFileSync(archive, 'utf8').split('\n');
  } catch {
    // no archive yet
  }
  if (held.includes(`youtube ${song}`)) {
    console.log(`[download] ${song}: has already been recorded in the archive`);
    process.exit(0);
  }
  const name = `${song}.${args.includes('-x') ? 'mp3' : 'mp4'}`;
  writeFileSync(name, 'x');
  if (archive) appendFileSync(archive, `youtube ${song}\n`);
  appendFileSync(args[args.indexOf('--print-to-file') + 2], `${process.cwd()}/${name}\n`);
  const facts = { filepath: `${process.cwd()}/${name}`, webpage_url: url, extractor_key: 'Youtube', id: song };
  appendFileSync(args[args.lastIndexOf('--print-to-file') + 2], `${JSON.stringify(facts)}\n`);
  process.exit(0);
}
if (url.includes('sleep')) {
  // A grandchild, like ffmpeg under yt-dlp. Its pid is recorded so the test can check it is gone after a cancel.
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  writeFileSync(process.env.FAKE_PID_FILE ?? 'child.pid', String(child.pid));
  console.log('started');
  setTimeout(() => {}, 60000);
} else if (url.includes('botcheck') && (url.includes('always') || !args.includes('--extractor-args'))) {
  console.error('ERROR: [youtube] x: Sign in to confirm you’re not a bot.');
  process.exit(1);
} else if (url.includes('fail')) {
  console.error('ERROR: boom');
  process.exit(1);
} else {
  console.log('[download]  50.0% of 1.00MiB at 1.00MiB/s ETA 00:01');
  console.log('[download] 100.0% of 1.00MiB at 1.00MiB/s ETA 00:00');
  writeFileSync('video.txt', 'hello');
  if (url.includes('tagged')) {
    // An mp3 as ffmpeg leaves it: the comment is user text.
    const text = Buffer.from('\0comment\0From the site', 'latin1');
    const frame = Buffer.concat([Buffer.from('TXXX'), Buffer.from([0, 0, 0, text.length, 0, 0]), text]);
    const head = Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, frame.length]);
    writeFileSync('tagged.mp3', Buffer.concat([head, frame, Buffer.from([0xff, 0xfb, 0x90, 0])]));
    appendFileSync(args[args.indexOf('--print-to-file') + 2], `${process.cwd()}/tagged.mp3\n`);
  }
  if (url.includes('two-tracks')) {
    const list = args[args.indexOf('--print-to-file') + 2];
    const about = args[args.lastIndexOf('--print-to-file') + 2];
    for (const name of ['1 first.mp3', '2 second.mp3']) {
      writeFileSync(name, 'x');
      appendFileSync(list, `${process.cwd()}/${name}\n`);
      const facts = { webpage_url: `https://me:pw@example.com/${name[0]}`, extractor_key: 'Example', id: `v${name[0]}`, title: name };
      const dates = { upload_date: '20240229', timestamp: 1709164800, release_date: null };
      appendFileSync(about, `${JSON.stringify({ filepath: `${process.cwd()}/${name}`, channel: 'Ann', ...facts, ...dates })}\n`);
    }
  }
}
