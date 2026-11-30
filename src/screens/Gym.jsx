import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import BlurText from '../components/reactbits/BlurText/BlurText.jsx';
import SpotlightCard from '../components/reactbits/SpotlightCard/SpotlightCard.jsx';
import Counter from '../components/reactbits/Counter/Counter.jsx';
import { Icon, Glyph } from '../lib/icons.jsx';
import { clamp } from '../core/util.js';
import { ZONES, ZONE_IDS, EX_LIST } from '../core/catalog.js';
import { openGymPlan } from '../core/program.js';
import { MAX_LOAD, zoneStrength } from '../core/progression.js';
import { PrimaryButton, IconButton, Eyebrow, ZoneChip, Sheet, stagger, rise, EASE, pad2 } from '../components/ui.jsx';

function StationSheet({ ex, state, onClose, onStart }) {
  const st = state.exercises[ex.id] ?? { load: state.profile.baseLoad ?? 1, bestLoad: 0, rating: 0, sets: 0 };
  const [load, setLoad] = useState(st.load);
  const note = load === st.load ? 'Your working load' : load < st.load ? 'Practice: your working load will not change' : 'Above your working load: a PR attempt';
  const step = (d) => setLoad((l) => clamp(l + d, 1, MAX_LOAD));
  return (
    <div className="station" style={{ '--zc': ZONES[ex.zone].color }}>
      <div className="station__head">
        <Glyph id={ex.id} size="xl" />
        <div><h2 className="display">{ex.name}</h2><p className="muted">{ex.skill}</p></div>
      </div>
      <ZoneChip zone={ex.zone} />
      <p className="lead">{ex.tagline}</p>
      <ol className="how">{ex.how.map((t) => <li key={t}>{t}</li>)}</ol>
      <div className="controls">
        <div className="touch-only"><Icon name="touch" />{ex.controls.touch}</div>
        <div className="keys-only"><Icon name="keyboard" />{ex.controls.keys}</div>
        {ex.needsAudio && <div><Icon name="headphones" />Played by ear. Turn your sound on.</div>}
      </div>
      <div className="stepper">
        <IconButton icon="minus" label="Less load" onClick={() => step(-1)} />
        <div className="stepper__mid">
          <small className="eyebrow">Load</small>
          <Counter value={load} minDigits={2} fontSize={64} fontWeight={500} textColor="#F4F3F8" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.small key={note} className="stepper__note" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>{note}</motion.small>
          </AnimatePresence>
        </div>
        <IconButton icon="plus" label="More load" onClick={() => step(1)} />
      </div>
      <div className="specs"><div className="spec spec--wide"><small>At this load</small><b>{ex.describe(load)}</b></div></div>
      <div className="specs">
        <div className="spec"><small>Best cleared</small><b>{st.bestLoad ? pad2(st.bestLoad) : '–'}</b></div>
        <div className="spec"><small>Strength</small><b>{st.rating || '–'}</b></div>
        <div className="spec"><small>Sets logged</small><b>{st.sets}</b></div>
      </div>
      <div className="sticky-cta">
        <PrimaryButton block onClick={() => { onClose(); onStart(openGymPlan(ex.id, load)); }}>
          Start one set · {ex.reps(load)} reps<Icon name="arrow" size={17} />
        </PrimaryButton>
      </div>
    </div>
  );
}

export default function Gym({ state, onStart }) {
  const [zone, setZone] = useState('all');
  const [open, setOpen] = useState(null);
  const list = EX_LIST.filter((e) => zone === 'all' || e.zone === zone);
  const filters = [['all', 'All stations'], ...ZONE_IDS.map((z) => [z, ZONES[z].name])];

  return (
    <motion.div className="page" variants={stagger} initial="hidden" animate="show">
      <motion.header className="page-head" variants={rise}>
        <Eyebrow>Open gym</Eyebrow>
        <h1 className="sr-only">The gym floor</h1>
        <div aria-hidden="true"><BlurText text="The gym floor." className="display page-title" delay={80} direction="bottom" trigger="mount" /></div>
        <p className="lead">Twelve stations across six zones. Walk up to any of them for a single set, at any load you choose.</p>
      </motion.header>

      <motion.div className="filters" variants={rise} role="tablist" aria-label="Filter by zone">
        {filters.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={zone === key} className={`filters__opt${zone === key ? ' is-on' : ''}`}
            style={key !== 'all' ? { '--zc': ZONES[key].color } : undefined} onClick={() => setZone(key)}>
            {zone === key && <motion.span layoutId="zone-pill" className="filters__pill" transition={{ type: 'spring', stiffness: 460, damping: 38 }} />}
            {key !== 'all' && <i className="dot" />}
            <span>{label}</span>
            {key !== 'all' && <em>{zoneStrength(state, key) || '–'}</em>}
          </button>
        ))}
      </motion.div>

      <motion.div className="stations" layout variants={rise}>
        <AnimatePresence mode="popLayout" initial={false}>
          {list.map((ex) => {
            const st = state.exercises[ex.id];
            const zc = ZONES[ex.zone].color;
            return (
              <motion.div key={ex.id} layout
                initial={{ opacity: 0, scale: 0.94, filter: 'blur(8px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.94, filter: 'blur(8px)' }}
                transition={{ duration: 0.4, ease: EASE }}>
                <SpotlightCard className="panel station-card" spotlightColor={zc} intensity={0.16} spotlightSize={300} borderGlow={0.8}
                  style={{ '--zc': zc }} role="button" tabIndex={0} aria-label={`${ex.name}: ${ex.skill}`}
                  onClick={() => setOpen(ex)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(ex); } }}>
                  <div className="station-card__top">
                    <Glyph id={ex.id} size="lg" />
                    <div className="station-card__main"><b>{ex.name}</b><small>{ZONES[ex.zone].name} · {ex.skill}</small></div>
                    <span className="station-card__go"><Icon name="arrow" size={15} /></span>
                  </div>
                  <p>{ex.tagline}</p>
                  <div className="station-card__foot">
                    <span>Load <b>{pad2(st?.load ?? state.profile.baseLoad ?? 1)}</b></span>
                    <span>{st?.sets ? `${st.sets} sets` : 'New'}</span>
                    <span>Best <b>{st?.bestLoad ? pad2(st.bestLoad) : '–'}</b></span>
                  </div>
                </SpotlightCard>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.div>

      <Sheet open={!!open} onClose={() => setOpen(null)} label={open ? open.name : 'Station'}>
        {open && <StationSheet key={open.id} ex={open} state={state} onClose={() => setOpen(null)} onStart={onStart} />}
      </Sheet>
    </motion.div>
  );
}
