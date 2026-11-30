import { useState } from 'react';
import { motion } from 'motion/react';
import BlurText from '../components/reactbits/BlurText/BlurText.jsx';
import GlareHover from '../components/reactbits/GlareHover/GlareHover.jsx';
import { Icon } from '../lib/icons.jsx';
import { toast } from '../lib/hooks.js';
import { fmtNum } from '../core/util.js';
import { store } from '../core/store.js';
import { audio } from '../core/audio.js';
import { totals } from '../core/progression.js';
import { seedDemo } from '../core/demo.js';
import { Button, Eyebrow, Tag, Toggle, Segmented, Panel, PanelHead, Sheet, Num, stagger, rise } from '../components/ui.jsx';
import { MemberCard } from '../components/Signature.jsx';
import { PLANS } from './plans.js';

const Setting = ({ title, note, children }) => (
  <div className="setting"><div className="setting__main"><b>{title}</b><small>{note}</small></div>{children}</div>
);

export default function Member({ state }) {
  const p = state.profile;
  const t = totals(state);
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState(p.name);
  const renew = new Date(p.createdAt);
  const now = new Date();
  while (renew <= now) renew.setMonth(renew.getMonth() + 1);
  const save = () => { store.save(); audio.configure(state.settings); };

  return (
    <motion.div className="page" variants={stagger} initial="hidden" animate="show">
      <motion.header className="page-head" variants={rise}>
        <Eyebrow>Membership</Eyebrow>
        <h1 className="sr-only">The member desk</h1>
        <div aria-hidden="true"><BlurText text="The member desk." className="display page-title" delay={80} direction="bottom" trigger="mount" /></div>
      </motion.header>

      <div className="grid-2 member-top">
        <motion.div className="member-card-col" variants={rise}>
          <MemberCard state={state} />
          <div className="member-status">
            <Tag tone="live"><i className="live-dot" />Active</Tag>
            <p className="fine">Renews {renew.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} · <Num value={t.sessions} /> sessions · {fmtNum(state.xp)} XP</p>
          </div>
        </motion.div>
        <Panel>
          <PanelHead title="Training setup" aside="Preferences" />
          <label className="field">
            <span className="field__label">Name on card</span>
            <input className="input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)}
              onBlur={() => { p.name = name.trim() || 'Athlete'; setName(p.name); store.save(); }}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          </label>
          <Setting title="Session size" note="Removes or adds one set per station">
            <Segmented id="intensity" options={[[0, 'Light'], [1, 'Standard'], [2, 'Intense']]} value={p.intensity ?? 1} onChange={(v) => { p.intensity = v; store.save(); }} />
          </Setting>
          <Setting title="Sound effects" note="Feedback tones. Ear-training stations always play">
            <Toggle label="Sound effects" on={state.settings.sound} onChange={(v) => { state.settings.sound = v; save(); }} />
          </Setting>
          <Setting title="Haptics" note="Vibration feedback on supported phones">
            <Toggle label="Haptics" on={state.settings.haptics} onChange={(v) => { state.settings.haptics = v; save(); }} />
          </Setting>
        </Panel>
      </div>

      <motion.div className="section-head" variants={rise}><h2 className="display">Membership plans</h2><span className="eyebrow">Concept pricing</span></motion.div>
      <motion.div className="banner" variants={rise}><Icon name="card" /><span>Prototype: billing is not connected and prices are placeholders. Every feature is unlocked on every plan, so choosing one only changes your card.</span></motion.div>
      <motion.div className="plans" variants={stagger}>
        {PLANS.map((plan) => {
          const current = plan.id === p.plan;
          return (
            <motion.div key={plan.id} variants={rise} className="plan-cell">
              <GlareHover className={`plan-card${current ? ' is-current' : ''}`} background="transparent" borderRadius="24px"
                glareColor="#E8E2FF" glareOpacity={0.22} glareAngle={-35} glareSize={220} transitionDuration={900}>
                <div className="plan-card__top"><span className="eyebrow">{plan.note}</span>{current && <Tag tone="holo">Current</Tag>}</div>
                <h3 className="display">{plan.name}</h3>
                <div className="plan-card__price"><b>{plan.price}</b>{plan.per && <small>{plan.per}</small>}</div>
                <ul>{plan.perks.map((x) => <li key={x}><Icon name="check" size={14} />{x}</li>)}</ul>
                {current
                  ? <span className="plan-card__current">Your plan</span>
                  : <Button block onClick={() => { p.plan = plan.id; store.save(); toast(`Switched to ${plan.name}. Demo only, nothing is charged.`); }}>Choose plan</Button>}
              </GlareHover>
            </motion.div>
          );
        })}
      </motion.div>

      <Panel>
        <PanelHead title="Prototype tools" aside="For reviewers" />
        <Setting title="Load sample history" note="Replaces your log with about three weeks of simulated training so charts and progression are visible">
          <Button size="sm" icon="refresh" onClick={() => { seedDemo(state); store.save(); toast('Sample history loaded. Open the Progress tab.'); }}>Load</Button>
        </Setting>
        <Setting title="Reset everything" note="Clear all data on this device and restart onboarding">
          <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>Reset</Button>
        </Setting>
      </Panel>
      <p className="colophon">Virtual Gym · prototype · your data stays on this device</p>

      <Sheet open={confirm} onClose={() => setConfirm(false)} label="Reset everything">
        <div className="station">
          <h2 className="display sheet-title">Reset everything?</h2>
          <p className="lead">This deletes your membership, loads, records and session history from this device. It cannot be undone.</p>
          <div className="btn-row">
            <Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => { setConfirm(false); location.hash = '#/today'; store.reset(); }}>Delete my data</Button>
          </div>
        </div>
      </Sheet>
    </motion.div>
  );
}
