// Signature pieces: the brain orb (Brain Strength Index) and the membership card.

import { memo } from 'react';
import { useReducedMotion } from 'motion/react';
import Orb from './reactbits/Orb/Orb.jsx';
import Counter from './reactbits/Counter/Counter.jsx';
import TiltedCard from './reactbits/TiltedCard/TiltedCard.jsx';
import DecryptedText from './reactbits/DecryptedText/DecryptedText.jsx';
import { WeekRing } from './charts.jsx';
import { Logo } from '../lib/icons.jsx';
import { useWidth } from '../lib/hooks.js';
import { ZONES, ZONE_IDS } from '../core/catalog.js';
import { zoneStrength, rankOf, totals } from '../core/progression.js';
import { PLANS } from '../screens/plans.js';
import { useLite } from '../core/perf.js';

const OrbLayer = memo(function OrbLayer({ colors, paused }) {
  return (
    <Orb colors={colors} backgroundColor="#08080B" size={0.92} glow={0.7} wobble={0.8} speed={0.7}
      hoverIntensity={0.6} followCursor clickPulse intro paused={paused} dpr={1.5} />
  );
});

/** "Your brain": a living orb coloured by your three strongest zones, ringed by this week's sessions. */
export function BrainOrb({ state, week, bsiValue, size = 280 }) {
  const reduce = useReducedMotion();
  const lite = useLite();
  const ranked = [...ZONE_IDS].sort((a, b) => zoneStrength(state, b) - zoneStrength(state, a));
  const colors = ranked.slice(0, 3).map((z) => ZONES[z].color);
  return (
    <div className="brain" style={{ width: size, height: size }}>
      <div className="brain__orb"><OrbLayer colors={colors} paused={!!reduce || lite} /></div>
      <WeekRing days={week} size={size} />
      <div className="brain__readout">
        <Counter value={bsiValue} fontSize={Math.round(size * 0.2)} fontWeight={500} textColor="#F2F0EB" minDigits={1} />
        <small>BSI</small>
      </div>
    </div>
  );
}

const fmtSince = (ts) => new Date(ts).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

/** The membership card: tilts with the cursor (or the phone's gyroscope) and flips to show its back. */
export function MemberCard({ state, intro = true }) {
  const [ref, width] = useWidth();
  const p = state.profile;
  const plan = PLANS.find((x) => x.id === p.plan) || PLANS[1];
  const w = Math.min(width || 0, 460);
  const h = Math.round(w / 1.586);
  const t = totals(state);

  const front = (
    <div className="mcard mcard--front">
      <span className="mcard__foil" />
      <div className="mcard__top">
        <Logo size={34} />
        <span className="mcard__tier">{plan.name} member</span>
      </div>
      <span className="mcard__chip" />
      <div className="mcard__bottom">
        <div className="mcard__name">{p.name}</div>
        <div className="mcard__meta">
          <div><small>Member no.</small><b><DecryptedText text={p.memberId} animateOn="view" sequential speed={45} characters="0123456789ABCDEFGHJKLMNPQRSTUVWXYZ" /></b></div>
          <div><small>Since</small><b>{fmtSince(p.createdAt)}</b></div>
          <div><small>Rank</small><b>{rankOf(state.xp).name}</b></div>
        </div>
      </div>
    </div>
  );
  const back = (
    <div className="mcard mcard--back">
      <span className="mcard__stripe" />
      <div className="mcard__backgrid">
        <div><small>Sessions</small><b>{t.sessions}</b></div>
        <div><small>Reps</small><b>{t.volume.toLocaleString()}</b></div>
        <div><small>XP</small><b>{state.xp.toLocaleString()}</b></div>
      </div>
      <p className="mcard__fine">Six zones · twelve stations · one weekly split. Tap to flip back.</p>
    </div>
  );

  return (
    <div className="mcard-wrap" ref={ref}>
      {w > 0 && (
        <TiltedCard
          containerWidth={`${w}px`} containerHeight={`${h}px`} imageWidth={`${w}px`} imageHeight={`${h}px`}
          rotateAmplitude={13} scaleOnHover={1.03} radius={22} perspective={1100} glare={0.35} shadow={0.7}
          showTooltip={false} intro={intro} gyroscope floating={false}
          altText="Membership card" captionText="Membership card, tap to flip"
          backContent={back}
        >
          {front}
        </TiltedCard>
      )}
    </div>
  );
}
