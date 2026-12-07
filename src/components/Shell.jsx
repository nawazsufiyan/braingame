// App chrome: living background, header, navigation and toasts.

import { memo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import Aurora from './reactbits/Aurora/Aurora.jsx';
import Dock from './reactbits/Dock/Dock.jsx';
import { Icon, Logo } from '../lib/icons.jsx';
import { go, useMedia, useToasts } from '../lib/hooks.js';
import { rankOf } from '../core/progression.js';
import { blurFx, useLite } from '../core/perf.js';

export const TABS = [
  ['today', 'Today', 'bolt'],
  ['program', 'Program', 'calendar'],
  ['gym', 'Gym Floor', 'dumbbell'],
  ['progress', 'Progress', 'chart'],
  ['league', 'League', 'trophy'],
  ['member', 'Member', 'card'],
];

/** Full-bleed aurora, tinted with the zones being trained today. Paused for reduced motion. */
export const Backdrop = memo(function Backdrop({ colors, dim = false }) {
  const reduce = useReducedMotion();
  const lite = useLite();   // lite: the aurora is drawn once and held still
  return (
    <div className={`backdrop${dim ? ' backdrop--dim' : ''}`} aria-hidden="true">
      <div className="backdrop__aurora">
        <Aurora
          colorStops={colors}
          amplitude={0.9}
          blend={0.55}
          speed={0.45}
          height={0.5}
          glow={0.55}
          brightness={0.9}
          layers={2}
          mouseInteraction={false}
          opacity={0.85}
          paused={!!reduce || lite}
          dpr={1}
        />
      </div>
      <div className="backdrop__grid" />
      <div className="backdrop__vignette" />
      <div className="backdrop__grain" />
    </div>
  );
});

export function Brand() {
  return (
    <a className="brand" href="#/today" aria-label="Virtual Gym home">
      <Logo />
      <span className="brand__word">Virtual <span className="holo-text">Gym</span></span>
    </a>
  );
}

export function Header({ state, streak }) {
  const p = state.profile;
  return (
    <header className="header">
      <Brand />
      <div className="header__right">
        <span className={`streak${streak ? ' is-lit' : ''}`} title="Training streak">
          <Icon name="flame" size={15} />
          <b>{streak}</b><span>day{streak === 1 ? '' : 's'}</span>
        </span>
        <a className="me" href="#/member" aria-label="Membership">
          <span className="me__avatar">{(p.name[0] || 'A').toUpperCase()}</span>
          <span className="me__text"><b>{p.name}</b><small>{rankOf(state.xp).name}</small></span>
        </a>
      </div>
    </header>
  );
}

/** macOS-style magnifying dock on desktop; a floating tab bar with a sliding pill on touch screens. */
export function Nav({ route }) {
  const desktop = useMedia('(min-width: 900px) and (pointer: fine)');
  if (desktop) {
    return (
      <nav className="nav-dock" aria-label="Main">
        <Dock
          items={TABS.map(([key, label, ic]) => ({
            icon: <Icon name={ic} size={22} stroke={1.5} />,
            label,
            onClick: () => go(key),
            active: key === route,
            className: key === route ? 'is-active' : '',
          }))}
          baseItemSize={50}
          magnification={72}
          distance={170}
          panelHeight={68}
          gap={10}
          showBadges={false}
          accentColor="#B7A6FF"
        />
      </nav>
    );
  }
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(([key, label, ic]) => (
        <a key={key} href={`#/${key}`} className={`tabbar__tab${key === route ? ' is-active' : ''}`} aria-current={key === route ? 'page' : undefined}>
          {key === route && <motion.span layoutId="tab-pill" className="tabbar__pill" transition={{ type: 'spring', stiffness: 460, damping: 36 }} />}
          <Icon name={ic} size={21} stroke={1.6} />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}

export function Toasts() {
  const items = useToasts();
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence>
        {items.map((t) => (
          <motion.div key={t.id} className="toast" layout
            initial={{ opacity: 0, y: 16, scale: 0.96, ...blurFx(6) }}
            animate={{ opacity: 1, y: 0, scale: 1, ...blurFx(0) }}
            exit={{ opacity: 0, y: 8, scale: 0.98, ...blurFx(4) }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
