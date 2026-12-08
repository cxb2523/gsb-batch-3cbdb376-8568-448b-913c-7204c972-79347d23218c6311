// Flame pillar. A seal writes itself in the paving round the standing stone, heats until it runs molten, and
// when she throws her arms up a column of fire stands on it. The column is the fluid simulation, driven upward.
import { SPELLS } from '../stage.js';
import { seg, rest, bell, light, flicker } from './kit.js';

export function pillar(S) {
  const B = SPELLS.pillar, { THREE, sim, TARGET, sat, ease } = S;
  const E = sim.emitters;
  const X = TARGET.x, Z = TARGET.z, RING = 1.75;
  const FIRE = [1.0, 0.52, 0.16], GOLD = [1.0, 0.7, 0.28];
  const BURN = B.spent - B.erupt;
  // how hard the column is blowing, 0..1
  const blow = (a) => ease(a / 0.12) * (1 - ease((a - (BURN - 0.3)) / 0.3));

  return {
    id: 'pillar', name: 'Flame Pillar', element: 'Fire', hue: '#ffb24a', dur: B.end,
    beats: [[0, 'She stands ready'], [B.seal, 'A seal writes itself round the stone'], [B.heat, 'It heats and runs molten'], [B.erupt, 'The pillar'], [B.spent, 'Spent: smoke and embers']],
    simFrom: B.heat, simOrigin: new THREE.Vector3(X, 0, Z),
    track: [
      rest(0), seg('Charged_Spell_Cast', 0.3, { from: 0.3 }), seg('Charged_Spell_Cast', 0.75, { from: 0.75, speed: 0.36, fade: 0 }),
      seg('Charged_Spell_Cast', 2.92, { from: 1.53, fade: 0 }), seg('Charged_Spell_Cast', 3.26, { from: 1.87, speed: 0.12, fade: 0 }),
      seg('Charged_Spell_Cast', 4.93, { from: 2.07, fade: 0 }), rest(5.4),
    ],
    enter() {
      S.bursts.set([
        { at: [X, 0.06, Z], t: B.heat + 0.3, n: 130, jitter: B.erupt - B.heat - 0.3, shell: RING + 0.1, flat: 1, speed: [0.2, 1.0], life: [0.6, 1.3], color: GOLD, dir: [0, 0, 0], grav: -3.2, drag: 1, size: 0.011, tail: 0.02, twinkle: 0.5 },
        { at: [X, 0.15, Z], t: B.erupt, n: 170, jitter: 0.03, shell: 0.8, flat: 1, speed: [3, 10], life: [0.4, 1.0], color: GOLD, dir: [0, 0, 0], up: 0.3, grav: 7, drag: 1.4, size: 0.016, tail: 0.035 },
        { at: [X, 0.5, Z], t: B.erupt, n: 520, jitter: BURN - 0.2, shell: 0.7, flat: 1, speed: [5, 15], life: [0.8, 1.9], color: FIRE, dir: [0, 1, 0], spread: 0.26, grav: 6, drag: 0.8, size: 0.016, tail: 0.04 },
        { at: [X, 4.6, Z], t: B.erupt + 1.0, n: 170, jitter: 2.4, shell: 2.3, speed: [0.2, 1.0], life: [2.0, 3.4], color: [1.0, 0.45, 0.1], dir: [0, 0, 0], grav: 1.5, drag: 1.5, size: 0.011, tail: 0.02, twinkle: 0.8, floor: 0.02 },
      ]);
      S.rings.set([
        { at: [X, 0.05, Z], t: B.erupt, life: 0.7, radius: 4.8, color: [1.3, 0.7, 0.25], width: 0.03, fill: 0.2 },
        { at: [X, 0.06, Z], t: B.erupt + 0.14, life: 0.5, radius: 3.0, color: [1.1, 0.5, 0.15], width: 0.025 },
      ]);
      S.dust.set(Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2 + 0.3;
        return { at: [X + Math.cos(a) * 1.5, 0.3, Z + Math.sin(a) * 1.5], t: B.erupt + 0.015 * i, vel: [Math.cos(a) * 3.0, 0.4, Math.sin(a) * 3.0], life: 2.4, size: [0.35, 1.2], warm: 1, dark: 0.5, rise: 0.25 };
      }));
    },
    sim(t) {
      const a = t - B.erupt, P = sim.P;
      const burning = a > 0 && a < BURN;
      P.soot.value = burning ? 0.05 : a < 0 ? 0.03 : 0.1; P.sootBurn.value = burning ? 0.04 : 0.03;
      P.dissipation.value = 0.5 + 2.0 * ease((a - BURN - 0.2) / 1.0);
      if (a < 0) {
        // before it blows, small flames run round the molten seal
        const k = ease((t - B.heat - 0.25) / 0.6);
        for (let i = 0; i < 2; i++) {
          const e = E[1 + i], ang = t * 9.5 + i * Math.PI;
          e.pos.value.set(X + Math.cos(ang) * RING, 0.2, Z + Math.sin(ang) * RING); e.rad.value = 0.32; e.rough.value = 0.7;
          e.fuel.value = 6 * k; e.temp.value = 7 * k; e.dens.value = 0.01;
        }
        return;
      }
      const pw = blow(a) * (0.86 + 0.14 * Math.sin(t * 23));
      if (pw > 0.001) {
        const set = (e, y, rad, fuel, temp, up, wob) => {
          e.pos.value.set(X + Math.sin(t * 5.1 + y) * wob, y, Z + Math.cos(t * 4.3 + y) * wob); e.rad.value = rad; e.rough.value = 0.8;
          e.fuel.value = fuel * pw; e.temp.value = temp * pw; e.dens.value = 0.02 * pw; e.up.value = up * pw;
        };
        set(E[0], 0.7, 1.1, 14, 10, 58, 0.05);
        set(E[1], 2.5, 0.85, 8, 7, 74, 0.14);
        set(E[2], 4.5, 0.75, 4, 4, 62, 0.26);
        if (a < 0.15) E[0].push.value = 46;
      } else if (a < BURN + 0.5) {
        const e = E[0];
        e.pos.value.set(X, 0.5, Z); e.rad.value = 1.0; e.rough.value = 0.9; e.dens.value = 0.25; e.temp.value = 0.6;
      }
    },
    update(t) {
      const a = t - B.erupt;
      const out = 1 - ease((t - (B.end - 0.6)) / 0.45);
      const R = S.rune.U;
      const heat = ease((t - B.heat) / 0.9), molten = ease((t - (B.heat + 0.75)) / 0.5);
      const cool = ease((a - BURN - 0.2) / 2.0);
      R.draw.value = ease((t - B.seal) / 1.15) * 1.05;
      R.heat.value = heat; R.molten.value = molten; R.cool.value = cool;
      R.scorch.value = Math.max(heat * 0.5, ease(a / 1.0)) * out;
      R.power.value = (1 + 1.3 * bell(a, 0.05, 0.25)) * out;
      const pw = a > 0 ? blow(a) : 0;
      const fl = 0.85 + 0.15 * flicker(t, 21);

      const chalk = sat((t - B.seal) / 0.8) * (1 - heat);
      const seal = (2 * chalk + 10 * heat * (1 - molten) + 26 * molten * (1 - cool)) * out;
      light(S.lightB, X + 0.5, 0.6, Z + 0.8, [0.36 + 0.64 * heat, 0.6 - 0.15 * heat, 1.0 - 0.9 * heat], seal * fl);
      light(S.lightA, X - 0.3, 2.3, Z + 1.0, FIRE, (520 * pw + 40 * (a > 0 ? 1 - cool : 0) * (1 - pw)) * fl * out);
      light(S.lightC, X, 5.8, Z + 0.6, GOLD, 260 * pw * fl);
      if (a > 0) S.glows.add(S.v0.set(X, 1.0, Z + 0.4), 9, GOLD, 2.6 * bell(a, 0.03, 0.12), { halo: 0.7, core: 0.5 });

      const T = S.target;
      T.U.hit.value.set(X, 1.2, Z); T.U.reach.value = 3.0;
      T.U.heat.value = (0.25 * molten + 1.5 * pw + (a > 0 ? 0.9 * Math.exp(-Math.max(0, a - BURN) / 1.5) * (1 - pw) : 0)) * out;
      T.U.scorch.value = ease((a - 0.3) / 1.2) * out;
      S.marks.burn(0, X, Z, 2.5, ease((a - 0.2) / 1.0) * out, a > 0 ? Math.exp(-Math.max(0, a - BURN) / 1.4) : 0);
      S.lamps.U.gutter.value = 0.7 * pw;
      S.dim = 1 - 0.5 * heat * (1 - ease((a - BURN - 0.3) / 1.2));
      S.shake.x += Math.sin(t * 61) * 0.012 * pw; S.shake.y += Math.sin(t * 83) * 0.01 * pw;
      S.kick(a, 1.0); S.pop(a, 0.2);
    },
  };
}
