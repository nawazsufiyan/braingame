// Hand-built SVG charts animated with Motion: radar, trend line, weekly volume, heatmap, week ring.

import { useId } from 'react';
import { motion } from 'motion/react';
import { addDays, dateKey, startOfWeek, dayKeyOf } from '../core/util.js';
import { ZONES, ZONE_IDS } from '../core/catalog.js';
import { EASE } from './ui.jsx';

const HOLO = ['#B7A6FF', '#6FC3FF', '#4FD1A1', '#E9D98C', '#FF9CBD'];
const Holo = ({ id, vertical = false }) => (
  <linearGradient id={id} x1="0" y1="0" x2={vertical ? 0 : 1} y2={vertical ? 1 : 0.4}>
    {HOLO.map((c, i) => <stop key={c} offset={i / (HOLO.length - 1)} stopColor={c} />)}
  </linearGradient>
);
const inView = { initial: 'hidden', whileInView: 'show', viewport: { once: true, amount: 0.15 } };

/** Six arcs around the brain orb: one per training day (Mon..Sat). */
export function WeekRing({ days, size = 260 }) {
  const id = useId().replace(/:/g, '');
  const C = 60, R = 56, gap = 7;
  const arcs = days.filter((d) => !d.rest).map((d, i) => {
    const a0 = (-90 + i * 60 + gap / 2) * Math.PI / 180;
    const a1 = (-90 + (i + 1) * 60 - gap / 2) * Math.PI / 180;
    const path = `M ${C + R * Math.cos(a0)} ${C + R * Math.sin(a0)} A ${R} ${R} 0 0 1 ${C + R * Math.cos(a1)} ${C + R * Math.sin(a1)}`;
    const cls = d.done ? 'done' : d.isToday ? 'today' : d.isPast ? 'missed' : 'next';
    return { path, cls, key: d.key };
  });
  return (
    <svg className="week-ring" viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
      <defs><Holo id={`r${id}`} /></defs>
      {arcs.map((a) => <path key={`t${a.key}`} d={a.path} className="week-ring__track" />)}
      {arcs.map((a, i) => (a.cls === 'done' || a.cls === 'today') && (
        <motion.path key={a.key} d={a.path} className={`week-ring__arc is-${a.cls}`} stroke={a.cls === 'done' ? `url(#r${id})` : undefined}
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: 0.3 + i * 0.12, ease: EASE }} />
      ))}
    </svg>
  );
}

export function Radar({ values }) {
  const id = useId().replace(/:/g, '');
  const R = 100, n = ZONE_IDS.length;
  const top = Math.max(200, ...ZONE_IDS.map((z) => values[z])) * 1.12;
  const pt = (i, r) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const reach = (z) => Math.max(6, (values[z] / top) * R);
  const ring = (k) => ZONE_IDS.map((_, i) => pt(i, R * k).join(',')).join(' ');
  const shape = ZONE_IDS.map((z, i) => pt(i, reach(z)).join(',')).join(' ');
  return (
    <motion.svg className="chart radar" viewBox="-205 -150 410 305" role="img" aria-label="Strength by zone" {...inView}>
      <defs>
        <Holo id={`s${id}`} />
        <radialGradient id={`f${id}`} r="0.8">
          <stop offset="0" stopColor="#B7A6FF" stopOpacity="0.38" />
          <stop offset="1" stopColor="#6FC3FF" stopOpacity="0.05" />
        </radialGradient>
      </defs>
      {[1, 0.75, 0.5, 0.25].map((k) => <polygon key={k} className="radar__ring" points={ring(k)} />)}
      {ZONE_IDS.map((_, i) => <line key={i} className="radar__ring" x1="0" y1="0" x2={pt(i, R)[0]} y2={pt(i, R)[1]} />)}
      <motion.polygon points={shape} fill={`url(#f${id})`} stroke={`url(#s${id})`} strokeWidth="1.6" strokeLinejoin="round"
        style={{ transformOrigin: '0px 0px' }}
        variants={{ hidden: { scale: 0, opacity: 0 }, show: { scale: 1, opacity: 1, transition: { duration: 1.1, ease: EASE } } }} />
      {ZONE_IDS.map((z, i) => {
        const [x, y] = pt(i, reach(z));
        return (
          <motion.g key={z} variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { delay: 0.6 + i * 0.06 } } }}>
            <circle cx={x} cy={y} r="10" fill={ZONES[z].color} opacity="0.16" />
            <circle cx={x} cy={y} r="3.6" fill={ZONES[z].color} />
          </motion.g>
        );
      })}
      {ZONE_IDS.map((z, i) => {
        const [x, y] = pt(i, R + 26);
        const anchor = Math.abs(x) < 8 ? 'middle' : x > 0 ? 'start' : 'end';
        return (
          <text key={z} x={x} y={y - 4} textAnchor={anchor} dominantBaseline="middle">
            <tspan className="radar__label">{ZONES[z].name}</tspan>
            <tspan className="radar__value" x={x} dy="16">{values[z]}</tspan>
          </text>
        );
      })}
    </motion.svg>
  );
}

