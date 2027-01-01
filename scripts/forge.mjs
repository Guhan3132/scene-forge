#!/usr/bin/env node
// forge.mjs <command> <project folder> [options]      Node 18+. No global installs, no admin rights.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto'; import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
process.stdout.on('error', () => {}); // output may be piped to something that stops reading
const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), THREE_V = '0.187.0', HELP = `forge.mjs <command> <project folder> [options]
  setup                      install what is missing (into the project folder only) and test the graphics card
  new                        copy the starter scene into the project
  stills --t 2,5,5:all       pictures at these seconds   (5:gi = without gi, 5:gi-vol = without both, 5:+pbr = only pbr, 5:all = everything off)
  toggles --t 5              one picture per switch, plus all on and all off
  check                      camera collisions, flicker, brightness
  estimate                   how long the final video will take to render
  video                      render and encode out/video.mp4 (stops and resumes safely)
  sound                      make audio.wav from scene.js "sound"
  live                       interactive viewer with the six switches
options: --spp 24  --scale 1  --workers 2  --from 0 --to 10 (seconds)  --draft`;
const [cmd, dir, ...rest] = process.argv.slice(2), opt = {}; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) opt[rest[i].slice(2)] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true;
if (!cmd || !dir) { console.log(HELP); process.exit(cmd ? 1 : 0); }
const P = path.resolve(dir), at = (...a) => path.join(P, ...a), win = process.platform === 'win32', mac = process.platform === 'darwin', die = m => { console.error('ERROR: ' + m); process.exit(1); };
const ok = (c, a = ['-version']) => { try { return spawnSync(c, a, { stdio: 'ignore' }).status === 0; } catch { return false; } }, config = () => { try { return JSON.parse(fs.readFileSync(at('.forge.json'), 'utf8')); } catch { return {}; } };
const npm = a => { console.log('> npm ' + a.join(' ')); const r = spawnSync(win ? 'cmd' : 'npm', win ? ['/c', 'npm', ...a] : a, { cwd: P, stdio: 'inherit' }); if (r.status) die('npm failed. Check the internet connection and try again.'); };

