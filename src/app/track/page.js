'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { getPlayerData } from '../actions';
import TownHallImage from '@/components/TownHallImage';
import TOWNHALL_MAX_LEVELS from './townhall-max-levels.json';
import ITEM_NAMES from './item-names.json';

const STORAGE_KEY = 'coc-village-tracker-v1';
const IMPORT_KEY = 'coc-village-import-latest-v1';
const ACCOUNTS_KEY = 'coc-village-tracker-accounts-v1';
const CALENDAR_HIDDEN_KEY = 'coc-village-tracker-calendar-hidden-v1';
const CATEGORIES = [
  { id: 'buildings', label: 'Buildings', key: 'buildings', icon: '' },
  { id: 'heroes', label: 'Heroes', key: 'heroes', icon: '' },
  { id: 'troops', label: 'Troops', key: 'troops', icon: '' },
  { id: 'pets', label: 'Pets', key: 'pets', icon: '' },
  { id: 'spells', label: 'Spells', key: 'spells', icon: '' },
  { id: 'equipment', label: 'Equipment', key: 'heroEquipment', icon: '' },
  { id: 'builderBuildings', label: 'Builder Base', key: 'builderBuildings', icon: '' },
  { id: 'builderTroops', label: 'Builder troops', key: 'builderTroops', icon: '' },
  { id: 'builderHeroes', label: 'Builder heroes', key: 'builderHeroes', icon: '' },
];
const BUILDING_GROUPS = ['All', 'Army', 'Defenses', 'Resources', 'Other'];
const SORT_OPTIONS = [
  ['default', 'Default order'],
  ['maxed', 'Maxed first'],
  ['shortest', 'Time Remaining'],
  ['levels', 'Levels Remaining'],
  ['name', 'Alphabetical'],
];

function buildingGroup(item) {
  const name = item.name.toLowerCase();
  if (/army camp|barracks|laboratory|clan castle|spell factory|workshop|blacksmith|pet house|hero hall|crafting station|guardian shrine/.test(name)) return 'Army';
  if (/wall|trap|cannon|tower|mortar|artillery|defense|defence|air sweeper|scattershot|monolith|firespitter|eagle|revenge|ricochet|multi-archer|multi-gear|spiky|firecracker/.test(name)) return 'Defenses';
  if (/collector|storage|mine|drill/.test(name)) return 'Resources';
  return 'Other';
}

function tagKey(tag) {
  return (tag || '').trim().toUpperCase().replace(/^#/, '');
}

function formatTimeLeft(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  if (seconds <= 0) return 'Complete';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return days
    ? `${days}d ${hours}h ${minutes}m`
    : hours
      ? `${hours}h ${minutes}m ${remainingSeconds}s`
      : minutes
        ? `${minutes}m ${remainingSeconds}s`
        : `${remainingSeconds}s`;
}

function formatFinishDateTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(timestamp);
}

function calendarDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function calendarDateLabel(value, options = { month: 'short', day: 'numeric' }) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, options);
}

function maxLevelAtHall(item, hallLevel, village = 'home') {
  const id = item.dataId;
  const key = `${village}:${id}`;
  const caps = TOWNHALL_MAX_LEVELS[key];
  const limit = village === 'builder' ? 10 : 19;
  const level = Number(hallLevel);
  if (!caps || !level) return Number(item.maxLevel) || 0;
  return caps[Math.max(0, Math.min(limit - 1, level - 1))] || 0;
}

function normalizeItemNames(player) {
  const collections = ['buildings', 'heroes', 'troops', 'pets', 'spells', 'heroEquipment'];
  return {
    ...player,
    ...Object.fromEntries(collections.map((collection) => [
      collection,
      (player[collection] || []).map((item) => {
        const namespace = item.village === 'builderBase' ? 'builder' : 'home';
        const name = ITEM_NAMES[`${namespace}:${item.dataId}`];
        return name ? { ...item, name } : item;
      }),
    ])),
  };
}

function getItems(player) {
  const home = (items) => (items || []).filter((item) => !item.village || item.village === 'home');
  return {
    buildings: home(player?.buildings),
    heroes: home(player?.heroes),
    troops: home(player?.troops),
    pets: home(player?.pets),
    spells: home(player?.spells),
    heroEquipment: player?.heroEquipment || [],
    builderBuildings: (player?.buildings || []).filter((item) => item.village === 'builderBase'),
    builderHeroes: (player?.heroes || []).filter((item) => item.village === 'builderBase'),
    builderTroops: (player?.troops || []).filter((item) => item.village === 'builderBase'),
  };
}

function buildBotExport(player, savedProgress, now) {
  const itemsByCategory = getItems(player);
  const upgrades = CATEGORIES.flatMap((group) => (itemsByCategory[group.key] || []).flatMap((item) => {
    const builder = group.id.startsWith('builder') || item.village === 'builderBase';
    const cap = maxLevelAtHall(item, builder ? player.builderHallLevel : player.townHallLevel, builder ? 'builder' : 'home');
    const state = cap && item.level >= cap
      ? 'complete'
      : savedProgress[`${group.id}:${item.name}:${item.level}`]?.status || (item.timerEndsAt > now ? 'upgrading' : 'not-started');
    if (state !== 'upgrading') return [];
    return [{
      category: group.id,
      name: item.name,
      level: Number(item.level) || 0,
      count: Number(item.count) || 1,
      ...(Number(item.timerEndsAt) > now ? { finishesAt: Math.floor(item.timerEndsAt / 1000) } : {}),
    }];
  }));
  return {
    tag: player.tag,
    name: player.name,
    townHall: Number(player.townHallLevel) || 0,
    builderHall: Number(player.builderHallLevel) || 0,
    trophies: Number(player.trophies) || 0,
    experienceLevel: Number(player.expLevel) || 0,
    ...(player.clan ? { clan: { tag: player.clan.tag, name: player.clan.name } } : {}),
    ...(upgrades.length ? { upgrades } : {}),
  };
}

