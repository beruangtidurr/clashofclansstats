// src/app/page.js
'use client'

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { getPlayerData, getPlayerBattleHistory, getPlayerCwlHistory, getCurrentClanWar, getRankedPlayerLeaderboard } from './actions';
import LeagueBadge from '@/components/LeagueBadge';
import TownHallImage from '@/components/TownHallImage';
import HeroIcon from '@/components/HeroIcon';
import EquipmentIcon from '@/components/EquipmentIcon';
import TroopLevels from '@/components/TroopLevels';
import BattleHistory from '@/components/BattleHistory';
import CwlHistory from '@/components/CwlHistory';
import PlayerLeaderboard from '@/components/PlayerLeaderboard';
import SavedPlayers, { useSavedPlayers, normalizeTag, StarIcon } from '@/components/SavedPlayers';
import Image from 'next/image';
import TOWNHALL_MAX_LEVELS from './track/townhall-max-levels.json';

const HERO_DATA_IDS = {
  'Barbarian King': 28000000,
  'Archer Queen': 28000001,
  'Grand Warden': 28000002,
  'Royal Champion': 28000004,
  'Minion Prince': 28000006,
  'Dragon Duke': 28000007,
};

function heroMaxLevelAtTownHall(hero, townHallLevel) {
  const dataId = hero.dataId || hero.item?.id || HERO_DATA_IDS[hero.name];
  const caps = TOWNHALL_MAX_LEVELS[`home:${dataId}`];
  return caps?.[Math.min(18, Math.max(0, Number(townHallLevel) - 1))] || null;
}

function heroOverallMaxLevel(hero) {
  const dataId = hero.dataId || hero.item?.id || HERO_DATA_IDS[hero.name];
  const caps = TOWNHALL_MAX_LEVELS[`home:${dataId}`];
  return caps?.[caps.length - 1] || null;
}

