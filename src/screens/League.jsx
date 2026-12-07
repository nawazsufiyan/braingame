// Weekly league: members ranked by the points they earned this week (server-computed),
// with each member's all-time Brain Strength Index beside it.

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Icon } from '../lib/icons.jsx';
import { toast } from '../lib/hooks.js';
import { useAuth, useSync, leaveGuest, friendly } from '../lib/auth.js';
import { useLite } from '../core/perf.js';
import { fmtNum } from '../core/util.js';
import { bsi as bsiOf, rankOf } from '../core/progression.js';
import { Button, Eyebrow, Panel, PanelHead, Segmented, Tag, stagger, rise, FxTitle } from '../components/ui.jsx';
import {
  usePlayer, loadPlayer, fetchBoard, fetchMyWeek, cachedBoard, weekKey, lastWeekKey, nextReset,
  weekPoints, savePublicProfile, RULES,
} from '../core/league.js';

const LIMIT = 50;

const hue = (s = '') => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

/** Initial on a colour drawn from the username, so every member keeps the same tile. */
export function Avatar({ name, seed, size = 'md' }) {
  const h = hue(seed || name);
  const initial = (name || '?').trim().match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() || '#';
  return (
    <span className={`lb-avatar lb-avatar--${size}`} aria-hidden="true"
      style={{ '--a1': `hsl(${h} 78% 74%)`, '--a2': `hsl(${(h + 48) % 360} 70% 58%)` }}>
      {initial}
    </span>
  );
}

function useCountdown(to) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  const ms = Math.max(0, to.getTime() - now);
  const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, m = Math.floor(ms / 60000) % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

function Row({ r, lite }) {
  const Comp = lite ? 'li' : motion.li;
  const anim = lite ? {} : { variants: rise };
  const top = r.pos <= 3 ? ` is-top is-top-${r.pos}` : '';
  return (
    <Comp className={`lb-row${r.is_me ? ' is-me' : ''}${top}`} {...anim}>
      <span className="lb-row__pos">{r.pos}</span>
      <Avatar name={r.display_name} seed={r.username} />
      <span className="lb-row__who">
        <b><span>{r.display_name}</span>{r.is_me && <em>You</em>}</b>
        <small>@{r.username}</small>
      </span>
      <span className="lb-row__score">
        <b>{fmtNum(r.points)}</b>
        <small><span className="lb-bsi">BSI {r.bsi}</span><span className="lb-rank"> · {r.rank_name}</span></small>
      </span>
    </Comp>
  );
}

function Board({ rows, lite }) {
  const ListComp = lite ? 'ol' : motion.ol;
  const anim = lite ? {} : { variants: stagger, initial: 'hidden', animate: 'show' };
  const top = rows.filter((r) => r.pos <= LIMIT);
  const extra = rows.find((r) => r.pos > LIMIT);
  return (
    <ListComp className="lb-list" {...anim}>
      {top.map((r) => <Row key={r.username} r={r} lite={lite} />)}
      {extra && <li className="lb-gap" aria-hidden="true">···</li>}
      {extra && <Row r={extra} lite={lite} />}
    </ListComp>
  );
}

function You({ state, player, mine, row, week, current }) {
  const [busy, setBusy] = useState(false);
  const score = bsiOf(state);
  const rank = rankOf(state.xp);
  const show = async () => {
    setBusy(true);
    try { await savePublicProfile({ hidden: false }); toast('You are back on the leaderboard.'); }
    catch (e) { toast(friendly(e)); }
    setBusy(false);
  };
  return (
    <Panel className="lb-you">
      <div className="lb-you__id">
        <Avatar name={player.display_name} seed={player.username} size="lg" />
        <div>
          <b>{player.display_name}</b>
          <small>@{player.username}</small>
        </div>
        <a className="link lb-you__edit" href="#/member"><Icon name="user" size={14} />Edit</a>
      </div>
      <div className="lb-you__stats">
        <div className="lb-stat">
          <small>{current ? 'This week' : 'Last week'}</small>
          <b>{fmtNum(mine?.points ?? 0)}<i>pts</i></b>
        </div>
        <div className="lb-stat">
          <small>Position</small>
          <b>{player.hidden ? '–' : row ? `#${row.pos}` : '–'}{!player.hidden && row && <i>of {row.total}</i>}</b>
        </div>
        <div className="lb-stat">
          <small>All-time</small>
          <b>{score}<i>BSI</i></b>
        </div>
      </div>
      {player.hidden ? (
        <div className="lb-note">
          <Icon name="eyeoff" size={16} />
          <span className="lb-note__text">You are hidden from the leaderboard. Your points still count, only you can see them.</span>
          <Button size="sm" onClick={show} disabled={busy}>Show me</Button>
        </div>
      ) : !row && (
        <p className="fine lb-you__hint">{current ? 'Finish a set to get on this week’s board.' : `You did not score in the week of ${week}.`} {rank.name} rank.</p>
      )}
    </Panel>
  );
}

function GuestCard({ state, local }) {
  const est = weekPoints(state);
  return (
    <Panel className="lb-you lb-you--guest">
      <div className="lb-you__id">
        <span className="lb-avatar lb-avatar--lg lb-avatar--ghost" aria-hidden="true"><Icon name="user" size={20} /></span>
        <div>
          <b>{local ? 'Leaderboard offline' : 'Join the league'}</b>
          <small>{local ? 'This build has no cloud connection' : `${fmtNum(est)} points this week on this device`}</small>
        </div>
      </div>
      {!local && (
        <>
          <p className="fine">Create a free account to claim a unique @username, appear on the weekly board and keep your points. Your training so far comes with you.</p>
          <Button icon="cloud" onClick={leaveGuest}>Sign up to compete</Button>
        </>
      )}
    </Panel>
  );
}

