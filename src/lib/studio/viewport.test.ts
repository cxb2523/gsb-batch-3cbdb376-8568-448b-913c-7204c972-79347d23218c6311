import { describe, expect, it } from 'vitest';
import {
	CUTAWAY_FRACTION,
	EYE_HEIGHT_M,
	computeViewBounds,
	levelCutHeightM,
	levelRenderSpecs,
	levelSlabThicknessM,
	orbitRadiusForBounds,
	walkthroughEyeY
} from './viewport.js';
import { DEFAULT_CEILING_HEIGHT_M, DEFAULT_SLAB_THICKNESS_M } from '#lib/cad/levels.js';
import { computePlan } from '#lib/cad/geometry.js';
import type { FloorLevel, FloorPlan, Wall } from '#lib/cad/types.js';

function wall(id: string, x1: number, y1: number, x2: number, y2: number, exterior = true): Wall {
	return { id, x1, y1, x2, y2, thickness: 0.1524, height: DEFAULT_CEILING_HEIGHT_M, exterior, material: 'drywall' };
}

function level(id: string, elevationM: number, walls: Wall[], ceiling = DEFAULT_CEILING_HEIGHT_M, slab = DEFAULT_SLAB_THICKNESS_M): FloorLevel {
	return {
		id,
		name: id,
		elevationM,
		slabThicknessM: slab,
		ceilingHeightM: ceiling,
		walls,
		openings: [],
		fixtures: [],
		rooms: [],
		dimensions: [],
		annotations: [],
		underlay: null
	};
}

function planWith(walls: Wall[]): FloorPlan {
	return {
		version: 1,
		id: 'p',
		name: 'P',
		units: 'imperial',
		scale: '1/4"=1\'',
		sheetSize: 'tabloid',
		projectMeta: {
			address: '',
			clientName: '',
			drawnBy: '',
			firmName: '',
			sheetNumber: 'A1.0',
			revision: '',
			date: '',
			notes: '',
			northAngleDeg: 0
		},
		walls,
		openings: [],
		fixtures: [],
		rooms: [],
		dimensions: [],
		annotations: [],
		underlay: null,
		layers: {
			walls: true,
			openings: true,
			fixtures: true,
			dimensions: true,
			rooms: true,
			annotations: true,
			glow: false,
			grid: true,
			underlay: true
		} as never
	};
}

const shell = [
	wall('n', 0, 0, 10, 0),
	wall('e', 10, 0, 10, 8),
	wall('s', 10, 8, 0, 8),
	wall('w', 0, 8, 0, 0)
];

describe('level cut heights', () => {
	it('derives the cut height from each level ceiling height, not a global constant', () => {
		expect(levelCutHeightM(DEFAULT_CEILING_HEIGHT_M)).toBeCloseTo(DEFAULT_CEILING_HEIGHT_M * CUTAWAY_FRACTION, 6);
		expect(levelCutHeightM(3.2)).toBeCloseTo(3.2 * CUTAWAY_FRACTION, 6);
		// Invalid / missing ceiling falls back to the architectural default.
		expect(levelCutHeightM(0)).toBeCloseTo(DEFAULT_CEILING_HEIGHT_M * CUTAWAY_FRACTION, 6);
		expect(levelCutHeightM(Number.NaN)).toBeCloseTo(DEFAULT_CEILING_HEIGHT_M * CUTAWAY_FRACTION, 6);
	});

	it('falls back to the default slab thickness for invalid values', () => {
		expect(levelSlabThicknessM(0.2)).toBe(0.2);
		expect(levelSlabThicknessM(0)).toBe(DEFAULT_SLAB_THICKNESS_M);
		expect(levelSlabThicknessM(Number.NaN)).toBe(DEFAULT_SLAB_THICKNESS_M);
	});
});

describe('levelRenderSpecs', () => {
	const levels = [level('level_1', 0, shell), level('level_2', 2.9972, shell, 3.2, 0.3), level('level_3', 6.4972, shell)];

	it('stacks each floor at its own elevation with an independent cut height', () => {
		const specs = levelRenderSpecs(levels, 'level_1', true);
		expect(specs.map((s) => s.levelId)).toEqual(['level_1', 'level_2', 'level_3']);
		expect(specs[0].elevationM).toBe(0);
		expect(specs[1].elevationM).toBeCloseTo(2.9972, 6);
		expect(specs[2].elevationM).toBeCloseTo(6.4972, 6);
		expect(specs[0].cutHeightM).toBeCloseTo(DEFAULT_CEILING_HEIGHT_M * CUTAWAY_FRACTION, 6);
		expect(specs[1].cutHeightM).toBeCloseTo(3.2 * CUTAWAY_FRACTION, 6);
	});

	it('anchors upper-floor slabs to that floor elevation and never slab the ground floor', () => {
		const specs = levelRenderSpecs(levels, 'level_1', true);
		expect(specs[0].slab).toBeUndefined();
		// Level 2 slab sits directly under its own floor (2.9972 - 0.3 .. 2.9972).
		expect(specs[1].slab!.topY).toBeCloseTo(2.9972, 6);
		expect(specs[1].slab!.bottomY).toBeCloseTo(2.9972 - 0.3, 6);
		expect(specs[2].slab!.topY).toBeCloseTo(6.4972, 6);
	});

	it('renders only the active floor at y=0 in Current Floor scope', () => {
		const specs = levelRenderSpecs(levels, 'level_2', false);
		expect(specs).toHaveLength(1);
		expect(specs[0].levelId).toBe('level_2');
		expect(specs[0].elevationM).toBe(0);
		expect(specs[0].slab).toBeUndefined();
		// Still uses that floor's own ceiling height.
		expect(specs[0].cutHeightM).toBeCloseTo(3.2 * CUTAWAY_FRACTION, 6);
	});

	it('reports no slabs for a single-floor plan rendered in All Floors scope', () => {
		const specs = levelRenderSpecs([levels[0]], 'level_1', true);
		expect(specs).toHaveLength(1);
		expect(specs[0].slab).toBeUndefined();
	});
});

