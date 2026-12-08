// Shared UI primitives. React Bits components are wrapped here so screens use one consistent vocabulary.

import { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import StarBorder from './reactbits/StarBorder/StarBorder.jsx';
import Magnet from './reactbits/Magnet/Magnet.jsx';
import ShinyText from './reactbits/ShinyText/ShinyText.jsx';
import CountUp from './reactbits/CountUp/CountUp.jsx';
import { Icon, Glyph } from '../lib/icons.jsx';
import { ZONES, EXERCISES } from '../core/catalog.js';
import { blurFx, useLite } from '../core/perf.js';
import BlurText from './reactbits/BlurText/BlurText.jsx';

export const EASE = [0.22, 1, 0.36, 1];
export const pad2 = (n) => String(n).padStart(2, '0');

/** Primary call to action: a pearl pill with a comet of light running its border, pulled toward the cursor. */
export function PrimaryButton({ children, onClick, size = 'lg', block = false, kbd, disabled, magnetic = true, type = 'button', plain = false }) {
  const lite = useLite();
  if (lite || plain) {
    // Same pearl pill, drawn with CSS only: no per-frame canvas trail, no magnetic pointer tracking.
    return (
      <motion.button type={type} className={`cta cta--static cta--${size}${block ? ' cta--block' : ''}`} onClick={onClick} disabled={disabled} whileTap={{ scale: 0.97 }}>
        {children}
        {kbd && <kbd>{kbd}</kbd>}
      </motion.button>
    );
  }
  const button = (
    <StarBorder
      as="button"
      type={type}
      className={`cta cta--${size}${block ? ' cta--block' : ''}`}
      onClick={onClick}
      disabled={disabled}
      backgroundColor="#F4F1EA"
      textColor="#0A0A0B"
      borderColor="rgba(255,255,255,0.2)"
      color="#D3C39F"
      trailColor="#A3B4C9"
      radius={999}
      thickness={1}
      duration={3.6}
      glow={0.35}
      hover="brighten"
    >
      {children}
      {kbd && <kbd>{kbd}</kbd>}
    </StarBorder>
  );
  if (!magnetic) return button;
  return (
    <Magnet padding={60} magnetStrength={6} wrapperClassName={`magnet${block ? ' magnet--block' : ''}`}>
      {button}
    </Magnet>
  );
}

export function Button({ children, onClick, variant = 'glass', size = 'md', block = false, href, kbd, icon, ...rest }) {
  const cls = `btn btn--${variant} btn--${size}${block ? ' btn--block' : ''}`;
  const body = <>{icon && <Icon name={icon} size={16} />}{children}{kbd && <kbd>{kbd}</kbd>}</>;
  if (href) return <motion.a className={cls} href={href} whileTap={{ scale: 0.97 }} {...rest}>{body}</motion.a>;
  return <motion.button type="button" className={cls} onClick={onClick} whileTap={{ scale: 0.97 }} {...rest}>{body}</motion.button>;
}

export function IconButton({ icon, label, onClick, className = '' }) {
  return (
    <motion.button type="button" className={`icon-btn ${className}`} aria-label={label} onClick={onClick} whileTap={{ scale: 0.92 }}>
      <Icon name={icon} size={17} />
    </motion.button>
  );
}

/** Small mono label with a slow light sweep. */
export function Eyebrow({ children, shine = true, className = '' }) {
  const lite = useLite();
  if (!shine || lite) return <p className={`eyebrow ${className}`}>{children}</p>;
  return (
    <p className={`eyebrow ${className}`}>
      <ShinyText color="#7D7D88" shineColor="#E9E4DA" speed={3.2} delay={1.5} shineWidth={30}>{children}</ShinyText>
    </p>
  );
}

export const Tag = ({ children, tone = '', icon }) => (
  <span className={`tag${tone ? ` tag--${tone}` : ''}`}>{icon && <Icon name={icon} size={13} />}{children}</span>
);

export const ZoneChip = ({ zone }) => (
  <span className="zchip" style={{ '--zc': ZONES[zone].color }}><i />{ZONES[zone].name}</span>
);

/** Number that counts up when it scrolls into view. */
export function Num({ value, className = '', duration = 1.4, separator = ',' }) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return <span className={`num ${className}`}>{value}</span>;
  return <CountUp to={value} duration={duration} separator={separator} className={`num ${className}`} />;
}