function Rules() {
  return (
    <Panel className="lb-rules">
      <PanelHead title="How points work" aside="Fair play" />
      <ul>
        <li><b>Every set</b><span>Set quality × (60 + 4 × load). Load matters, but a newcomer’s clean sets compete with a veteran’s.</span></li>
        <li><b>Daily cap</b><span>The first {RULES.daySets} sets of a day count. Training every day beats one marathon.</span></li>
        <li><b>Variety</b><span>The same station pays in full for {RULES.fullSets} sets a day, half for the next {RULES.halfSets - RULES.fullSets}, then a quarter.</span></li>
        <li><b>Session bonus</b><span>+{RULES.bonus} once a day for finishing a programmed session.</span></li>
        <li><b>Server scored</b><span>Points are calculated by the gym from your uploaded sets, not by the app. Weeks start Monday.</span></li>
      </ul>
    </Panel>
  );
}

export default function League({ state }) {
  const { phase } = useAuth();
  const sync = useSync();
  const lite = useLite();
  const player = usePlayer();
  const signedIn = phase === 'ready';
  const [which, setWhich] = useState('this');
  const week = which === 'this' ? weekKey() : lastWeekKey();
  const [rows, setRows] = useState(() => cachedBoard(week));
  const [mine, setMine] = useState(null);
  const [status, setStatus] = useState(rows ? 'ok' : 'loading');
  const [nonce, setNonce] = useState(0);
  const resetIn = useCountdown(nextReset());

  useEffect(() => { if (signedIn && !player) loadPlayer(); }, [signedIn, player]);

  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    const cached = cachedBoard(week);
    if (cached) { setRows(cached); setStatus('ok'); } else setStatus('loading');
    Promise.all([fetchBoard(week, LIMIT), fetchMyWeek(week)])
      .then(([board, me]) => { if (live) { setRows(board); setMine(me); setStatus('ok'); } })
      .catch((e) => { console.warn('[league]', e); if (live) setStatus(cached ? 'ok' : 'error'); });
    return () => { live = false; };
    // sync.at: refresh after this device uploads a new set
  }, [signedIn, week, sync.at, nonce]);

  const me = rows?.find((r) => r.is_me) || null;
  const total = rows?.[0]?.total ?? 0;
  const weekLabel = new Date(`${week}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <motion.div className="page league" variants={stagger} initial="hidden" animate="show">
      <motion.header className="page-head" variants={rise}>
        <Eyebrow>Weekly league · resets every Monday</Eyebrow>
        <h1 className="sr-only">Leaderboard</h1>
        <div aria-hidden="true"><FxTitle text="Leaderboard." className="display page-title" delay={80} /></div>
      </motion.header>

      <motion.div className="lb-bar" variants={rise}>
        <Segmented id="league-week" options={[['this', 'This week'], ['last', 'Last week']]} value={which} onChange={setWhich} />
        {which === 'this'
          ? <Tag tone="live"><i className="live-dot" />Resets in {resetIn}</Tag>
          : <Tag>Final · week of {weekLabel}</Tag>}
      </motion.div>

      <div className="lb-layout">
        <div className="lb-side">
          {signedIn && player
            ? <You state={state} player={player} mine={mine} row={me} week={weekLabel} current={which === 'this'} />
            : signedIn ? null : <GuestCard state={state} local={phase === 'local'} />}
          <Rules />
        </div>

        <Panel className="lb-board">
          <PanelHead title={which === 'this' ? 'This week' : 'Final standings'} aside={signedIn && total ? `${fmtNum(total)} member${total === 1 ? '' : 's'}` : 'Weekly points'}>
            {signedIn && (
              <button type="button" className="icon-btn lb-refresh" aria-label="Refresh" onClick={() => setNonce((n) => n + 1)} disabled={status === 'loading'}>
                <Icon name="refresh" size={16} />
              </button>
            )}
          </PanelHead>
          {!signedIn ? (
            <div className="lb-empty">
              <Icon name="trophy" size={26} />
              <p>The board is for members with an account. Sign up and your sets this week count straight away.</p>
            </div>
          ) : status === 'loading' && !rows ? (
            <ol className="lb-list" aria-busy="true">
              {Array.from({ length: 6 }, (_, i) => <li key={i} className="lb-row lb-row--skeleton"><span /><span /><span /></li>)}
            </ol>
          ) : status === 'error' ? (
            <div className="lb-empty">
              <Icon name="cloudoff" size={26} />
              <p>Could not load the board. Check your connection.</p>
              <Button size="sm" icon="refresh" onClick={() => setNonce((n) => n + 1)}>Try again</Button>
            </div>
          ) : rows?.length ? (
            <Board key={week} rows={rows} lite={lite} />
          ) : (
            <div className="lb-empty">
              <Icon name="trophy" size={26} />
              <p>{which === 'this' ? 'Nobody has scored yet this week. Finish a set and take first place.' : 'Nobody scored last week.'}</p>
            </div>
          )}
        </Panel>
      </div>
    </motion.div>
  );
}
