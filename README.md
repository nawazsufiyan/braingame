# Virtual Gym

A membership gym for the mind. Six brain zones are trained like muscle groups, on a weekly split with sets, reps, load, rest timers and rest days. Runs in any modern browser on desktop and phone, and installs as an app (PWA).

This is a working prototype: the full training experience is built, billing is intentionally not wired.

## Run it

Requires Node.js 20.19 or newer. Built with React, Vite and Motion (Framer Motion), with components from React Bits.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. On Windows you can also double-click `start.bat`.

**Test on your phone:** the dev server prints a `Network` address. Open it on a phone connected to the same Wi-Fi.

**Production build:** `npm run build`, then `npm run preview`.

## Accounts and cloud sync (Supabase)

Members sign in with email and password (or Google, once it is enabled in Supabase) and their progress syncs across devices. Without Supabase settings the app still runs, local-only.

1. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable key). `.env.local` is gitignored.
2. Apply `supabase/migrations/*.sql` (SQL editor, or `supabase db push`). It creates these tables with row level security so each member can only read and write their own rows:

| Table | Holds |
| --- | --- |
| `profiles` | Card details, preferences, XP, rank, Brain Strength Index, streak, best streak, zone strengths |
| `station_progress` | Working load, rating and records per station |
| `sessions` | Every session with its set-by-set log |
| `weekly_splits` | One row per week: split days trained, sessions, reps, XP |
| `players` | Public identity for the weekly league: unique `@username`, display name, hidden flag |
| `weekly_scores` | Server-computed league points per member per week (read-only to clients) |

3. In Supabase → Authentication → URL configuration, set the site URL to your deployed URL and add it (plus `http://localhost:5173/**`) to the redirect allow list.
4. For Google: enable the Google provider in Supabase with your Google OAuth client. The button works as soon as it is on.

Sync is local-first: every change is saved on the device immediately, then uploaded a moment later (and when the tab is hidden or the connection returns). "Train without an account" keeps everything on the device; creating an account later uploads that progress.

**Deleting an account:** Member → Account → Delete account calls the `delete_own_account()` database function (`supabase/migrations/20261205000000_delete_own_account.sql`), which removes the caller's rows and their `auth.users` record, then the app clears the device. The privacy policy is in the app and at `/#/privacy`.

## Weekly league

Signed-in members are ranked by the points they earn each week (Monday to Sunday), with each member's all-time Brain Strength Index beside their score. The **League** tab shows the board; Member → Public profile edits it. Everything lives in `supabase/migrations/20261207000000_leaderboard.sql`.

- **Server-scored.** `weekly_scores` is recomputed from the `sessions` table on every upload. Clients can read only their own score row and can never write it.
- **Points per set:** quality × (60 + 4 × load). Only the first 18 sets of a day count. The same station on the same day pays in full for 4 sets, half for the next 2, then a quarter. Finishing a programmed session adds 100, once a day.
- **Plausibility checks:** sessions must be uploaded within 8 days of being played and are never future-dated (the server stamps `created_at`). Each set needs 10 s of session time. Load and quality are clamped, and unknown stations and generated sample history (`demo-` ids) are ignored.
- **Public identity** (`players`): a unique `@username` (lowercase `a-z`, `0-9`, `_`, 3 to 20 characters, starting with a letter, reserved names blocked) and a free-form display name that does not need to be unique. Both are generated on first sign-in (`athlete_4821`, "Athlete #4821"), so Google names and the private card name are never exposed. After the first change a username can change once every 7 days, with a 15-minute window to fix a typo. Members can hide themselves; the `blocked` flag (service role only) removes a player for moderation.
- **RPCs:** `ensure_player`, `check_username`, `set_username`, `set_public_profile` and `leaderboard(week, limit)`. The board returns public columns only (no user ids or emails) and only to signed-in callers.

## Android app (Capacitor)

The same web build runs as a native Android app: `com.virtualbraingym.app`, "Virtual Brain Gym". The Android Studio project is in `android/`.

```bash
npm run android:sync   # build the web app and copy it into android/
npm run android:open   # open in Android Studio to run or build an APK / AAB
```

Requires Android Studio (with its JDK and Android SDK). Native extras: haptics on drill taps, load increases, streaks and finished sessions; a dark status bar; edge-to-edge layout with safe-area padding.

**Cloud builds:** every push to `main` (or a manual run) of `.github/workflows/android-build.yml` builds a signed `VirtualBrainGym-release.apk` (install directly on a phone) and `VirtualBrainGym-release.aab` (Google Play), attached to the run under Actions. It needs these repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. The version code is 100 + the run number, so each build updates the previous install. Keep the release keystore backed up: every update must be signed with it.

**Google sign-in in the app** opens the system browser and returns through the deep link `com.virtualbraingym.app://callback`. Add that exact URL to Supabase → Authentication → URL Configuration → Redirect URLs.

**Deploying:** the app is a static Vite build. On Vercel, add the two `VITE_SUPABASE_*` variables to the project and deploy.

## iPhone app (Capacitor)

