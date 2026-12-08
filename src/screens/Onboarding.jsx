import { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import Orb from '../components/reactbits/Orb/Orb.jsx';
import RotatingText from '../components/reactbits/RotatingText/RotatingText.jsx';
import Stepper, { Step } from '../components/reactbits/Stepper/Stepper.jsx';
import { Icon } from '../lib/icons.jsx';
import { randInt } from '../core/util.js';
import { store } from '../core/store.js';
import { audio } from '../core/audio.js';
import { ZONES } from '../core/catalog.js';
import { PrimaryButton, Eyebrow, Segmented, EASE, pad2 } from '../components/ui.jsx';
import { Brand } from '../components/Shell.jsx';
import { MemberCard } from '../components/Signature.jsx';
import { blurFx, useLite } from '../core/perf.js';

const LEVELS = [
  { load: 1, title: 'New to this', note: 'Start light and let the gym find your level' },
  { load: 3, title: 'I train my brain sometimes', note: 'Puzzles, games, an instrument, a second language' },
  { load: 5, title: 'Sharp and competitive', note: 'Start heavy. The load backs off if it is too much' },
];
const PILLARS = [
  ['Stations, not quizzes', 'Reflex pads, orb tracking, rhythm, rotation and two-hand drills. Touch, keyboard and sound.'],
  ['A real program', 'Focused days, supersets, a circuit, a deload day and a day off.'],
  ['Progressive overload', 'Clean sets add load. Sloppy sets back it off. You always train at your edge.'],
];
const WORDS = [
  ['memory', 'memory'], ['focus', 'focus'], ['reflexes', 'speed'], ['spatial sense', 'spatial'], ['logic', 'flex'], ['rhythm', 'coord'],
];

const screen = {
  get initial() { return { opacity: 0, y: 24, ...blurFx(12) }; },
  get animate() { return { opacity: 1, y: 0, ...blurFx(0), transition: { duration: 0.8, ease: EASE, staggerChildren: 0.08 } }; },
  get exit() { return { opacity: 0, y: -16, ...blurFx(12), transition: { duration: 0.35 } }; },
};
const item = { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } } };

export default function Onboarding({ onDone, signedIn = false, defaultName = '' }) {
  const reduce = useReducedMotion();
  const lite = useLite();
  const [phase, setPhase] = useState(signedIn ? 'setup' : 'welcome');
  const [word, setWord] = useState(0);
  const [name, setName] = useState(defaultName);
  const [level, setLevel] = useState(1);
  const [intensity, setIntensity] = useState(1);

  const issue = () => {
    store.create({
      name: name.trim() || 'Athlete',
      baseLoad: LEVELS[level].load,
      intensity,
      plan: 'monthly',
      memberId: `VG-${randInt(100, 999)}-${randInt(100, 999)}`,
      createdAt: Date.now(),
    });
    audio.up();
    setPhase('issued');
  };

  const orbColors = [ZONES[WORDS[word][1]].color, '#8C99AB', '#141419'];

  return (
    <div className="onb">
      <div className="onb__orb" aria-hidden="true">
        <Orb colors={orbColors} backgroundColor="#050506" size={phase === 'welcome' ? 1 : 0.8} glow={0.75} wobble={1} speed={0.8}
          hoverIntensity={0.8} followCursor clickPulse intro paused={!!reduce || lite} dpr={1.5} />
      </div>
      <div className="onb__veil" aria-hidden="true" />
      <header className="onb__bar"><Brand /><span className="eyebrow">A members’ club for the mind</span></header>

      <AnimatePresence mode="wait">
        {phase === 'welcome' && (
          <motion.main key="welcome" className="onb__card onb__card--welcome" variants={screen} initial="initial" animate="animate" exit="exit">
            <motion.div variants={item}><Eyebrow>Membership · Six zones · Twelve stations</Eyebrow></motion.div>
            <motion.h1 className="display onb__title" variants={item}>
              Train your{' '}
              <RotatingText
                texts={WORDS.map((w) => w[0])}
                mainClassName="onb__rotate"
                splitBy="characters"
                staggerDuration={0.022}
                staggerFrom="last"
                rotationInterval={2300}
                blur={8}
                onNext={(i) => setWord(i)}
                transition={{ type: 'spring', damping: 30, stiffness: 400 }}
                style={{ color: ZONES[WORDS[word][1]].color }}
              />
              <span className="onb__title-line">like a body.</span>
            </motion.h1>
            <motion.p className="lead" variants={item}>A gym for the mind with a weekly split, sets, reps, load and rest days, built the way a serious gym builds a body.</motion.p>
            <motion.div className="onb__pillars" variants={item}>
              {PILLARS.map(([title, text], i) => (
                <div key={title} className="onb__pillar"><span className="method__num">{pad2(i + 1)}</span><div><b>{title}</b><p>{text}</p></div></div>
              ))}
            </motion.div>
            <motion.div variants={item}>
              <PrimaryButton block onClick={() => { audio.unlock(); setPhase('setup'); }}>Become a member<Icon name="arrow" size={17} /></PrimaryButton>
            </motion.div>
          </motion.main>
        )}

        {phase === 'setup' && (
          <motion.main key="setup" className="onb__card" variants={screen} initial="initial" animate="animate" exit="exit">
            <motion.div variants={item}><Eyebrow>{signedIn ? 'Account created · Set up your card' : 'Front desk · Set up your card'}</Eyebrow></motion.div>
            <motion.div variants={item}>
              <Stepper
                initialStep={1}
                onFinalStepCompleted={issue}
                nextButtonText="Continue"
                completeButtonText="Issue my card"
                backButtonText="Back"
                theme="dark"
                accentColor="#D3C39F"
                radius={28}
                width="100%"
                className="onb__stepper"
              >
                <Step>
                  <h2 className="display step-title">What should we print on your card?</h2>
                  <label className="field">
                    <span className="field__label">Name on your membership card</span>
                    <input className="input" autoFocus placeholder="Your name" maxLength={24} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
                  </label>
                </Step>
                <Step>
                  <h2 className="display step-title">Where are you starting from?</h2>
                  <div className="choices" role="radiogroup">
                    {LEVELS.map((l, i) => (
                      <button key={l.title} type="button" role="radio" aria-checked={i === level} className={`choice${i === level ? ' is-on' : ''}`} onClick={() => setLevel(i)}>
                        <span className="choice__mark" /><span className="choice__text"><b>{l.title}</b><small>{l.note}</small></span>
                      </button>
                    ))}
                  </div>
                </Step>
                <Step>
                  <h2 className="display step-title">How long is a session?</h2>
                  <Segmented id="onb-size" options={[[0, 'Light · 8 min'], [1, 'Standard · 12 min'], [2, 'Intense · 16 min']]} value={intensity} onChange={setIntensity} />
                  <p className="fine step-note">You can change this any time at the member desk.</p>
                </Step>
              </Stepper>
            </motion.div>
          </motion.main>
        )}

        {phase === 'issued' && (
          <motion.main key="issued" className="onb__card onb__card--issued" variants={screen} initial="initial" animate="animate" exit="exit">
            <motion.div variants={item}><Eyebrow>You are in</Eyebrow></motion.div>
            <motion.h2 className="display onb__h2" variants={item}>Welcome to the <span className="holo-text">club.</span></motion.h2>
            <motion.div variants={item}><MemberCard state={store.state} /></motion.div>
            <motion.p className="lead" variants={item}>Your card is active. Tap it to flip. No payment was taken: billing is switched off in this prototype and everything is unlocked.</motion.p>
            <motion.div variants={item}><PrimaryButton block onClick={onDone}>Enter the gym<Icon name="arrow" size={17} /></PrimaryButton></motion.div>
          </motion.main>
        )}
      </AnimatePresence>
    </div>
  );
}
