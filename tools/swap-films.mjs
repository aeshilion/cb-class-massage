// Puts new versions of the films in, under the same names. Nothing changes unless all of them pass.
//   node tools/swap-films.mjs <folder>                      all eight, from the paths "source" in data/films.json
//   node tools/swap-films.mjs squeeze-each-finger=<x.mp4>   single films, any file name; the .vtt lies next to the .mp4
//   add --check to test without copying. Needs ffprobe.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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
for (const { film, mp4 } of jobs) {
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
  const cues = [...text.matchAll(/^([\d:.]+) --> ([\d:.]+).*\n([\s\S]*?)(?:\n\n|\n*$(?![\s\S]))/gm)].map((m) => ({ from: seconds(m[1]), to: seconds(m[2]), lines: m[3].trim().split('\n') }));
  if (cues.length !== film.steps.length) bad(`${cues.length} chapters, not ${film.steps.length}`);
  else cues.forEach((cue, i) => {
    const want = [film.steps[i].title, film.steps[i].done];
    if (cue.lines.join('|') !== want.join('|')) bad(`chapter ${i + 1} says “${cue.lines.join(' | ')}”, the script says “${want.join(' | ')}”`);
    if (!(cue.from < cue.to) || (i && cue.from < cues[i - 1].to - 0.001) || (length && cue.to > length + 0.5)) bad(`chapter ${i + 1} has a wrong time`);
  });
}

if (problems.length) {
  console.error(`${problems.length} problem(s), nothing changed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
for (const { film, mp4 } of jobs) {
  const same = existsSync(`${film.target}.mp4`) && md5(`${film.target}.mp4`) === md5(mp4);
  if (!check) {
    mkdirSync(dirname(film.target), { recursive: true });
    for (const end of ['.mp4', '.vtt']) { copyFileSync(mp4.replace(/\.mp4$/i, end), `${film.target}${end}.new`); renameSync(`${film.target}${end}.new`, `${film.target}${end}`); }
  }
  console.log(`${film.name}: ${same ? 'same film' : check ? 'would be replaced' : 'replaced'}`);
}
