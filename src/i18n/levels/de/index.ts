/** What the levels are called and what is new about them. One file per package, see docs/levels.md. */
import type { LevelTexts } from '../types';
import { blades } from './blades';
import { bullettime } from './bullettime';
import { fire } from './fire';
import { guns } from './guns';
import { heavy } from './heavy';
import { hunt } from './hunt';
import { livewire } from './livewire';
import { pistol } from './pistol';
import { shields } from './shields';
import { springplate } from './springplate';
import { support } from './support';
import { sword } from './sword';
import { turret } from './turret';
import { undead } from './undead';
import { wires } from './wires';

export const levels: LevelTexts = { ...pistol, ...sword, ...turret, ...guns, ...heavy, ...shields, ...blades, ...fire, ...undead, ...hunt, ...support, ...springplate, ...bullettime, ...wires, ...livewire };
