'use client';

import { useState } from 'react';
import { getPlayerBattleHistory, getPlayerData, getRankedPlayerLeaderboard } from '../actions';
import LeagueBadge from '@/components/LeagueBadge';

const number = (value) => new Intl.NumberFormat().format(Number(value) || 0);
const cleanTag = (value) => String(value || '').trim().toUpperCase().replace(/^#/, '');
const average = (items, getValue) => items.length ? items.reduce((sum, item) => sum + (Number(getValue(item)) || 0), 0) / items.length : 0;

function trophyDelta(battle) {
  if (battle.trophyChange != null && Number.isFinite(Number(battle.trophyChange))) return Number(battle.trophyChange);
  if (!String(battle.battleMode || '').toLowerCase().includes('rank')) return null;
  const stars = Number(battle.stars) || 0;
  const destruction = Math.max(0, Math.min(100, Number(battle.destructionPercentage) || 0));
  const earned = stars >= 3 ? 40 : stars === 2 ? 16 + Math.floor(Math.max(0, destruction - 50) / 3) : stars === 1 ? 5 + Math.floor(Math.max(0, destruction - 1) / 9) : Math.min(4, Math.floor(destruction / 25));
  return battle.isAttack === false ? 40 - earned : earned;
}

function TrendChart({ points, promotionLine, cutoffLine }) {
  if (!points.length) return <div className="grid h-56 place-items-center rounded-xl bg-neutral-50 text-sm text-neutral-500 dark:bg-neutral-950/60 dark:text-neutral-400">No Ranked battles were found in the recent battle log.</div>;
  const width = 900;
  const height = 300;
  const left = 48;
  const right = 24;
  const top = 32;
  const bottom = 36;
  const values = points.map((point) => point.trophies);
  const bounds = [...values, promotionLine, cutoffLine].filter(Number.isFinite);
  const min = Math.min(...bounds);
  const max = Math.max(...bounds);
  const padding = Math.max(20, (max - min) * 0.12);
  const low = Math.max(0, min - padding);
  const high = max + padding;
  const span = Math.max(1, high - low);
  const xFor = (index) => points.length === 1 ? (left + width - right) / 2 : left + index / (points.length - 1) * (width - left - right);
  const yFor = (value) => height - bottom - ((value - low) / span) * (height - top - bottom);
  const coords = points.map((point, index) => ({ ...point, x: xFor(index), y: yFor(point.trophies) }));
  const linePoints = coords.map(({ x, y }) => `${x},${y}`).join(' ');
  const latest = coords.at(-1);
  const yTicks = Array.from({ length: 5 }, (_, index) => Math.round(low + (high - low) * index / 4));
  return <div className="rounded-xl bg-white p-3 text-neutral-800 dark:bg-[#1a1b20] dark:text-slate-200 sm:p-5">
    <div className="mb-1 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide"><span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-200 text-emerald-600 dark:bg-slate-800 dark:text-emerald-400">◷</span>Your Ranked trophy progress</div>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Ranked trophy progress with attack and defense results" className="h-64 w-full">
      {yTicks.map((value) => <g key={value}><line x1={left} x2={width - right} y1={yFor(value)} y2={yFor(value)} className="stroke-slate-200 dark:stroke-[#24344d]" strokeDasharray="3 5"/><text x={left - 8} y={yFor(value) + 4} textAnchor="end" className="fill-slate-500 dark:fill-slate-400" fontSize="10">{number(value)}</text></g>)}
      {Number.isFinite(promotionLine) && <g><line x1={left} x2={width - right} y1={yFor(promotionLine)} y2={yFor(promotionLine)} stroke="#10b981" strokeDasharray="5 5"/><text x={width - right} y={yFor(promotionLine) - 7} textAnchor="end" className="fill-emerald-700 dark:fill-emerald-400" fontSize="11" fontWeight="700">Promotion · {number(promotionLine)} 🏆</text></g>}
      {Number.isFinite(cutoffLine) && <g><line x1={left} x2={width - right} y1={yFor(cutoffLine)} y2={yFor(cutoffLine)} stroke="#e11d48" className="dark:stroke-[#fb7185]" strokeDasharray="5 5"/><text x={width - right} y={yFor(cutoffLine) - 7} textAnchor="end" className="fill-rose-700 dark:fill-rose-400" fontSize="11" fontWeight="700">Cutoff · {number(cutoffLine)} 🏆</text></g>}
      <polyline points={linePoints} fill="none" stroke="#eab308" className="dark:stroke-[#facc15]" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      {coords.slice(1).map((point, index) => {
        const result = point.result;
        const color = result?.isAttack === false ? '#60a5fa' : result?.stars >= 3 ? '#10b981' : result?.stars === 2 ? '#facc15' : result?.stars === 1 ? '#fb923c' : '#fb7185';
        return <circle key={`${point.x}-${index}`} cx={point.x} cy={point.y} r="4" fill={color} className="stroke-white dark:stroke-[#1a1b20]" strokeWidth="1.5"><title>{result?.isAttack === false ? 'Defense' : `${result?.stars ?? 0} star attack`} · {point.trophies} trophies</title></circle>;
      })}
      <line x1={latest.x} x2={latest.x} y1={top} y2={height - bottom} className="stroke-slate-400 dark:stroke-slate-400" strokeDasharray="3 5" opacity=".7"/>
      <circle cx={latest.x} cy={latest.y} r="6" fill="#facc15" stroke="white" strokeWidth="2"/>
      <text x={latest.x} y={top - 8} textAnchor="middle" className="fill-slate-600 dark:fill-slate-300" fontSize="10" fontWeight="700">Now</text>
      {[0, 1, 2, 3, 4, 5, 6].map((day) => <text key={day} x={left + day / 6 * (width - left - right)} y={height - 12} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize="10">{['−6', '−5', '−4', '−3', '−2', '−1', 'Now'][day]}</text>)}
    </svg>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300"><span className="text-emerald-600 dark:text-emerald-400">● 3 star attack</span><span className="text-yellow-600 dark:text-yellow-300">● 2 star attack</span><span className="text-orange-600 dark:text-orange-400">● 1 star attack</span><span className="text-rose-600 dark:text-rose-400">● No stars</span><span className="text-blue-600 dark:text-blue-400">◆ Defense</span></div>
  </div>;
}

export default function AnaliticPage() {
  const [tag, setTag] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function analyze(event) {
    event.preventDefault();
    const requestedTag = cleanTag(tag);
    if (!requestedTag) return;
    setLoading(true);
    setError('');
    setReport(null);
    try {
      const [profileResult, battleResult] = await Promise.all([
        getPlayerData(requestedTag),
        getPlayerBattleHistory(requestedTag),
      ]);
      if (profileResult.error) throw new Error(profileResult.error);
      const player = profileResult.data;
      if (battleResult.error) throw new Error(battleResult.error);
      const battles = (battleResult.data || []).filter((battle) => String(battle.battleMode || '').toLowerCase().includes('rank'));
      const newestFirst = [...battles].reverse();
      let total = Number(player.leagueTrophies ?? player.league?.trophies ?? player.trophies) || 0;
      const points = [{ trophies: total, result: null }];
      for (const battle of newestFirst) {
        const delta = trophyDelta(battle);
        if (delta == null) continue;
        total -= delta;
        points.push({ trophies: total, result: battle });
      }
      points.reverse();
      const latestRankedBattle = [...battles].reverse().find((battle) => battle.leagueGroupTag || battle.leagueSeasonId);
      const groupTag = player.currentLeagueGroupTag || latestRankedBattle?.leagueGroupTag;
      const seasonId = player.currentLeagueSeasonId || latestRankedBattle?.leagueSeasonId;
      let standings = null;
      let standingsError = '';
      if (groupTag && seasonId) {
        const result = await getRankedPlayerLeaderboard(groupTag, seasonId, player.tag || requestedTag);
        standings = result.data || [];
        standingsError = result.error || '';
      } else {
        standingsError = 'The API profile does not include a current Ranked group for this player.';
      }
      const attacks = battles.filter((battle) => battle.isAttack === true);
      const defenses = battles.filter((battle) => battle.isAttack === false);
      const attackedTags = new Set(attacks
        .filter((battle) => !battle.leagueSeasonId || battle.leagueSeasonId === seasonId)
        .map((battle) => cleanTag(battle.opponentTag)).filter(Boolean));
      const playerTag = cleanTag(player.tag || requestedTag);
      const remaining = (standings || []).filter((member) => {
        const memberTag = cleanTag(member.playerTag || member.tag || member.player?.tag);
        return memberTag && memberTag !== playerTag && !attackedTags.has(memberTag);
      });
      const needsProfile = remaining.filter((member) => !(member.townHallLevel || member.townhallLevel || member.player?.townHallLevel));
      const levels = await Promise.all(needsProfile.map(async (member) => {
        const memberTag = member.playerTag || member.tag || member.player?.tag;
        try {
          const result = await getPlayerData(memberTag);
          return result.data?.townHallLevel ? [cleanTag(memberTag), Number(result.data.townHallLevel)] : null;
        } catch { return null; }
      }));
      const levelByTag = new Map(levels.filter(Boolean));
      const townHallCounts = remaining.reduce((counts, member) => {
        const level = Number(member.townHallLevel || member.townhallLevel || member.player?.townHallLevel || levelByTag.get(cleanTag(memberTag(member))));
        if (level) counts[level] = (counts[level] || 0) + 1;
        return counts;
      }, {});
      setReport({ player, battles, points, standings, standingsError, seasonId, attacks, defenses, townHallCounts, remainingOpponentCount: remaining.length });
    } catch (err) {
      setError(err.message || 'Could not load player analytics.');
    } finally {
      setLoading(false);
    }
  }

  const memberTag = (item) => item.playerTag || item.tag || item.player?.tag || '';
  const trophies = (item) => Number(item.leagueTrophies ?? item.trophies ?? item.league?.trophies ?? 0);
  const rankedStandings = [...(report?.standings || [])].sort((a, b) => trophies(b) - trophies(a));
  const currentTag = cleanTag(report?.player.tag || tag);
  const currentIndex = rankedStandings.findIndex((item) => cleanTag(memberTag(item)) === currentTag);
  const currentRank = currentIndex >= 0 ? currentIndex + 1 : null;
  const currentTrophies = currentIndex >= 0 ? trophies(rankedStandings[currentIndex]) : Number(report?.player.leagueTrophies ?? report?.player.league?.trophies ?? report?.player.trophies ?? 0);
  const promotionIndex = rankedStandings.length ? Math.max(0, Math.ceil(rankedStandings.length * 0.2) - 1) : -1;
  const cutoffIndex = rankedStandings.length ? Math.max(0, Math.floor(rankedStandings.length * 0.8) - 1) : -1;
  const promotionLine = promotionIndex >= 0 ? trophies(rankedStandings[promotionIndex]) : null;
  const cutoffLine = cutoffIndex >= 0 ? trophies(rankedStandings[cutoffIndex]) : null;
  const topGroupPlayers = rankedStandings.slice(0, 3);
  const attackTrophyAverage = average(report?.attacks || [], trophyDelta);
  const defenseTrophyAverage = average(report?.defenses || [], trophyDelta);
  const attackStarsAverage = average(report?.attacks || [], (battle) => battle.stars);
  const attackDestructionAverage = average(report?.attacks || [], (battle) => battle.destructionPercentage);
  const defenseDestructionAverage = average(report?.defenses || [], (battle) => battle.destructionPercentage);
  const drawTownHallLevels = Object.entries(report?.townHallCounts || {}).sort(([a], [b]) => Number(b) - Number(a));
  const knownTownHallOpponents = drawTownHallLevels.reduce((sum, [, count]) => sum + count, 0);

  function comparisonCard(label, value, detail, tone = 'slate') {
    const tones = {
      slate: 'bg-neutral-50 dark:bg-neutral-950/60',
      emerald: 'bg-emerald-50 dark:bg-emerald-950/30',
      rose: 'bg-rose-50 dark:bg-rose-950/30',
    };
    return <article className={`rounded-xl border border-neutral-200 p-3 dark:border-neutral-800 ${tones[tone]}`} key={label}><p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">{label}</p><p className="mt-1 text-xl font-extrabold text-neutral-900 dark:text-neutral-100">{value}</p><p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{detail}</p></article>;
  }

  return <main className="mx-auto w-full max-w-5xl px-4 py-8 font-sans antialiased sm:px-6 sm:py-12">
    <header className="mb-7"><p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">Ranked performance</p><h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">Analitic</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">Track your Ranked trophy momentum and see how your current group compares with its promotion and cutoff lines.</p></header>

    <form onSubmit={analyze} className="mb-6 flex flex-col gap-2 rounded-2xl border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900/50 sm:flex-row sm:p-4">
      <label htmlFor="analytics-tag" className="sr-only">Player tag</label><input id="analytics-tag" value={tag} onChange={(event) => setTag(event.target.value)} placeholder="Enter player tag, e.g. #ABC123" className="h-11 min-w-0 flex-1 rounded-xl border border-neutral-200 bg-transparent px-3 text-sm outline-none focus:border-amber-500 dark:border-neutral-700" />
      <button type="submit" disabled={loading || !tag.trim()} className="h-11 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-neutral-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50">{loading ? 'Analyzing…' : 'Analyze player'}</button>
    </form>
    {error && <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

    {!report && !loading && <section className="rounded-2xl border border-dashed border-neutral-300 px-5 py-14 text-center dark:border-neutral-700"><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-amber-400/15 text-xl">↗</div><h2 className="text-base font-semibold text-neutral-800 dark:text-neutral-100">Start with a player tag</h2><p className="mx-auto mt-1 max-w-md text-sm text-neutral-500 dark:text-neutral-400">We’ll chart recent Ranked battles and compare your standing with the current group lines.</p></section>}
    {loading && <div className="h-64 animate-pulse rounded-2xl bg-neutral-100 dark:bg-neutral-900" />}
    {report && <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:p-5">
        <div><h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{report.player.name}</h2><p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">{report.player.tag} · {report.seasonId ? `Season ${report.seasonId}` : 'Current Ranked season'}</p></div><div className="flex items-center gap-2"><LeagueBadge leagueTier={report.player.leagueTier || report.player.league} /><span className="rounded-lg bg-amber-400/15 px-3 py-2 text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-300">🏆 {number(currentTrophies)}</span></div>
      </section>
      <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900/50">
        <div className="grid gap-5 border-b border-neutral-200 bg-neutral-50 p-5 dark:border-neutral-800 dark:bg-neutral-950/40 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
          <div>
            <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">⚔</span><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">Ranked · next attack</p></div>
            <h2 className="mt-3 text-2xl font-black tracking-tight text-neutral-900 dark:text-neutral-100 sm:text-3xl">Who could you draw?</h2>
            <p className="mt-1 max-w-xl text-sm text-neutral-500 dark:text-neutral-400">A snapshot of group members you have not attacked yet this season.</p>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white px-5 py-3 text-center dark:border-neutral-800 dark:bg-neutral-900 sm:min-w-32"><p className="text-3xl font-black tabular-nums text-neutral-900 dark:text-neutral-100">{number(report.remainingOpponentCount)}</p><p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">players left</p></div>
        </div>
        <div className="p-5 sm:p-6">
          {knownTownHallOpponents ? <>
            <div className="flex h-3 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" aria-label="Remaining possible opponents by Town Hall">
              {drawTownHallLevels.map(([level, count], index) => <div key={level} title={`TH${level}: ${count} players · ${Math.round(count / knownTownHallOpponents * 100)}%`} style={{ width: `${count / knownTownHallOpponents * 100}%` }} className={['bg-emerald-500 dark:bg-emerald-400', 'bg-sky-500 dark:bg-sky-400', 'bg-amber-500 dark:bg-amber-300', 'bg-violet-500 dark:bg-violet-400', 'bg-rose-500 dark:bg-rose-400'][index % 5]} />)}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {drawTownHallLevels.map(([level, count], index) => <div key={level} className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-950/50"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${['bg-emerald-500 dark:bg-emerald-400', 'bg-sky-500 dark:bg-sky-400', 'bg-amber-500 dark:bg-amber-300', 'bg-violet-500 dark:bg-violet-400', 'bg-rose-500 dark:bg-rose-400'][index % 5]}`} /><span className="min-w-0 flex-1"><span className="block text-xs font-bold text-neutral-800 dark:text-neutral-200">Town Hall {level}</span><span className="text-[10px] text-neutral-500 dark:text-neutral-400">{count} possible {count === 1 ? 'opponent' : 'opponents'}</span></span><b className="text-sm tabular-nums text-neutral-900 dark:text-neutral-100">{Math.round(count / knownTownHallOpponents * 100)}%</b></div>)}
            </div>
            {knownTownHallOpponents < report.remainingOpponentCount && <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">Town Hall known for {knownTownHallOpponents} of {report.remainingOpponentCount} remaining players.</p>}
          </> : <div className="rounded-xl border border-dashed border-neutral-300 px-4 py-6 text-center dark:border-neutral-700"><p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">No Town Hall levels available</p><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">The current group standings do not provide member profiles.</p></div>}
          <p className="mt-4 border-t border-neutral-200 pt-3 text-[11px] leading-relaxed text-neutral-400 dark:border-neutral-800 dark:text-neutral-500">These percentages show the Town Hall mix of un-attacked group members, assuming an even chance. Supercell does not expose the actual next-draw order.</p>
        </div>
      </section>
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:p-5"><div className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Trophy performance</h2><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Cumulative trophy progress from recent Ranked attacks and defenses · {report.battles.length} battles in the API log</p></div><span className="text-xs text-neutral-400">Recent sample</span></div><TrendChart points={report.points} promotionLine={promotionLine} cutoffLine={cutoffLine} /></section>
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:p-5"><div className="mb-4"><h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Promotion & cutoff lines</h2><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Estimated from the current Ranked group standings.</p></div>
        {rankedStandings.length ? <div className="grid gap-3 sm:grid-cols-3"><article className="rounded-xl bg-neutral-50 p-4 dark:bg-neutral-950/60"><p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">Your position</p><p className="mt-1 text-2xl font-bold text-neutral-900 dark:text-neutral-100">{currentRank ? `#${currentRank}` : '—'}</p><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{rankedStandings.length} players in group</p></article><article className="rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/30"><p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Promotion line · top 20%</p><p className="mt-1 text-2xl font-bold text-neutral-900 dark:text-neutral-100">{number(promotionLine)} 🏆</p><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{currentRank && currentRank <= Math.ceil(rankedStandings.length * .2) ? 'You are above the promotion line' : `${number(Math.max(0, promotionLine - currentTrophies))} trophies to reach it`}</p></article><article className="rounded-xl bg-rose-50 p-4 dark:bg-rose-950/30"><p className="text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">Cutoff line · bottom 20%</p><p className="mt-1 text-2xl font-bold text-neutral-900 dark:text-neutral-100">{number(cutoffLine)} 🏆</p><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{currentRank && currentRank > Math.floor(rankedStandings.length * .8) ? 'You are in the cutoff zone' : 'Current lower-group boundary'}</p></article></div> : <p className="rounded-xl bg-neutral-50 p-4 text-sm text-neutral-500 dark:bg-neutral-950/60 dark:text-neutral-400">{report.standingsError || 'No Ranked group standings are available.'}</p>}
      </section>
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:p-5">
        <h2 className="mb-4 text-xl font-extrabold uppercase tracking-wide text-neutral-900 dark:text-neutral-100">Against your group <span className="text-emerald-600 dark:text-emerald-400">{rankedStandings.length ? `· ${rankedStandings.length} players` : ''}</span></h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <article className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-950/60">
            <h3 className="mb-3 font-extrabold uppercase text-neutral-900 dark:text-neutral-100">Your base</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {comparisonCard('Defense rank', currentRank ? `#${currentRank}` : '—', rankedStandings.length ? `of ${rankedStandings.length} · by trophies` : 'Group rank unavailable', 'rose')}
              {comparisonCard('Defenses logged', number(report.defenses.length), 'Ranked battle history')}
              {comparisonCard('Avg against you', `${defenseDestructionAverage.toFixed(1)}%`, 'Opponent destruction')}
            </div>
            <p className="mt-4 text-sm font-semibold text-neutral-800 dark:text-neutral-200">{report.defenses.length ? `Your base has faced ${report.defenses.length} recent Ranked ${report.defenses.length === 1 ? 'defense' : 'defenses'}.` : 'No Ranked defenses appear in the recent battle log.'}</p>
            <h4 className="mt-6 text-sm font-extrabold uppercase text-neutral-900 dark:text-neutral-100">Top trophy holders in your group</h4>
            <div className="mt-3 space-y-2">{topGroupPlayers.length ? topGroupPlayers.map((item, index) => <div key={memberTag(item) || index} className="flex items-center justify-between rounded-lg border border-neutral-200 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/50"><span className="truncate text-sm font-semibold text-neutral-800 dark:text-neutral-200">#{index + 1} · {item.name || item.player?.name || 'Player'}</span><span className="ml-3 shrink-0 text-sm font-bold text-amber-600 dark:text-amber-300">{number(trophies(item))} 🏆</span></div>) : <p className="text-xs text-neutral-500 dark:text-neutral-400">Group standings are unavailable.</p>}</div>
          </article>
          <article className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-950/60">
            <h3 className="mb-3 font-extrabold uppercase text-neutral-900 dark:text-neutral-100">Your attacks</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {comparisonCard('Attack rank', currentRank ? `#${currentRank}` : '—', rankedStandings.length ? `of ${rankedStandings.length} · by trophies` : 'Group rank unavailable', 'emerald')}
              {comparisonCard('Attacks logged', number(report.attacks.length), 'Ranked battle history')}
              {comparisonCard('Avg destruction', `${attackDestructionAverage.toFixed(1)}%`, `Average stars · ${attackStarsAverage.toFixed(1)} ★`)}
            </div>
            <p className="mt-4 text-sm font-semibold text-neutral-800 dark:text-neutral-200">{report.attacks.length ? `You averaged ${attackTrophyAverage.toFixed(1)} trophies per attack across ${report.attacks.length} recent attacks.` : 'No Ranked attacks appear in the recent battle log.'}</p>
            <h4 className="mt-6 text-sm font-extrabold uppercase text-neutral-900 dark:text-neutral-100">Top trophy holders in your group</h4>
            <div className="mt-3 space-y-2">{topGroupPlayers.length ? topGroupPlayers.map((item, index) => <div key={memberTag(item) || index} className="flex items-center justify-between rounded-lg border border-neutral-200 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/50"><span className="truncate text-sm font-semibold text-neutral-800 dark:text-neutral-200">#{index + 1} · {item.name || item.player?.name || 'Player'}</span><span className="ml-3 shrink-0 text-sm font-bold text-emerald-600 dark:text-emerald-400">{number(trophies(item))} 🏆</span></div>) : <p className="text-xs text-neutral-500 dark:text-neutral-400">Group standings are unavailable.</p>}</div>
          </article>
        </div>
      </section>
      <p className="px-1 text-[11px] leading-relaxed text-neutral-400">Promotion and cutoff positions are estimated from the top and bottom 20% of the returned group standings. Recent battle history is limited to entries provided by the game API.</p>
    </div>}
  </main>;
}
