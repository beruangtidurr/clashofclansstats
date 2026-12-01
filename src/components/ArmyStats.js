'use client';

import { useMemo } from 'react';
import Image from 'next/image';
import { getBattleArmy } from './BattleHistory';
import { getTroopImageUrl } from './TroopIcon';
import HeroIcon from './HeroIcon';
import EquipmentIcon from './EquipmentIcon';

// Housing space by troop, from current Clash of Clans unit data.
const HOUSING_SPACE = {
  Barbarian: 1, Archer: 1, Goblin: 1, 'Wall Breaker': 2, Balloon: 5, Wizard: 4,
  Healer: 14, Dragon: 20, 'P.E.K.K.A': 25, 'Baby Dragon': 10, Minion: 2,
  'Hog Rider': 5, Valkyrie: 8, Golem: 30, Witch: 12, 'Lava Hound': 30,
  Bowler: 6, Miner: 6, 'Ice Golem': 15, 'Electro Dragon': 30, Yeti: 18,
  'Dragon Rider': 25, Headhunter: 6, 'Electro Titan': 32, 'Root Rider': 20,
  Druid: 16, 'Apprentice Warden': 20, Thrower: 16, Furnace: 18,
  'Meteor Golem': 40,
  'Super Barbarian': 5, 'Super Archer': 12, 'Super Wall Breaker': 8,
  'Super Giant': 10, 'Sneaky Goblin': 3, 'Super Miner': 24,
  'Rocket Balloon': 8, 'Inferno Dragon': 15, 'Super Valkyrie': 20,
  'Super Witch': 40, 'Ice Hound': 40, 'Super Bowler': 30,
  'Super Dragon': 40, 'Super Wizard': 10, 'Super Minion': 12,
  'Super Hog Rider': 12, 'Super Yeti': 35,
};

