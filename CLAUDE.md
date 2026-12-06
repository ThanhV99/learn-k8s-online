# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"learn-k8s-online" (repo github.com/ThanhV99/learn-k8s-online): a Vietnamese-language site that teaches Kubernetes and system design through animated, step-by-step SVG diagrams. Plain HTML/CSS/JS with no dependencies, no build step, no package.json and no test suite. All user-facing text and code comments are in Vietnamese; keep new content in Vietnamese.

## Running

- Open `index.html` directly in a browser, or serve statically: `npx serve .`
- Syntax-check after edits: `node --check app.js catalog.js lessons/*.js`
- Lessons load in Node with a stub: `node -e 'global.window={};require("./catalog.js");global.htbLesson=window.htbLesson;for(const l of window.LESSONS)require("./lessons/"+l.id+".js");console.log(Object.keys(window.LESSON_DATA).length)'`. This fails if a catalog entry has no matching file. Use it to check that node ids, stat keys and module order are consistent.
- Node labels must fit in the 172px box next to the icon: about 14 characters for `label` and 17 for `sub`.
- No automated tests exist. To verify a change, load the page (e.g. via the Playwright MCP tools) and step through the affected lesson. Deep links have the form `#/<lesson-id>/<step>`, where step is 1-based.
- Keyboard: `→`/`←` step, `R` replay step, `Ctrl K` search, `Esc` close menu.

## Architecture

The site is data-driven. `index.html` loads only `catalog.js` and `app.js` as classic scripts (not modules), and they communicate through globals. Lesson content is loaded on demand:

- `catalog.js` defines three levels: `window.TOPICS` (topics shown on the home page, `{id, icon, title, summary}`), `window.MODULES` (groups inside a topic, each with a `topic` id) and `window.LESSONS`: one light entry per lesson (`id, module, title, summary, minutes, level`), enough for the sidebar, search and progress. It also defines `window.LESSON_DATA` and `window.htbLesson(id, data)`. The full schema is documented in its header comment and in `README.md`.
- `lessons/<id>.js` holds one lesson's content and calls `htbLesson("<id>", { nodes, stats, steps, quiz })`. The file name must equal the catalog `id`. Adding a lesson = one catalog entry + one new file. The Kubernetes lessons are adapted from kubernetes.io/docs/tutorials.
- `quiz` (inside the lesson file) holds hand-written multiple-choice questions. The correct answer is always `a[0]` and is shuffled at render time; `step` is 1-based.
- `app.js` loads a lesson file with a `<script>` tag when the lesson is opened (`loadLesson`, `ready`), merges the data into the catalog entry (so `l.steps` exists only after loading), and prefetches the next lesson. `go` and `startQuiz` are async; `navToken` drops a load the user has already navigated away from. Script tags (not `fetch`) keep `file://` working. Code that walks all lessons must skip unloaded ones (`l.steps` undefined): e.g. the quiz's distractor commands come only from lessons already loaded.
- **Routes.** `#/` = topic picker (`showHome`), `#/chu-de/<topic>` = one topic's lesson list (`showTopic`); both render into `#browse` and set `body.browsing`, which hides `#lesson-view` and the step bar. Opening a lesson clears `browsing`. The sidebar always shows the current topic only (or the topic list on `#/`); a search query searches all topics. The "Học" tab always links to `#/`. Lesson numbers in the sidebar count within the topic.
- `app.js` has two modes on the same page and SVG stage: learn (`#/<id>/<step>`) and quiz (`#/kiem-tra/<id>`, `startQuiz`). `openLesson(l, mode)` is shared. `body.mode-quiz` hides `.learn-only` elements; without it, `.quiz-only` elements are hidden. `makeQuiz` mixes the lesson's `quiz` questions with auto-generated ones: click the destination node of a step's first packet, pick a step's first `cmd` line, and order 4 consecutive step titles. Changing a lesson's flows, cmds or step titles therefore changes its quiz. In learn mode, Next on a lesson's last step opens that lesson's quiz, and the results screen links to the next lesson. Best scores are stored in `localStorage["htb-quiz"]`.
- `app.js` is a single IIFE engine. `go(id, step)` opens a lesson and rebuilds the SVG (`buildStage`). `showStep(i)` applies the step's state and calls `runFlows()`, which animates packets turn by turn.

Behaviors that are not obvious from any single file:

- **Edges are derived, not declared.** `buildStage` draws a line for every node pair that appears in any step's `flows` across the whole lesson. A step lights up the edges it uses and dims the rest. Every node id used in `flows` must exist in `nodes`, or the stage throws.
- **Flow shape.** In `flows`, an entry is either one packet `[from, to, type, label]` (its own turn) or an array of packets that animate at the same time. Types are `req`, `res`, `hs` and `fail`; a `fail` packet stops 62% of the way along its edge. Packets from a step's last turn stay at their destination until the step changes.
- **`stats` and `badges` are cumulative.** The value shown at step N merges steps 0..N (`statsUntil`, `badgesOf`), so a value set once persists unless a later step overwrites it. Set a badge to `""` to hide it. `focus`, `dim` and `down` apply to their own step only. So does `cmd` (terminal lines shown under the step text; `> ` prefix = output, `# ` = comment, anything else gets a `$` prompt).
- **Array order matters.** `MODULES` must be grouped in `TOPICS` order and `LESSONS` in `MODULES` order. The order of `window.LESSONS` controls sidebar numbering and what Next/Back do at lesson boundaries (`siblingLesson`): they move only within the same topic; after the last lesson's quiz, the results button returns to `#/`. Each lesson's `module` must match a `MODULES` id, and each module's `topic` a `TOPICS` id.
- **Coordinates.** Node positions are box *centers* in an 800×460 viewBox, and each box is 172×62 (`NODE_W`/`NODE_H`). Space nodes far enough apart that boxes and packet labels don't overlap.
- **Fonts are self-hosted.** JetBrains Mono variable woff2 files (latin, vietnamese, latin-ext subsets; OFL license in `fonts/OFL.txt`) are declared with `@font-face` at the top of `styles.css`; `index.html` preloads latin + vietnamese. There are no external requests.
- **Progress.** A lesson is marked done in `localStorage["htb-done"]` only when the user presses Next ("✓ Xong bài") on its last step (`next()`). Merely showing the last step (deep link, outline click, Back from the next lesson) does not count. Quiz scores are in `"htb-quiz"`. The theme is stored in `"htb-theme"` and applied as `data-theme` on `<html>`, which `styles.css` reads for light/dark.
- **Motion is intentional.** `reduceMotion` is hard-coded to `false` because packet animation is lesson content. Only decorative CSS motion honors `prefers-reduced-motion` (`reduceDecor`). Don't "fix" this.
- Timings shown in lessons are illustrative numbers for comparison, not real measurements.
