import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import GlareHover from '../components/reactbits/GlareHover/GlareHover.jsx';
import { Icon } from '../lib/icons.jsx';
import { toast } from '../lib/hooks.js';
import { useAuth, useSync, signOut, leaveGuest, resetAll, deleteAccount, friendly } from '../lib/auth.js';
import { PrivacySheet } from './Privacy.jsx';
import { fx, useFxMode, useLite } from '../core/perf.js';
import { flush, syncStatus as syncStore } from '../core/cloud.js';
const syncStatus = () => syncStore.get();
import { fmtNum } from '../core/util.js';
import { store } from '../core/store.js';
import { audio } from '../core/audio.js';
import { totals } from '../core/progression.js';
import { seedDemo } from '../core/demo.js';
import { Button, Eyebrow, Tag, Toggle, Segmented, Panel, PanelHead, Sheet, Num, stagger, rise, FxTitle } from '../components/ui.jsx';
import { MemberCard } from '../components/Signature.jsx';
import { PLANS } from './plans.js';

const ago = (t) => {
  if (!t) return '';
  const s = Math.round((Date.now() - t) / 1000);
  return s < 10 ? 'just now' : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};
const SYNC_LABEL = { synced: 'Synced', syncing: 'Syncing', offline: 'Offline', error: 'Sync paused', off: 'Local' };

function DeleteAccountSheet({ open, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [typed, setTyped] = useState('');
  const close = () => { if (!busy) { setTyped(''); setError(null); onClose(); } };
  const confirm = async () => {
    setBusy(true); setError(null);
    try { await deleteAccount(); } catch (e) { setError(friendly(e)); setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={close} label="Delete account">
      <div className="station">
        <h2 className="display sheet-title">Delete your account?</h2>
        <p className="lead">This permanently deletes your account, membership card, every session, load, record and streak from our servers and from this device. It cannot be undone.</p>
        <label className="field">
          <span className="field__label">Type DELETE to confirm</span>
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="DELETE" />
        </label>
        {error && <p className="auth__msg is-error" role="alert"><Icon name="x" size={15} />{error}</p>}
        <div className="btn-row">
          <Button variant="ghost" onClick={close} disabled={busy}>Keep my account</Button>
          <Button variant="danger" icon="x" onClick={confirm} disabled={busy || typed.trim().toUpperCase() !== 'DELETE'}>{busy ? 'Deleting' : 'Delete forever'}</Button>
        </div>
      </div>
    </Sheet>
  );
}

function Account() {
  const { phase, user } = useAuth();
  const sync = useSync();
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [del, setDel] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);

  if (phase === 'local') return null;
  if (phase === 'guest') {
    return (
      <Panel className="account">
        <PanelHead title="Account" aside="Guest" />
        <Setting title="Back up your progress" note="You are training as a guest, so everything lives on this device only. Create an account and it is uploaded and synced.">
          <Button size="sm" icon="cloud" onClick={leaveGuest}>Sign up</Button>
        </Setting>
        <Setting title="Privacy policy" note="What we store and how to delete it">
          <Button size="sm" variant="ghost" onClick={() => setPrivacy(true)}>Read</Button>
        </Setting>
        <PrivacySheet open={privacy} onClose={() => setPrivacy(false)} />
      </Panel>
    );
  }
  const provider = user?.app_metadata?.provider;
  const email = user?.email || 'Signed in';
  return (
    <Panel className="account">
      <PanelHead title="Account"><span className={`sync-pill is-${sync.state}`} title={sync.error || undefined}><i />{SYNC_LABEL[sync.state]}{sync.state === 'synced' && sync.at ? ` · ${ago(sync.at)}` : ''}</span></PanelHead>
      <div className="account__id">
        <span className="account__avatar">{email[0].toUpperCase()}</span>
        <div><b>{email}</b><small>{provider === 'google' ? 'Signed in with Google' : 'Email and password'} · progress syncs to the cloud</small></div>
      </div>
      <Setting title="Sync now" note={sync.state === 'error' ? `Last attempt failed: ${sync.error}` : 'Changes upload on their own a moment after each set'}>
        <Button size="sm" icon="refresh" onClick={async () => { await flush(); toast(syncStatus().state === 'synced' ? 'Progress synced.' : 'Could not sync right now.'); }}>Sync</Button>
      </Setting>
      <Setting title="Sign out" note="Uploads anything pending, then clears this device">
        <Button size="sm" variant="ghost" icon="logout" disabled={busy} onClick={async () => { setBusy(true); await signOut(); }}>{busy ? 'Signing out' : 'Sign out'}</Button>
      </Setting>
      <Setting title="Privacy policy" note="What we store, where it lives and your choices">
        <Button size="sm" variant="ghost" onClick={() => setPrivacy(true)}>Read</Button>
      </Setting>
      <Setting title="Delete account" note="Permanently remove your account and all training data">
        <Button size="sm" variant="danger" onClick={() => setDel(true)}>Delete account</Button>
      </Setting>
      <PrivacySheet open={privacy} onClose={() => setPrivacy(false)} />
      <DeleteAccountSheet open={del} onClose={() => setDel(false)} />
    </Panel>
  );
}

const Setting = ({ title, note, children }) => (
  <div className="setting"><div className="setting__main"><b>{title}</b><small>{note}</small></div>{children}</div>
);

export default function Member({ state }) {
  const p = state.profile;
  const t = totals(state);
  const [confirm, setConfirm] = useState(false);
  const fxMode = useFxMode();
  const lite = useLite();
  const signedIn = !!useAuth().user;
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
        <div aria-hidden="true"><FxTitle text="The member desk." className="display page-title" delay={80} /></div>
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
          <Setting title="Visual effects" note={fxMode === 'auto' ? `Auto picked ${lite ? 'Lite' : 'Full'} for this device. Lite keeps the look but holds backgrounds still for smoother frames` : 'Lite holds animated backgrounds and glass blur still for smoother frames on budget phones'}>
            <Segmented id="fx" options={[['auto', 'Auto'], ['full', 'Full'], ['lite', 'Lite']]} value={fxMode} onChange={(v) => fx.setMode(v)} />
          </Setting>
          <Setting title="Haptics" note="Vibration feedback on supported phones">
            <Toggle label="Haptics" on={state.settings.haptics} onChange={(v) => { state.settings.haptics = v; save(); }} />
          </Setting>
        </Panel>
      </div>

      <Account />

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
        <Setting title="Reset everything" note={signedIn ? 'Delete your training data from this device and your account, then restart setup' : 'Clear all data on this device and restart onboarding'}>
          <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>Reset</Button>
        </Setting>
      </Panel>
      <p className="colophon">Virtual Gym · prototype · {signedIn ? 'synced to your account' : 'your data stays on this device'} · <a href="#/privacy">Privacy</a></p>

      <Sheet open={confirm} onClose={() => setConfirm(false)} label="Reset everything">
        <div className="station">
          <h2 className="display sheet-title">Reset everything?</h2>
          <p className="lead">This deletes your membership, loads, records and session history from {signedIn ? 'this device and your cloud account' : 'this device'}. It cannot be undone.</p>
          <div className="btn-row">
            <Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="danger" onClick={async () => {
              setConfirm(false);
              try { await resetAll(); location.hash = '#/today'; } catch (e) { toast(`Could not delete your cloud data: ${e.message}`); }
            }}>Delete my data</Button>
          </div>
        </div>
      </Sheet>
    </motion.div>
  );
}