function armyDetails(battle) {
  const army = getBattleArmy(battle);
  const order = { siege: 1, clanCastle: 2, clanCastleSpell: 2 };
  const units = [...army.units].sort((a, b) => {
    return (order[a.type] ?? 0) - (order[b.type] ?? 0) || `${a.type}-${a.name}`.localeCompare(`${b.type}-${b.name}`);
  });
  const heroes = army.heroLoadouts.length
    ? army.heroLoadouts.map(({ hero, pet, equipment }) => ({ name: hero.name, level: hero.level, pet, equipment: equipment.map((item) => item.name).sort() }))
    : army.heroes.map((hero) => ({ name: hero.name, level: hero.level }));
  const troopHousing = new Map();
  units.filter((unit) => unit.type === 'troop').forEach((unit) => {
    const housingSpace = HOUSING_SPACE[unit.name];
    if (housingSpace) troopHousing.set(unit.name, (troopHousing.get(unit.name) || 0) + housingSpace * (Number(unit.quantity) || 1));
  });
  const leadingTroop = [...troopHousing.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || null;
  if (!units.length && !heroes.length && !army.heroEquipment.length) return null;

  const fingerprint = JSON.stringify({
    units: units.map(({ name, type, quantity }) => [name, type, quantity]),
    heroes,
    equipment: army.heroEquipment.map((item) => item.name).sort(),
  });
  return {
    fingerprint,
    units,
    heroes,
    equipment: army.heroLoadouts.length ? [] : army.heroEquipment,
    name: leadingTroop?.[0] || 'Army composition',
    leadingTroopHousing: leadingTroop?.[1] || 0,
  };
}

function UnitIcons({ units }) {
  return <div className="flex flex-wrap items-center gap-1">{units.map((unit, index) => <span key={`${unit.type}-${unit.name}-${index}`} title={`${unit.quantity} × ${unit.name}`} className="group relative h-10 w-10 rounded-md bg-neutral-800/70">
    <Image src={getTroopImageUrl(unit.name, unit.type === 'spell' || unit.type === 'clanCastleSpell' ? 'spell' : 'troop')} alt={unit.name} fill sizes="40px" className="object-contain transition-transform duration-200 group-hover:scale-105" unoptimized />
    {unit.quantity > 1 && <span className="absolute bottom-0 right-0 rounded-tl bg-black/75 px-1 text-[9px] font-semibold text-white">{unit.quantity}×</span>}
    <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-xs text-neutral-800 shadow-md group-hover:block dark:bg-neutral-100">{unit.name}</span>
  </span>)}</div>;
}

function ArmyComposition({ units, heroes, equipment }) {
  const armyUnits = units.filter((unit) => !['siege', 'clanCastle', 'clanCastleSpell'].includes(unit.type));
  const siegeUnits = units.filter((unit) => unit.type === 'siege');
  const clanCastleContents = units.filter((unit) => ['clanCastle', 'clanCastleSpell'].includes(unit.type));
  const orderedUnits = [...armyUnits, ...siegeUnits, ...clanCastleContents];
  return <div className="space-y-2">
    {heroes.length > 0 && <div className="flex flex-wrap items-center gap-1.5">{heroes.map((hero, index) => {
      const companions = [...(hero.pet ? [{ name: hero.pet, type: 'pet' }] : []), ...(hero.equipment || []).map((name) => ({ name, type: 'equipment' }))];
      return <div key={`${hero.name}-${index}`} className="flex items-center gap-1">
        <HeroIcon name={hero.name} level={hero.level || 1} showLevel={false} plain size="large" />
        {companions.length > 0 && <div className="grid h-10 w-10 grid-cols-2 grid-rows-2 place-items-center gap-0">
          {companions.map((companion, companionIndex) => companion.type === 'pet'
            ? <div key={`${companion.name}-${companionIndex}`} className="group relative col-span-2 row-span-1 h-5 w-10" title={companion.name}><Image src={getTroopImageUrl(companion.name, 'pet')} alt={companion.name} fill sizes="40px" className="object-cover transition-transform duration-200 group-hover:scale-105" unoptimized /><span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-xs text-neutral-800 shadow-md group-hover:block dark:bg-neutral-100">{companion.name}</span></div>
            : <EquipmentIcon key={`${companion.name}-${companionIndex}`} name={companion.name} plain showLevel={false} compact compactSize="block" />)}
        </div>}
      </div>;
    })}</div>}
    {equipment.length > 0 && <div className="flex flex-wrap items-center gap-1">{equipment.map((gear, index) => <EquipmentIcon key={`${gear.name}-${index}`} name={gear.name} level={gear.level || 1} plain showLevel={false} compact />)}</div>}
    {orderedUnits.length > 0 && <UnitIcons units={orderedUnits} />}
  </div>;
}

export default function ArmyStats({ battles, loading, error }) {
  const stats = useMemo(() => {
    const groups = new Map();
    (Array.isArray(battles) ? battles : []).filter((battle) => battle.isAttack === true).forEach((battle) => {
      const army = armyDetails(battle);
      if (!army) return;
      const group = groups.get(army.fingerprint) || { ...army, count: 0, stars: 0, destruction: 0, triples: 0 };
      group.count += 1;
      group.stars += Number(battle.stars) || 0;
      group.destruction += Number(battle.destructionPercentage) || 0;
      if (Number(battle.stars) === 3) group.triples += 1;
      groups.set(army.fingerprint, group);
    });
    return [...groups.values()].sort((a, b) => b.count - a.count || b.stars / b.count - a.stars / a.count);
  }, [battles]);

  if (loading) return <div className="py-10 text-center text-sm text-neutral-500">Loading army stats…</div>;
  if (error) return <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600 dark:text-red-400">{error}</div>;
  if (!stats.length) return <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center dark:border-neutral-800 dark:bg-neutral-900/40"><h3 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">No army stats available</h3><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Recent attacks need to include an army composition or share code before they can be grouped here.</p></div>;

  return <section className="mx-auto w-full max-w-3xl" aria-label="Statistics by army">
    <div className="mb-4"><h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">Performance by army</h2><p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Attacks with the same recorded army are grouped together.</p></div>
    <div className="space-y-2.5">{stats.map((army) => <article key={army.fingerprint} className="rounded-xl border border-neutral-200/60 bg-neutral-50/50 p-4 dark:border-neutral-800/70 dark:bg-[#2b2e36]">
      <div className="mb-3 flex items-start justify-between gap-3"><div><div className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{army.name}<span className="ml-2 text-xs font-normal text-neutral-500 dark:text-neutral-400">used {army.count} {army.count === 1 ? 'time' : 'times'}</span></div>{army.leadingTroopHousing > 0 && <div className="mt-0.5 text-[10px] text-neutral-500 dark:text-neutral-400">{army.leadingTroopHousing} housing space</div>}</div><div className="shrink-0 text-right"><div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100"><span className="text-amber-400">{(army.stars / army.count).toFixed(2)} ★</span><span className="ml-1">· {Math.round(army.destruction / army.count)}%</span></div><div className="text-xs text-neutral-500 dark:text-neutral-400">Average result</div></div></div>
      <div className="mb-3"><ArmyComposition units={army.units} heroes={army.heroes} equipment={army.equipment} /></div>
      <div className="border-t border-neutral-200/60 pt-3 text-[11px] dark:border-neutral-700/70"><span className="text-neutral-500 dark:text-neutral-400">Three-star rate <strong className="ml-1 font-semibold text-neutral-800 dark:text-neutral-200">{Math.round(army.triples / army.count * 100)}%</strong></span></div>
    </article>)}</div>
  </section>;
}