The same web build runs as an iOS app with the same bundle ID, `com.virtualbraingym.app`. The Xcode project is in `ios/` (Swift Package Manager, no CocoaPods). Google sign-in uses the same `com.virtualbraingym.app://callback` link as Android.

**Cloud builds, no Mac needed:** every push to `main` (or a manual run) of `.github/workflows/ios-build.yml` builds an **unsigned** `VirtualBrainGym-unsigned.ipa` on a macOS runner and attaches it to the run under Actions. To put it on your iPhone, download it and open it in [Sideloadly](https://sideloadly.io) (Windows or Mac) or AltStore, sign in with your Apple ID, and install. A free Apple ID's installs expire after 7 days; reinstall to renew. Turn on Developer Mode on the phone (Settings → Privacy & Security) and trust the developer profile (Settings → General → VPN & Device Management) the first time.

## Windows app (Electron)

The same web build also ships as a Windows desktop app, "Virtual Brain Gym", with an NSIS `Setup.exe` installer (choose the install folder, Start menu and desktop shortcuts). The Electron shell is in `electron/`; the installer settings are the `build` block in `package.json`.

```bash
npm run desktop        # build and open the app in Electron
npm run desktop:dist   # build release-desktop/VirtualBrainGym-Setup-<version>.exe
```

Google sign-in opens in the default browser and returns to the app through the `virtualbraingym://callback` link, which the app registers for the current user. Add `virtualbraingym://callback` to the Supabase project's Auth redirect URLs.

**Cloud builds:** every push to `main` (or a manual run) of `.github/workflows/windows-build.yml` builds `VirtualBrainGym-Setup.exe`, attached to the run under Actions. It uses the `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` secrets. The installer is not code-signed yet, so Windows SmartScreen asks once: **More info → Run anyway**.

## What is in the gym

| Zone | Trains | Stations |
| --- | --- | --- |
| Memory | Working memory | Flash Grid (visual pattern recall), Echo (melody recall by ear) |
| Focus | Attention control | Tracker (follow marked orbs in a swarm), Color Clash (name the ink, not the word) |
| Speed | Reaction and processing | Quick Draw (go / no-go reflex pad), Target Rush (aim at shrinking targets) |
| Spatial | Visual-spatial reasoning | Mirror Spin (mental rotation), Path Trace (redraw a route by dragging) |
| Flex | Logic and mental agility | Rule Switch (sorting rule flips mid-set), Matrix (complete the pattern) |
| Coordination | Rhythm and motor timing | Beat Keeper (hold a tempo in silence), Split Hands (two hands, two rules) |

Inputs used: touch and multi-touch, drag, mouse, keyboard, synthesised audio (Web Audio) and vibration.

## The weekly split

| Day | Session | Structure |
| --- | --- | --- |
| Mon | Memory & Focus | Straight sets |
| Tue | Speed & Coordination | Straight sets |
| Wed | Spatial & Logic | Straight sets |
| Thu | Active Recovery | Breathing, then deload sets on your three weakest zones |
| Fri | Superset Friday | Paired stations from contrasting zones |
| Sat | Full-Brain Circuit | One station per zone, run as laps |
| Sun | Rest Day | Optional two-minute box breathing |

## How training works

- **Load (1 to 20)** is each station's difficulty. It changes the task itself: more items, less time, extra rules, fewer cues.
- **Progressive overload:** finish a set at 85% quality or better and the load rises; under 55% it backs off. New stations calibrate faster.
- **Strength** is tracked per station and per zone (0 to 1000). The **Brain Strength Index** is the mean of all six zones, so neglecting a zone drags it down.
- **Streaks** count training days; the programmed rest day never breaks one.

## Project layout

```
index.html            entry page
vite.config.js        build and dev server config
public/               manifest, service worker, icons
src/
  main.jsx, App.jsx   entry, routing and shell
  core/               storage, cloud sync, Supabase client, catalog, weekly program, progression, audio, sample data
  exercises/          one file per station (+ breathe.js, kit.js)
  screens/            Auth, Today, Program, Gym, Progress, Member, Onboarding
  arena/              the workout runner
  components/         shared UI, charts, signature pieces
  components/reactbits/  components from reactbits.dev
  lib/                auth state, hooks and icons
supabase/migrations/  database schema, row level security, account deletion
android/              native Android project (Capacitor)
ios/                  native iOS project (Capacitor)
electron/             Windows desktop shell (Electron main + preload)
capacitor.config.json app id, name and native plugin settings
  styles/             design tokens and stylesheets
```

**Adding a station:** create a file in `src/exercises/` that exports `{ id, name, zone, skill, tagline, how, controls, sec, reps(load), describe(load), run(ctx) }`, where `run` resolves to `{ reps, correct, quality }`, then register it in `src/core/catalog.js`.

**Sync internals:** all state flows through `src/core/store.js`; `src/core/cloud.js` maps that document to the four tables and back.

## Prototype notes

- Member → Prototype tools can load three weeks of sample history or reset everything (when signed in, reset also deletes the account's rows).
- Membership plans and prices are placeholders; every feature is unlocked on every plan.
- Fonts (Satoshi from Fontshare, Geist Mono from Google Fonts) fall back to system fonts offline.
