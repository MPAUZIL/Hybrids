# Mediating Hybrids

Two participants from different cultures each bring an identity object, and together imagine hybrid objects.

- `/`: **Phase A** (spec steps 1–18). Each participant works on their own phone (or a phone-size window): consent, name, cultural identity, choosing a picture of their object (upload / gallery / openly licensed web search), six questions about it, and a features table that Claude builds and the participant corrects in the chat. Ends on a waiting screen for Phase B.
- `/admin`: projects (participant links, QR codes, progress, export) and every text and prompt.
- `/mechanisms`: **hybrid methods** (Phase B, one shared screen for both participants that fits without scrolling). Method 1, Clash, is at `/mechanisms/clash`; the menu on the left lists the other 9 as "coming soon".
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

Open http://localhost:3000/admin, press **+ New project**, and open the two participant links. "Open both side by side" opens two phone-size windows. To use real phones, pick the Wi-Fi address under "Links use" and scan the QR codes (the phones must be on the same network). Restart the server after changing `.env.local`.

## Phase A data

- Every project is saved while it runs in `data/project_N/`: `project.json` (all answers and the chat) and `images/` (the object image, named `<object name>_p<1|2>.jpg`, and the table thumbnails). A participant can reload the page and continue where they stopped. Declining at step 1 deletes that participant's data.
- **Export Project (ZIP / XLSX)** (admin, or step 18) downloads `project_N.zip` and saves a copy in `exports/`. It contains `participants.xlsx` (with image licence and credit), the object images, `object_analysis_<id>.xlsx`, `physical_features_<id>.xlsx` (with thumbnails), a `thumbnails/` folder and `project.json`. With `ADMIN_PASSWORD` set, step 18 asks for it.
- `data/` and `exports/` hold personal data and are not committed to git.
- Gallery: put pictures (jpg, png, webp, gif) in `Identity_objects_gallery/`. They appear on the next page load; the file name is the caption (`Chanukah_lamp.jpg` → "Chanukah lamp").
- Web search uses Openverse (Creative Commons and public domain only), with Wikimedia Commons as fallback. The chosen picture is downloaded with its licence, author and source.
- Claude receives the object picture, its name and the six answers. It never receives the participant's name or cultural identity.
- Diagram on step 18: replace `public/phase-a/diagram.svg` with the real diagram.

## Hybrid mechanisms

- **Objects** are transparent cutouts in `mechanisms/objects/` (the file name is the object's name). Chanukah lamp and Keffiyeh are ready. `POST /api/mechanisms/objects` with `{"galleryFile": "<file>"}` makes a cutout of any picture in `Identity_objects_gallery/`: Gemini redraws the object alone on a flat green (or magenta) background, and `lib/cutout.ts` makes that colour transparent.
- **Method 1 (Clash)**: Claude studies both cutouts and returns, for each object, its parts (possible connection places) and its distinctive features, plus 4 alternatives with a value for every slider. Gemini draws the 4 in parallel. After the pair chooses one, the sliders (base object, feature, action: add/overlay/replace, connection place, scale, contrast, finish, function, arrangement) change the parameters, and each "Generate" draws a new version. When the base stays the same, the current picture is sent too, with the list of what changed. All versions stay in a strip so the pair can go back.
- The screen shows the first two cutouts, or the ones named in `?a=<id>&b=<id>` (ids are the file names without `.png`).
- **Save** asks the pair to name the hybrid, then writes `data/hybrids/hybrid_N/`: `hybrid.json` (the name, objects, analysis, every version's parameters) and one image per version, plus `final.png`.
- **Method 2 (Self-Organization)** at `/mechanisms/self-organization`: The start button ("Change the balance of things") has Claude split each object into 4–5 components, and Gemini draws each component alone (keyed out to a transparent PNG). This runs once per object; the result is kept in `mechanisms/components/<object>/` (delete the folder to redo it). In the middle the components float like particles, then pile up inside a closed box, using matter-js physics in the browser. A click lets chance move the box (shake, tilt, spin, float, or random). Under each object the participants choose which components go in and how many of each (− / +, 0–12; clicking the picture leaves it out or puts it back). Added pieces fall in from the top, and the pile stays. "Capture" keeps the configuration; "Save" names it and saves all captures to `data/hybrids/hybrid_N/`.
- Texts and prompts: admin → "Method 1: Clash" and "Methods: shared". Slider names and the words each slider stop adds to the image prompt: `lib/mechanisms/clash.ts`.

## Settings page (/admin)

Open http://localhost:3000/admin to control everything without touching code:

- **Projects (Phase A)**: new project, participant links and QR codes, live progress, export
- **Phase A texts**: every text in steps 1–18
- **Features table**: Claude model, effort and the two prompts for the features table (build and correct)
- **Questions** (/hybrid): Claude model, effort, number of questions, system prompt, request message
- **Hybrid concept**: model, effort, system prompt, request message, how the conversation transcript is written
- **Image**: Gemini model, the full image prompt, whether the participants' photos are sent, aspect ratio
- **Object description**: how each object is introduced to Claude
- **Interface texts**: every label, button and loading message participants see

Templates use placeholders such as `{count}`, `{nameA}`, `{transcript}` or `{image_prompt}`. Each field lists the ones it accepts. Changes are saved to `config/settings.json` and apply from the next request. Use Export/Import to keep or share prompt versions.

## Deploying

`npm run build` then `npm start`, or deploy to Vercel and set the same variables under Project → Settings → Environment Variables. The keys are only read on the server (`app/api/*`) and never sent to the browser. Vercel's disk is read-only, so saving on `/admin` won't work there: tune the settings locally, then commit `config/settings.json`. Phase A also saves participant data to disk, so for now run it locally (`npm run dev` or `npm run build && npm start`). Online use needs the storage in `lib/phase-a/store.ts` moved to a database and file storage.

## Structure

- `app/page.tsx`, `components/phase-a/`: Phase A participant screens
- `lib/phase-a/`: Phase A flow (`flow.ts`), storage (`store.ts`), gallery, web search, Claude features table, images and thumbnails, export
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
