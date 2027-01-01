import type { AbilityId, CharacterId } from '../content';
import { knight } from './knight';
import { ninja } from './ninja';
import { gunner } from './gunner';
import { builder } from './builder';
import { necromancer } from './necromancer';
import { hunter } from './hunter';
import { pyro } from './pyro';
import { vampire } from './vampire';
import { medic } from './medic';
import { livewire } from './livewire';
import type { Kit } from './types';

/** Characters without an entry only differ in numbers */
export const KITS: Partial<Record<CharacterId, Kit>> = { knight, ninja, gunner, builder, necromancer, hunter, pyro, vampire, medic, livewire };
export const FORMS: NonNullable<Kit['forms']> = Object.assign({}, ...Object.values(KITS).map((k) => k.forms)) as NonNullable<Kit['forms']>;
export const KIT_STEPS: NonNullable<Kit['steps']> = Object.assign({}, ...Object.values(KITS).map((k) => k.steps)) as NonNullable<Kit['steps']>;
export const KIT_TOOLS: NonNullable<Kit['tools']> = Object.assign({}, ...Object.values(KITS).map((k) => k.tools)) as NonNullable<Kit['tools']>;
/** What abilities do while they last */
export const KIT_LASTING = Object.values(KITS).flatMap((k) => (k.lasting ? [k.lasting] : []));
/** Abilities that are not part of sim.ts */
export const KIT_ABILITIES: Kit['abilities'] = Object.assign({}, ...Object.values(KITS).map((k) => k.abilities)) as Partial<Record<AbilityId, never>>;
export const KIT_RECASTS: NonNullable<Kit['recasts']> = Object.assign({}, ...Object.values(KITS).map((k) => k.recasts)) as NonNullable<Kit['recasts']>;
export const KIT_USABLE: NonNullable<Kit['usable']> = Object.assign({}, ...Object.values(KITS).map((k) => k.usable)) as NonNullable<Kit['usable']>;
export const KIT_ENDS: NonNullable<Kit['ends']> = Object.assign({}, ...Object.values(KITS).map((k) => k.ends)) as NonNullable<Kit['ends']>;
