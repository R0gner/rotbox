/** The two pages of the card of a character: what one needs to choose, and what one wants to know exactly. No DOM in here. */
import { t } from './i18n';
import { icon } from './icons';
import { about, carries, partsOf, starter, statTotal, type Owner } from './info';
import { num } from './markup';
import { BASE_STATS, CHARACTERS, weapon, type AbilityId, type CharacterId, type Stats } from './sim/content';
import { STAT_GROUPS, weaponPower } from './statinfo';
import { words } from './words';

/** So many values stand next to a thing in the details, the info box has all of them */
const MOST = 3;

/** Damage per second of the stronger of the two weapons they start with */
function hits(id: CharacterId): number {
  const { weapons, stats } = starter(id);
  return Math.max(...weapons.filter((w) => !['shield', 'tool'].includes(weapon(w.id).kind)).map((w) => weaponPower(w.id, 1, stats).dps));
}
/** What tells characters apart at a glance, the same for everybody. share: how much of the highest it is. */
const COMPARED: readonly { label: () => string; of: (id: CharacterId) => number; text: (v: number, id: CharacterId) => string }[] = [
  { label: () => t.catalogue.values.health, of: (id) => starter(id).stats.maxHp, text: (v) => num(v) },
  { label: () => t.stats.speed, of: (id) => 100 + starter(id).stats.speed, text: (v) => statTotal('speed', v - 100) },
  { label: () => t.catalogue.values.dps, of: hits, text: (v) => num(v, 0) },
];
const highest = COMPARED.map(({ of }) => Math.max(...(Object.keys(CHARACTERS) as CharacterId[]).map(of)));

/** Who that is at a glance: one line, strengths and weaknesses, what they start with and three values */
export function overviewPage(id: CharacterId, seat: number, arena: boolean): string {
  const c = CHARACTERS[id], self = about('character', id, seat), { desc, plus, minus } = words(arena).characters[id], passive = words(arena).passives[c.passive];
  const thing = (info: string, picture: string, name: string) => `<span${info}>${picture}<span>${name}</span></span>`;
  const compared = COMPARED.map(({ label, of, text }, i) => `<span>${label()} <b>${text(of(id), id)}</b><i style="--share:${(of(id) / highest[i]!).toFixed(3)}"></i></span>`);
  return `<div class="intro"${self}><em class="portrait">${icon('character', id)}</em><div><p>${desc}</p>
      <ul>${plus.map((s) => `<li class="pos">+ ${s}</li>`).join('')}${minus.map((s) => `<li class="neg">− ${s}</li>`).join('')}</ul></div></div>
    <div class="things"><div class="gear">${c.weapons.map((w) => thing(about('weapon', w, seat), icon('weapon', w), t.weapons[w].name)).join('')}</div>
    <div class="kit">${c.abilities.map((a) => thing(about('ability', a, seat), icon('ability', a), t.abilities[a].name)).join('')}</div></div>
    <div class="passive"${about('passive', c.passive, seat)}>${icon('passive', c.passive)}<p><b>${passive.name}</b> <span>${passive.short}</span></p></div>
    <div class="compared">${compared.join('')}</div>`;
}

const values = (all: readonly (readonly [string, string])[]) => (all.length ? `<div class="values">${all.map(([label, value]) => `<span>${label} <b>${value}</b></span>`).join('')}</div>` : '');

/** Everything they start with and how it works, one below the other. The words and values are those of the info box. */
export function detailPage(id: CharacterId, seat: number, arena: boolean, owner: Owner | null): string {
  const c = CHARACTERS[id], own = owner ?? { gear: starter(id), wave: 0 };
  const thing = (kind: 'weapon' | 'ability' | 'passive', what: string, role: string) => {
    const { picture = '', name = '', key = '', desc = '', rows = [] } = partsOf(kind, what, own);
    const short = kind === 'ability' ? `<p><strong>${words(arena).abilities[what as AbilityId].short}</strong></p>` : '';
    return `<section><header${about(kind, what, seat)}>${picture}<span><b>${name}</b><small>${role}</small></span>${key}</header>${short}<p>${desc}</p>${values(rows.slice(0, kind === 'ability' ? MOST + 1 : MOST))}</section>`;
  };
  const roles = [t.actions.primary, t.actions.secondary], { stats } = starter(id), said = words(arena).stats;
  const different = STAT_GROUPS.flat().filter((k) => stats[k] !== BASE_STATS[k]);
  const stat = (k: keyof Stats): [string, string] => [said[k], `<i class="${stats[k] < BASE_STATS[k] ? 'neg' : 'pos'}">${statTotal(k, stats[k])}</i>`];
  return `${c.weapons.map((w, i) => thing('weapon', w, roles[i]!)).join('')}${c.abilities.map((a, i) => thing('ability', a, i ? t.actions.ability2 : t.actions.ability1)).join('')}${thing('passive', c.passive, t.lab.show.passive)}
    ${different.length ? `<section><h4${about('character', id, seat)}>${t.setup.different}</h4>${values(different.map(stat))}</section>` : ''}
    <section><h4>${t.catalogue.carries}</h4>${carries(id).map(([label, what]) => `<p>${label ? `${label}: ` : ''}${what}</p>`).join('')}</section>`;
}
