import { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import BlurText from '../components/reactbits/BlurText/BlurText.jsx';
import SpotlightCard from '../components/reactbits/SpotlightCard/SpotlightCard.jsx';
import { Icon } from '../lib/icons.jsx';
import { dayKeyOf } from '../core/util.js';
import { WEEK, STRUCTURES, compile, summarize, estimateMinutes } from '../core/program.js';
import { weekStatus, UP, DOWN } from '../core/progression.js';
import { PrimaryButton, Button, Eyebrow, Tag, ZoneChip, PlanRow, stagger, rise, EASE, pad2 } from '../components/ui.jsx';
import { TitleAccent } from './Today.jsx';

const METHOD = [
  ['layers', 'Sets and reps', 'A rep is one trial. A set is a fixed block of reps on one station. Most stations run two or three sets a session.'],
  ['dumbbell', 'Load', 'Every station carries a load from 1 to 20. Load changes the task itself: more items, less time, extra rules, fewer cues.'],
  ['up', 'Progressive overload', `Finish a set at ${Math.round(UP * 100)}% quality or better and the load rises. Drop under ${Math.round(DOWN * 100)}% and it backs off.`],
  ['moon', 'Rest and deload', 'Short rests between sets, one light recovery day, one full day off. Thursday works your weakest zones at reduced load.'],
];

export default function Program({ state, onStart }) {
  const now = new Date();
  const todayKey = dayKeyOf(now);
  const week = weekStatus(state, now);
  const [sel, setSel] = useState(todayKey);
  const prev = useRef(WEEK.findIndex((d) => d.key === todayKey));
  const idx = WEEK.findIndex((d) => d.key === sel);
  const dir = idx >= prev.current ? 1 : -1;
  const pick = (key) => { prev.current = idx; setSel(key); };

  const day = WEEK[idx];
  const plan = compile(day.key, state, now);
  const rows = summarize(plan, state);
  const status = week.find((d) => d.key === day.key);
  const isToday = day.key === todayKey;
  const isRest = day.structure === 'rest';
  const type = isRest ? 'recovery' : isToday ? 'scheduled' : 'makeup';
  const label = isRest ? 'Start breathing' : isToday ? 'Begin today' : status.isPast && !status.done ? 'Make it up now' : 'Train this session';

  return (
    <motion.div className="page" variants={stagger} initial="hidden" animate="show">
      <motion.header className="page-head" variants={rise}>
        <Eyebrow>The program</Eyebrow>
        <h1 className="sr-only">Your weekly split</h1>
        <div aria-hidden="true"><BlurText text="Your weekly split." className="display page-title" delay={80} direction="bottom" trigger="mount" /></div>
        <p className="lead">Six brain zones, trained like muscle groups: three focused days, a recovery day, a superset day, a full-brain circuit and a day off.</p>
      </motion.header>

      <motion.div className="daypicker" variants={rise} role="tablist" aria-label="Day of the week">
        {WEEK.map((d) => {
          const s = week.find((x) => x.key === d.key);
          const on = d.key === sel;
          return (
            <button key={d.key} type="button" role="tab" aria-selected={on} className={`daypicker__day${on ? ' is-on' : ''}${d.key === todayKey ? ' is-today' : ''}`} onClick={() => pick(d.key)}>
              {on && <motion.span layoutId="day-pill" className="daypicker__pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              <small>{d.day.slice(0, 3)}</small>
              <b>{pad2(s.date.getDate())}</b>
              <span className={`daypicker__mark${s.done ? ' is-done' : ''}${d.structure === 'rest' ? ' is-rest' : ''}`} />
            </button>
          );
        })}
      </motion.div>

      <motion.div variants={rise} className="dayview-wrap">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.article key={sel} className="panel dayview" custom={dir}
            initial={{ opacity: 0, x: 40 * dir, filter: 'blur(10px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, x: -40 * dir, filter: 'blur(10px)' }}
            transition={{ duration: 0.42, ease: EASE }}>
            <div className="dayview__head">
              <div>
                <p className="eyebrow">{pad2(idx + 1)} · {day.day}{isToday ? ' · Today' : ''}</p>
                <TitleAccent title={day.title} zones={day.zones} className="dayview__title" />
                <p className="lead">{day.note}</p>
              </div>
              {status.done && <span className="done-badge"><Icon name="check" size={14} />Done</span>}
            </div>
            <div className="dayview__meta">
              <Tag>{STRUCTURES[day.structure].label}</Tag>
              {!isRest && <Tag icon="clock">{estimateMinutes(plan)} min</Tag>}
              {day.zones.length === 6 && <Tag>All six zones</Tag>}
              {day.zones.length > 0 && day.zones.length < 6 && <div className="zchips">{day.zones.map((z) => <ZoneChip key={z} zone={z} />)}</div>}
            </div>
            <motion.ol className="plan" variants={stagger} initial="hidden" animate="show">
              {rows.map((r, i) => <PlanRow key={r.ex || `b${i}`} row={r} index={i} />)}
            </motion.ol>
            <div className="dayview__foot">
              <p className="fine">{STRUCTURES[day.structure].note}</p>
              {isToday && !isRest
                ? <PrimaryButton size="md" onClick={() => onStart({ ...plan, type })}>{label}<Icon name="arrow" size={16} /></PrimaryButton>
                : <Button size="md" onClick={() => onStart({ ...plan, type })}>{label}<Icon name={isRest ? 'wind' : 'arrow'} size={16} /></Button>}
            </div>
          </motion.article>
        </AnimatePresence>
      </motion.div>

      <motion.div className="section-head" variants={rise}><h2 className="display">The method</h2><span className="eyebrow">How the gym works</span></motion.div>
      <motion.div className="method" variants={stagger}>
        {METHOD.map(([ic, title, text], i) => (
          <motion.div key={title} variants={rise}>
            <SpotlightCard className="panel method__item" spotlightColor="#B7A6FF" intensity={0.1} spotlightSize={260}>
              <span className="method__num">{pad2(i + 1)}</span>
              <span className="method__icon"><Icon name={ic} size={20} /></span>
              <b>{title}</b>
              <p>{text}</p>
            </SpotlightCard>
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  );
}
