import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion, useAnimate } from 'motion/react';
import Orb from '../components/reactbits/Orb/Orb.jsx';
import { Icon } from '../lib/icons.jsx';
import { useAuth, signIn, signUp, signInWithGoogle, continueAsGuest, friendly, clearNotice } from '../lib/auth.js';
import { enabledProviders } from '../core/supabase.js';
import { ZONES, ZONE_IDS } from '../core/catalog.js';
import { PrimaryButton, Eyebrow, Segmented, EASE, FxTitle } from '../components/ui.jsx';
import { Brand } from '../components/Shell.jsx';
import { PrivacySheet } from './Privacy.jsx';
import { blurFx, useLite } from '../core/perf.js';
import { isDesktop } from '../core/native.js';

const item = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } } };
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.1 } } };

const PERKS = [
  ['cloud', 'Your progress follows you', 'Loads, records and streaks sync to every device you sign in on.'],
  ['calendar', 'A real weekly split', 'Six zones, twelve stations, sets, reps and rest days.'],
  ['up', 'Progressive overload', 'Clean sets add load. Sloppy sets back it off.'],
];

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function Field({ icon, label, children, trailing }) {
  return (
    <label className="field auth-field">
      <span className="field__label">{label}</span>
      <span className="input-wrap">
        <Icon name={icon} size={17} className="input-wrap__icon" />
        {children}
        {trailing}
      </span>
    </label>
  );
}