function HomeContent() {
  const searchParams = useSearchParams();
  const queryTag = searchParams.get('tag');

  const [tag, setTag] = useState('');
  const [showSavedPlayers, setShowSavedPlayers] = useState(true);
  const [player, setPlayer] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [battles, setBattles] = useState(null);
  const [battleLoading, setBattleLoading] = useState(false);
  const [battleError, setBattleError] = useState(null);
  const [cwl, setCwl] = useState(null);
  const [cwlLoading, setCwlLoading] = useState(false);
  const [cwlError, setCwlError] = useState(null);
  const [leaderboard, setLeaderboard] = useState(null);
  const [leaderboardGroup, setLeaderboardGroup] = useState(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState(null);
  const [war, setWar] = useState(null);
  const [warLoading, setWarLoading] = useState(false);
  const [warError, setWarError] = useState(null);
  const [playerView, setPlayerView] = useState('profile');
  const [activeTab, setActiveTab] = useState('battles');
  const [copiedTag, setCopiedTag] = useState(false);
  const searchRequestId = useRef(0);
  const warRequestId = useRef(0);
  const lastProcessedQueryTag = useRef(null);

  const {
    savedPlayers,
    isPlayerSaved,
    handleSavePlayer,
    handleRemoveSavedPlayer,
    handleToggleSavePlayer,
    handleClearAllSaved,
    enrichSavedPlayer,
  } = useSavedPlayers();

  const searchPlayer = useCallback(async (targetTag, { refresh = false } = {}) => {
    const cleanTag = (targetTag || '').trim();
    if (!cleanTag) return;

    const requestId = ++searchRequestId.current;
    setShowSavedPlayers(false);
    setTag(cleanTag);
    setLoading(true);
    setError(null);
    setBattleError(null);
    setBattleLoading(true);
    setCwlError(null);
    setCwlLoading(true);
    setLeaderboard(null);
    setLeaderboardGroup(null);
    setLeaderboardLoading(false);
    setLeaderboardError(null);
    if (!refresh) {
      setBattles(null);
      setCwl(null);
    }

    const savedProfile = isPlayerSaved(cleanTag);
    const settledResults = await Promise.allSettled([
      getPlayerData(cleanTag, refresh),
      getPlayerBattleHistory(cleanTag, refresh),
      getPlayerCwlHistory(cleanTag, refresh),
      savedProfile ? getCurrentClanWar(player?.clan?.tag || '', refresh) : Promise.resolve({ data: null }),
    ]);

    if (requestId !== searchRequestId.current) return;

    const [playerOutcome, battleOutcome, cwlOutcome] = settledResults;
    const playerResult = playerOutcome.status === 'fulfilled' ? playerOutcome.value : { error: playerOutcome.reason?.message || 'Failed to refresh player profile' };
    const battleResult = battleOutcome.status === 'fulfilled' ? battleOutcome.value : { error: battleOutcome.reason?.message || 'Failed to refresh recent attacks' };
    const cwlResult = cwlOutcome.status === 'fulfilled' ? cwlOutcome.value : { error: cwlOutcome.reason?.message || 'Failed to refresh CWL history' };

    if (playerResult.error) {
      setError(playerResult.error);
      if (!refresh) setPlayer(null);
    } else {
      setPlayer(playerResult.data);
      enrichSavedPlayer(playerResult.data);
    }

    if (battleResult.error) {
      setBattleError(battleResult.error);
      if (!refresh) setBattles([]);
    } else {
      setBattles(battleResult.data || []);
    }

    if (cwlResult.error) {
      setCwlError(cwlResult.error);
      if (!refresh) setCwl([]);
    } else {
      setCwl(cwlResult.data || []);
    }

    if (savedProfile && playerResult.data?.clan?.tag) {
      const warResult = await getCurrentClanWar(playerResult.data.clan.tag, refresh);
      const currentWar = warResult.data && ['preparation', 'inWar'].includes(warResult.data.state) ? warResult.data : null;
      setWar(currentWar);
      setWarError(warResult.error || null);
    } else {
      setWar(null);
      setWarError(null);
    }

    setLoading(false);
    setBattleLoading(false);
    setCwlLoading(false);
  }, [enrichSavedPlayer, isPlayerSaved, player?.clan?.tag]);

  const refreshWar = useCallback(async () => {
    if (!player?.clan?.tag || !isPlayerSaved(player.tag)) return;
    const requestId = ++warRequestId.current;
    setWarLoading(true);
    const result = await getCurrentClanWar(player.clan.tag, true);
    if (requestId !== warRequestId.current) return;
    setWarError(result.error || null);
    setWar(result.data && ['preparation', 'inWar'].includes(result.data.state) ? result.data : null);
    setWarLoading(false);
  }, [isPlayerSaved, player]);

  useEffect(() => {
    const clean = queryTag?.trim() || '';
    if (!clean) {
      lastProcessedQueryTag.current = null;
      return;
    }
    if (lastProcessedQueryTag.current === clean) return;
    lastProcessedQueryTag.current = clean;

    // Wrap in microtask to avoid synchronous cascading render warning
    queueMicrotask(() => {
      if (lastProcessedQueryTag.current === clean) searchPlayer(clean);
    });
  }, [queryTag, searchPlayer]);

  const handleSearch = (e) => {
    if (e) e.preventDefault();
    searchPlayer(tag);
  };

  const handleClearSearch = () => {
    lastProcessedQueryTag.current = queryTag?.trim() || null;
    searchRequestId.current += 1;
    warRequestId.current += 1;
    setTag('');
    setPlayer(null);
    setShowSavedPlayers(true);
    setLoading(false);
    setPlayerView('profile');
    setActiveTab('battles');
    setError(null);
    setBattles(null);
    setBattleError(null);
    setBattleLoading(false);
    setCwl(null);
    setCwlError(null);
    setCwlLoading(false);
    setLeaderboard(null);
    setLeaderboardGroup(null);
    setLeaderboardError(null);
    setLeaderboardLoading(false);
    setWar(null);
    setWarError(null);
    setWarLoading(false);
    window.history.replaceState(null, '', '/');
  };

  const loadLeaderboard = useCallback(async () => {
    const groupTag = player?.currentLeagueGroupTag;
    const seasonId = player?.currentLeagueSeasonId;
    if (!player?.tag || !groupTag || !seasonId) {
      setLeaderboard([]);
      setLeaderboardError('This player has no current Ranked tournament group.');
      return;
    }
    setLeaderboardLoading(true);
    const result = await getRankedPlayerLeaderboard(groupTag, seasonId, player.tag);
    setLeaderboard(result.data || []);
    setLeaderboardGroup(result.group || null);
    setLeaderboardError(result.error || null);
    setLeaderboardLoading(false);
  }, [player?.currentLeagueGroupTag, player?.currentLeagueSeasonId, player?.tag]);

  const handleHistoryTabChange = (tab) => {
    setActiveTab(tab);
    if (tab === 'leaderboard' && leaderboard === null && !leaderboardLoading) loadLeaderboard();
  };

  const handleCopyTag = (playerTag) => {
    if (!playerTag) return;
    navigator.clipboard.writeText(playerTag).then(() => {
      setCopiedTag(true);
      setTimeout(() => setCopiedTag(false), 2000);
    });
  };

  return (
    <main className="max-w-2xl w-full mx-auto py-10 px-4 sm:px-6 font-sans antialiased">
      {/* Page Header */}
      <div className="flex items-center gap-3 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
            Clash of Clans
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
            Player stats, attacks & CWL performance
          </p>
        </div>
      </div>

      {/* Minimalist Search Form */}
      <form onSubmit={handleSearch} className="mb-3">
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-neutral-100/80 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 focus-within:border-neutral-400 dark:focus-within:border-neutral-600 focus-within:ring-2 focus-within:ring-neutral-900/5 dark:focus-within:ring-neutral-100/5 transition-all">
          <div className="pl-2.5 text-neutral-400 shrink-0">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
            </svg>
          </div>
          <input
            type="text"
            placeholder="Enter player tag (e.g. #2ABC)"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            className="w-full bg-transparent px-1 py-1 text-sm font-sans uppercase text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 placeholder:normal-case placeholder:font-sans focus:outline-none"
          />

          {tag.trim() && (
            <button
              type="button"
              onClick={() => {
                const norm = normalizeTag(tag);
                if (isPlayerSaved(norm)) {
                  handleRemoveSavedPlayer(norm);
                } else if (player && normalizeTag(player.tag) === norm) {
                  handleSavePlayer(player);
                } else {
                  handleSavePlayer({ tag: norm });
                }
              }}
              title={isPlayerSaved(tag) ? 'Remove tag from saved' : 'Save this tag'}
              aria-label={isPlayerSaved(tag) ? 'Remove tag from saved' : 'Save this tag'}
              className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
                isPlayerSaved(tag)
                  ? 'text-amber-500 hover:text-amber-600'
                  : 'text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200'
              }`}
            >
              <StarIcon filled={isPlayerSaved(tag)} className="w-4 h-4" />
            </button>
          )}

          <button
            type="submit"
            disabled={loading}
            className="px-4 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-400 dark:bg-neutral-100 dark:hover:bg-neutral-200 dark:disabled:bg-neutral-700 text-white dark:text-neutral-900 text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            {loading ? 'Searching...' : 'Search'}
          </button>
          {(!showSavedPlayers || queryTag || tag.trim() || player) && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-600 hover:bg-white dark:text-neutral-300 dark:hover:bg-neutral-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer shrink-0"
            >
              Clear
            </button>
          )}
        </div>
      </form>

      {/* Saved Players list */}
      {showSavedPlayers && (
        <SavedPlayers
          savedPlayers={savedPlayers}
          currentTag={player ? player.tag : tag}
          onRemovePlayer={(tagToRemove) => handleRemoveSavedPlayer(tagToRemove)}
          onClearAll={handleClearAllSaved}
        />
      )}

      {/* Error state */}
      {error && (
        <div className="mb-6 p-3.5 rounded-xl border border-red-500/20 bg-red-500/5 text-red-600 dark:text-red-400 text-xs font-medium">
          {error}
        </div>
      )}


      {/* Player Profile Details */}
      {player && (
        <>
          <div className="flex p-1 bg-neutral-100 dark:bg-neutral-800/60 rounded-xl mb-4 w-fit" role="tablist" aria-label="Player pages">
            <button
              type="button"
              role="tab"
              aria-selected={playerView === 'profile'}
              onClick={() => setPlayerView('profile')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                playerView === 'profile'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              Profile
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={playerView === 'battles'}
              onClick={() => setPlayerView('battles')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                playerView === 'battles'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              Player’s Battle Log
            </button>
          </div>

          {playerView === 'profile' ? (
          <div className="rounded-2xl border border-neutral-200/80 dark:border-neutral-800/80 bg-white dark:bg-neutral-900/40 p-5 sm:p-6 mb-6">
            {/* Top row: TH image, Player info, League badge & Trophies */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <TownHallImage level={player.townHallLevel} />
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
                    {player.name}
                  </h2>

                  {/* Clan Row */}
                  {player.clan ? (
                    <Link
                      href={`/clan/${encodeURIComponent(player.clan.tag)}`}
                      className="group inline-flex items-center gap-1.5 mt-0.5 px-2 py-0.5 -ml-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800/60 transition-colors"
                      title={`View ${player.clan.name} clan details & members`}
                    >
                      {player.clan.badgeUrls?.small && (
                        <div className="relative w-4 h-4 shrink-0">
                          <Image
                            src={player.clan.badgeUrls.small}
                            alt={player.clan.name || 'Clan Badge'}
                            fill
                            sizes="16px"
                            className="object-contain"
                          />
                        </div>
                      )}
                      <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:underline underline-offset-2 transition-colors">
                        {player.clan.name}
                      </span>
                      {player.clan.clanLevel && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200/60 dark:border-neutral-700/60">
                          Lv.{player.clan.clanLevel}
                        </span>
                      )}
                      <svg
                        className="w-3.5 h-3.5 text-neutral-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-transform group-hover:translate-x-0.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                  ) : (
                    <div className="text-xs text-neutral-400 mt-0.5">
                      No Clan
                    </div>
                  )}

                  {/* Tag + Save & Copy Actions */}
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyTag(player.tag)}
                      className="inline-flex items-center gap-1 font-sans text-xs text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200 transition-colors cursor-pointer"
                      title="Click to copy tag"
                    >
                      <span>{player.tag}</span>
                      {copiedTag ? (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-sans">
                          Copied
                        </span>
                      ) : (
                        <svg className="w-3 h-3 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleSavePlayer(player)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        isPlayerSaved(player.tag)
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                          : 'bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300'
                      }`}
                      title={isPlayerSaved(player.tag) ? "Remove from saved players" : "Save this player's tag"}
                      aria-label={isPlayerSaved(player.tag) ? "Remove from saved players" : "Save this player's tag"}
                    >
                      <StarIcon filled={isPlayerSaved(player.tag)} className="w-3 h-3 text-amber-500 shrink-0" />
                      <span>{isPlayerSaved(player.tag) ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Trophies & League Block */}
              <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 border-t sm:border-t-0 pt-2 sm:pt-0 border-neutral-100 dark:border-neutral-800/80">
                <LeagueBadge leagueTier={player.leagueTier || player.league} />
                <div className="flex items-center gap-1.5 font-sans text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  <Image
                    src="https://assets.clashk.ing/icons/Icon_HV_Trophy.png"
                    width={20}
                    height={20}
                    alt="Trophy"
                    className="shrink-0"
                  />
                  <span>{player.trophies}</span>
                </div>
                <button
                  type="button"
                  onClick={() => searchPlayer(player.tag, { refresh: true })}
                  disabled={loading}
                  title="Refresh profile, hero and equipment levels, and recent attacks"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <svg className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.4-3" /></svg>
                  {loading ? 'Refreshing…' : 'Refresh'}
                </button>
              </div>
            </div>

            {/* 4 Key Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 rounded-xl bg-neutral-50/70 dark:bg-neutral-800/40 border border-neutral-200/50 dark:border-neutral-800/60 my-5 text-center">
              <div>
                <div className="text-[10px] uppercase tracking-wider font-medium text-neutral-400">
                  Town Hall
                </div>
                <div className="text-base sm:text-lg font-bold font-sans text-neutral-900 dark:text-neutral-100 mt-0.5">
                  TH {player.townHallLevel}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider font-medium text-neutral-400">
                  Best Trophies
                </div>
                <div className="text-base sm:text-lg font-bold font-sans text-neutral-900 dark:text-neutral-100 mt-0.5">
                  {player.bestTrophies}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider font-medium text-neutral-400">
                  War Stars
                </div>
                <div className="text-base sm:text-lg font-bold font-sans text-neutral-900 dark:text-neutral-100 mt-0.5">
                  {player.warStars} ★
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider font-medium text-neutral-400">
                  Exp Level
                </div>
                <div className="text-base sm:text-lg font-bold font-sans text-neutral-900 dark:text-neutral-100 mt-0.5">
                  Lv. {player.expLevel}
                </div>
              </div>
            </div>

            {/* Home Village Heroes section */}
            <div className="mb-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-2">
                Heroes
              </div>
              {player.heroes && player.heroes.filter((hero) => hero.village === 'home').length > 0 ? (
                <div className="flex flex-wrap gap-2 sm:gap-2.5">
                  {player.heroes
                    .filter((hero) => hero.village === 'home')
                    .map((hero) => (
                      <HeroIcon
                        key={hero.name}
                        name={hero.name}
                        level={hero.level}
                        maxLevel={hero.maxLevel || heroOverallMaxLevel(hero)}
                        townHallMaxLevel={heroMaxLevelAtTownHall(hero, player.townHallLevel)}
                      />
                    ))}
                </div>
              ) : (
                <div className="text-xs text-neutral-400">No heroes unlocked</div>
              )}
            </div>

            {/* Hero Equipment section */}
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-2">
                Equipment
              </div>
              {player.heroEquipment && player.heroEquipment.length > 0 ? (
                <div className="flex flex-wrap gap-2 sm:gap-2.5">
                  {player.heroEquipment.map((gear) => (
                    <EquipmentIcon
                      key={gear.name}
                      name={gear.name}
                      level={gear.level}
                      maxLevel={gear.maxLevel}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-xs text-neutral-400">No equipment unlocked</div>
              )}
            </div>

            {/* Troop Levels */}
            <TroopLevels
              troops={player.troops}
              spells={player.spells}
              squads={player.squads}
              townHallLevel={player.townHallLevel}
            />
          </div>
          ) : (
          <>
          {/* History Navigation Tabs */}
          <div className="flex p-1 bg-neutral-100 dark:bg-neutral-800/60 rounded-xl mb-4 w-fit">
            <button
              type="button"
              onClick={() => handleHistoryTabChange('battles')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'battles'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              <span>Recent Attacks</span>
              {battles && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                  {battles.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleHistoryTabChange('leaderboard')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'leaderboard'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              <span>Leaderboard</span>
              {leaderboard && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                  {leaderboard.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleHistoryTabChange('cwl')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'cwl'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              <span>CWL History</span>
              {cwl && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                  {cwl.length}
                </span>
              )}
            </button>
          </div>

          {/* Active History View */}
          {activeTab === 'battles' ? (
            <BattleHistory
              key={player.tag}
              battles={battles}
              loading={battleLoading}
              error={battleError}
            />
          ) : activeTab === 'leaderboard' ? (
            <PlayerLeaderboard
              players={leaderboard || []}
              group={leaderboardGroup}
              leagueTier={player.leagueTier || player.league}
              loading={leaderboardLoading}
              error={leaderboardError}
              currentPlayerTag={player.tag}
            />
          ) : (
            <CwlHistory
              cwl={cwl}
              loading={cwlLoading}
              error={cwlError}
            />
          )}
          </>
          )}
        </>
      )}
      {player && isPlayerSaved(player.tag) && war && (
        <>
          <button
            type="button"
            onClick={() => router.push(`/clan/${encodeURIComponent(war.clan?.tag || player.clan.tag)}/currentwar`)}
            className="group fixed bottom-5 left-1/2 z-40 inline-flex -translate-x-1/2 cursor-pointer items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-semibold text-neutral-950 shadow-lg shadow-amber-950/20 transition-[transform,box-shadow,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:scale-[1.03] hover:bg-amber-300 hover:shadow-xl hover:shadow-amber-950/25 active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 motion-reduce:transition-none dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
          >
            <svg className="h-5 w-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-[-8deg] group-hover:scale-110 motion-reduce:transition-none" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.2 2.8 2.8 6.2l5 5-5 5 3.4 3.4 5-5 5 5 3.4-3.4-5-5 5-5-3.4-3.4-5 5-5-5Z" /><path d="m18 2 4 4-4 4-4-4z" opacity=".65" /></svg>
            View war
          </button>
        </>
      )}
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="max-w-2xl w-full mx-auto py-10 px-4 sm:px-6 font-sans antialiased">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-neutral-200 dark:bg-neutral-800 rounded w-1/3"></div>
            <div className="h-10 bg-neutral-200 dark:bg-neutral-800 rounded-2xl"></div>
          </div>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
