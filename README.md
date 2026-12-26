# Rose of a Thousand Words — For Srijita

An interactive 3D WebGL experience built with **Vite**, **Three.js**, **GSAP**, and **custom GLSL shaders**, rendering a procedural garden rose made entirely of `"I love you"` in **117 languages** (~22,000 instanced text quads), personalized for **Srijita**.

Zero 3D model files and zero external image files are used—the rose geometry is generated mathematically and all multilingual typography is rendered dynamically into a single shared SDF + mipmapped coverage `THREE.DataTexture` atlas.

## Features

- **Romantic Two-Step Intro Screen (Lazy 3D Init):**
  - Displays **"Do you love me?"** (`Yes` / playful `No`) with *"Don't worry, no one will know."*
  - Selecting `No` shows *"Are you sure? 🥺"* on the first attempt while still letting her proceed to the rose; selecting `Yes` transitions to **"How much do you love me?"** (`A lot`, `A little`, `No love for you`) with *"No one is going to know."*
  - Heavy Three.js, GLSL, and SDF atlas initialization is deferred until after the intro finishes, keeping initial load instant.
- **Silent Background Email Notification (`/api/notify` via Resend):**
  - Sends a single combined email to `NOTIFY_TO_EMAIL` when she completes the intro, non-blocking and silent on failure.
  - **Deduplication & Return Visits:** Same-tab refreshes (`sessionStorage`) skip straight back to the rose; new tabs or later visits show the intro again so she can replay it, while `localStorage` (`rose_srijita_intro_v1`) ensures no duplicate email is ever sent.
- **Procedural 3D Rose (~22,000 text instances, SDF Close-Up + LOD):**
  - Golden-angle spiral petals (`42` layered petals), curved stem & calyx receptacle, trifoliate rose leaves, and sepals.
  - Tap/click any petal or pick any language from the 117-language list for an upright surface-aligned SDF close-up with spatial neighbor LOD culling and smooth `focusOn()` / `resetView()` camera flights.
- **Lazy-Loaded Christmas & New Year Chapter (`?chapter=newyear` or `✨ New Year Note`):**
  - Shares the main `WebGLRenderer` and `createTextAtlas()` GPU texture (pausing `RoseExperience`'s render loop while open for mobile/iOS Safari memory safety).
  - Assembles a golden-silk 117-language `"I love you"` text portrait from `public/new-year-image.png`, framed by translucent cyan crystalline flowers, drifting snow/stardust, golden bokeh, and optional background music (`public/background-music.mp3`).

### Custom Portrait & Audio Paths (`public/`)
- **Portrait image:** `public/new-year-image.png` (served by Vite at `/new-year-image.png`; falls back gracefully to a procedural golden heart if missing).
- **Background music:** `public/background-music.mp3` (served by Vite at `/background-music.mp3`; fades in on `Begin` and fades out on `Back to Rose`, silently ignored if absent).

---

## Local Development

### Frontend Only (`npm run dev`)
```bash
npm install
npm run dev
```
*(Note: Plain `vite` serves the frontend at `http://localhost:5173/`. `/api/notify` is a serverless function, so background email calls require `vercel dev` or `netlify dev` locally; if `/api/notify` isn't running, the frontend silently ignores the failed fetch so the rose still blooms normally.)*

### Full-Stack Local Testing (With `/api/notify`)
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in `.env` (never commit `.env`—it is listed in `.gitignore`, and never prefix these with `VITE_`):
   ```env
   RESEND_API_KEY=re_xxxxxxxxxxxxx
   NOTIFY_TO_EMAIL=souparnosarkar35@gmail.com
   NOTIFY_FROM_EMAIL=Rose for Srijita <onboarding@resend.dev>
   ```
3. Run locally with Vercel CLI or Netlify CLI:
   ```bash
   npx vercel dev
   # or: npx netlify dev
   ```

---

## Resend Setup (Email & Sender Verification)

1. Create a free account at [resend.com](https://resend.com) and verify your account email.
2. Go to **API Keys → Create API Key**, give it **Sending access**, and copy the `re_...` key into `RESEND_API_KEY`.
3. **Sender configuration (`NOTIFY_FROM_EMAIL`):**
   - **Quick testing / personal recipient:** Resend lets you send from `onboarding@resend.dev` **to your own Resend account email** (`souparnosarkar35@gmail.com` if that is the email on your Resend account).
   - **Custom domain (recommended for reliable inbox delivery):** Add your domain under **Domains → Add Domain**, add the DNS `SPF` and `DKIM` records Resend gives you, wait for **Verified**, and set `NOTIFY_FROM_EMAIL=Rose for Srijita <love@yourdomain.com>`.

---

## Production Build & Deployment

```bash
npm run build
```
Generates the production bundle in `dist/`.

### Deploy to Vercel (Recommended)
- `vercel.json` and `api/notify.js` are ready out of the box.
- In **Vercel Dashboard → Project → Settings → Environment Variables**, add:
  - `RESEND_API_KEY`
  - `NOTIFY_TO_EMAIL` = `souparnosarkar35@gmail.com`
  - `NOTIFY_FROM_EMAIL` = `Rose for Srijita <onboarding@resend.dev>` (or your verified domain sender)
- Deploy with `npx vercel --prod` or connect your Git repository.

### Deploy to Netlify
- `netlify.toml` and `netlify/functions/notify.js` redirect `/api/notify` to `/.netlify/functions/notify`.
- Add the exact same three environment variables (`RESEND_API_KEY`, `NOTIFY_TO_EMAIL`, `NOTIFY_FROM_EMAIL`) in **Site configuration → Environment variables**, then deploy with `npx netlify deploy --prod`.

---

## End-to-End Verification Checklist

Before testing each flow in a fresh tab, clear `rose_srijita_intro_v1` in `localStorage` and `rose_srijita_intro_done_tab` in `sessionStorage` so each path triggers a fresh notification:

1. **`No` flow:** Click `No` once → verify `"Are you sure? 🥺"` appears. Click `Still No` → verify overlay fades out, 3D rose blooms immediately, `Srijita answered: NO | Time: ... IST` email arrives, zero console errors.
2. **`Yes -> A lot`:** Click `Yes` → Step 2 appears → click `A lot` → verify single email `Srijita answered: YES ❤️ | How much: A lot | Time: ... IST` arrives, rose blooms, zero console errors.
3. **`Yes -> A little`:** Repeat and click `A little` → verify email shows `How much: A little`, rose blooms, zero console errors.
4. **`Yes -> No love for you`:** Repeat and click `No love for you` → verify email shows `How much: No love for you`, rose blooms, zero console errors.
5. **Deduplication check:** Refresh page after submitting → verify the rose loads directly and no duplicate email is sent; open a new tab → intro shows again, and answering does not resend because `localStorage` already recorded submission.
