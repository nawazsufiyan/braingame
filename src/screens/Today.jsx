import { motion } from 'motion/react';
import GradientText from '../components/reactbits/GradientText/GradientText.jsx';
import SpotlightCard from '../components/reactbits/SpotlightCard/SpotlightCard.jsx';
import { Icon } from '../lib/icons.jsx';
import { dayKeyOf, weekNumber, fmtNum } from '../core/util.js';
import { ZONES, ZONE_IDS } from '../core/catalog.js';
import { DAY, STRUCTURES, compile, summarize, estimateMinutes } from '../core/program.js';
import { bsi, streak, weekStatus, zoneStrength, totals, rankOf } from '../core/progression.js';
import { PrimaryButton, Button, Eyebrow, Tag, ZoneChip, Num, Stat, PlanRow, Panel, PanelHead, stagger, rise, EASE, pad2, FxTitle } from '../components/ui.jsx';
import { BrainOrb } from '../components/Signature.jsx';
import { useLite } from '../core/perf.js';

const greeting = (d) => (d.getHours() < 12 ? 'Good morning' : d.getHours() < 18 ? 'Good afternoon' : 'Good evening');

/** "Speed & Coordination" -> ["Speed &", "Coordination"]; "Superset Friday" -> ["Superset", "Friday"] */
export function splitTitle(title) {
  const i = title.lastIndexOf(' ');
  return i < 0 ? ['', title] : [title.slice(0, i), title.slice(i + 1)];
}

export function TitleAccent({ title, zones, className = '' }) {
  const [head, accent] = splitTitle(title);
  const colors = (zones.length ? zones : ['memory', 'focus', 'spatial']).map((z) => ZONES[z].color);
  const lite = useLite();
  return (
    <h2 className={`display ${className}`}>
      {head && <span>{head} </span>}
      {lite
        ? <span className="accent grad-static" style={{ backgroundImage: `linear-gradient(100deg, ${colors.join(', ')})` }}>{accent}</span>
        : <GradientText colors={[...colors, colors[0]]} animationSpeed={7} className="accent">{accent}</GradientText>}
    </h2>
  );
}

