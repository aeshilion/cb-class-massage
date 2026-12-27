# 8 Short Rubs for Hands, Arms and Neck

A small class for the Class Builder. Eight films to follow along at the desk, in three modules. Your own hands are all you need.

This is a short break, not a treatment. Stop if it hurts. Skip any spot that is injured, swollen, hot or numb. Never press on the front or the sides of your neck. Stop if you feel dizzy, sick or tingling. If you are ill or unsure, ask a doctor first.

| Module | Films |
|---|---|
| Hands | Squeeze each finger, Roll your palm |
| Arms and shoulders | Knead your forearm, Knead your upper arm, Squeeze your shoulder |
| Neck and head | Rub the back of your neck, Tap your scalp, Stroke it out |

Import: `class-builder import-class <owner>/<repo> --server <url>`. All mp4 files are in Git LFS.

Each module has a text with the steps, one slide per rub with a silent loop (the first module starts with a slide on safety), the films with four chapters each, and a quiz.

## Change something

- `data/class.json` and `data/films.json` hold the texts. `node tools/build.mjs` writes the mapping, the module texts and the slides from them. The quizzes and `assets/` are edited by hand.
- New versions of the films keep their names: `node tools/swap-films.mjs <folder>` takes all eight from the paths in `source`, `node tools/swap-films.mjs squeeze-each-finger=<file.mp4>` takes one, `--check` only tests. The `.vtt` lies next to the `.mp4`. If one of them does not fit (size, format, chapter texts), nothing changes. Each film is written anew with “Made with AI” under the picture (`assets/made-with-ai.png`). The sound is copied as it is. `lessRed` in `data/films.json` names ovals in the picture (`box`, in pixels of the picture) and the seconds in which strong red inside them turns into the tone of skin; the values belong to this version of the film. The seconds start half a picture before each cut, so that the first picture after it is inside. `data/film-sources.json` remembers what each film was made from (film, chapters, label, ovals); a film is written again as soon as one of them changes. Needs ffmpeg and ffprobe.
- `node tools/build.mjs --pictures` cuts the loops for the slides out of the films again, at the times in `loop`. Only needed when the pictures change; check the times first, because they belong to the films in this repo. `seamless` means that the last pose is the first one, all other loops end with a short fade. Needs ffmpeg.
- Each film has a one-sentence `description` in `data/films.json`; a `note` is added to the text of its slide. The mapping has no field for it, so an import does not bring it along.
- The player shows the text of a slide (`slides/*.md`), not the text of a module. That is why the cautions stand in the first slide text of every module.
- The films travel with a push only if `.git/hooks/pre-push` runs `git lfs pre-push "$@"`. On the Mac this class was built on, that file is there, and the global push hook passes on to it. In a fresh clone it is missing: write it again, or run `git lfs push origin main` by hand.

## Sources

Adapted from J. H. Kellogg, The Art of Massage, edition of 1923 (public domain), [full text](https://archive.org/stream/33631000R.nlm.nih.gov/33631000R_djvu.txt). The book shows the strokes on a patient. Our own additions: doing them on yourself, all counts, clicks and pauses, the change of hands and the safety notes. The medical claims of the book are not part of this course.

| Film | Page |
|---|---|
| Squeeze each finger | 79 |
| Roll your palm | 79 |
| Knead your forearm | 80 |
| Knead your upper arm | 80 |
| Squeeze your shoulder | 80–81 |
| Rub the back of your neck | 121–122 |
| Tap your scalp | 87, 119 |
| Stroke it out | 121–122 |

The woman in the pictures does not exist. The pictures are made with AI from a 3D model, and the voice is computer-generated. Made by EA Projektentwicklung.