export function Trend({ sessions }) {
  const id = useId().replace(/:/g, '');
  const pts = sessions.filter((s) => s.sets.length).map((s) => s.bsi);
  if (pts.length < 2) return <p className="empty">Log two sessions to see your strength trend.</p>;
  const W = 320, H = 120, pad = 10;
  const min = Math.min(...pts), max = Math.max(...pts), span = Math.max(1, max - min);
  const xy = pts.map((v, i) => [pad + (i / (pts.length - 1)) * (W - pad * 2), H - pad - ((v - min) / span) * (H - pad * 2 - 20)]);
  const line = `M ${xy.map((p) => p.join(' ')).join(' L ')}`;
  const [lx, ly] = xy.at(-1);
  return (
    <motion.svg className="chart trend" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Brain Strength Index trend, now ${pts.at(-1)}`} {...inView}>
      <defs>
        <Holo id={`l${id}`} />
        <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8FB8FF" stopOpacity="0.28" />
          <stop offset="1" stopColor="#8FB8FF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path d={`${line} L ${W - pad} ${H - pad} L ${pad} ${H - pad} Z`} fill={`url(#a${id})`}
        variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { delay: 0.6, duration: 0.8 } } }} />
      <motion.path d={line} fill="none" stroke={`url(#l${id})`} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
        variants={{ hidden: { pathLength: 0 }, show: { pathLength: 1, transition: { duration: 1.5, ease: EASE } } }} />
      <motion.g variants={{ hidden: { opacity: 0, scale: 0.4 }, show: { opacity: 1, scale: 1, transition: { delay: 1.3, type: 'spring' } } }}
        style={{ transformOrigin: `${lx}px ${ly}px` }}>
        <circle cx={lx} cy={ly} r="10" fill="rgba(183,166,255,0.2)" />
        <circle cx={lx} cy={ly} r="3.8" fill="#F4F3F8" />
        <text className="trend__value" x={lx - 2} y={ly - 14} textAnchor="end">{pts.at(-1)}</text>
      </motion.g>
    </motion.svg>
  );
}

export function VolumeBars({ sessions, weeks = 8, now = new Date() }) {
  const id = useId().replace(/:/g, '');
  const start = startOfWeek(now);
  const data = Array.from({ length: weeks }, (_, i) => {
    const from = addDays(start, -(weeks - 1 - i) * 7);
    const a = dateKey(from), b = dateKey(addDays(from, 6));
    return { from, reps: sessions.filter((s) => s.date >= a && s.date <= b).reduce((t, s) => t + s.volume, 0) };
  });
  const max = Math.max(1, ...data.map((d) => d.reps));
  const W = 320, H = 136, bw = W / weeks, w = 12, top = 20, base = H - 22;
  return (
    <motion.svg className="chart bars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Reps per week" {...inView}
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}>
      <defs><Holo id={`b${id}`} vertical /></defs>
      {data.map((d, i) => {
        const cx = i * bw + bw / 2;
        const bh = d.reps ? Math.max(w, (d.reps / max) * (base - top)) : 0;
        const now = i === weeks - 1;
        return (
          <g key={i}>
            <rect className="bars__track" x={cx - w / 2} y={top} width={w} height={base - top} rx={w / 2} />
            {bh > 0 && (
              <motion.rect x={cx - w / 2} y={base - bh} width={w} height={bh} rx={w / 2}
                fill={now ? `url(#b${id})` : 'rgba(255,255,255,0.24)'}
                style={{ transformOrigin: `${cx}px ${base}px` }}
                variants={{ hidden: { scaleY: 0 }, show: { scaleY: 1, transition: { duration: 0.8, ease: EASE } } }} />
            )}
            {d.reps > 0 && <text className="bars__value" x={cx} y={base - bh - 6} textAnchor="middle">{d.reps}</text>}
            <text className="bars__label" x={cx} y={H - 4} textAnchor="middle">{`${d.from.getDate()}/${d.from.getMonth() + 1}`}</text>
          </g>
        );
      })}
    </motion.svg>
  );
}

export function Heatmap({ sessions, weeks = 16, now = new Date() }) {
  const byDay = {};
  for (const s of sessions) byDay[s.date] = (byDay[s.date] || 0) + s.xp;
  const max = Math.max(1, ...Object.values(byDay));
  const start = addDays(startOfWeek(now), -(weeks - 1) * 7);
  const todayK = dateKey(now);
  const cell = 15, gap = 5;
  const cells = [];
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      const k = dateKey(date);
      if (k > todayK) continue;
      const v = byDay[k] || 0;
      const level = v ? 1 + Math.min(3, Math.floor((v / max) * 4)) : 0;
      cells.push({ w, d, k, v, level, rest: dayKeyOf(date) === 'sun' && !v, now: k === todayK, label: date.toDateString() });
    }
  }
  return (
    <motion.svg className="chart heat" viewBox={`-1 -1 ${weeks * (cell + gap) - gap + 2} ${7 * (cell + gap) - gap + 2}`} role="img" aria-label="Training days, last 16 weeks" {...inView}>
      {cells.map((c) => (
        <motion.rect key={c.k} className={`hm l${c.level}${c.rest ? ' rest' : ''}${c.now ? ' now' : ''}`}
          x={c.w * (cell + gap)} y={c.d * (cell + gap)} width={cell} height={cell} rx="4.5"
          variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { delay: c.w * 0.035 + c.d * 0.012, duration: 0.4 } } }}>
          <title>{`${c.label}${c.v ? ` · ${c.v} XP` : ''}`}</title>
        </motion.rect>
      ))}
    </motion.svg>
  );
}