function fromGameExport(data) {
  if (!data || typeof data !== 'object' || !data.tag || !Array.isArray(data.buildings) || !Array.isArray(data.units)) {
    throw new Error('This does not look like a Clash of Clans village export. It needs a tag, buildings, and units.');
  }
  const entries = (list, village = 'home', prefix = 'Item') => (list || []).flatMap((item) => {
    if (!item || !Number.isFinite(Number(item.data))) return [];
    const id = Number(item.data);
    const nameSpace = village === 'builderBase' ? 'builder' : 'home';
    const baseName = ITEM_NAMES[`${nameSpace}:${id}`] || `${prefix} ${id}`;
    const count = Math.max(1, Number(item.cnt) || 1);
    return [{
      name: baseName,
      dataId: id,
      level: Number(item.lvl) || 1,
      count,
      village,
      ...(Number(item.timer) > 0 ? { timer: Number(item.timer), timerEndsAt: ((Number(data.timestamp) || Date.now() / 1000) + Number(item.timer)) * 1000 } : {}),
    }];
  });
  const homeBuildings = [...entries(data.buildings, 'home', 'Building'), ...entries(data.traps, 'home', 'Trap')];
  const builderBuildings = [...entries(data.buildings2, 'builderBase', 'Builder building'), ...entries(data.traps2, 'builderBase', 'Builder trap')];
  return {
    tag: String(data.tag).startsWith('#') ? data.tag : `#${data.tag}`,
    name: 'Imported village', townHallLevel: homeBuildings.find((item) => item.name === 'Town Hall')?.level || 0,
    builderHallLevel: builderBuildings.find((item) => item.dataId === 1000034)?.level || 0,
    trophies: 0, expLevel: 0,
    buildings: [...homeBuildings, ...builderBuildings],
    heroes: [...entries(data.heroes, 'home', 'Hero'), ...entries(data.heroes2, 'builderBase', 'Hero')],
    troops: [...entries(data.units, 'home', 'Troop'), ...entries(data.siege_machines, 'home', 'Siege machine'), ...entries(data.units2, 'builderBase', 'Builder troop')],
    spells: entries(data.spells, 'home', 'Spell'), pets: entries(data.pets, 'home', 'Pet'),
    heroEquipment: entries(data.equipment, 'home', 'Equipment'), _imported: true,
  };
}

function ItemIcon({ item, type }) {
  const slug = item.name.toLowerCase().replace(/\./g, '').trim().replace(/\s+/g, '_');
  let imageUrl = '';
  if (type.toLowerCase().includes('hero')) imageUrl = `https://assets.clashk.ing/heroes/${slug}/icon.webp`;
  else if (type.toLowerCase().includes('troop')) imageUrl = `https://assets.clashk.ing/troops/${slug}/icon.webp`;
  else if (type === 'pets') imageUrl = `https://assets.clashk.ing/pets/${slug}/icon.webp`;
  else if (type === 'spells') imageUrl = `https://assets.clashk.ing/spells/${slug.endsWith('_spell') ? slug : `${slug}_spell`}.webp`;
  else if (type === 'equipment') imageUrl = `https://assets.clashk.ing/equipment/${slug}.webp`;
  else if (type.toLowerCase().includes('building')) imageUrl = `https://assets.clashk.ing/buildings/${item.village === 'builderBase' ? 'builder-base' : 'home-village'}/${slug}/level_${item.level}.webp`;
  return <div className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-neutral-100 text-lg dark:bg-neutral-800"><span className="absolute inset-0 grid place-items-center">{type.toLowerCase().includes('hero') ? '👑' : type === 'spells' ? '✨' : type.toLowerCase().includes('troop') ? '⚔️' : '🏗️'}</span>{imageUrl && <Image src={imageUrl} alt={item.name} fill sizes="44px" className="z-10 object-contain p-1" unoptimized onError={(event) => { event.currentTarget.style.display = 'none'; }} />}</div>;
}