export default function Auth() {
  const reduce = useReducedMotion();
  const lite = useLite();
  const { notice } = useAuth();
  const [mode, setMode] = useState('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(null);           // 'email' | 'google' | null
  const [error, setError] = useState(notice && !notice.ok ? notice.text : null);
  const [info, setInfo] = useState(notice?.ok ? notice.text : null);
  const [formRef, animate] = useAnimate();
  const [google, setGoogle] = useState(null);       // null = unknown, true / false once checked
  const [zone, setZone] = useState(0);
  const [privacy, setPrivacy] = useState(false);

  useEffect(() => { enabledProviders().then((p) => setGoogle(!!p.google)); }, []);
  useEffect(() => {
    if (!notice) return;
    if (notice.ok) { setInfo(notice.text); setError(null); } else setError(notice.text);
    clearNotice();
  }, [notice]);
  useEffect(() => {
    if (reduce || lite) return undefined;
    const t = setInterval(() => setZone((z) => (z + 1) % ZONE_IDS.length), 3200);
    return () => clearInterval(t);
  }, [reduce, lite]);

  const fail = (e) => {
    setError(friendly(e));
    if (!reduce && formRef.current) animate(formRef.current, { x: [0, -10, 9, -6, 4, 0] }, { duration: 0.45 });
  };
  const switchMode = (m) => { setMode(m); setError(null); setInfo(null); };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError(null); setInfo(null);
    if (mode === 'up' && password.length < 8) { fail(new Error('Password should be at least 8 characters')); return; }
    setBusy('email');
    try {
      if (mode === 'in') await signIn(email, password);
      else {
        const { confirm } = await signUp(name || email.split('@')[0], email, password);
        if (confirm) { setInfo('Almost there. Open the confirmation link we emailed you, then sign in.'); switchMode('in'); }
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const withGoogle = async () => {
    if (google === false) { fail(new Error('Google sign-in is not switched on for this gym yet. Use email for now.')); return; }
    setBusy('google'); setError(null);
    try {
      await signInWithGoogle();
      // Desktop: sign-in continues in the browser. Coming back to the window (with or
      // without finishing) clears the spinner; a completed sign-in takes over from here.
      if (isDesktop) window.addEventListener('focus', () => setBusy(null), { once: true });
    } catch (err) { fail(err); setBusy(null); }
  };

  const z = ZONES[ZONE_IDS[zone]];
  const orbColors = [z.color, '#8C99AB', '#141419'];

  return (
    <div className="onb auth">
      <div className="onb__orb auth__orb" aria-hidden="true">
        <Orb colors={orbColors} backgroundColor="#050506" size={0.85} glow={0.7} wobble={1} speed={0.7}
          hoverIntensity={0.6} followCursor clickPulse intro paused={!!reduce || lite} dpr={1.5} />
      </div>
      <div className="onb__veil" aria-hidden="true" />
      <header className="onb__bar"><Brand /><span className="eyebrow">A members’ club for the mind</span></header>

      <motion.div className="auth__grid" variants={stagger} initial="hidden" animate="show">
        <section className="auth__pitch">
          <motion.div variants={item}><Eyebrow>Membership · Six zones · Twelve stations</Eyebrow></motion.div>
          <h1 className="sr-only">Your mind, on a program.</h1>
          <div aria-hidden="true" className="auth__title">
            <FxTitle text="Your mind," className="display auth__title-line" delay={90} animateBy="words" />
            <motion.span className="display auth__title-line auth__title-accent" variants={item}>
              on a <span className="holo-text">program.</span>
            </motion.span>
          </div>
          <motion.p className="lead" variants={item}>Train memory, focus, reflexes, spatial sense, logic and rhythm the way a serious gym trains a body.</motion.p>
          <motion.ul className="auth__perks" variants={item}>
            {PERKS.map(([icon, title, text]) => (
              <li key={title}><span className="auth__perk-ico"><Icon name={icon} size={17} /></span><div><b>{title}</b><p>{text}</p></div></li>
            ))}
          </motion.ul>
        </section>

        <motion.section className="auth__card" variants={item} aria-label={mode === 'in' ? 'Sign in' : 'Create account'}>
          <span className="auth__card-sheen" aria-hidden="true" />
          <div className="auth__head">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={mode} initial={{ opacity: 0, y: 8, ...blurFx(6) }} animate={{ opacity: 1, y: 0, ...blurFx(0) }}
                exit={{ opacity: 0, y: -8, ...blurFx(6) }} transition={{ duration: 0.3, ease: EASE }}>
                <h2 className="display auth__h2">{mode === 'in' ? 'Welcome back.' : 'Join the club.'}</h2>
                <p className="fine">{mode === 'in' ? 'Sign in to pick up your program where you left it.' : 'Create your membership. It takes ten seconds.'}</p>
              </motion.div>
            </AnimatePresence>
          </div>

          <Segmented id="auth-mode" options={[['in', 'Sign in'], ['up', 'Create account']]} value={mode} onChange={switchMode} />

          <form ref={formRef} className="auth__form" onSubmit={submit} noValidate>
            <AnimatePresence initial={false}>
              {mode === 'up' && (
                <motion.div key="name" className="auth__reveal" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: EASE }}>
                  <Field icon="user" label="Name on your card">
                    <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={24} autoComplete="given-name" />
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>
            <Field icon="mail" label="Email">
              <input className="input" type="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com" autoComplete="email" autoCapitalize="none" spellCheck={false} />
            </Field>
            <Field icon="lock" label="Password"
              trailing={(
                <button type="button" className="input-wrap__toggle" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
                  <Icon name={show ? 'eyeoff' : 'eye'} size={17} />
                </button>
              )}>
              <input className="input" type={show ? 'text' : 'password'} required minLength={mode === 'up' ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'up' ? 'At least 8 characters' : 'Your password'} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} />
            </Field>

            <AnimatePresence>
              {(error || info) && (
                <motion.p key={error || info} className={`auth__msg${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}
                  initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <Icon name={error ? 'x' : 'check'} size={15} />{error || info}
                </motion.p>
              )}
            </AnimatePresence>

            <PrimaryButton type="submit" block magnetic={false} disabled={!!busy || !email || !password}>
              {busy === 'email'
                ? <><span className="spinner" aria-hidden="true" />{mode === 'in' ? 'Signing in' : 'Creating your card'}</>
                : <>{mode === 'in' ? 'Sign in' : 'Create my membership'}<Icon name="arrow" size={17} /></>}
            </PrimaryButton>
          </form>

          <div className="auth__or"><span>or</span></div>

          <motion.button type="button" className="btn btn--glass btn--lg btn--block auth__google" onClick={withGoogle} disabled={!!busy}
            whileTap={{ scale: 0.98 }} title={google === false ? 'Google sign-in is not enabled yet' : undefined}>
            {busy === 'google' ? <span className="spinner spinner--light" aria-hidden="true" /> : <GoogleMark />}
            Continue with Google
          </motion.button>

          <p className="auth__guest">
            <button type="button" className="link" onClick={continueAsGuest}>Train without an account</button>
            <span className="fine"> · progress stays on this device</span>
          </p>
          <p className="auth__legal fine">
            By continuing you agree to our <button type="button" className="link" onClick={() => setPrivacy(true)}>Privacy policy</button>.
          </p>
        </motion.section>
      </motion.div>
      <PrivacySheet open={privacy} onClose={() => setPrivacy(false)} />
    </div>
  );
}
