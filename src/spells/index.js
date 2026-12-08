// The pack: one maker per spell. Each takes the stage and returns the spell (see main.js for what it must have).
import { fireball } from './fireball.js';
import { pillar } from './pillar.js';
import { lightning } from './lightning.js';
import { spikes } from './spikes.js';
import { ice } from './ice.js';
import { meteor } from './meteor.js';
import { missiles } from './missiles.js';
import { blades } from './blades.js';

export const SPELL_MAKERS = { fireball, pillar, lightning, spikes, ice, meteor, missiles, blades };