export default function TrackPage() {
  const [tag, setTag] = useState('');
  const [player, setPlayer] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState('buildings');
  const [progress, setProgress] = useState({});
  const [hydrated, setHydrated] = useState(false);
  const [filter, setFilter] = useState('all');
  const [buildingGroupFilter, setBuildingGroupFilter] = useState('All');
  const [sortBy, setSortBy] = useState('default');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const [importMessage, setImportMessage] = useState('');
  const [exportMessage, setExportMessage] = useState('');
  const [exportScope, setExportScope] = useState('current');
  const [now, setNow] = useState(Date.now());
  const [savedAccounts, setSavedAccounts] = useState([]);
  const [calendarAccountTag, setCalendarAccountTag] = useState('');
  const [calendarHidden, setCalendarHidden] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [calendarSelectedDate, setCalendarSelectedDate] = useState(() => calendarDateKey(new Date()));

  useEffect(() => {
    try {
      setProgress(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
    } catch {
      setProgress({});
    }
    try {
      const storedAccounts = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '{}');
      const accounts = storedAccounts && typeof storedAccounts === 'object' ? storedAccounts : {};
      setSavedAccounts(Object.values(accounts));
      const storedVillage = JSON.parse(localStorage.getItem(IMPORT_KEY) || 'null');
      if (storedVillage?.tag) {
        const savedVillage = normalizeItemNames(storedVillage);
        localStorage.setItem(IMPORT_KEY, JSON.stringify(savedVillage));
        setPlayer(savedVillage);
        setTag(savedVillage.tag);
        accounts[tagKey(savedVillage.tag)] = savedVillage;
        localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
        setSavedAccounts(Object.values(accounts));
        setImportMessage(`Restored saved village ${savedVillage.tag}.`);
      } else if (Object.keys(accounts).length) {
        const activeTag = localStorage.getItem(`${ACCOUNTS_KEY}-active`);
        const active = accounts[activeTag] || Object.values(accounts)[0];
        const savedVillage = normalizeItemNames(active);
        setPlayer(savedVillage);
        setTag(savedVillage.tag);
        setImportMessage(`Restored saved village ${savedVillage.tag}.`);
      }
    } catch {
      localStorage.removeItem(IMPORT_KEY);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    setCalendarHidden(localStorage.getItem(CALENDAR_HIDDEN_KEY) === 'true');
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  }, [progress, hydrated]);

  useEffect(() => {
    if (!hydrated || !player?._imported || player.name !== 'Imported village') return undefined;
    let cancelled = false;
    getPlayerData(player.tag).then((result) => {
      const name = result?.data?.name;
      if (cancelled || !name) return;
      const namedVillage = { ...player, name };
      setPlayer((currentPlayer) => currentPlayer?.tag === player.tag ? namedVillage : currentPlayer);
      const storedAccounts = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '{}');
      const accounts = storedAccounts && typeof storedAccounts === 'object' ? storedAccounts : {};
      accounts[tagKey(player.tag)] = namedVillage;
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
      localStorage.setItem(IMPORT_KEY, JSON.stringify(namedVillage));
      setSavedAccounts(Object.values(accounts));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [player, hydrated]);

  useEffect(() => {
    const updateTime = () => setNow(Date.now());
    const interval = setInterval(updateTime, 1_000);
    window.addEventListener('focus', updateTime);
    document.addEventListener('visibilitychange', updateTime);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', updateTime);
      document.removeEventListener('visibilitychange', updateTime);
    };
  }, []);

  useEffect(() => {
    if (!sortMenuOpen && !accountMenuOpen) return undefined;
    const closeMenu = (event) => {
      if (event.key === 'Escape') {
        setSortMenuOpen(false);
        setAccountMenuOpen(false);
      }
      if (event.type === 'pointerdown') {
        if (!sortMenuRef.current?.contains(event.target)) setSortMenuOpen(false);
        if (!accountMenuRef.current?.contains(event.target)) setAccountMenuOpen(false);
      }
    };
    document.addEventListener('keydown', closeMenu);
    document.addEventListener('pointerdown', closeMenu);
    return () => {
      document.removeEventListener('keydown', closeMenu);
      document.removeEventListener('pointerdown', closeMenu);
    };
  }, [sortMenuOpen, accountMenuOpen]);

  const playerProgress = progress[tagKey(player?.tag)] || {};
  const lookup = useCallback(async (event) => {
    event.preventDefault();
    if (!tag.trim()) return;
    setLoading(true);
    setError('');
    setPlayer(null);
    try {
      const result = await getPlayerData(tag.trim());
      if (result.error) setError(result.error);
      else {
        const nextPlayer = normalizeItemNames(result.data);
        setPlayer(nextPlayer);
        const key = tagKey(nextPlayer.tag);
        const nextAccounts = { ...Object.fromEntries(savedAccounts.map((entry) => [tagKey(entry.tag), entry])), [key]: nextPlayer };
        localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(nextAccounts));
        localStorage.setItem(`${ACCOUNTS_KEY}-active`, key);
        setSavedAccounts(Object.values(nextAccounts));
      }
    } catch (e) {
      setError(e.message || 'Could not load player. Check the tag and try again.');
    } finally {
      setLoading(false);
    }
  }, [tag, savedAccounts]);

  const switchAccount = (account) => {
    const normalized = normalizeItemNames(account);
    setPlayer(normalized);
    setTag(normalized.tag);
    setCategory('buildings');
    setFilter('all');
    setError('');
    setImportMessage(`Switched to saved village ${normalized.tag}.`);
    localStorage.setItem(`${ACCOUNTS_KEY}-active`, tagKey(normalized.tag));
    if (normalized._imported) localStorage.setItem(IMPORT_KEY, JSON.stringify(normalized));
  };

  const importJson = async () => {
    setError('');
    setImportMessage('');
    try {
      if (!navigator.clipboard?.readText) throw new Error('Clipboard access is unavailable. Allow clipboard access in your browser and try again.');
      const imported = fromGameExport(JSON.parse(await navigator.clipboard.readText()));
      setPlayer(imported);
      setTag(imported.tag);
      localStorage.setItem(IMPORT_KEY, JSON.stringify(imported));
      const key = tagKey(imported.tag);
      const nextAccounts = { ...Object.fromEntries(savedAccounts.map((entry) => [tagKey(entry.tag), entry])), [key]: imported };
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(nextAccounts));
      localStorage.setItem(`${ACCOUNTS_KEY}-active`, key);
      setSavedAccounts(Object.values(nextAccounts));
      setCategory('buildings');
      setFilter('all');
      setImportMessage(`Imported village ${imported.tag}.`);
    } catch (e) {
      setError(e instanceof SyntaxError ? 'Clipboard does not contain valid game export JSON. Copy the export, then try again.' : e.message);
    }
  };

  const itemsByCategory = useMemo(() => getItems(player), [player]);
  const current = CATEGORIES.find((item) => item.id === category);
  const allCategoryItems = itemsByCategory[current?.key] || [];
  const items = category === 'buildings' && buildingGroupFilter !== 'All'
    ? allCategoryItems.filter((item) => buildingGroup(item) === buildingGroupFilter)
    : allCategoryItems;
  const itemMaxLevel = (item, group = category) => {
    const builder = group.startsWith('builder') || item.village === 'builderBase';
    return maxLevelAtHall(item, builder ? player?.builderHallLevel : player?.townHallLevel, builder ? 'builder' : 'home');
  };
  const itemStatus = (group, item) => {
    const cap = itemMaxLevel(item, group);
    if (cap && item.level >= cap) return 'complete';
    return playerProgress[`${group}:${item.name}:${item.level}`]?.status || (item.timerEndsAt > now ? 'upgrading' : 'not-started');
  };
  const exportAccounts = useMemo(() => {
    const accounts = new Map(savedAccounts.map((account) => [tagKey(account.tag), account]));
    if (player?.tag) accounts.set(tagKey(player.tag), player);
    return [...accounts.values()];
  }, [savedAccounts, player]);
  const botExport = useMemo(() => player ? {
    schema: 'clashofstats-tracker-v1',
    ...buildBotExport(player, playerProgress, now),
  } : null, [player, playerProgress, now]);
  const allAccountsExport = useMemo(() => ({
    schema: 'clashofstats-tracker-bundle-v1',
    accounts: exportAccounts.map((account) => ({
      schema: 'clashofstats-tracker-v1',
      ...buildBotExport(account, progress[tagKey(account.tag)] || {}, now),
    })),
  }), [exportAccounts, progress, now]);
  const selectedBotExport = exportScope === 'all' ? allAccountsExport : botExport;
  const botExportJson = useMemo(() => selectedBotExport ? JSON.stringify(selectedBotExport) : '', [selectedBotExport]);
  const botExportPreview = useMemo(() => selectedBotExport ? JSON.stringify(selectedBotExport, null, 2) : '', [selectedBotExport]);
  const copyBotExport = async () => {
    try {
      await navigator.clipboard.writeText(botExportJson);
      setExportMessage(exportScope === 'all'
        ? `JSON for ${exportAccounts.length} accounts copied to clipboard.`
        : 'Bot JSON copied to clipboard.');
    } catch {
      setExportMessage('Clipboard access failed. Open Preview JSON and copy it manually.');
    }
  };
  const filteredItems = items.filter((item) => {
    const status = itemStatus(category, item);
    return filter === 'all' || (filter === 'upgrading' && status === 'upgrading') || (filter === 'todo' && status !== 'complete') || (filter === 'complete' && status === 'complete');
  }).sort((a, b) => {
    const aCap = itemMaxLevel(a);
    const bCap = itemMaxLevel(b);
    if (sortBy === 'maxed') return Number(bCap > 0 && b.level >= bCap) - Number(aCap > 0 && a.level >= aCap) || a.name.localeCompare(b.name);
    if (sortBy === 'shortest') return (a.timerEndsAt && a.timerEndsAt > now ? a.timerEndsAt - now : Infinity) - (b.timerEndsAt && b.timerEndsAt > now ? b.timerEndsAt - now : Infinity) || a.name.localeCompare(b.name);
    if (sortBy === 'levels') return (aCap ? aCap - a.level : Infinity) - (bCap ? bCap - b.level : Infinity) || a.name.localeCompare(b.name);
    if (sortBy === 'name') return a.name.localeCompare(b.name) || a.level - b.level;
    return 0;
  });
  const completedCount = items.filter((item) => itemStatus(category, item) === 'complete').length;
  const maxedRows = items.flatMap((item) => {
    const maxLevel = itemMaxLevel(item);
    return maxLevel ? [{ item, maxLevel }] : [];
  });
  const maxedCount = maxedRows.reduce((count, row) => count + (row.item.level >= row.maxLevel ? row.item.count || 1 : 0), 0);
  const eligibleCount = maxedRows.reduce((count, row) => count + (row.item.count || 1), 0);
  const levelProgress = maxedRows.reduce((total, row) => total + Math.min(row.item.level || 0, row.maxLevel) * (row.item.count || 1), 0);
  const maxPossibleLevels = maxedRows.reduce((total, row) => total + row.maxLevel * (row.item.count || 1), 0);
  const progressPercent = category === 'buildings'
    ? (eligibleCount ? Math.round(maxedCount / eligibleCount * 100) : 0)
    : (maxPossibleLevels ? Math.round(levelProgress / maxPossibleLevels * 100) : 0);

  const calendarAccounts = useMemo(() => {
    const accounts = Object.fromEntries(savedAccounts.map((account) => [tagKey(account.tag), account]));
    if (player?.tag) accounts[tagKey(player.tag)] = player;
    return Object.values(accounts);
  }, [savedAccounts, player]);
  const calendarAccount = calendarAccounts.find((account) => tagKey(account.tag) === calendarAccountTag)
    || calendarAccounts.find((account) => tagKey(account.tag) === tagKey(player?.tag))
    || calendarAccounts[0]
    || null;
  const calendarUpgrades = useMemo(() => {
    const accountsToShow = calendarAccountTag === '__all__' ? calendarAccounts : calendarAccount ? [calendarAccount] : [];
    return accountsToShow.flatMap((account) => {
      const trackedProgress = progress[tagKey(account.tag)] || {};
      const playerItems = getItems(account);
      return CATEGORIES.flatMap((group) => (playerItems[group.key] || []).flatMap((item) => {
        const record = trackedProgress[`${group.id}:${item.name}:${item.level}`];
        const finishesAt = Number(item.timerEndsAt) || 0;
        const id = `${tagKey(account.tag)}:${group.id}:${item.name}:${item.level}`;
        if (finishesAt > 0 && finishesAt > now) return [{ id, name: item.name, group: group.label, level: item.level, finishesAt, estimated: false, account }];
        if (record?.status !== 'upgrading') return [];
        const markedAt = Number(record.updatedAt) || now;
        const estimatedFinish = finishesAt || markedAt + 7 * 24 * 60 * 60 * 1000;
        return estimatedFinish > now ? [{ id, name: item.name, group: group.label, level: item.level, finishesAt: estimatedFinish, estimated: true, account }] : [];
      }));
    });
  }, [calendarAccount, calendarAccounts, calendarAccountTag, progress, now]);
  const calendarDays = useMemo(() => {
    const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const offset = (firstDay.getDay() + 6) % 7;
    const count = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
    const total = Math.ceil((offset + count) / 7) * 7;
    return Array.from({ length: total }, (_, index) => {
      const day = index - offset + 1;
      return day > 0 && day <= count ? new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day) : null;
    });
  }, [calendarMonth]);
  const selectedCalendarUpgrades = calendarUpgrades.filter((upgrade) => calendarDateKey(new Date(upgrade.finishesAt)) === calendarSelectedDate);

  const setItemStatus = (item, status) => {
    const key = tagKey(player.tag);
    const itemKey = `${category}:${item.name}:${item.level}`;
    setProgress((old) => ({
      ...old,
      [key]: { ...(old[key] || {}), [itemKey]: { status, updatedAt: Date.now() } },
    }));
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 font-sans antialiased sm:px-6 sm:py-12">
      <header className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">Village tracker</h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">Plan upgrades and keep your village progress in one place.</p>
        </div>
        <span className="hidden rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900 sm:block">Saved on this device</span>
      </header>

      <form onSubmit={lookup} className="mb-2 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:p-5">
        <label htmlFor="player-tag" className="mb-2 block text-sm font-semibold text-neutral-800 dark:text-neutral-200">Find your village</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="player-tag" value={tag} onChange={(event) => setTag(event.target.value)} placeholder="Player tag, e.g. #2ABC123" className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 font-sans text-sm uppercase text-neutral-900 outline-none transition focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100" />
          <button disabled={loading || !tag.trim()} className="rounded-xl bg-neutral-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300">{loading ? 'Loading village…' : 'Load village'}</button>
        </div>
        <p className="mt-2 text-xs text-neutral-400">Progress is stored locally in this browser. Your village levels come from the Clash of Clans player profile.</p>
      </form>
      <section className="mb-5 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div><h2 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">Saved accounts</h2><p className="mt-1 text-xs text-neutral-500">Switch between villages saved on this device.</p></div>
          <span className="rounded-lg bg-neutral-100 px-2 py-1 text-[10px] font-medium text-neutral-500 dark:bg-neutral-800">{savedAccounts.length}</span>
        </div>
        {savedAccounts.length ? <div className="flex flex-wrap gap-2">{savedAccounts.map((account) => {
          const active = tagKey(player?.tag) === tagKey(account.tag);
          return <button key={tagKey(account.tag)} type="button" onClick={() => switchAccount(account)} aria-pressed={active} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${active ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900' : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800'}`}><span className="text-xs font-semibold">{account.name && account.name !== 'Imported village' ? account.name : `Village ${account.tag}`}</span><span className={`font-sans text-[10px] ${active ? 'opacity-70' : 'text-neutral-400'}`}>{account.tag}</span></button>;
        })}</div> : <p className="rounded-xl bg-neutral-50 px-3 py-2.5 text-xs text-neutral-400 dark:bg-neutral-950">Your loaded villages will appear here.</p>}
      </section>
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div><h2 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">Paste village JSON</h2><p className="mt-1 text-xs text-neutral-500">Copy your game export first. Imported village data is saved in this browser for next time.</p></div>
        <button type="button" onClick={importJson} className="shrink-0 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800">Paste from clipboard</button>
      </div>
      {importMessage && <p role="status" className="mb-4 text-xs font-medium text-emerald-600 dark:text-emerald-400">{importMessage}</p>}

      {error && <div role="alert" className="mb-5 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-600 dark:text-red-400">{error}</div>}

      {!player && !error && <section className="grid gap-3 sm:grid-cols-3">
        {[
          ['01', 'Load your village', 'Enter a player tag to pull your current home village levels.'],
          ['02', 'Plan your upgrades', 'Mark items as upgrading or filter down to what still needs work.'],
          ['03', 'Track your progress', 'Your status is saved automatically on this device.'],
        ].map(([number, title, description]) => <div key={number} className="rounded-2xl border border-neutral-200/80 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900/40"><span className="text-xs font-sans text-neutral-400">{number}</span><h2 className="mt-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">{title}</h2><p className="mt-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">{description}</p></div>)}
      </section>}

      {player && <>
        <section className="mb-5 rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900/50">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
            <div><h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Upgrade calendar</h2><p className="mt-1 text-xs text-neutral-500">See when tracked upgrades are expected to finish.</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <div ref={accountMenuRef} className="relative flex items-center gap-2 text-xs font-medium text-neutral-500"><span>Account</span><button type="button" onClick={() => setAccountMenuOpen((open) => !open)} aria-haspopup="listbox" aria-expanded={accountMenuOpen} aria-label="Account for upgrade calendar" className="inline-flex max-w-60 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-left text-xs text-neutral-800 shadow-sm transition hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-400/40 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"><span className="truncate">{calendarAccountTag === '__all__' ? 'All accounts' : `${calendarAccount?.name && calendarAccount.name !== 'Imported village' ? calendarAccount.name : `Village ${calendarAccount?.tag}`} · ${calendarAccount?.tag || ''}`}</span><svg className={`h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M5.22 7.22a.75.75 0 0 1 1.06 0L10 10.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 8.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" /></svg></button>{accountMenuOpen && <div role="listbox" aria-label="Calendar account" className="absolute right-0 top-full z-30 mt-2 max-h-64 w-64 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1.5 shadow-xl shadow-neutral-900/10 dark:border-neutral-700 dark:bg-neutral-900 dark:shadow-black/30"><button type="button" role="option" aria-selected={calendarAccountTag === '__all__'} onClick={() => { setCalendarAccountTag('__all__'); setAccountMenuOpen(false); }} className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs transition ${calendarAccountTag === '__all__' ? 'bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100' : 'text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-800/70'}`}><span>All accounts</span>{calendarAccountTag === '__all__' && <span aria-hidden="true">✓</span>}</button>{calendarAccounts.map((account) => {
                const key = tagKey(account.tag);
                const selected = calendarAccountTag === key || (!calendarAccountTag && key === tagKey(calendarAccount?.tag));
                return <button key={key} type="button" role="option" aria-selected={selected} onClick={() => { setCalendarAccountTag(key); setAccountMenuOpen(false); }} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-xs transition ${selected ? 'bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100' : 'text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-800/70'}`}><span className="min-w-0"><span className="block truncate">{account.name && account.name !== 'Imported village' ? account.name : `Village ${account.tag}`}</span><span className="mt-0.5 block font-sans text-[10px] text-neutral-400">{account.tag}</span></span>{selected && <span aria-hidden="true">✓</span>}</button>;
              })}</div>}</div>
              <button type="button" onClick={() => setCalendarHidden((hidden) => { const next = !hidden; localStorage.setItem(CALENDAR_HIDDEN_KEY, String(next)); return next; })} aria-expanded={!calendarHidden} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800">{calendarHidden ? 'Show calendar' : 'Hide calendar'}</button>
            </div>
          </div>
          {!calendarHidden && <>
          <div className="grid lg:grid-cols-[minmax(0,1.5fr)_minmax(220px,0.7fr)]">
            <div className="min-w-0 border-b border-neutral-100 dark:border-neutral-800 lg:border-b-0 lg:border-r">
              <div className="flex items-center justify-between px-4 py-3 sm:px-5"><h3 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3><div className="flex items-center gap-1"><button type="button" aria-label="Previous calendar month" onClick={() => { const next = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1); setCalendarMonth(next); setCalendarSelectedDate(calendarDateKey(next)); }} className="grid h-8 w-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">‹</button><button type="button" onClick={() => { const today = new Date(); setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setCalendarSelectedDate(calendarDateKey(today)); }} className="rounded-lg px-2 py-1.5 text-[10px] font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800">Today</button><button type="button" aria-label="Next calendar month" onClick={() => { const next = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1); setCalendarMonth(next); setCalendarSelectedDate(calendarDateKey(next)); }} className="grid h-8 w-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">›</button></div></div>
              <div className="grid grid-cols-7 border-y border-neutral-100 dark:border-neutral-800">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="py-2 text-center text-[9px] font-semibold uppercase tracking-wider text-neutral-400">{day}</div>)}</div>
              <div className="grid grid-cols-7">{calendarDays.map((date, index) => {
                if (!date) return <div key={`empty-${index}`} className="min-h-16 border-b border-r border-neutral-100 bg-neutral-50/50 dark:border-neutral-800 dark:bg-neutral-950/30 sm:min-h-20" />;
                const key = calendarDateKey(date);
                const dayUpgrades = calendarUpgrades.filter((upgrade) => calendarDateKey(new Date(upgrade.finishesAt)) === key);
                const selected = calendarSelectedDate === key;
                return <button key={key} type="button" onClick={() => setCalendarSelectedDate(key)} aria-pressed={selected} className={`min-h-16 border-b border-r border-neutral-100 p-1.5 text-left transition hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800/50 sm:min-h-20 sm:p-2 ${selected ? 'bg-neutral-50 dark:bg-neutral-800/40' : ''}`}><span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] ${key === calendarDateKey(new Date()) ? 'bg-neutral-900 font-bold text-white dark:bg-neutral-100 dark:text-neutral-900' : 'text-neutral-500 dark:text-neutral-400'}`}>{date.getDate()}</span><span className="mt-1 flex flex-col gap-0.5">{dayUpgrades.slice(0, 2).map((upgrade) => <span key={upgrade.id} className="truncate text-[9px] text-amber-700 dark:text-amber-300">{upgrade.name}</span>)}{dayUpgrades.length > 2 && <span className="text-[9px] text-neutral-400">+{dayUpgrades.length - 2} more</span>}</span></button>;
              })}</div>
            </div>
            <aside className="p-4 sm:p-5"><p className="text-[10px] font-semibold uppercase tracking-widest text-neutral-400">{calendarDateLabel(calendarSelectedDate, { weekday: 'long', month: 'long', day: 'numeric' })}</p><h3 className="mt-1 text-sm font-bold text-neutral-900 dark:text-neutral-100">{selectedCalendarUpgrades.length ? `${selectedCalendarUpgrades.length} upgrade${selectedCalendarUpgrades.length === 1 ? '' : 's'} finishing` : 'No upgrades finishing'}</h3>{selectedCalendarUpgrades.length ? <div className="mt-3 space-y-2">{selectedCalendarUpgrades.map((upgrade) => <article key={upgrade.id} className="rounded-xl border border-neutral-100 p-3 dark:border-neutral-800"><p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">{upgrade.name} <span className="font-normal text-neutral-400">Lv. {upgrade.level}</span></p><p className="mt-1 text-[10px] text-neutral-500">{upgrade.account.name && upgrade.account.name !== 'Imported village' ? upgrade.account.name : `Village ${upgrade.account.tag}`} · {upgrade.group} · {formatFinishDateTime(upgrade.finishesAt)}{upgrade.estimated ? ' · estimated' : ''}</p></article>)}</div> : <p className="mt-2 text-xs text-neutral-500">No tracked upgrade finish dates for this day.</p>}{calendarUpgrades.length === 0 && <p className="mt-4 rounded-lg bg-neutral-50 p-2.5 text-[10px] leading-relaxed text-neutral-500 dark:bg-neutral-950">Mark items as upgrading or import village data with timers to add them here.</p>}</aside>
          </div>
          </>}
        </section>
        <section className="mb-5 flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-center gap-3"><TownHallImage level={player.townHallLevel} /><div><h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{player.name === 'Imported village' ? `Village ${player.tag}` : player.name}</h2><p className="font-sans text-xs text-neutral-500">{player.tag}{player.clan ? ` · ${player.clan.name}` : ''}</p></div></div>
          <div className="grid grid-cols-3 gap-5 text-center sm:text-right"><div><div className="text-[10px] uppercase tracking-wider text-neutral-400">Town Hall</div><div className="mt-1 font-sans text-sm font-bold text-neutral-900 dark:text-neutral-100">TH {player.townHallLevel}</div></div><div><div className="text-[10px] uppercase tracking-wider text-neutral-400">Trophies</div><div className="mt-1 font-sans text-sm font-bold text-neutral-900 dark:text-neutral-100">{player.trophies?.toLocaleString()}</div></div><div><div className="text-[10px] uppercase tracking-wider text-neutral-400">Player level</div><div className="mt-1 font-sans text-sm font-bold text-neutral-900 dark:text-neutral-100">{player.expLevel}</div></div></div>
        </section>

        <section className="mb-5 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900/50 sm:p-5" aria-labelledby="bot-export-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 id="bot-export-heading" className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Export for Discord bot</h2><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Only items currently marked as upgrading are included. Choose the current village or bundle all {exportAccounts.length} saved accounts.</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 rounded-xl border border-neutral-200 px-3 py-2 dark:border-neutral-700"><span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400">Export</span><select value={exportScope} onChange={(event) => { setExportScope(event.target.value); setExportMessage(''); }} className="bg-transparent text-xs font-semibold text-neutral-800 outline-none dark:text-neutral-100"><option value="current">Current account</option><option value="all">All accounts ({exportAccounts.length})</option></select></label>
              <button type="button" onClick={copyBotExport} className="shrink-0 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300">{exportScope === 'all' ? 'Copy all JSON' : 'Copy JSON'}</button>
            </div>
          </div>
          {exportMessage && <p role="status" className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">{exportMessage}</p>}
          <details className="mt-3 border-t border-neutral-100 pt-3 dark:border-neutral-800"><summary className="cursor-pointer text-xs font-medium text-neutral-600 dark:text-neutral-300">Preview JSON format</summary><p className="mt-2 text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">The <code>upgrades</code> array includes only items marked as upgrading; finish times use Unix seconds when known. All accounts exports contain an <code>accounts</code> array.</p><pre className="mt-2 max-h-80 overflow-auto rounded-xl bg-neutral-50 p-3 font-mono text-[10px] leading-relaxed text-neutral-700 dark:bg-neutral-950 dark:text-neutral-300">{botExportPreview}</pre></details>
        </section>

        <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-neutral-200 bg-white p-2 dark:border-neutral-800 dark:bg-neutral-900/50">
            <p className="px-3 pb-2 pt-2 text-[10px] font-semibold uppercase tracking-widest text-neutral-400">Village</p>
            {CATEGORIES.map((item) => {
              const list = itemsByCategory[item.key] || [];
              const done = list.filter((entry) => itemStatus(item.id, entry) === 'complete').length;
              return <button key={item.id} onClick={() => setCategory(item.id)} className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition ${category === item.id ? 'bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100' : 'text-neutral-600 hover:bg-neutral-50 dark:text-neutral-400 dark:hover:bg-neutral-800/60'}`}><span className="flex items-center gap-2.5"><span>{item.icon}</span>{item.label}</span><span className="font-sans text-[10px] text-neutral-400">{done}/{list.length}</span></button>;
            })}
          </aside>

          <section className="min-w-0 rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900/50">
            <div className="border-b border-neutral-100 p-4 dark:border-neutral-800 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">{current?.label}</h2><p className="mt-1 text-xs text-neutral-500">{eligibleCount ? `${maxedCount} of ${eligibleCount} maxed for ${category.startsWith('builder') ? `BH ${player?.builderHallLevel}` : `TH ${player?.townHallLevel}`}${category === 'buildings' ? '' : ` · ${progressPercent}% level progress`}` : `${completedCount} of ${items.length} marked complete`}</p></div><div className="flex rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800">{[['all', 'All'], ['todo', 'To do'], ['upgrading', 'Upgrading'], ['complete', 'Done']].map(([id, label]) => <button key={id} onClick={() => setFilter(id)} className={`rounded-md px-2 py-1.5 text-[10px] font-medium transition sm:px-2.5 ${filter === id ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white' : 'text-neutral-500'}`}>{label}</button>)}</div></div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                {category === 'buildings' && <div className="flex flex-wrap gap-2" aria-label="Building category">{BUILDING_GROUPS.map((group) => {
                  const count = group === 'All' ? allCategoryItems.length : allCategoryItems.filter((item) => buildingGroup(item) === group).length;
                  return <button key={group} type="button" onClick={() => setBuildingGroupFilter(group)} aria-pressed={buildingGroupFilter === group} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${buildingGroupFilter === group ? 'border-neutral-800 bg-neutral-800 text-white dark:border-neutral-200 dark:bg-neutral-200 dark:text-neutral-900' : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'}`}>{group}<span className="ml-1.5 opacity-60">{count}</span></button>;
                })}</div>}
                <div ref={sortMenuRef} className="relative ml-auto">
                  <button type="button" onClick={() => setSortMenuOpen((value) => !value)} aria-haspopup="listbox" aria-expanded={sortMenuOpen} className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 shadow-sm transition hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-400/40 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"><svg className="h-3.5 w-3.5 text-neutral-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10m-7 5h4" /></svg><span className="text-neutral-400">Sort:</span><span>{SORT_OPTIONS.find(([value]) => value === sortBy)?.[1]}</span><svg className={`h-3.5 w-3.5 text-neutral-400 transition-transform ${sortMenuOpen ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
                  {sortMenuOpen && <div role="listbox" aria-label="Sort items" className="absolute right-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-xl border border-neutral-200 bg-white p-1.5 shadow-xl shadow-neutral-900/10 dark:border-neutral-700 dark:bg-neutral-900 dark:shadow-black/30">{SORT_OPTIONS.map(([value, label]) => <button key={value} type="button" role="option" aria-selected={sortBy === value} onClick={() => { setSortBy(value); setSortMenuOpen(false); }} className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs transition ${sortBy === value ? 'bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100' : 'text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-800/70'}`}><span>{label}</span>{sortBy === value && <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.2 7.26a1 1 0 0 1-1.42.003l-3.8-3.8A1 1 0 1 1 5.704 8.75l3.09 3.09 6.493-6.544a1 1 0 0 1 1.417-.006Z" clipRule="evenodd" /></svg>}</button>)}</div>}
                </div>
              </div>
              {eligibleCount > 0 ? <div className="mt-4 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progressPercent}%` }} /></div> : items.length > 0 && <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${Math.round(completedCount / items.length * 100)}%` }} /></div>}
            </div>

            {items.length === 0 ? <div className="p-10 text-center"><div className="text-2xl">🧭</div><p className="mt-2 text-sm font-medium text-neutral-700 dark:text-neutral-200">No {current?.label.toLowerCase()} found</p><p className="mt-1 text-xs text-neutral-400">This profile doesn’t include any data for this section.</p></div> : filteredItems.length === 0 ? <div className="p-10 text-center text-sm text-neutral-500">Nothing in this filter yet.</div> : <div className="divide-y divide-neutral-100 dark:divide-neutral-800">{filteredItems.map((item, index) => {
              const status = itemStatus(category, item);
              const statusStyle = status === 'complete' ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300' : status === 'upgrading' ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300' : 'border-neutral-200 bg-white text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300';
              const nextStatus = status === 'not-started' ? 'upgrading' : status === 'upgrading' ? 'complete' : 'not-started';
              const label = status === 'not-started' ? 'Not started' : status === 'upgrading' ? 'Upgrading' : 'Complete';
              const townHallCap = itemMaxLevel(item);
              const atTownHallMax = townHallCap > 0 && item.level >= townHallCap;
              return <div key={`${item.name}-${item.level}-${index}`} className="flex items-center gap-3 px-4 py-3 sm:px-5"><ItemIcon item={item} type={category} /><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">{item.name}{item.count > 1 ? <span className="ml-1.5 text-xs font-medium text-neutral-400">×{item.count}</span> : null}{atTownHallMax ? <span className="ml-2 rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">Max {category.startsWith('builder') ? `BH ${player?.builderHallLevel}` : `TH ${player?.townHallLevel}`}</span> : null}</div><div className="mt-0.5 text-xs text-neutral-500">Level <span className="font-sans font-semibold text-neutral-700 dark:text-neutral-300">{item.level ?? '—'}</span>{townHallCap ? <span className="text-neutral-400"> / {townHallCap}</span> : item.maxLevel ? <span className="text-neutral-400"> / {item.maxLevel}</span> : null}{item.timerEndsAt ? <span className={`ml-2 ${item.timerEndsAt > now ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{item.timerEndsAt > now ? `Time left: ${formatTimeLeft(item.timerEndsAt - now)} · Finishes ${formatFinishDateTime(item.timerEndsAt)}` : 'Upgrade complete'}</span> : null}</div></div><button onClick={() => setItemStatus(item, nextStatus)} disabled={atTownHallMax} aria-label={`${item.name}: ${label}${atTownHallMax ? ', maxed for current hall' : '; click to change status'}`} className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold transition hover:opacity-75 disabled:cursor-default disabled:opacity-75 sm:px-3 sm:text-xs ${statusStyle}`}>{status === 'complete' ? '✓ ' : status === 'upgrading' ? '↗ ' : ''}{label}</button></div>;
            })}</div>}
            <div className="flex items-center justify-between gap-3 border-t border-neutral-100 px-4 py-3 text-[10px] text-neutral-400 dark:border-neutral-800 sm:px-5"><span>Levels reflect the latest player profile data.</span><button onClick={() => setProgress((old) => ({ ...old, [tagKey(player.tag)]: {} }))} className="hover:text-neutral-700 dark:hover:text-neutral-200">Reset this village</button></div>
          </section>
        </div>
      </>}
    </main>
  );
}
