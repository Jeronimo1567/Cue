# Cue

Plays sheet music back on piano: any vocal part (S, S+A, …), with or without the full accompaniment. Installable on iPhone and iPad as a web app.

**Live:** https://cue-wine-six.vercel.app

<p>
  <img src="docs/screenshot-ipad.jpg" alt="Cue on iPad: library on the left, score with the current measure highlighted, lit piano keys, and the mixer with mix modes and per-part volume" width="640">
  <img src="docs/screenshot-phone.jpg" alt="Cue on a phone: score, piano keys, S A T B part buttons, mix modes and play controls" width="200">
</p>

## Run it

```bash
npm install
npm run dev
```

Open the address it prints. To try it on your phone, run `npm run dev -- --host` and open the "Network" address on a phone that's on the same Wi-Fi.

## Getting music in

- **MusicXML (.musicxml, .xml, .mxl):** plays exactly as written. No AI involved.
- **Photo or PDF:** Claude reads each page and turns it into MusicXML, using the API key set on the server (see below).

## Claude API key (set once, on the server)

People using Cue never enter a key. In Vercel, open the project → Settings → Environment Variables and add:

- `ANTHROPIC_API_KEY`: your Claude API key (required)
- `ANTHROPIC_MODEL`: optional, defaults to `claude-opus-5-5`
- `ALLOWED_ORIGINS`: optional, comma-separated, only needed if you add a custom domain (e.g. `https://cue.example.com`)

Then redeploy. Requests go through `api/anthropic.ts`, which adds the key on the server. Because the key is shared, that endpoint only accepts one page image per request, only from Cue's own web address, and caps the output size. To limit what it can cost you, also set a monthly spend limit in the Claude Console (Settings → Limits).

To try photo reading locally, run `npx vercel dev` with `ANTHROPIC_API_KEY` set in `.env.local`. Plain `npm run dev` runs everything except photo/PDF reading.

## Deploy (Vercel)

```bash
npx vercel
```

Installing to the home screen needs HTTPS, which Vercel provides. On iPhone or iPad, open the site in Safari, tap Share, then **Add to Home Screen**.

## How it works

| Piece | File |
|---|---|
| MusicXML reader (parts, voices, repeats, 1st/2nd endings, ties, tempo) | `src/lib/musicxml.ts` |
| Audio engine (sampled grand piano + GM instrument soundfonts) | `src/lib/player.ts` |
| Claude transcription (photo/PDF → structured JSON → MusicXML) | `src/lib/omr.ts`, `src/lib/scoreJson.ts` |
| Score display (OpenSheetMusicDisplay) | `src/components/ScoreView.tsx` |
| Library and per-piece settings (IndexedDB) | `src/lib/library.ts` |

Choir parts written two to a staff (Soprano and Alto on one staff) are split into separate voices automatically. If a part is detected as the wrong type, change it between "Voice part" and "Accompaniment" in the mixer.

Instrument samples download the first time they're used, then are cached for offline playback.

## Known limits

- D.C. / D.S. / Coda jumps aren't followed yet. Plain repeats and 1st/2nd endings are.
- Dynamics (p, f) aren't applied. All notes play at the mixer volume.
- Notes read from photos can't be edited in the app yet. Download the MusicXML, fix it in MuseScore, then add it again.
