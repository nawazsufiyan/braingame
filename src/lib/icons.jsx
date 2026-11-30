import { useId } from 'react';
import { UI, STATION } from './icon-paths.js';
import { EXERCISES, ZONES } from '../core/catalog.js';

const svg = (body, size, stroke) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export function Icon({ name, size = 18, stroke = 1.6, className = '' }) {
  return <span className={`ico ${className}`} dangerouslySetInnerHTML={{ __html: svg(UI[name] || '', size, stroke) }} />;
}

export function StationIcon({ id, size = 20, stroke = 1.6 }) {
  return <span className="ico" dangerouslySetInnerHTML={{ __html: svg(STATION[id] || UI.dumbbell, size, stroke) }} />;
}

/** Station glyph: icon in a softly lit tile tinted with the station's zone colour. */
export function Glyph({ id, size = 'md' }) {
  const zc = ZONES[EXERCISES[id].zone].color;
  const px = { sm: 15, md: 20, lg: 24, xl: 30 }[size];
  return (
    <span className={`glyph glyph--${size}`} style={{ '--zc': zc }}>
      <StationIcon id={id} size={px} />
    </span>
  );
}

/** Brand mark: a pulse line drawn through a dumbbell, stroked in the holographic gradient. */
export function Logo({ size = 36 }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id={`lg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B7A6FF" />
          <stop offset="0.45" stopColor="#6FC3FF" />
          <stop offset="0.75" stopColor="#4FD1A1" />
          <stop offset="1" stopColor="#FF9CBD" />
        </linearGradient>
      </defs>
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="12" fill="#0B0B0E" stroke={`url(#lg${id})`} strokeOpacity="0.7" />
      <path d="M11.5 14.5v11M8 17.5v5M28.5 14.5v11M32 17.5v5M11.5 20h3.6l2.6-5.6 4.6 11.2 2.6-5.6h3.6"
        fill="none" stroke={`url(#lg${id})`} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