describe('computeViewBounds', () => {
	const l1 = level('level_1', 0, shell);
	const l2 = level('level_2', 2.9972, [wall('n2', 0, 0, 6, 0), wall('e2', 6, 0, 6, 5), wall('s2', 6, 5, 0, 5), wall('w2', 0, 5, 0, 0)]);
	const levels = [l1, l2];
	const activeComputed = computePlan(planWith(l1.walls));

	it('frames the whole building union in All Floors scope', () => {
		const b = computeViewBounds({ levels, activeLevel: l1, activeComputed, scope: 'all', isMultiLevel: true });
		expect(b.minX).toBeCloseTo(0);
		expect(b.maxX).toBeCloseTo(10);
		expect(b.maxZ).toBeCloseTo(8);
		expect(b.stackedHeight).toBeCloseTo(2.9972 + DEFAULT_CEILING_HEIGHT_M, 6);
	});

	it('frames only the active floor (not the union) in Current Floor scope', () => {
		const b = computeViewBounds({ levels, activeLevel: l1, activeComputed, scope: 'current', isMultiLevel: true });
		expect(b.maxX).toBeCloseTo(10);
		expect(b.maxZ).toBeCloseTo(8);
		expect(b.stackedHeight).toBeCloseTo(DEFAULT_CEILING_HEIGHT_M, 6);
		expect(b.centerY).toBeCloseTo(DEFAULT_CEILING_HEIGHT_M * 0.45, 6);
	});

	it('frames the upper floor on its own footprint when it is active', () => {
		const l2Computed = computePlan(planWith(l2.walls));
		const bAll = computeViewBounds({ levels, activeLevel: l2, activeComputed: l2Computed, scope: 'all', isMultiLevel: true });
		const bCur = computeViewBounds({ levels, activeLevel: l2, activeComputed: l2Computed, scope: 'current', isMultiLevel: true });
		// L2 is smaller (6 x 5) than the L1 shell (10 x 8), so it must reframe tighter.
		expect(bCur.maxX).toBeCloseTo(6);
		expect(bCur.maxZ).toBeCloseTo(5);
		expect(orbitRadiusForBounds(bCur)).toBeLessThan(orbitRadiusForBounds(bAll));
	});

	it('keeps single-floor plans on their own bounds regardless of scope', () => {
		const b = computeViewBounds({ levels: [l1], activeLevel: l1, activeComputed, scope: 'all', isMultiLevel: false });
		expect(b.stackedHeight).toBe(0);
		expect(b.centerX).toBeCloseTo(5);
	});
});

describe('walkthroughEyeY', () => {
	it('places the camera inside the active floor of a stacked building', () => {
		expect(walkthroughEyeY(2.9972, 'all', true)).toBeCloseTo(2.9972 + EYE_HEIGHT_M, 6);
		// Basement active floor -> eye height is below grade, inside that storey.
		expect(walkthroughEyeY(-2.9972, 'all', true)).toBeCloseTo(-2.9972 + EYE_HEIGHT_M, 6);
	});

	it('stays at ground-relative eye height in Current Floor scope and single-floor plans', () => {
		expect(walkthroughEyeY(2.9972, 'current', true)).toBeCloseTo(EYE_HEIGHT_M, 6);
		expect(walkthroughEyeY(0, 'all', false)).toBeCloseTo(EYE_HEIGHT_M, 6);
	});
});

describe('orbitRadiusForBounds', () => {
	it('scales with the framing span and never collapses below a minimum', () => {
		const tiny = { minX: 0, maxX: 0.2, minZ: 0, maxZ: 0.2, centerX: 0, centerZ: 0, centerY: 0, stackedHeight: 0 };
		const big = { minX: 0, maxX: 40, minZ: 0, maxZ: 30, centerX: 20, centerZ: 15, centerY: 0, stackedHeight: 0 };
		expect(orbitRadiusForBounds(tiny)).toBeGreaterThanOrEqual(6 * 1.15);
		expect(orbitRadiusForBounds(big)).toBeGreaterThan(orbitRadiusForBounds(tiny));
	});
});
