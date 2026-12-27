// Puts new versions of the films in, under the same names. Nothing changes unless all of them pass.
//   node tools/swap-films.mjs <folder>                      all eight, from the paths "source" in data/films.json
//   node tools/swap-films.mjs squeeze-each-finger=<x.mp4>   single films, any file name; the .vtt lies next to the .mp4
//   add --check to test without copying. Needs ffmpeg and ffprobe.
// Each film is written anew, once, with “Made with AI” under the picture; the sound is copied. "lessRed" in data/films.json names ovals in which strong red turns into the tone of skin.
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const given = args.filter((a) => a !== '--check');
const films = JSON.parse(readFileSync(join(repo, 'data/films.json'), 'utf8'))
  .flatMap((m) => m.films.map((f, i) => ({ ...f, target: join(repo, 'modules', m.id, 'instructions', `${String(i + 1).padStart(2, '0')}-${f.name}`) })));

const jobs = [];
const problems = [];
const single = given.filter((a) => /^[a-z-]+=/.test(a));
if (!given.length || (single.length !== given.length && given.length !== 1)) {
  console.error('Usage: node tools/swap-films.mjs <folder> | <film>=<file.mp4> ... [--check]');
  process.exit(2);
}
if (single.length) for (const arg of single) {
  const [, name, path] = arg.match(/^([a-z-]+)=(.*)$/);
  const film = films.find((f) => f.name === name);
  if (!film) problems.push(`${name}: no such film. There are: ${films.map((f) => f.name).join(', ')}`);
  else if (jobs.some((j) => j.film === film)) problems.push(`${name}: named twice`);
  else jobs.push({ film, mp4: resolve(path) });
} else for (const film of films) jobs.push({ film, mp4: resolve(given[0], film.source) });

const seconds = (t) => t.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
const md5 = (path) => createHash('md5').update(readFileSync(path)).digest('hex');
for (const job of jobs) {
  const { film, mp4 } = job;
  const bad = (text) => problems.push(`${film.name}: ${text}`);
  const vtt = mp4.replace(/\.mp4$/i, '.vtt');
  if (!/\.mp4$/i.test(mp4)) { bad(`not an .mp4: ${mp4}`); continue; }
  const missing = [mp4, vtt].filter((p) => !existsSync(p));
  if (missing.length) { bad(`missing ${missing.join(' and ')}`); continue; }
  if (statSync(mp4).size > 50 * 1024 * 1024) bad('mp4 over 50 MB');
  if (statSync(vtt).size > 256 * 1024) bad('vtt over 256 KB');
  let length = 0;
  try {
    const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,width,height', '-of', 'json', mp4], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
    length = Number(info.format.duration);
    const picture = info.streams.find((s) => s.width);
    if (picture?.codec_name !== 'h264') bad(`picture is ${picture?.codec_name ?? 'missing'}, not h264`);
    else if (picture.width !== 1920 || picture.height !== 1080) bad(`picture is ${picture.width} x ${picture.height}, not 1920 x 1080`);
    if (!info.streams.some((s) => s.codec_name === 'aac')) bad('no aac sound');
  } catch { bad('ffprobe cannot read the mp4'); }
  const text = readFileSync(vtt, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.startsWith('WEBVTT')) bad('vtt does not start with WEBVTT');
  const cues = job.cues = [...text.matchAll(/^([\d:.]+) --> ([\d:.]+).*\n([\s\S]*?)(?:\n\n|\n*$(?![\s\S]))/gm)].map((m) => ({ from: seconds(m[1]), to: seconds(m[2]), lines: m[3].trim().split('\n') }));
  if (cues.length !== film.steps.length) bad(`${cues.length} chapters, not ${film.steps.length}`);
  else cues.forEach((cue, i) => {
    const want = [film.steps[i].title, film.steps[i].done];
    if (cue.lines.join('|') !== want.join('|')) bad(`chapter ${i + 1} says “${cue.lines.join(' | ')}”, the script says “${want.join(' | ')}”`);
    if (!(cue.from < cue.to) || (i && cue.from < cues[i - 1].to - 0.001) || (length && cue.to > length + 0.5)) bad(`chapter ${i + 1} has a wrong time`);
  });
}

