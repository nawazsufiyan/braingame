// Privacy policy: shown in a sheet (sign-in screen, member desk) and as a page at #/privacy,
// which is the public URL to give the app stores.

import { motion } from 'motion/react';
import { Icon } from '../lib/icons.jsx';
import { Sheet, Button, Eyebrow, EASE } from '../components/ui.jsx';
import { Brand } from '../components/Shell.jsx';

export const POLICY_UPDATED = '7 December 2026';

const SECTIONS = [
  ['The short version', [
    'Virtual Brain Gym is a brain-training app. We collect only what is needed to run your account and keep your training in sync across devices.',
    'We do not sell your data, show ads, use advertising trackers, or take payments. Membership plans in the app are placeholders and nothing is ever charged.',
  ]],
  ['What we store', [
    'Account details: your email address and, if you sign in with Google, the basic profile Google shares (name and email). Passwords are handled by our authentication provider and are never visible to us.',
    'Membership card: the name you put on your card, your member number, plan choice and preferences (session size, sound, haptics).',
    'Training data: sessions, sets, scores, station loads and records, XP, rank, streaks and your weekly split progress.',
    'Public profile: a unique @username, a display name and whether you appear on the weekly leaderboard, plus the weekly points we calculate from your sets. Both names are generated for you when you first sign in (for example Athlete #4821). We never fill them from your Google account or the name on your card.',
    'We do not collect your location, contacts, photos, microphone or camera, and we do not record what you tap outside a training set.',
  ]],
  ['How it is used', [
    'To show your program, progress and statistics, to apply progressive overload, and to sync your training between the devices you sign in on.',
    'To run the weekly leaderboard. Other signed-in members can see your display name, @username, weekly points, Brain Strength Index and rank. They never see your email address, the name on your card or your training log. Usernames are unique so members can find each other.',
    'We do not use your data for advertising or profiling, and we do not share it with third parties except the service providers below.',
  ]],
  ['Where it lives', [
    'Your account and training data are stored with Supabase (database and authentication). The app is served by Vercel. Both act as processors on our behalf.',
    'A copy of your training data is also kept on your device so the app works offline. Signing out clears that copy.',
    'Database rules (row level security) ensure each account can only read and change its own records.',
  ]],
  ['Guest mode', [
    'If you train without an account, everything stays on your device and nothing is sent to our servers. Clearing the app data removes it. Guests do not appear on the leaderboard.',
  ]],
  ['Your choices', [
    'Edit your card name and preferences at any time on the member desk.',
    'Change your display name or username, or hide yourself from the leaderboard, at any time in Member → Public profile. While hidden, your points still count but only you can see them.',
    'Delete your account from Member → Account → Delete account. This permanently removes your account, public profile and all training data from our servers straight away, and clears this device. It cannot be undone.',
    'You can also ask us for a copy of your data or for deletion using the contact details on the app store listing.',
  ]],
  ['Children', [
    'The app is not directed at children under 13 and we do not knowingly collect their data.',
  ]],
  ['Changes', [
    'If this policy changes we will update the date below and, for significant changes, tell you in the app.',
  ]],
];

export function PrivacyPolicy() {
  return (
    <article className="policy selectable">
      {SECTIONS.map(([title, paras]) => (
        <section key={title}>
          <h3>{title}</h3>
          {paras.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
        </section>
      ))}
      <p className="fine">Last updated {POLICY_UPDATED}.</p>
    </article>
  );
}

export function PrivacySheet({ open, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} label="Privacy policy">
      <div className="station">
        <Eyebrow shine={false}>Virtual Brain Gym</Eyebrow>
        <h2 className="display sheet-title">Privacy policy</h2>
        <PrivacyPolicy />
        <Button block onClick={onClose}>Close</Button>
      </div>
    </Sheet>
  );
}

/** Standalone page at #/privacy (works signed in or out). */
export default function PrivacyPage() {
  const back = () => { if (history.length > 1) history.back(); else location.hash = '#/today'; };
  return (
    <div className="policy-page">
      <header className="onb__bar"><Brand /><button type="button" className="link" onClick={back}><Icon name="chevron" size={14} className="flip" /> Back</button></header>
      <motion.main className="policy-page__body" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
        <Eyebrow>Virtual Brain Gym</Eyebrow>
        <h1 className="display policy-page__title">Privacy policy</h1>
        <PrivacyPolicy />
      </motion.main>
    </div>
  );
}
