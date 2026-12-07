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
import League from './screens/League.jsx';
import Onboarding from './screens/Onboarding.jsx';
import Auth from './screens/Auth.jsx';
import PrivacyPage from './screens/Privacy.jsx';
import { useAuth } from './lib/auth.js';
import { Logo } from './lib/icons.jsx';
import Arena from './arena/Arena.jsx';
import { blurFx, useLite } from './core/perf.js';

const SCREENS = { today: Today, program: Program, gym: Gym, progress: Progress, league: League, member: Member };
const REST_AURORA = ['#2B3A67', '#6FC3FF', '#1B1F3B'];

const SPARK = { sparkColor: ['#B7A6FF', '#6FC3FF', '#F4F3F8'], sparkCount: 9, sparkRadius: 26, sparkSize: 11, duration: 520, className: 'spark-root' };

function Splash({ label }) {
  return (
    <motion.div className="splash" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15, duration: 0.5 }}>
      <div className="splash__ring"><Logo size={40} /></div>
      <p className="eyebrow">{label}</p>
    </motion.div>
  );
}

export default function App() {
  const { phase, user } = useAuth();
  const route = useRoute();
  const lite = useLite();
  if (route === 'privacy') return <PrivacyPage />;
  if (phase === 'loading') return <Splash label="Checking your membership" />;
  if (phase === 'opening') return <Splash label="Opening your locker" />;
  if (phase === 'signedOut') return <ClickSpark {...SPARK} disabled={lite}><Auth /><Toasts /></ClickSpark>;
  return <Club user={user} lite={lite} />;
}

function Club({ user, lite }) {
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
      <ClickSpark {...SPARK} disabled={lite}>
        <Onboarding signedIn={!!user} defaultName={user?.user_metadata?.name || user?.user_metadata?.full_name?.split(' ')[0] || ''}
          onDone={() => { history.replaceState(null, '', '#/today'); setOnboarding(false); }} />
        <Toasts />
      </ClickSpark>
    );
  }

  const day = DAY[dayKeyOf(new Date())];
  const aurora = day.zones.length ? day.zones.slice(0, 3).map((z) => ZONES[z].color) : REST_AURORA;
  while (aurora.length < 3) aurora.push(aurora[0]);
  const Screen = SCREENS[route];

  return (
    <ClickSpark {...SPARK} disabled={!!session || lite}>
      {!session && <Backdrop colors={aurora} />}
      <div className="app" aria-hidden={session ? true : undefined} style={session ? { display: 'none' } : undefined}>
        <Header state={state} streak={streak(state)} />
        <main className="view">
          <AnimatePresence mode="wait">
            <motion.div key={route} className="route"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -10, ...blurFx(8), transition: { duration: 0.22, ease: EASE } }}>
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