export default function Today({ state, onStart }) {
  const now = new Date();
  const key = dayKeyOf(now);
  const day = DAY[key];
  const plan = compile(key, state, now);
  const week = weekStatus(state, now);
  const doneToday = week.find((d) => d.isToday).done;
  const rows = summarize(plan, state);
  const stations = rows.filter((r) => r.ex);
  const isRest = day.structure === 'rest';
  const sets = plan.steps.filter((s) => s.ex !== 'breathe').length;
  const start = () => onStart({ ...plan, type: isRest ? 'recovery' : 'scheduled' });

  const score = bsi(state);
  const rank = rankOf(state.xp);
  const st = streak(state, now);
  const t = totals(state);
  const doneCount = week.filter((d) => d.done && !d.rest).length;
  const strengths = ZONE_IDS.map((z) => ({ z, v: zoneStrength(state, z) }));
  const scale = Math.max(200, ...strengths.map((s) => s.v)) * 1.1;
  const hello = `${greeting(now)}, ${state.profile.name}.`;
  const aura = day.zones.length && day.zones.length < 6 ? day.zones : ['memory', 'focus'];

  return (
    <motion.div className="page" variants={stagger} initial="hidden" animate="show">
      <motion.header className="page-head" variants={rise}>
        <Eyebrow>{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · Week {weekNumber(now)}</Eyebrow>
        <h1 className="sr-only">{hello}</h1>
        <div aria-hidden="true">
          <FxTitle text={hello} className="display page-title" delay={70} animateBy="words" />
        </div>
      </motion.header>

      <div className={`bento bento--today${isRest ? ' is-rest' : ''}`}>
        <motion.div className="bento__hero" variants={rise}>
          <SpotlightCard className="panel hero" spotlightColor={ZONES[aura[0]].color} intensity={0.12} spotlightSize={420} borderGlow={0.5}
            style={{ '--za': ZONES[aura[0]].color, '--zb': ZONES[aura[1] || aura[0]].color }}>
            <span className="hero__glow" aria-hidden="true" />
            <div className="hero__tags">
              <Tag tone="holo" icon={doneToday ? 'check' : isRest ? 'moon' : undefined}>
                {doneToday ? 'Completed today' : isRest ? 'Rest day' : "Today's session"}
              </Tag>
              <Tag>{STRUCTURES[day.structure].label}</Tag>
            </div>
            <TitleAccent title={day.title} zones={day.zones} className="hero__title" />
            <p className="hero__note">{day.note}</p>
            {!isRest && (
              <div className="hero__facts">
                <div className="fact"><b><Num value={estimateMinutes(plan)} /></b><small>Minutes</small></div>
                <div className="fact"><b><Num value={sets} /></b><small>Sets</small></div>
                <div className="fact"><b><Num value={stations.length} /></b><small>Stations</small></div>
                {day.zones.length > 0 && day.zones.length < 6 && (
                  <div className="fact fact--zones"><div className="zchips">{day.zones.map((z) => <ZoneChip key={z} zone={z} />)}</div><small>Target zones</small></div>
                )}
              </div>
            )}
            <div className="hero__cta">
              {isRest
                ? <PrimaryButton onClick={start}><Icon name="wind" size={17} />{doneToday ? 'Breathe again' : 'Two-minute breathing'}</PrimaryButton>
                : <PrimaryButton onClick={start}>{doneToday ? 'Train it again' : 'Begin session'}<Icon name="arrow" size={17} /></PrimaryButton>}
              <Button href="#/gym" variant="ghost" size="lg">Open gym</Button>
            </div>
          </SpotlightCard>
        </motion.div>

        <Panel className="bento__brain brain-panel">
          <PanelHead title="Your brain" aside={rank.name} />
          <div className="brain-panel__orb"><BrainOrb state={state} week={week} bsiValue={score} size={248} /></div>
          <div className="brain-panel__rank">
            <div className="row-between"><span className="muted">Brain Strength Index</span><span className="mono-sm">{fmtNum(state.xp)} XP</span></div>
            <div className="meter-line"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0.02, rank.progress) }} transition={{ duration: 1.2, delay: 0.4, ease: EASE }} /></div>
            <p className="fine">{rank.next ? `${fmtNum(rank.next.xp - state.xp)} XP to ${rank.next.name}` : 'Top rank reached'}</p>
          </div>
          <div className="stats-row">
            <Stat value={st} label={st === 1 ? 'Day streak' : 'Days streak'} />
            <Stat value={`${doneCount}/6`} label="This week" />
            <Stat value={t.volume} label="Reps" />
          </div>
        </Panel>

        {!isRest && (
          <Panel className="bento__plan">
            <PanelHead title="The session" aside={`${stations.length} stations · ${sets} sets`} />
            <motion.ol className="plan" variants={stagger}>
              {rows.map((r, i) => <PlanRow key={r.ex || `b${i}`} row={r} index={i} />)}
            </motion.ol>
          </Panel>
        )}

        <Panel className="bento__week">
          <PanelHead title="This week"><a className="link" href="#/program">Full split <Icon name="chevron" size={14} /></a></PanelHead>
          <div className="week">
            {week.map((d) => {
              const cls = d.done ? 'done' : d.isToday ? 'today' : d.rest ? 'rest' : d.isPast ? 'missed' : 'next';
              return (
                <a key={d.key} href="#/program" className={`week__day is-${cls}`} title={DAY[d.key].title}>
                  <small>{DAY[d.key].day.slice(0, 3)}</small>
                  <span className="week__dot">{d.done ? <Icon name="check" size={15} /> : d.rest ? <Icon name="moon" size={15} /> : pad2(d.date.getDate())}</span>
                </a>
              );
            })}
          </div>
        </Panel>

        <Panel className="bento__zones">
          <PanelHead title="Zone strength"><a className="link" href="#/progress">Progress <Icon name="chevron" size={14} /></a></PanelHead>
          <div className="zbars">
            {strengths.map(({ z, v }, i) => (
              <div key={z} className="zbar" style={{ '--zc': ZONES[z].color }}>
                <div className="zbar__top"><b>{ZONES[z].name}</b><small>{ZONES[z].muscle}</small><span>{v || 'untrained'}</span></div>
                <div className="zbar__track">
                  <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: v / scale }} transition={{ duration: 1.1, delay: 0.5 + i * 0.06, ease: EASE }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </motion.div>
  );
}
