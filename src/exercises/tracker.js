import { h, wait, until, animate, rand, clamp } from '../core/util.js';
import { audio } from '../core/audio.js';

const cfg = (L) => {
  const targets = Math.min(2 + Math.floor((L - 1) / 4), 6);
  return { targets, all: targets * 2 + 2, speed: 78 + L * 9, dur: 5000 + Math.min(L, 10) * 250 };
};

const GOOD = '#63D6A0', BAD = '#F2685F', IDLE = '#D8D3C8', DIM = '#3A3A3F';

/** Lighten (t > 0) or darken (t < 0) a #rrggbb colour. */
function tint(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const to = t > 0 ? 255 : 0, k = Math.abs(t);
  const ch = (v) => Math.round(v + (to - v) * k);
  return `rgb(${ch(n >> 16)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

export default {
  id: 'tracker',
  name: 'Tracker',
  zone: 'focus',
  skill: 'Divided attention',
  tagline: 'Lock onto the marked orbs. Do not lose them in the swarm.',
  how: [
    'A few orbs pulse in colour. Those are yours to follow.',
    'Then every orb looks identical and starts to move.',
    'When they freeze, tap the ones you were tracking.',
  ],
  controls: { touch: 'Tap the orbs', keys: 'Click the orbs' },
  sec: 55,
  reps: () => 4,
  describe: (L) => { const c = cfg(L); return `Track ${c.targets} of ${c.all} orbs · ${(c.dur / 1000).toFixed(1)} s`; },

  async run(ctx) {
    const c = cfg(ctx.load);
    const total = 4;
    const cv = h('canvas.tk-canvas');
    const wrap = h('div.tk-wrap', cv);
    ctx.stage.replaceChildren(wrap);
    await wait(40, ctx.signal);                      // let layout settle before measuring

    const W = wrap.clientWidth, H = wrap.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr;
    cv.height = H * dpr;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const R = clamp(Math.min(W, H) * 0.05, 13, 26);
    const v = c.speed * Math.min(W, H) / 420;
    const zc = /^#[0-9a-f]{6}$/i.test(getComputedStyle(wrap).getPropertyValue('--zc').trim())
      ? getComputedStyle(wrap).getPropertyValue('--zc').trim() : '#6FC3FF';
    let balls = [];

    // Orbs are shaded as spheres: a highlight offset toward the top-left, falling off to the base tone.
    const orb = (b, base) => {
      const shade = g.createRadialGradient(b.x - R * 0.36, b.y - R * 0.42, R * 0.06, b.x, b.y, R);
      shade.addColorStop(0, tint(base, 0.62));
      shade.addColorStop(0.55, base);
      shade.addColorStop(1, tint(base, -0.38));
      g.beginPath();
      g.arc(b.x, b.y, R, 0, Math.PI * 2);
      g.fillStyle = shade;
      g.fill();
    };

    const draw = (phase, pulse = 0) => {
      g.clearRect(0, 0, W, H);
      for (const b of balls) {
        let fill = IDLE;
        if (phase === 'cue' && b.target) fill = zc;
        if (phase === 'reveal') fill = b.target ? (b.picked ? GOOD : zc) : (b.picked ? BAD : DIM);
        orb(b, fill);
        if (phase === 'cue' && b.target) {
          g.beginPath();
          g.arc(b.x, b.y, R + 5 + pulse * 6, 0, Math.PI * 2);
          g.strokeStyle = zc;
          g.globalAlpha = 0.55 * (1 - pulse);
          g.lineWidth = 3;
          g.stroke();
          g.globalAlpha = 1;
        }
        if (phase === 'pick' && b.picked) {
          g.beginPath();
          g.arc(b.x, b.y, R + 5, 0, Math.PI * 2);
          g.strokeStyle = '#fff';
          g.lineWidth = 3;
          g.stroke();
        }
      }
    };

    const step = (t, dt) => {
      const k = dt / 1000;
      for (const b of balls) {
        if (t > b.turnAt) {                          // wander: random heading changes
          const a = Math.atan2(b.vy, b.vx) + rand(-1, 1);
          b.vx = Math.cos(a) * v;
          b.vy = Math.sin(a) * v;
          b.turnAt = t + rand(500, 1500);
        }
        b.x += b.vx * k;
        b.y += b.vy * k;
        if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); }
        if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); }
        if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
        if (b.y > H - R) { b.y = H - R; b.vy = -Math.abs(b.vy); }
      }
      for (let i = 0; i < balls.length; i++) {      // elastic bounce between orbs
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i], b = balls[j];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
          if (d === 0 || d > R * 2) continue;
          const nx = dx / d, ny = dy / d;
          const p = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (p <= 0) continue;
          a.vx -= p * nx; a.vy -= p * ny;
          b.vx += p * nx; b.vy += p * ny;
          for (const o of [a, b]) {
            const sp = Math.hypot(o.vx, o.vy) || 1;
            o.vx = (o.vx / sp) * v;
            o.vy = (o.vy / sp) * v;
          }
        }
      }
    };

    let correct = 0, partial = 0;
    for (let r = 0; r < total; r++) {
      ctx.rep(r, total);
      balls = [];
      let tries = 0;
      while (balls.length < c.all) {
        const b = { x: rand(R, W - R), y: rand(R, H - R) };
        if (tries++ < 600 && balls.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < R * 2.8)) continue;
        const a = rand(0, Math.PI * 2);
        Object.assign(b, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, target: balls.length < c.targets, picked: false, turnAt: rand(300, 1200) });
        balls.push(b);
      }

      ctx.say(`Mark your ${c.targets} orbs`);
      await animate(ctx.signal, 1900, (t) => draw('cue', (t % 700) / 700));
      ctx.say('Track');
      await animate(ctx.signal, c.dur, (t, dt) => { step(t, dt); draw('move'); });
      draw('pick');
      ctx.say(`Tap your ${c.targets} orbs`);

      await until(ctx.signal, (done, s) => {
        let n = 0;
        cv.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const box = cv.getBoundingClientRect();
          const x = e.clientX - box.left, y = e.clientY - box.top;
          let best = null, bd = R * 1.9;
          for (const b of balls) {
            const d = Math.hypot(b.x - x, b.y - y);
            if (d < bd) { bd = d; best = b; }
          }
          if (!best) return;
          best.picked = !best.picked;
          n += best.picked ? 1 : -1;
          audio.tap();
          draw('pick');
          if (n === c.targets) done();
        }, { signal: s });
      });

      const hits = balls.filter((b) => b.target && b.picked).length;
      const ok = hits === c.targets;
      if (ok) correct++;
      partial += hits / c.targets;
      draw('reveal');
      ctx.mark(ok);
      ctx.say(ok ? 'All tracked' : `${hits} of ${c.targets}`);
      await wait(ok ? 800 : 1400, ctx.signal);
    }
    ctx.rep(total, total);
    return { reps: total, correct, quality: 0.4 * (correct / total) + 0.6 * (partial / total) };
  },
};
