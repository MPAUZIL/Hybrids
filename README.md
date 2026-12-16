# Mediating Hybrids

Two participants work side by side on one screen. Each describes an identity object and adds a picture. Claude then asks questions about how the two objects could connect, and Gemini generates an image of the hybrid object.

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

Open http://localhost:3000. Restart the server after changing `.env.local`.

## Settings page (/admin)

Open http://localhost:3000/admin to control everything without touching code:

- **Questions**: Claude model, effort, number of questions, system prompt, request message
- **Hybrid concept**: model, effort, system prompt, request message, how the conversation transcript is written
- **Image**: Gemini model, the full image prompt, whether the participants' photos are sent, aspect ratio
- **Object description**: how each object is introduced to Claude
- **Interface texts**: every label, button and loading message participants see

Templates use placeholders such as `{count}`, `{nameA}`, `{transcript}` or `{image_prompt}`. Each field lists the ones it accepts. Changes are saved to `config/settings.json` and apply from the next request. Use Export/Import to keep or share prompt versions.

## Deploying

`npm run build` then `npm start`, or deploy to Vercel and set the same variables under Project → Settings → Environment Variables. The keys are only read on the server (`app/api/*`) and never sent to the browser. Vercel's disk is read-only, so saving on `/admin` won't work there: tune the settings locally, then commit `config/settings.json`.

## Structure

- `app/page.tsx`: the three-step interface (objects → questions → hybrid)
- `components/ObjectPanel.tsx`: one participant's panel (description, upload / drop / paste)
- `app/api/questions`: Claude writes the connecting questions
- `app/api/hybrid`: Claude turns the answers into a title, concept, and image prompt
- `app/api/image`: Gemini generates the hybrid image from the prompt and both photos
- `app/admin/page.tsx`: the settings page
- `lib/settings-defaults.ts`: default prompts and texts (used until you save on /admin)
- `lib/prompts.ts`: the fixed output shapes Claude must return
