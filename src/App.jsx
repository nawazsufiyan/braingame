import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ClickSpark from './components/reactbits/ClickSpark/ClickSpark.jsx';
import { useGym, useRoute } from './lib/hooks.js';
import { store } from './core/store.js';
import { audio } from './core/audio.js';
import { dayKeyOf } from './core/util.js';
import { ZONES } from './core/catalog.js';
import { DAY } from './core/program.js';
import { streak } from './core/progression.js';
import { Backdrop, Header, Nav, Toasts } from './components/Shell.jsx';
import { EASE } from './components/ui.jsx';
import Today from './screens/Today.jsx';
import Program from './screens/Program.jsx';
import Gym from './screens/Gym.jsx';
import Progress from './screens/Progress.jsx';
import Member from './screens/Member.jsx';
import Onboarding from './screens/Onboarding.jsx';
import Arena from './arena/Arena.jsx';

const SCREENS = { today: Today, program: Program, gym: Gym, progress: Progress, member: Member };
const REST_AURORA = ['#2B3A67', '#6FC3FF', '#1B1F3B'];

export default function App() {
  const state = useGym();
  const route = useRoute();
  const [session, setSession] = useState(null);
  const [onboarding, setOnboarding] = useState(!store.ready);
  const needsProfile = !store.ready;

  useEffect(() => { if (needsProfile) setOnboarding(true); }, [needsProfile]);
  useEffect(() => { if (state) audio.configure(state.settings); }, [state]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [route]);

  if (needsProfile || onboarding) {
    return (
      <ClickSpark sparkColor={['#B7A6FF', '#6FC3FF', '#F4F3F8']} sparkCount={9} sparkRadius={26} sparkSize={11} duration={520} className="spark-root">
        <Onboarding onDone={() => { history.replaceState(null, '', '#/today'); setOnboarding(false); }} />
        <Toasts />
      </ClickSpark>
    );
  }

  const day = DAY[dayKeyOf(new Date())];
  const aurora = day.zones.length ? day.zones.slice(0, 3).map((z) => ZONES[z].color) : REST_AURORA;
  while (aurora.length < 3) aurora.push(aurora[0]);
  const Screen = SCREENS[route];

  return (
    <ClickSpark sparkColor={['#B7A6FF', '#6FC3FF', '#F4F3F8']} sparkCount={9} sparkRadius={26} sparkSize={11} duration={520} disabled={!!session} className="spark-root">
      {!session && <Backdrop colors={aurora} />}
      <div className="app" aria-hidden={session ? true : undefined}>
        <Header state={state} streak={streak(state)} />
        <main className="view">
          <AnimatePresence mode="wait">
            <motion.div key={route} className="route"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -10, filter: 'blur(8px)', transition: { duration: 0.22, ease: EASE } }}>
              <Screen state={state} onStart={setSession} />
            </motion.div>
          </AnimatePresence>
        </main>
        <Nav route={route} />
      </div>
      <AnimatePresence>
        {session && <Arena key="arena" plan={session} onClose={() => setSession(null)} />}
      </AnimatePresence>
      <Toasts />
    </ClickSpark>
  );
}
