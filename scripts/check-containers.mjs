// Checks two running containers from the outside and the inside: `docker compose up -d --wait`, then this. CI runs it on
// every push. It changes nothing, so it can also be pointed at a copy in use.
//   node scripts/check-containers.mjs [page address] [app container]
import { execFileSync } from 'node:child_process';

const base = process.argv[2] ?? 'http://localhost:8080';
const container = process.argv[3] ?? 'house-party-app';
let failed = 0;
const check = async (what, run) => {
  try {
    console.log(`ok    ${what}: ${await run()}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${what}: ${e.message.split('\n')[0]}`);
  }
};
const need = (yes, why) => {
  if (!yes) throw new Error(why);
};
const inside = (...command) => execFileSync('docker', ['exec', container, ...command], { encoding: 'utf8', timeout: 30_000 }).trim();

await check('page', async () => {
  const res = await fetch(base);
  const html = await res.text();
  need(res.ok && html.includes('id="root"'), `status ${res.status}`);
  need(res.headers.get('content-security-policy'), 'no content policy');
  const script = /src="([^"]+\.js)"/.exec(html)?.[1];
  const js = await fetch(new URL(script, base));
  need(js.ok && js.headers.get('content-encoding') === 'gzip', 'the script does not load, or not packed');
  return script;
});
await check('server', async () => {
  const health = await (await fetch(new URL('/api/health', base))).json();
  need(health.ok, 'not ok');
  return health.authRequired ? 'sign-in required' : `plugins: ${Object.keys(health.plugins).join(', ') || 'none'}`;
});
// A plugin is its folder. PLUGINS, when set (also to nothing), says which there have to be.
const plugins = inside('sh', '-c', 'cd plugins && for d in */; do [ -d "$d" ] && echo "${d%/}"; done; true').split('\n').filter(Boolean);
await check('plugins', () => {
  const wanted = process.env.PLUGINS;
  need(wanted === undefined || wanted === plugins.join(), `"${plugins}" instead of "${wanted}"`);
  return plugins.join(', ') || 'none';
});
for (const tool of ['yt-dlp', 'deno'])
  await check(tool, () => {
    if (plugins.includes('download')) return inside(tool, '--version').split('\n')[0];
    const found = inside('sh', '-c', `command -v ${tool} || true`);
    need(!found, `${found} is there without the download plugin`);
    return 'not there, as it should be';
  });
for (const tool of ['ffmpeg', 'ffprobe']) await check(tool, () => inside(tool, '-version').split('\n')[0]);
await check('encoders', () => {
  const list = inside('ffmpeg', '-hide_banner', '-encoders');
  for (const name of ['libmp3lame', 'libopus']) need(list.includes(name), `${name} is missing`);
  return 'MP3 and Opus';
});
await check('Icecast, from the app', () =>
  inside(
    'node',
    '-e',
    "fetch(process.env.STREAM_ICECAST_URL + '/status-json.xsl').then((r) => console.log(r.status), () => process.exit(1))",
  ),
);
process.exit(failed ? 1 : 0);
