# Scorebird

Plays sheet music back on piano: any vocal part (S, S+A, …), with or without the full accompaniment. Installable on iPhone and iPad as a web app.

## Run it

```bash
npm install
npm run dev
```

Open the address it prints. To try it on your phone, run `npm run dev -- --host` and open the "Network" address on a phone that's on the same Wi-Fi.

## Getting music in

- **MusicXML (.musicxml, .xml, .mxl):** plays exactly as written. No AI involved.
- **Photo or PDF:** Claude reads each page and turns it into MusicXML. This needs a Claude API key (see below). Every page costs API credits.

## Adding your Claude API key

Choose one of these in **Settings**:

1. **Key on this device:** paste your key from console.anthropic.com. It is stored only in that browser and sent only to api.anthropic.com. This is the easiest option when only you use the app.
2. **Key on my server:** deploy to Vercel and set these environment variables:
   - `ANTHROPIC_API_KEY`: your key
   - `APP_PASSCODE`: a phrase you choose. The app has to send it, so strangers can't spend your credits.

   Then pick "Key on my server" in Settings and enter the passcode. Requests go through `api/anthropic.ts`, which adds the key on the server.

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