const own = !!process.env.FORGE_IGNORE_SYSTEM; // for testing: pretend Chrome and ffmpeg are not installed
function findChrome() {
  const e = process.env, c = [e.CHROME_PATH, config().chrome];
  if (own); else if (win) for (const r of [e.PROGRAMFILES, e['PROGRAMFILES(X86)'], e.LOCALAPPDATA]) r && c.push(path.join(r, 'Google/Chrome/Application/chrome.exe'), path.join(r, 'Microsoft/Edge/Application/msedge.exe'), path.join(r, 'BraveSoftware/Brave-Browser/Application/brave.exe'));
  else if (mac) for (const n of ['Google Chrome', 'Microsoft Edge', 'Chromium', 'Brave Browser']) c.push(`/Applications/${n}.app/Contents/MacOS/${n}`, `${os.homedir()}/Applications/${n}.app/Contents/MacOS/${n}`);
  else for (const d of (e.PATH || '').split(':')) for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) c.push(path.join(d, n));
  return c.find(x => x && fs.existsSync(x));
}
function findFfmpeg() { const c = [process.env.FFMPEG_PATH, config().ffmpeg, !own && 'ffmpeg'].filter(Boolean); try { c.push(createRequire(at('x.js'))('ffmpeg-static')); } catch {} return c.find(x => x && ok(x)); }
function three() { for (let d = P; ; d = path.dirname(d)) { const t = path.join(d, 'node_modules/three'); try { if (JSON.parse(fs.readFileSync(path.join(t, 'package.json'))).version === THREE_V) return t; } catch {} if (d === path.dirname(d)) return null; } }

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' };
function serve(out, hooks = {}, port = 0) {
  const roots = { '/three/': three(), '/engine/': path.join(SKILL, 'engine'), '/cache/': at('cache'), '/assets/': at('assets') };
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (q.method === 'POST') { const b = []; q.on('data', d => b.push(d)); q.on('end', () => { const B = Buffer.concat(b); if (u.startsWith('/cache/')) { fs.mkdirSync(at('cache'), { recursive: true }); fs.writeFileSync(at('cache', path.basename(u)), B); } else if (u.startsWith('/frame/')) fs.writeFileSync(path.join(out, path.basename(u)), B); s.end('ok'); hooks[u]?.(B.toString()); }); return; }
    hooks.get?.(); if (u === '/have') return s.end(JSON.stringify(fs.readdirSync(out)));
    let f = u === '/' ? path.join(SKILL, 'engine/index.html') : u === '/scene.js' || u === '/camera.js' ? at(u.slice(1)) : null; if (!f) for (const r in roots) if (u.startsWith(r) && roots[r]) { const c = path.join(roots[r], u.slice(r.length)); if (c.startsWith(roots[r])) f = c; }
    if (!f) { s.statusCode = 404; return s.end(); } fs.readFile(f, (e, d) => { if (e) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); s.setHeader('cache-control', 'no-store'); s.end(d); });
  }); return new Promise(r => srv.listen(port, '127.0.0.1', () => r(srv)));
}
// run one job in a hidden browser; resolves with { code, log }
function job(name, params = {}, out = os.tmpdir(), quiet = false) {
  return new Promise(async res => {
    const chrome = findChrome(); if (!chrome) die('no Chrome found. Run: forge.mjs setup'); let proc, log = '', result = 'ok', over = false; const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-'));
    const end = code => { if (over) return; over = true; clearInterval(dog); proc?.kill(); srv.close(); srv.closeAllConnections?.(); setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 4 }); } catch {} res({ code, log, result }); }, 400); }; let beat = Date.now(), loaded = false;
    const srv = await serve(out, { '/log': m => { beat = Date.now(); log += m + '\n'; if (!quiet) console.log(m.slice(0, 2000)); if (m.startsWith('ERR')) end(1); }, '/done': () => end(0), '/result': m => { result = m; }, get: () => { loaded = true; } }); const dog = setInterval(() => { if (!loaded && Date.now() - beat > 45000) { console.error('The browser started but never opened the page. Set CHROME_PATH to another Chrome or Edge and try again. Browser used: ' + chrome); return end(1); } if (Date.now() - beat > 6e5) { console.error('no progress for 10 minutes, stopping'); end(1); } }, 5000);
    for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { proc?.kill(); process.exit(1); });
    const gpu = process.env.FORGE_ANGLE ? ['--use-angle=' + process.env.FORGE_ANGLE] : win ? ['--use-angle=d3d11'] : mac ? ['--use-angle=metal'] : ['--use-angle=gl'];
    proc = spawn(chrome, ['--headless=new', ...gpu, '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-gpu-watchdog', '--enable-logging=stderr', '--user-data-dir=' + prof, `http://127.0.0.1:${srv.address().port}/?${new URLSearchParams({ job: name, ...params })}`]);
    proc.stderr.on('data', d => { const t = d.toString(); if (/CONSOLE/.test(t) && /error|warn/i.test(t) && !/favicon|deprecat|X3595|X4122/i.test(t)) console.log(t.slice(0, 2500)); }); proc.on('error', e => { console.error(e.message); end(1); }); proc.on('exit', () => end(1));
  });
}
const hash = (...f) => { const h = crypto.createHash('sha1'); for (const x of f) h.update(x === undefined ? '' : fs.existsSync(x) ? fs.readFileSync(x) : String(x)); return h.digest('hex').slice(0, 16); }, engine = () => fs.readdirSync(path.join(SKILL, 'engine')).map(f => path.join(SKILL, 'engine', f));
const stamp = (f, v) => { const p = at('cache', f); if (v === undefined) return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; fs.mkdirSync(at('cache'), { recursive: true }); fs.writeFileSync(p, v); };
// bounce light depends on the scene; exposure depends on scene + camera. Redo each only when its input changed.
async function prepare() {
  if (!fs.existsSync(at('scene.js')) || !fs.existsSync(at('camera.js'))) die('scene.js / camera.js not found in ' + P); if (!three() || !findChrome()) die('run setup first');
  const a = hash(noSound(at('scene.js')), ...engine()), b = a + hash(at('camera.js')); if (stamp('gi.key') !== a || !fs.existsSync(at('cache/gi.bin'))) { console.log('Calculating bounced light…'); if ((await job('bake')).code) die('the scene did not load (message above)'); stamp('gi.key', a); }
  if (stamp('meter.key') !== b) { console.log('Setting exposure…'); if ((await job('meter')).code) die('exposure pass failed'); stamp('meter.key', b); } return b;
}
const noSound = f => { let s = fs.readFileSync(f, 'utf8').replace(/\r/g, ''); const i = s.search(/\bsound\s*:\s*\{/); if (i < 0) return s; let d = 0, j = s.indexOf('{', i); for (; j < s.length; j++) { if (s[j] === '{') d++; if (s[j] === '}' && !--d) break; } return s.slice(0, i) + s.slice(j + 1); }; // changing the sound must not redo the picture
async function cam() { globalThis.window = {}; await import(pathToFileURL(at('camera.js')) + '?' + Date.now()); return window.CAMERA; }

const run = {
  async setup() {
    if (+process.versions.node.split('.')[0] < 18) die('Node 18 or newer is needed: https://nodejs.org'); fs.mkdirSync(P, { recursive: true }); if (!fs.existsSync(at('package.json'))) fs.writeFileSync(at('package.json'), JSON.stringify({ name: 'scene-forge-project', private: true }, null, 2));
    if (!three()) npm(['install', '--no-audit', '--no-fund', `three@${THREE_V}`]); console.log('three.js    ' + three());
    if (!findFfmpeg()) npm(['install', '--no-audit', '--no-fund', 'ffmpeg-static']); const ff = findFfmpeg(); if (!ff) die('ffmpeg could not be installed. Install it from https://ffmpeg.org and run setup again.'); console.log('ffmpeg      ' + ff);
    if (!findChrome()) { console.log('> downloading Chrome for Testing into the project'); const r = spawnSync(win ? 'cmd' : 'npx', [...(win ? ['/c', 'npx'] : []), '--yes', '@puppeteer/browsers', 'install', 'chrome@stable', '--path', 'browser'], { cwd: P, encoding: 'utf8' }), m = (r.stdout || '').match(/chrome@\S+ (.+)/); if (!m) die('Chrome could not be downloaded. Install Chrome, or set CHROME_PATH.\n' + (r.stderr || '')); if (win) spawnSync('icacls', [at('browser'), '/grant', '*S-1-15-2-1:(OI)(CI)(RX)', '*S-1-15-2-2:(OI)(CI)(RX)', '/T', '/Q'], { stdio: 'ignore' }); // Chrome's sandbox must be able to read its own folder; read-only, this folder only
      fs.writeFileSync(at('.forge.json'), JSON.stringify({ ...config(), chrome: path.resolve(P, m[1].trim()) }, null, 2)); } console.log('browser     ' + findChrome());
    const g = await job('gpu', {}, os.tmpdir(), true); if (g.code) die('the browser could not run the test page (message above)'); const n = (g.log.match(/GPU (.*)/) || [])[1]; console.log('graphics    ' + (n || 'not detected')); if (!n || /swiftshader|llvmpipe|software/i.test(n)) console.log('WARNING: no graphics card in use. It will work, but very slowly. Use --draft, or a computer with a GPU.'); console.log('READY');
  },
  new() { fs.mkdirSync(P, { recursive: true }); for (const f of ['scene.js', 'camera.js']) { if (fs.existsSync(at(f))) die(f + ' already exists here'); fs.copyFileSync(path.join(SKILL, 'examples/watchmaker', f), at(f)); } console.log('starter scene copied to ' + P); },
  async stills() { await prepare(); const o = at('stills'); fs.mkdirSync(o, { recursive: true }); const r = await job('stills', { t: opt.t || '1', n: opt.spp || 32, scale: opt.scale || 1 }, o); console.log('pictures in ' + o); process.exit(r.code); },
  async toggles() { const t = opt.t || '1'; opt.t = ['', ':all', ':bevel', ':pbr', ':gi', ':imp', ':vol', ':dof'].map(x => t + x).join(','); await run.stills(); },
  async check() { await prepare(); const r = await job('check', { n: opt.spp || 16 }); process.exit(r.code || (r.result === 'bad' ? 2 : 0)); },
  async video() {
    const key = await prepare(), C = await cam(), fps = C.fps || 30, d = !!opt.draft, spp = opt.spp || (d ? 12 : 32), scale = opt.scale || (d ? .5 : 1), o = at(d ? 'frames-draft' : 'frames'), a = Math.round((+opt.from || 0) * fps), b = Math.round((+opt.to || C.duration) * fps), k = [key, spp, scale].join(), kf = d ? 'draft.key' : 'frames.key'; fs.mkdirSync(o, { recursive: true });
    if (stamp(kf) !== k) for (const f of fs.readdirSync(o)) if (/^\d{5}\.jpg$/.test(f)) fs.unlinkSync(path.join(o, f)); stamp(kf, k); const W = +(opt.workers || 2), t0 = Date.now(); console.log(`rendering ${b - a} frames, ${W} at a time`);
    const r = await Promise.all(Array.from({ length: W }, (_, i) => job('video', { a, b, n: spp, scale, mod: W, rem: i }, o))); if (r.some(x => x.code)) die('a renderer stopped. Run the same command again: it continues where it left off.'); console.log(`rendered in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
    for (let f = a; f < b; f++) if (!fs.existsSync(path.join(o, String(f).padStart(5, '0') + '.jpg'))) die(`frame ${f} is missing, run again`);
    const snd = ['audio.wav', 'audio.mp3', 'audio.m4a'].map(x => at(x)).find(x => fs.existsSync(x)), v = at('out', opt.from || opt.to ? 'part.mp4' : d ? 'draft.mp4' : 'video.mp4'); fs.mkdirSync(at('out'), { recursive: true });
    const e = spawnSync(findFfmpeg(), ['-y', '-loglevel', 'error', '-framerate', fps, '-start_number', a, '-i', path.join(o, '%05d.jpg'), ...(snd ? ['-ss', a / fps, '-i', snd] : []), '-frames:v', b - a, '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-crf', d ? 23 : 18, '-preset', d ? 'veryfast' : 'slow', ...(snd ? ['-map', '0:v', '-map', '1:a', '-af', 'apad', '-t', (b - a) / fps, '-c:a', 'aac', '-b:a', '192k'] : []), '-movflags', '+faststart', v].map(String), { stdio: 'inherit' }); if (e.status) die('encoding failed'); console.log('VIDEO ' + v + (snd ? '' : '  (silent: no audio file)'));
  },
  async estimate() { await prepare(); const C = await cam(), r = await job('time', { n: opt.spp || 32, scale: opt.scale || 1 }, os.tmpdir(), true), s = +(r.log.match(/SECONDS ([\d.]+)/) || [])[1]; if (!s) die('could not measure'); const m = s * C.duration * (C.fps || 30) / 60; console.log(`${s.toFixed(2)} s per frame: about ${m < 1 ? 'a minute' : (m * .8).toFixed(0) + ' to ' + Math.ceil(m * 1.3) + ' minutes'} for the whole video`); },
  async sound() { const C = await cam(); await import(pathToFileURL(at('scene.js'))); const { make } = await import('./sound.mjs'); make(window.SCENE.sound || {}, C.duration, at('audio.wav')); console.log('sound written to ' + at('audio.wav')); },
  async live() { await prepare(); const s = await serve(os.tmpdir(), {}, +(opt.port || 4177)); console.log(`open http://127.0.0.1:${s.address().port}   (Ctrl+C to stop)`); },
};
if (!Object.hasOwn(run, cmd)) { console.log(HELP); process.exit(1); } await run[cmd]();
