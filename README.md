# Mediating Hybrids

Two participants from different cultures each bring an identity object, and together imagine hybrid objects.

- `/`: **Phase A** (spec steps A1–A14). Each participant works on their own phone (or a phone-size window): an opening in three screens (greeting and a choice of language, all in English; only the English button is active for now; invitation, over a film of a plastered wall with a garden seen through a narrow gap, with quiet wind and birds; consent), one short form (first name, optional last name, cultural background; the partner and the shared screen see the first name only), a short guidance to think of an object that carries their cultural identity, choosing a picture of it (upload / gallery / openly licensed web search), one form with five short questions about it (why, who, where and when it is used, and a memory connected to it; up to 50 words each, no AI), then a studio picture of the object (Gemini) with labelled arrows to its colours, materials, textures and parts (Claude), which the participant edits directly on the picture (tap a label to change, delete or move it; add new ones; no AI). Ends by telling them the phone part is over and inviting both to one shared screen and keyboard (Phase B).
- `/phase-b`: **shared screen** (Phase B). Keep it open full screen on the shared computer. It shows the active project: the newest, or the one chosen with "Open shared screen" on the admin page. While the pair is on their phones it shows both of them live (name, progress, object, the first four answers, labelled studio picture — never the cultural identity or the memory of step A11); when both reach step A14 it switches to Phase B step B1 ("Meet each other's objects": the pair present their objects to each other, then press "Move to next stage" and confirm; start and end times are saved and exported to `phase_b.xlsx`). Then step B2 ("Imagine a shared future"): a 40-second looping film of a restless sea in fog, with quiet waves and wind. Four sentences appear over it one by one, once; the fourth, the question, stays with "Move to next stage" while the film goes on. The sentences and the darkness of the film are set on the admin page. The film (`public/phase-b/sea.mp4`, silent) and its sound (`sea.aac`) are fixed files; the sentences, their timing and the sound are in `lib/phase-b/sea.ts` and `components/phase-b/SeaFilm.tsx`. Browsers allow sound only after a click on the page, so after a refresh it returns with the next click. If the film can't play, the sentences are shown as plain text. Then step B3 ("Create your hybrid object"): a menu of the seven mechanisms, which work with the pair's own objects (the transparent studio pictures of step A12, or new ones made on entering B3 for older projects). "This is our object" adds an object to the pair's bank with everything made on the way; they can use as many methods as they like, and choose one final object to go on with. Refreshing the page returns to the menu: the bank stays, unapproved work doesn't. Then step B4 ("The life of your object"): four questions about the pair's hybrid object, at most two follow-up questions per answer from Claude, a storyboard of six panels written by Claude and drawn by Gemini, free-text changes with every version kept, and a joint approval. After B4 a placeholder is shown until the next steps are specified. "Clear shared screen" brings back the waiting screen.
- `/admin`: projects (participant links, QR codes, progress, export) and every text and prompt. **Shared theme**, at the top of the Projects tab, is one switch for all pairs: while it is on, step A4 asks for objects that have to do with the theme or purpose written there (for example "welcoming guests"). Changes reach the phones at once. The theme each participant was given is saved and exported; it is not shown on the shared screen or sent to any AI. It is kept in `data/shared-theme.json`, apart from the settings.
- `/mechanisms`: the seven **hybrid methods** on their own, with two fixed objects, for testing only. In the activity they open inside the shared screen, in step B3.
- `/hybrid`: the earlier two-person prototype (questions → Gemini hybrid image).

## Setup

