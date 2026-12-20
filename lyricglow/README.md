# LyricGlow

A personal stage karaoke player. Drop in an MP3 or MP4, load (or tap out) word‑timed lyrics, turn on the mic, and sing — with a conductor cue ball that leads every syllable, lyrics that light up with the tune, a SingStar‑style pitch lane, live scoring and an end‑of‑song grade, all on a lacquered stage that pulses with the music.

Built with React 19, TypeScript and Vite, plain CSS, **no runtime dependencies** beyond React and, for the key change, the SoundTouch audio worklet (MPL-2.0, loaded only when you change the key — see `THIRD_PARTY.md`), and nothing stored in the browser unless you tap **Keep this song** (then that one song's lyrics, timing fix and YouTube video id go into `localStorage` — never audio, no cookies; files you export are downloaded to you).

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # tsc -b && vite build
npm run lint         # eslint (react-hooks v7 + react-refresh)
npm run check:model  # fixture checks: syllables, LRC, round-trips, pitch, scoring
```

## What it does

| Area | Details |
|---|---|
| **Playback** | Local MP3/MP4 via `URL.createObjectURL` (video becomes the full‑stage background). The built‑in demo plays a **synthesized melody + beat** (Web Audio, generated from each syllable's note) on a virtual clock, so ▶ is never silent; switch it off under **More → Singing**. Play / pause / restart / seek on the thumb bar; tempo 0.5–2× under **More → Speed**. |
| **Karaoke animation** | Syllable‑level data; words render joined ("Softly", not "Soft ly"). Each syllable reveals left→right over its own duration (slow syllables slowly, fast ones fast). The cue ball arcs to the next syllable `0.32 s / rate` ahead of the voice and bounces once per syllable. Finished words drop and leave a translucent ghost behind; the last word of each line gets a bounce/stretch/shake peak. Lines glide between slots. |
| **Find a song** | **Find song** opens a sheet: search synced lyrics on [LRCLIB](https://lrclib.net) (free, community, no key; several query shapes are tried and merged) and load them with one tap; plain-text results jump into Sync Studio. Add a backing track from a file or from **YouTube** — with a `VITE_YT_API_KEY` set, the app searches YouTube in place (Music category only) and lists **only YouTube Music tracks ("Artist - Topic" art tracks), VEVO/official videos and the artist's own channel**, ranked by closeness to the lyrics' length, so the recording is the standard one and the words line up; karaoke, covers, live and sped-up uploads are hidden behind "Show other uploads". An official upload that refuses embedding is skipped automatically for the next one. Without a key it opens YouTube pre-searched and you paste the link. The video becomes the stage and the karaoke syncs to its clock. Picking a video **auto-matches its lyrics** (title/artist cleaned from the video, LRCLIB version chosen by closest length); a banner warns whenever the demo lyrics are still showing over a real song; lyric results flag the version that "matches length" of your backing track. **Tap to sync** (More → Lyrics timing, or the "Different version?" hint) shows the next line and sets the lyric offset from one tap when the singer starts it; ±0.5 s chips and <kbd>[</kbd>/<kbd>]</kbd> fine-tune. |
| **Up next** | After every song the result screen lists six songs to sing next, and Find song shows the first three: songs **similar** to the one just sung (same artist and related artists, looked up through `api/suggest.ts` in Deezer's public catalogue, no key), then songs **kept** on this device, then karaoke standards so the list is never empty. The current song and anything already sung this session are left out. One tap loads the song: with a `VITE_YT_API_KEY` the official video is found and its lyrics auto-matched; without a key Find song opens with the search filled in. |
| **Keep this song** | Optional, per song: **Keep this song** on the result screen or in Find song stores the lyrics, your timing fix and (for YouTube) the video id on this device — nothing is stored until you tap it, and never audio. Kept songs are listed under **My songs** with **Sing** and **Remove**; a kept song loads with its own lyrics (no lookup) and remembers later timing fixes. Up to 200 songs. |
| **Honest scoring** | The result screen says what the grade was judged on. Lyrics found online carry no melody, so those songs get a **Timing only** score (words started on time) with "On time" instead of "Accuracy". If the microphone keeps hearing a pitched sound between the lines — usually the music from a speaker — the grade is dimmed and marked **Not reliable** with the advice to use headphones. |
| **Vocals switch** | A three-position switch on the thumb bar. **Your own MP3/MP4:** each tap steps the original singer through **Full → Light 30 % → Minus one** (Light 30 % is the default); the **Voice** slider under More is the fine control on the same centre-channel reduction, which keeps the band and the bass. Disabled on mono files. **YouTube:** browsers hide its audio, so the switch instead swaps between the official video and a **karaoke / instrumental upload** of the same song (found with one YouTube search, piano covers and re-keyed versions skipped), at the same place in the song. That upload is a different recording, so each version remembers its own lyric offset and one Tap to sync may be needed. |
| **Key change** | Builds with `VITE_FEATURE_KEY=1` add a **Key** stepper (−6…+6 semitones) under More → Key & speed for your own files and the demo. The backing track is transposed by the SoundTouch worklet at the same tempo (the shifter is only in the audio graph while the key is not 0, so the default path is untouched); the pitch lane, scoring, guide hum and demo melody follow the same key, a "Key −2" pill shows on stage, and the lyric clock subtracts the shifter's measured delay. Not possible for YouTube or Listen. The flag stays off until the owner's phone test passes. |
| **Song set & intro card** | Find song → **Set**: add up to eight of your own files, pick each one's lyrics (or add it without), then **Start set**. Every song opens with a title card (title, artist, "Song 2 of 3", the key when shifted) and a three-beat countdown with the KaraFun dots, then the music starts by itself; one tap skips. The result screen offers **Next: <title>**, Sing again and End set and waits for your tap. Key and Vocals carry over between songs, speed resets. The set lives in the tab only (no storage) — reloading clears it. |
| **Song sync** | Import `.lrc` (standard `[mm:ss.xx]` and enhanced `<mm:ss.xx>` word timing, Walaoke `M:`/`F:`/`D:` prefixes, `[v:]` tags, `[Chorus]`‑style section markers, `[offset:]`) or LyricGlow `.json`. Plain‑timed lines get syllable timing from a built‑in English syllable estimator. Export enhanced LRC or lossless JSON. |
| **Sync Studio** | Paste lyrics, pick voices per line, play the song and tap <kbd>Space</kbd> on every syllable (<kbd>Enter</kbd> ends a line, <kbd>Backspace</kbd> undoes, <kbd>Esc</kbd> play/pause, <kbd>,</kbd>/<kbd>.</kbd> adjust tap latency). Review with ±10/±50 ms nudge, re‑tap from any line, download, or use it in the player. The stage previews your timing live. |
| **Lyrics styles** | **KaraFun** (default): three equal lines of bold rounded sans, white with a soft shadow, each word wiped with the singer's colour as it is sung; sung words and lines keep their colour and the finished line slides up out of view; dots count in before an entry; no cue ball. **Classic**: the original LyricGlow stage with the cue ball, word fall and ghosts. Switch under More → Display → Lyrics. |
| **Phone apps** | Installable **PWA** (manifest, icons, offline app shell via a service worker; "Get the app" under More shows Android's install prompt or the iPhone Add-to-Home-Screen steps) plus **Capacitor** projects in `android/` and `ios/` for Play Store / App Store builds — see `docs/mobile-apps.md`. |
| **Listen mode** | Shazam-style: play the song anywhere (YouTube Music, Spotify, a speaker, a karaoke machine), tap **Listen & follow** in the song sheet, and LyricGlow records 6 s from the mic, recognises the song **and its position** through ACRCloud, loads the LRCLIB lyrics and starts the lyric clock there. It re-checks every 25 s and nudges the clock by the measured drift (seeks only for jumps > 1.5 s), pauses checks while paused, and tells you when it can't hear a song. The scoring mic stays separate. Needs the server keys below; without them the button says so. |
| **Guide cue** | Over a real backing track (file or YouTube) a very quiet synthesized **guide**: a soft hum breathes in 0.22 s before every line (pitched to the line's first note when the lyrics carry one, else a gentle pitch per voice) and a faint tick marks each word onset — an audible hint for your entry alongside the cue ball. Default 25 %, slider under More → Singing, 0 = off. Mixed straight to the speakers, never into the stage analyser. |
| **Mic & scoring** | Web Audio pitch detection (McLeod Pitch Method, hand‑written). Pitch lane under the lyric with target bars per syllable, folded to one octave so your register doesn't matter. Per‑syllable pitch + timing scoring (timing‑only when a syllable has no note), combo multiplier, line ratings, S–E grade with a "Partial" flag. Easy/Normal/Hard tolerances and a mic‑latency slider. Nothing from the mic is routed to the speakers. |
| **Stage** | A toned-down abstract **mosaic** (jittered triangular lattice in the palette at ≤ 10 % alpha, drifting and breathing with the song) fills the stage when no video is showing. Audio‑reactive footlights and bass‑pulsing spotlights/vignette (from an analyser on your media, or a BPM‑synced pulse for the demo), 3‑2‑1 count‑in before lines after a gap, section title cards with a light sweep, ember bursts on peak words, a golden finale, fullscreen performance mode that hides the chrome after 3 s idle. Dark/light themes; lyrics sit in the upper half of the screen with the controls on a bottom **thumb bar** (Restart in the seek row; Song · Vocals switch · Play · oblong mic switch · More), so a phone held in one hand works in portrait and landscape. Honors `prefers-reduced-motion` plus an in‑app toggle. |

### YouTube search key (optional, 5 minutes)

1. Enable the API: <https://console.cloud.google.com/apis/library/youtube.googleapis.com> (create a project if asked).
2. Create a key: <https://console.cloud.google.com/apis/credentials> → *Create credentials → API key*.
3. Restrict it: *Websites* → your domain (e.g. `https://lyricglow.vercel.app/*`); *API restrictions* → YouTube Data API v3.
4. Set `VITE_YT_API_KEY=<key>` in Vercel (Project → Settings → Environment Variables) or in a local `.env.local`, then rebuild. The free quota is ~100 searches/day; the manual paste flow keeps working when the quota is spent.

### Typical flow for a real song

1. **Find song** → either search the lyrics first (type title + artist → **Use**), or go straight to step 2 and pick a YouTube video — the lyrics are matched automatically.
2. Backing track: **Audio / video file** from your device (then set **Voice** to taste), *or* tap a suggested YouTube video (with a key) / **Find on YouTube ↗** → paste the link → **Load**.
3. ▶ Play. If the words run early/late, **More → Tap to sync** and tap when the singer starts the shown line. Slide the mic switch on, sing.

YouTube notes: the player must stay visible (YouTube terms), the stage lights follow the song's BPM rather than the audio (browsers don't expose YouTube's sound), tempo snaps to YouTube's rates (0.5/0.75/1/1.25/1.5/2), and videos whose uploader disabled embedding show an error — try another upload.

### Listen mode setup (ACRCloud)

Recognition runs through `api/recognize.ts`, a Vercel function that signs the request so the secret never reaches the browser. Create an ACRCloud account → Console → **Audio & Video Recognition** → new project (bucket *ACRCloud Music*, type *Audio*) and set three **server-only** environment variables on the Vercel project (no `VITE_` prefix):

```
ACR_HOST=identify-eu-west-1.acrcloud.com   # the host shown in your project
ACR_ACCESS_KEY=…
ACR_ACCESS_SECRET=…
```

The function accepts an 8 kHz mono 16-bit WAV of ≤ 600 KB, rate-limits to 20 requests per minute per IP, and returns `{ ok, match | null, code }`. ACRCloud's `db_end_time_offset_ms` / `sample_end_time_offset_ms` give the track position at the end of the sample; the client adds the elapsed time since the capture ended. On iPhone, Safari may pause music playing on the same phone when the mic opens — put the music on another device or a speaker.

## Keyboard (player)

<kbd>Space</kbd>/<kbd>K</kbd> play‑pause · <kbd>←</kbd>/<kbd>→</kbd> seek 5 s · <kbd>[</kbd>/<kbd>]</kbd> lyrics 0.1 s earlier/later · <kbd>F</kbd> performance mode · <kbd>M</kbd> microphone · <kbd>R</kbd> restart

### Tips for singing

- Wear headphones, otherwise the backing track gets scored instead of you.
- If your notes look early or late on the lane, adjust **Mic latency** under More → Singing (60 ms default).
- On iPhone, routing media through Web Audio is irreversible and follows the ringer switch, so the stage lights default off there; turn them on from the header.

## Lyric formats

**Enhanced LRC** (what *Export LRC* writes, readable by other players):

```
[ti:Embers & Light]
[ar:LyricGlow Demo]
[bpm:78]
[offset:+0]
[lg-section:00:02.00|Intro]
[00:02.00]D: <00:02.00>Soft<00:02.50>ly<00:03.00> <00:03.20>now <00:03.90>the <00:04.30>light <00:05.00>fades<00:05.50>
```

- A token without trailing whitespace continues the same word (`Soft` + `ly`).
- An empty `<time>` tag closes the previous syllable early (inter‑word gaps) or the line (last tag).
- `[lg-section:time|Name]` carries sections; other players ignore it.

**LyricGlow JSON** (`format: "lyricglow-track"`, version 1) is the `Track` type below plus the format header. It is the only format that keeps the melody (`note`).

```ts
type Voice = "male" | "female" | "duet";
interface Syllable { text; start; end; wordEnd; wordIndex; emphasis?; note?: number /* MIDI */ }
interface Line { id; voice; section; syllables; start; end }
interface Track { title; artist; bpm; lines; offset?; duration?; beatOffset?; sections?; source? }
```

## Architecture (Compose‑friendly)

```
src/
  engine/      PlaybackEngine (single rAF clock; Transport = <audio>/<video> or YouTube; snapshots via useSyncExternalStore)
               DemoSynth · GuideSynth · Listener (room capture → /api/recognize) · Transport.ts (media adapter) · youtube.ts (IFrame API loader, URL parser, transport)
               KaraokeSession (active line, count‑ins, sections, scoring) · AudioGraph · PitchTracker
               pitch.ts (MPM) · scoring.ts (pure) · beat.ts
  model/       lyrics types/helpers · normalize · timeline · syllables · lrc · trackIO · lrclib (search client) · songMatch · sync (tap-to-sync) · acr (ACRCloud helpers) · wav
  api/         recognize.ts — Vercel function forwarding snippets to ACRCloud (server-only keys)
  components/  Karaoke (imperative per‑frame DOM writes, rect cache) · CueBall math · PitchLane
               MosaicBackdrop · SpectrumCanvas · ParticleLayer · CountIn · SectionCard · ScoreHud · GradeScreen
               Header · ThumbBar (Restart · seek · Song · VocalsSwitch · Play · MicSwitch · More) · MoreSheet · SyncControl/SyncCard
               ProgressRow · MediaElement · YouTubeStage · SongPanel · VocalControl
               SyncStudio/ (pure reducer + UI)
  hooks/       useOrientation · useReducedMotion · useFullscreen · useIdleHide · useHotkeys
```

The engine and session are framework‑free TypeScript that publish immutable snapshots — the equivalent of a ViewModel exposing `StateFlow`. Components are renderers of those snapshots; anything that changes every frame (reveal, cue ball, canvases, progress bar) is written to the DOM imperatively from one frame callback, so React renders only on coarse changes such as the active line.

Every interactive control and key display carries a `data-testid`; `scripts/` holds the fixture checks and the headless Playwright flows used during development live outside the repo.
