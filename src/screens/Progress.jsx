import { motion } from 'motion/react';
import BlurText from '../components/reactbits/BlurText/BlurText.jsx';
import AnimatedList from '../components/reactbits/AnimatedList/AnimatedList.jsx';
import { Icon, Glyph } from '../lib/icons.jsx';
import { fmtDur } from '../core/util.js';
import { ZONES, ZONE_IDS, EX_LIST } from '../core/catalog.js';
import { bsi, zoneStrength, totals, streak, rankOf } from '../core/progression.js';
import { Eyebrow, Stat, Panel, PanelHead, stagger, rise, pad2 } from '../components/ui.jsx';
import { Radar, Trend, VolumeBars, Heatmap } from '../components/charts.jsx';
import { useWidth } from '../lib/hooks.js';

const TYPE = { scheduled: 'Scheduled', makeup: 'Make-up', open: 'Open gym', recovery: 'Recovery' };
const Cell = ({ label, value, wide }) => <div className={`cell${wide ? ' cell--wide' : ''}`}><small>{label}</small><b>{value}</b></div>;

function SessionLog({ sessions }) {
  const [ref, width] = useWidth();
  return (
    <div ref={ref}>
      {width > 0 && (
        <AnimatedList
          items={sessions}
          width={width}
          maxHeight={420}
          frame={false}
          showGradients
          displayScrollbar={false}
          selectOnHover
          enableArrowNavigation={false}
          animation="pop"
          animateOnce
          accentColor="#B7A6FF"
          gap={6}
          radius={16}
          renderItem={(s) => (
            <div className="session-row">
              <span className={`session-row__ico${s.completed ? ' is-ok' : ''}`}><Icon name={s.completed ? 'check' : 'hold'} size={14} /></span>
              <div className="session-row__main">
                <b>{s.title}</b>
                <small>{new Date(s.ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {TYPE[s.type] || s.type}{s.completed ? '' : ' · ended early'}</small>
              </div>
              <Cell label="Sets" value={s.sets.length} />
              <Cell label="Time" value={fmtDur(s.durationSec)} wide />
              <Cell label="XP" value={`+${s.xp}`} />
            </div>
          )}
        />
      )}
    </div>
  );
}

export default function Progress({ state }) {
  const t = totals(state);
  const rank = rankOf(state.xp);
  const score = bsi(state);
  const zones = Object.fromEntries(ZONE_IDS.map((z) => [z, zoneStrength(state, z)]));
  const ranked = [...ZONE_IDS].sort((a, b) => zones[b] - zones[a]);
  const insight = !t.sets
    ? 'Finish your first session and your strength profile appears here.'
    : `Strongest zone: ${ZONES[ranked[0]].name}. Lagging zone: ${ZONES[ranked.at(-1)].name}. Thursday's recovery session targets it automatically.`;
  const recent = [...state.sessions].reverse().slice(0, 12);

  return (
    <motion.div className="page" variants={stagger} initial="hidden" animate="show">
      <motion.header className="page-head" variants={rise}>
        <Eyebrow>Progress</Eyebrow>
        <h1 className="sr-only">Your training log</h1>
        <div aria-hidden="true"><BlurText text="Your training log." className="display page-title" delay={80} direction="bottom" trigger="mount" /></div>
      </motion.header>

      <Panel className="ledger">
        <div className="ledger__lead">
          <small className="eyebrow">Brain Strength Index</small>
          <Stat value={score} label={`Rank · ${rank.name}`} className="stat--hero" />
        </div>
        <div className="ledger__grid">
          <Stat value={streak(state)} label="Day streak" />
          <Stat value={t.sessions} label="Sessions" />
          <Stat value={t.volume} label="Reps" />
          <Stat value={t.minutes} label="Minutes under load" />
        </div>
      </Panel>

      <div className="grid-2">
        <Panel>
          <PanelHead title="Strength profile" aside="Six zones" />
          <Radar values={zones} />
          <p className="fine insight">{insight}</p>
        </Panel>
        <Panel>
          <PanelHead title="Brain Strength Index" aside="After each session" />
          <Trend sessions={state.sessions} />
          <PanelHead title="Weekly volume" aside="Reps per week" />
          <VolumeBars sessions={state.sessions} />
        </Panel>
      </div>

      <Panel>
        <PanelHead title="Consistency" aside="Last 16 weeks · Mon to Sun" />
        <Heatmap sessions={state.sessions} />
        <div className="legend"><span>Less</span><i className="l0" /><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /><span>More</span></div>
      </Panel>

      <Panel>
        <PanelHead title="Personal records" aside="Heaviest load cleared at 85% quality" />
        <motion.div className="table" variants={stagger}>
          {EX_LIST.map((ex) => {
            const st = state.exercises[ex.id];
            return (
              <motion.div key={ex.id} className="table__row" variants={rise} style={{ '--zc': ZONES[ex.zone].color }}>
                <Glyph id={ex.id} />
                <div className="table__main"><b>{ex.name}</b><small><i className="dot" />{ZONES[ex.zone].name}</small></div>
                <Cell label="Working" value={st ? pad2(st.load) : '–'} />
                <Cell label="Best" value={st?.bestLoad ? pad2(st.bestLoad) : '–'} />
                <Cell label="Strength" value={st?.rating || '–'} wide />
                <Cell label="Fastest" value={st?.bestMs ? `${st.bestMs} ms` : '–'} wide />
              </motion.div>
            );
          })}
        </motion.div>
      </Panel>

      <Panel>
        <PanelHead title="Recent sessions" aside={`${t.sessions} completed`} />
        {recent.length ? <SessionLog sessions={recent} /> : <p className="empty">No sessions yet. Your first workout is waiting on the Today tab.</p>}
      </Panel>
    </motion.div>
  );
}
