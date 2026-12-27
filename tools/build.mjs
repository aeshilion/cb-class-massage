// Writes the mapping, the module texts and the slides from data/: node tools/build.mjs
// With --pictures it also cuts the silent loops and stills for the slides out of the films (needs ffmpeg).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => JSON.parse(readFileSync(join(repo, path), 'utf8'));
const write = (path, text) => { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), text); };
const two = (n) => String(n).padStart(2, '0');
const course = read('data/class.json');
const modules = read('data/films.json');
const stop = 'This is a short break, not a treatment. Stop if it hurts.';
const care = ['Skip any spot that is injured, swollen, hot or numb.', 'Never press on the front or the sides of your neck.', 'Stop if you feel dizzy, sick or tingling.', 'If you are ill or unsure, ask a doctor first.'];

const page = (title, cls, main, picture, script = '') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<link rel="stylesheet" href="../../../shared/rub.css">
</head>
<body${cls}>
<main>
${main}
</main>
<figure>
${picture}
<figcaption>Made with AI</figcaption>
</figure>${script}
</body>
</html>
`;

const mapped = modules.map((m, at) => {
  const dir = `modules/${m.id}`;
  const slides = [];
  const narration = [];
  if (at === 0) {
    slides.push(`${dir}/slides/before-you-start.html`);
    narration.push(`${dir}/slides/before-you-start.md`);
    write(slides[0], page('Before you start', ' class="care"', `<h1>A break, not a treatment</h1>
<ul>
<li>Stop if it hurts.</li>
<li>Stop if you feel dizzy, sick or tingling.</li>
<li>Skip any spot that is injured, swollen, hot or numb.</li>
<li>Never press on the front or the sides of your neck.</li>
<li>Ill or unsure? Ask a doctor first.</li>
</ul>`, '<img src="../../../assets/portrait.jpg" alt="A woman in a teal sweater sits at a wooden desk, her hands resting on it.">'));
    write(narration[0], `# Before you start\n\nSit at your desk. Your own hands are all you need.\n\n${stop} ${care.join(' ')}\n`);
  }
  m.films.forEach((f, i) => {
    const file = `${dir}/slides/${f.name}`;
    slides.push({ file: `${file}.html`, sources: [{ title: `J. H. Kellogg, The Art of Massage, 1923, ${f.pages}`, url: course.book }] });
    narration.push(`${file}.md`);
    write(`${file}.html`, page(f.title, '', `<h1>${f.title}</h1>
<p>${f.line}</p>`, `<video src="${f.name}.mp4" poster="${f.name}.jpg" muted autoplay loop playsinline disablepictureinpicture aria-label="${f.alt}"></video>`, '\n<script src="../../../shared/rub.js"></script>'));
    // the player shows this text but not the module text, so every module opens with the cautions
    const first = at > 0 && i === 0 ? `${stop} ${care.join(' ')}\n\n` : '';
    write(`${file}.md`, `# ${f.title}\n\n${first}${f.description}${f.note ? ` ${f.note}` : ''}\n\nTo follow along, open the film “${f.title}” under “Instructions”.\n`);
    if (process.argv.includes('--pictures')) {
      const video = join(repo, `${dir}/instructions/${two(i + 1)}-${f.name}.mp4`);
      const [from, to] = f.loop;
      // the picture inside the film card, without its round corners; if the last pose is not the first one, the loop ends in the colour of the slide
      const end = f.seamless ? '' : `,fade=t=out:st=${(to - from - 0.4).toFixed(3)}:d=0.35:color=0xe2d1bb`;
      const look = `crop=1152:828:696:116,scale=1002:720,fps=30,setsar=1${end},format=yuv420p`;
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-t', String(to - from), '-i', video, '-vf', look, '-an', '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', '-map_metadata', '-1', join(repo, `${file}.mp4`)], { stdio: ['ignore', 'inherit', 'inherit'] });
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(repo, `${file}.mp4`), '-frames:v', '1', '-q:v', '3', join(repo, `${file}.jpg`)], { stdio: ['ignore', 'inherit', 'inherit'] });
    }
  });
  write(`${dir}/README.md`, `# ${m.title}\n\n${stop}\n\nBefore you start:\n\n${care.map((c) => `- ${c}`).join('\n')}\n\n${m.films.map((f) => `## ${f.title}\n\n${f.steps.map((s, n) => `${n + 1}. **${s.title}.** ${s.say}`).join('\n')}`).join('\n\n')}\n\nUnder “Instructions” there is a film to follow along for each of them.\n`);
  return {
    number: at + 1, id: m.id, title: m.title, knowledge: `${dir}/README.md`, topics: m.films.map((f) => ({ id: f.name, title: f.title })), slides, narration, demos: [],
    instructions: m.films.map((f, i) => { const path = `${dir}/instructions/${two(i + 1)}-${f.name}`; return { title: f.title, video: `${path}.mp4`, index: `${path}.vtt` }; }),
    labs: [], quiz: `${dir}/quiz.json`,
  };
});

write('class-builder-mapping.json', JSON.stringify({
  schema: 'class-builder-mapping/1', type: 'health', slug: course.slug,
  course: { title: course.title, description: course.description, level: 'Beginner', tags: course.tags, lastUpdated: course.lastUpdated, language: 'en', free: true, image: 'assets/class-image.webp', banner: 'assets/class-image.banner.webp', setupRequirements: [] },
  modules: mapped,
}, null, 2) + '\n');
console.log(`${mapped.length} modules, ${mapped.flatMap((m) => m.instructions).length} films`);