1. Install [Node.js](https://nodejs.org) 20 or newer.
2. Put your keys in `.env.local` (see `.env.example`):
   - `ANTHROPIC_API_KEY`: writes the questions and the hybrid concept (Claude Opus 5.5)
   - `GEMINI_API_KEY`: generates the hybrid image
   - `GEMINI_IMAGE_MODEL` (optional): defaults to `gemini-2.5-flash-image`
   - `ADMIN_PASSWORD` (optional): protects the `/admin` settings page. Set it before putting the app online.
3. Install and run:

```
npm install
npm run dev
```

Open http://localhost:3000/admin, press **+ New project**, and click "Open participant 1" and "Open participant 2" (each opens a phone-size window). "Open shared screen" puts the project on the shared screen and opens it. To use real phones, pick the Wi-Fi address under "Links use" and scan the QR codes (the phones must be on the same network). Restart the server after changing `.env.local`.

## Phase A data

- Every project is saved while it runs in `data/project_N/` (in the database, or on disk without one): `project.json` (all answers and the chat) and `images/` (the object image, named `<object name>_p<1|2>.jpg`, and the studio picture). A participant can reload the page and continue where they stopped. Declining at step 1 deletes that participant's data.
- **Export Project (ZIP / XLSX)** (admin page) downloads `project_N.zip` (without a database a copy is also saved in `exports/`). It contains `participants.xlsx` (with the shared theme, image licence and credit), the object images, `object_analysis_<id>.xlsx`, `physical_features_<id>.xlsx` (labels with their arrow points), `studio_picture_<id>.png` (transparent; `.jpg` in older projects), `labelled_picture_<id>.svg` and `.png`, `phase_b.xlsx` (Phase B step times), `hybrid_objects.xlsx` and `hybrid_objects/` (step B3: every object with all its versions, settings and pictures, the final one marked, and the visits to each mechanism), `storyboard.xlsx` and `storyboard/` (step B4: the answers, follow-up questions, change requests, all versions and pictures) and `project.json`.
- `data/` and `exports/` hold personal data and are not committed to git.
- Gallery: put pictures (jpg, png, webp, gif) in `Identity_objects_gallery/`. They appear on the next page load; the file name is the caption (`Chanukah_lamp.jpg` → "Chanukah lamp").
- Web search uses Openverse (Creative Commons and public domain only), with Wikimedia Commons as fallback. The chosen picture is downloaded with its licence, author and source.
- For the labels (step A12) Claude receives the Gemini studio picture, the object's name and the five answers of steps A10–A11. In Method 4 it receives the first four answers, not the memory. The cultural identity is not sent to any AI. Gemini receives the participant's photo and the object name. It never receives the participant's name.
- Diagram on step 14: replace `public/phase-a/diagram.svg` with the real diagram.

## Hybrid mechanisms

- In step B3 the objects are the pair's own, and everything prepared once per object is kept in `data/project_N/mechanisms/`. The folders below are for the test pages at `/mechanisms`.
- **Objects** are transparent cutouts in `mechanisms/objects/` (the file name is the object's name). Chanukah lamp and Keffiyeh are ready. `POST /api/mechanisms/objects` with `{"galleryFile": "<file>"}` makes a cutout of any picture in `Identity_objects_gallery/`: Gemini redraws the object alone on a flat green (or magenta) background, and `lib/cutout.ts` makes that colour transparent.
- **Method 1 (Clash)**: Claude studies both cutouts and returns, for each object, its parts (possible connection places) and its distinctive features, plus 4 alternatives with a value for every slider. Gemini draws the 4 in parallel. After the pair chooses one, the sliders (base object, feature, action: add/overlay/replace, connection place, scale, contrast, finish, function, arrangement) change the parameters, and each "Generate" draws a new version. When the base stays the same, the current picture is sent too, with the list of what changed. All versions stay in a strip so the pair can go back.
- The screen shows the first two cutouts, or the ones named in `?a=<id>&b=<id>` (ids are the file names without `.png`).
- **"This is our object"** asks for a name (optional). In step B3 it saves to the project, and Claude names the object if needed and describes it in one sentence for the storyboard. At `/mechanisms` it writes `data/hybrids/hybrid_N/`: `hybrid.json` (the name, objects, analysis, every version's parameters) and one image per version, plus `final.png`.
- **Method 2 (Self-Organization)** at `/mechanisms/self-organization`: The start button ("Change the balance of things") has Claude split each object into 4–5 components, and Gemini draws each component alone (keyed out to a transparent PNG). This runs once per object; the result is kept in `mechanisms/components/<object>/` (delete the folder to redo it). In the middle the components float like particles, then pile up inside a closed box, using matter-js physics in the browser. A click lets chance move the box (shake, tilt, spin, float, or random). Under each object the participants choose which components go in and how many of each (− / +, 0–12; clicking the picture leaves it out or puts it back). Added pieces fall in from the top, and the pile stays. "Make it an object" turns the pile into an object.
- **Method 6 (Plus and Minus)** at `/mechanisms/plus-and-minus`, after Munari and Belgrano's game *Più e meno*: Claude finds 3–5 parts in each object and Gemini draws each part flat, like a print. This runs once per object; the result is kept in `mechanisms/layers/<object>/` (delete the folder to redo it; delete one PNG to redraw only that part). Each part lies on its own see-through sheet beside a shared pile, together with a sheet of the complete object. Dragging a sheet into the pile (plus) adds a copy, so each can be used many times (up to 20 sheets in the pile); dragging a copy out removes it (minus). The pair turns and resizes the copies (40–250%), duplicates them, and moves a sheet to the top, to the bottom, or past the next sheet that overlaps it. "Make it an object" (at least one sheet from each object) sends Gemini a picture of the pile, its parts and their order (a whole object only when its sheet is in the pile, so what was left out stays out); the scale then moves the object towards sculptural or functional. Before a functional object is made, the pair answers "What is it for?": one of three ideas from Claude (asked once per pile), their own words, or "Surprise us", which leaves it to Gemini. The use is shown on the object and saved with it. Its spec is in chapter 7 of the main spec (earlier version: `archive/ARCHIVE_SPEC_Hybrid_Mechanisms_6_onward.docx`).
- **Method 7 (Side by Side)** at `/mechanisms/side-by-side`, after Achille Castiglioni's ready-mades: two whole objects are joined into a third one, and the joint stays visible. Claude designs three alternatives (each object extended by the other, and a new use from both) and Gemini draws them (a soft object is first drawn laid open, once, into `mechanisms/open/`, so that it can take any shape; Claude also writes a short card for every object there; Claude checks every picture, and a clear fault such as a floating part is drawn again once), each with one sentence on what it is for and the parts that were added. The pair picks one, or writes a use of their own (up to 3), and develops it with five controls over its use (three sliders, two questions) that Claude prepares for that object. "Update the object" makes a new version: three rounds for the whole work, and only what succeeds is counted. Any version can be approved and named; without a name it keeps the title Claude gave it. Its spec is in chapter 7 of the main spec (earlier version: `archive/ARCHIVE_SPEC_Hybrid_Mechanisms_6_onward.docx`).
- **Method 8 (Flip and combine)** at `/mechanisms/grid`, a development of Split: Participant 2's object lies exactly over Participant 1's, under a grid of vertical, horizontal or diagonal strips, or squares. A click turns a piece over and reveals the hidden object behind it; dragging turns every piece it passes (all to the same side). The pair sets the kind of grid, its density (2–16), colour or black and white, and switches the lines of the grid on and off. "Capture" keeps the picture as it is on the screen; "Make it an object" sends Gemini the picture without the lines and both objects (in black and white when the picture is), and works as in Split.
- Texts and prompts: admin → "Method 1: Clash" and "Methods: shared". Slider names and the words each slider stop adds to the image prompt: `lib/mechanisms/clash.ts`.

## Settings page (/admin)

Open http://localhost:3000/admin to control everything without touching code:

- **Projects (Phase A)**: new project, participant links and QR codes, live progress, export
- **Phase A texts**: every text in steps 1–14
- **Features table**: Claude model, effort and the two prompts for the features table (build and correct)
- **Questions** (/hybrid): Claude model, effort, number of questions, system prompt, request message
- **Hybrid concept**: model, effort, system prompt, request message, how the conversation transcript is written
- **Image**: Gemini model, the full image prompt, whether the participants' photos are sent, aspect ratio
- **Object description**: how each object is introduced to Claude
- **Interface texts**: every label, button and loading message participants see

Templates use placeholders such as `{count}`, `{nameA}`, `{transcript}` or `{image_prompt}`. Each field lists the ones it accepts. Changes are saved to the database (without one: `config/settings.json`) and apply from the next request. Use Export/Import to keep or share prompt versions.

## Deploying

`npm run build` then `npm start`, or deploy to Vercel and set the same variables under Project → Settings → Environment Variables. The keys are only read on the server (`app/api/*`) and never sent to the browser. Online the app needs a database (below) and `ADMIN_PASSWORD`: without the password `/admin` stays closed there.

### Database and real time

- Everything that is saved (projects, pictures, hybrids, storyboards, the shared screen, the settings) goes through `lib/storage/`: to **Postgres** when `DATABASE_URL` is set, otherwise to this computer's disk as before. The keys are the same as the file paths (`data/project_1/project.json`), in the tables `documents` (JSON) and `files` (pictures). The tables are created on first use.
- Set up: Vercel → the project → Storage → Create Database → **Neon (Postgres)** → connect it to the project. That adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` by itself. Deploy again.
- To use the same database on this computer, copy both into `.env.local`. `npm run db:import` copies what is already in `data/` and `config/settings.json` into it.
- **Real time**: every save sends a Postgres notification; `/api/live` passes its name (never the data) to every open screen, and the screen loads what it shows (`components/useLive.ts`). This works between any number of servers. If the connection drops, the screen connects again and loads; as a safety net it also loads every 20 seconds.
- AI jobs that must run once (the storyboard, the studio picture) hold a lease in the database, so two servers never do the same work.
- A hybrid that is still being made on `/mechanisms` lives in that browser until "Save".

## Structure

- `lib/storage/`: the database, the disk, live changes and leases; `app/api/live`, `components/useLive.ts`: real time
- `app/page.tsx`, `components/phase-a/`: Phase A participant screens
- `lib/phase-a/`: Phase A flow (`flow.ts`), projects (`store.ts`), gallery, web search, Claude features table, images and thumbnails, export
- `app/api/phase-a/`: session, select, features, gallery, search, projects, files, export
- `components/admin/ProjectsPanel.tsx`: the Projects tab
- `app/hybrid/page.tsx`: the earlier three-step interface (objects → questions → hybrid)
- `components/ObjectPanel.tsx`: one participant's panel (description, upload / drop / paste)
- `app/api/questions`: Claude writes the connecting questions
- `app/api/hybrid`: Claude turns the answers into a title, concept, and image prompt
- `app/api/image`: Gemini generates the hybrid image from the prompt and both photos
- `app/admin/page.tsx`: the settings page
- `lib/settings-defaults.ts`: default prompts and texts (used until you save on /admin)
- `lib/prompts.ts`: the fixed output shapes Claude must return