if (!existsSync(join(repo, 'assets/made-with-ai.png'))) problems.push('assets/made-with-ai.png is missing');
if (problems.length) {
  console.error(`${problems.length} problem(s), nothing changed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
// strong red becomes the tone of skin; skin of a normal colour, hair and wall keep theirs
const lessRed = (file) => {
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const n = 33, rows = [`LUT_3D_SIZE ${n}`];
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    const [R, G, B] = [r, g, b].map((x) => x / (n - 1)), max = Math.max(R, G, B), d = max - Math.min(R, G, B), s = max ? d / max : 0;
    const h = d === 0 ? 0 : ((max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4) * 60 + 360) % 360;
    const w = (1 - step(8, 14, Math.min(Math.abs(h - 2), 360 - Math.abs(h - 2)))) * step(0.28, 0.38, s) * step(0.18, 0.28, max);
    const c = max * (0.3 + 0.25 * (s - 0.28)), to = [max, max - c + c * 0.3, max - c]; // hue 18 degrees
    rows.push([R, G, B].map((v, i) => (v * (1 - w) + to[i] * w).toFixed(5)).join(' '));
  }
  writeFileSync(file, `${rows.join('\n')}\n`);
};
// one soft-edged oval per entry of "lessRed": { box: [x, y, width, height] inside the picture, times: [[from, to], ...] }
const ovals = (film) => {
  const list = film.lessRed ?? [];
  if (!list.length) return '[0:v]';
  const soft = "st(0,clip((hypot((X-W/2)/(W/2),(Y-H/2)/(H/2))-0.75)/0.25,0,1));255*(1-ld(0)*ld(0)*(3-2*ld(0)))";
  // exact rounding: without it the way to RGB and back makes each oval two steps darker
  return `sws_flags=accurate_rnd+full_chroma_int;[0:v]split=${list.length + 1}[p0]${list.map((_, i) => `[c${i}]`).join('')};` + list.map(({ box: [x, y, w, h], times }, i) =>
    `[c${i}]crop=${w}:${h}:${680 + x}:${100 + y},lut3d=red.cube,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='${soft}'[m${i}];` +
    `[p${i}][m${i}]overlay=${680 + x}:${100 + y}:enable='${times.map(([from, to]) => `gte(t,${from})*lt(t,${to})`).join('+')}'[p${i + 1}];`).join('') + `[p${list.length}]`;
};
const label = join(repo, 'assets/made-with-ai.png');
const sourcesFile = join(repo, 'data/film-sources.json');
const sources = existsSync(sourcesFile) ? JSON.parse(readFileSync(sourcesFile, 'utf8')) : {};
const work = mkdtempSync(join(tmpdir(), 'films-'));
const todo = [];
for (const job of jobs) {
  // everything that goes into the film: both files, the label and the ovals
  job.sum = createHash('md5').update([md5(job.mp4), md5(job.mp4.replace(/\.mp4$/i, '.vtt')), md5(label), JSON.stringify(job.film.lessRed ?? [])].join(' ')).digest('hex');
  // a file under 100 KB is a Git LFS pointer, not a film
  job.same = existsSync(`${job.film.target}.mp4`) && statSync(`${job.film.target}.mp4`).size > 100 * 1024 && sources[job.film.name] === job.sum;
  if (!job.same && !check) todo.push(job);
  else console.log(`${job.film.name}: ${job.same ? 'same film' : 'would be replaced'}`);
}
if (todo.some((j) => j.film.lessRed?.length)) lessRed(join(work, 'red.cube'));
const run = promisify(execFile);
const stop = new AbortController();
const write = async ({ film, mp4 }, i) => {
  // the picture lies at 680,100 and is 1184 x 860; the label ends at its right edge, in the middle between picture and bar
  await run('ffmpeg', ['-v', 'error', '-y', '-i', mp4, '-i', label, '-filter_complex', `${ovals(film)}[1:v]overlay=1864-w:997-h/2,format=yuv420p[v]`, '-map', '[v]', '-map', '0:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-c:a', 'copy', '-movflags', '+faststart', join(work, `${i}.mp4`)], { cwd: work, signal: stop.signal });
};
const fresh = [];
try {
  // the films are written in the temp folder; the repo is touched only when all of them are there
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map((job, k) => write(job, i + k)));
  const big = todo.filter((_, i) => statSync(join(work, `${i}.mp4`)).size > 50 * 1024 * 1024);
  if (big.length) throw new Error(`over 50 MB after writing: ${big.map((j) => j.film.name).join(', ')}`);
  todo.forEach(({ film, mp4 }, i) => {
    mkdirSync(dirname(film.target), { recursive: true });
    for (const [from, end] of [[join(work, `${i}.mp4`), '.mp4'], [mp4.replace(/\.mp4$/i, '.vtt'), '.vtt']]) { fresh.push(`${film.target}${end}.new`); copyFileSync(from, `${film.target}${end}.new`); }
  });
  for (const { film, sum } of todo) {
    for (const end of ['.mp4', '.vtt']) renameSync(`${film.target}${end}.new`, `${film.target}${end}`);
    sources[film.name] = sum;
    writeFileSync(sourcesFile, `${JSON.stringify(sources, null, 2)}\n`);
    console.log(`${film.name}: replaced`);
  }
} catch (error) {
  stop.abort();
  for (const path of fresh) rmSync(path, { force: true });
  rmSync(work, { recursive: true, force: true });
  console.error(`Stopped, films not named above are unchanged: ${error.message}`);
  process.exit(1);
}
rmSync(work, { recursive: true, force: true });