export const Stat = ({ value, label, sub, className = '' }) => (
  <div className={`stat ${className}`}>
    <b className="stat__value"><Num value={value} /></b>
    <small className="stat__label">{label}</small>
    {sub && <span className="stat__sub">{sub}</span>}
  </div>
);

/** Staggered entrance for a page's direct children. */
/** Display headline that blurs in word by word; a light fade in lite mode. */
export function FxTitle({ text, className = '', delay = 80, animateBy }) {
  const lite = useLite();
  if (lite) {
    return <motion.p className={className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>{text}</motion.p>;
  }
  return <BlurText text={text} className={className} delay={delay} animateBy={animateBy} direction="bottom" trigger="mount" />;
}

export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } },
};
export const rise = {
  get hidden() { return { opacity: 0, y: 22, ...blurFx(8) }; },
  get show() { return { opacity: 1, y: 0, ...blurFx(0), transition: { duration: 0.7, ease: EASE } }; },
};

export function Panel({ children, className = '', as = 'section', ...rest }) {
  const Comp = motion[as];
  return <Comp className={`panel ${className}`} variants={rise} {...rest}>{children}</Comp>;
}

export const PanelHead = ({ title, aside, children }) => (
  <div className="panel__head">
    <h3>{title}</h3>
    {aside && <span className="panel__aside">{aside}</span>}
    {children}
  </div>
);

export function Toggle({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`toggle${on ? ' is-on' : ''}`} onClick={() => onChange(!on)}>
      <motion.span className="toggle__knob" layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} />
    </button>
  );
}

/** Segmented control with a sliding highlight (shared layout animation). */
export function Segmented({ options, value, onChange, id }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} className={`seg__opt${v === value ? ' is-on' : ''}`} onClick={() => onChange(v)}>
          {v === value && <motion.span layoutId={`seg-${id}`} className="seg__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="seg__label">{label}</span>
        </button>
      ))}
    </div>
  );
}

/** One line of a training plan. */
export function PlanRow({ row, index }) {
  if (row.breathe) {
    return (
      <motion.li className="plan-row" variants={rise}>
        <span className="plan-row__idx">{pad2(index + 1)}</span>
        <span className="glyph glyph--md glyph--calm"><Icon name="wind" size={20} /></span>
        <div className="plan-row__main"><b>Box breathing</b><small>Down-regulate before training</small></div>
        <div className="plan-row__dose"><b>{Math.round(row.seconds / 60)} min</b></div>
      </motion.li>
    );
  }
  const ex = EXERCISES[row.ex];
  return (
    <motion.li className="plan-row" variants={rise} style={{ '--zc': ZONES[ex.zone].color }}>
      <span className="plan-row__idx">{pad2(index + 1)}</span>
      <Glyph id={row.ex} />
      <div className="plan-row__main">
        <b>{ex.name}</b>
        <small><i className="dot" />{ZONES[ex.zone].name} · {ex.skill}</small>
      </div>
      <div className="plan-row__dose">
        <b>{row.sets} × {row.reps}</b>
        <span className="load-tag">Load <b>{pad2(row.load)}</b>{row.deload && <em>deload</em>}</span>
      </div>
    </motion.li>
  );
}

/** Modal sheet: slides up and can be dragged down on phones, centred dialog on desktop. */
export function Sheet({ open, onClose, children, label = 'Dialog' }) {
  useEffect(() => {
    if (!open) return undefined;
    const on = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="sheet" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="sheet__panel"
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 60, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 60, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            dragListener={matchMedia('(pointer: coarse)').matches}
            onDragEnd={(_, info) => { if (info.offset.y > 110 || info.velocity.y > 600) onClose(); }}
          >
            <span className="sheet__grip" />
            <IconButton icon="x" label="Close" onClick={onClose} className="sheet__close" />
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
