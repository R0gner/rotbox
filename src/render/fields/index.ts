/** How the themes look, one file for each. Their rules are in src/sim/fields/. */
import type { ThemeId } from '../../sim/fields';
import { forest } from './forest';
import { graveyard } from './graveyard';
import { supermarket } from './supermarket';
import type { Paints } from './tools';
import { underground } from './underground';
import { yard } from './yard';

export const LOOKS: Record<ThemeId, Paints> = { yard, graveyard, supermarket, forest, underground };
