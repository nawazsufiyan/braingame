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
  core/               storage, catalog, weekly program, progression, audio, sample data
  exercises/          one file per station (+ breathe.js, kit.js)
  screens/            Today, Program, Gym, Progress, Member, Onboarding
  arena/              the workout runner
  components/         shared UI, charts, signature pieces
  components/reactbits/  components from reactbits.dev
  lib/                hooks and icons
  styles/             design tokens and stylesheets
```

**Adding a station:** create a file in `src/exercises/` that exports `{ id, name, zone, skill, tagline, how, controls, sec, reps(load), describe(load), run(ctx) }`, where `run` resolves to `{ reps, correct, quality }`, then register it in `src/core/catalog.js`.

**Moving to accounts and sync:** all state flows through `src/core/store.js`, so a backend only needs to replace that file's load and save.

## Prototype notes

- Data is stored on the device only. Member → Prototype tools can load three weeks of sample history or reset everything.
- Membership plans and prices are placeholders; every feature is unlocked on every plan.
- Fonts (Satoshi from Fontshare, Geist Mono from Google Fonts) fall back to system fonts offline.
