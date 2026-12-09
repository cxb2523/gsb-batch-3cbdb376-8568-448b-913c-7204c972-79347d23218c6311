import type { ComputedPlan, FloorLevel } from '#lib/cad/types.js';
import { DEFAULT_CEILING_HEIGHT_M, DEFAULT_SLAB_THICKNESS_M } from '#lib/cad/levels.js';

/**
 * Fraction of a storey's ceiling height shown by walls in cutaway mode.
 * Kept in a pure module so the 3D viewport and its tests share one definition.
 */
export const CUTAWAY_FRACTION = 0.52;

/** Eye height above the finished floor used by the walkthrough camera. */
export const EYE_HEIGHT_M = 1.68;

export type StoryScope = 'all' | 'current';

export interface ViewBounds {
	minX: number;
	maxX: number;
	minZ: number;
	maxZ: number;
	centerX: number;
	centerZ: number;
	/** World Y of the orbit target centre. */
	centerY: number;
	/** Vertical extent used when fitting the camera (0 for a flat empty plan). */
	stackedHeight: number;
}

export interface LevelRenderSpec {
	levelId: string;
	/** World Y of the storey's finished floor. */
	elevationM: number;
	/** Wall height used when the level is rendered in cutaway mode. */
	cutHeightM: number;
	/** Structural slab under this storey (undefined for the lowest visible floor). */
	slab?: { bottomY: number; topY: number; thicknessM: number };
}

function finiteOr(value: number, fallback: number): number {
	return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Cutaway wall height for a storey. Derived from the storey's own ceiling height
 * (never a global constant) so stacked floors keep independent, level-relative cut
 * planes and a wall's own `height` cannot silently skew the cutaway look.
 */
export function levelCutHeightM(ceilingHeightM: number | undefined): number {
	const ceiling = finiteOr(ceilingHeightM ?? 0, DEFAULT_CEILING_HEIGHT_M);
	return ceiling * CUTAWAY_FRACTION;
}

export function levelSlabThicknessM(slabThicknessM: number | undefined): number {
	return finiteOr(slabThicknessM ?? 0, DEFAULT_SLAB_THICKNESS_M);
}

/**
 * Build the render specification for every visible floor. Elevations come from the
 * level itself and each floor is cut at its own height; the inter-story slab of an
 * upper floor is anchored to that floor's elevation, never to the lowest floor.
 *
 * @param stacked true for the "All Floors" scope (returns every level), false for
 * "Current Floor" (returns only the active level, rendered at y=0).
 */
export function levelRenderSpecs(
	levels: FloorLevel[],
	activeLevelId: string,
	stacked: boolean
): LevelRenderSpec[] {
	const visible = stacked ? levels : levels.filter((level) => level.id === activeLevelId);
	return visible.map((level, index) => {
		const elevationM = stacked ? level.elevationM : 0;
		const thicknessM = levelSlabThicknessM(level.slabThicknessM);
		const addSlab = stacked && index > 0 && thicknessM > 0.01;
		return {
			levelId: level.id,
			elevationM,
			cutHeightM: levelCutHeightM(level.ceilingHeightM),
			slab: addSlab
				? { bottomY: elevationM - thicknessM, topY: elevationM, thicknessM }
				: undefined
		};
	});
}

function footprintOf(walls: { x1: number; y1: number; x2: number; y2: number }[]): {
	minX: number;
	maxX: number;
	minZ: number;
	maxZ: number;
} | null {
	let minX = Infinity;
	let maxX = -Infinity;
	let minZ = Infinity;
	let maxZ = -Infinity;
	for (const w of walls) {
		minX = Math.min(minX, w.x1, w.x2);
		maxX = Math.max(maxX, w.x1, w.x2);
		minZ = Math.min(minZ, w.y1, w.y2);
		maxZ = Math.max(maxZ, w.y1, w.y2);
	}
	if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) {
		return null;
	}
	return { minX, maxX, minZ, maxZ };
}

/**
 * Frame bounds for the orbit camera.
 *
 * - `all` with multiple floors frames the union of every storey (whole building).
 * - `current` (and any single-floor plan) frames only the active storey's own
 *   footprint and height band, so switching floors re-frames tightly onto that floor
 *   instead of leaving the camera aimed at the middle of the building.
 */
export function computeViewBounds(args: {
	levels: FloorLevel[];
	activeLevel: FloorLevel;
	activeComputed: ComputedPlan;
	scope: StoryScope;
	isMultiLevel: boolean;
}): ViewBounds {
	const { levels, activeLevel, activeComputed, scope, isMultiLevel } = args;
	let minX = activeComputed.bounds.minX;
	let maxX = activeComputed.bounds.maxX;
	let minZ = activeComputed.bounds.minY;
	let maxZ = activeComputed.bounds.maxY;
	let centerY = 0.5;
	let stackedHeight = 0;

	if (scope === 'all' && isMultiLevel) {
		let minElev = Infinity;
		let maxTop = -Infinity;
		let uMinX = Infinity;
		let uMaxX = -Infinity;
		let uMinZ = Infinity;
		let uMaxZ = -Infinity;
		for (const lvl of levels) {
			minElev = Math.min(minElev, lvl.elevationM);
			maxTop = Math.max(maxTop, lvl.elevationM + (lvl.ceilingHeightM || DEFAULT_CEILING_HEIGHT_M));
			for (const w of lvl.walls) {
				uMinX = Math.min(uMinX, w.x1, w.x2);
				uMaxX = Math.max(uMaxX, w.x1, w.x2);
				uMinZ = Math.min(uMinZ, w.y1, w.y2);
				uMaxZ = Math.max(uMaxZ, w.y1, w.y2);
			}
		}
		if (Number.isFinite(uMinX) && Number.isFinite(uMaxX)) {
			minX = uMinX;
			maxX = uMaxX;
			minZ = uMinZ;
			maxZ = uMaxZ;
		}
		if (Number.isFinite(minElev) && Number.isFinite(maxTop)) {
			stackedHeight = Math.max(0, maxTop - minElev);
			centerY = minElev + stackedHeight * 0.45;
		}
	} else if (isMultiLevel) {
		// Current Floor: frame only this storey. Its geometry is rendered at y=0.
		const footprint = footprintOf(activeLevel.walls);
		if (footprint) {
			minX = footprint.minX;
			maxX = footprint.maxX;
			minZ = footprint.minZ;
			maxZ = footprint.maxZ;
		}
		stackedHeight = activeLevel.ceilingHeightM || DEFAULT_CEILING_HEIGHT_M;
		centerY = stackedHeight * 0.45;
	}

	return {
		minX,
		maxX,
		minZ,
		maxZ,
		centerX: (minX + maxX) / 2,
		centerZ: (minZ + maxZ) / 2,
		centerY,
		stackedHeight
	};
}

/**
 * World Y at eye level for the walkthrough camera. In Current Floor scope the
 * visible geometry is rendered at y=0; in All Floors scope it sits at the active
 * storey's elevation. The walkthrough therefore always starts inside the floor the
 * user is actually looking at.
 */
export function walkthroughEyeY(activeElevationM: number, scope: StoryScope, isMultiLevel: boolean): number {
	const base = scope === 'all' && isMultiLevel ? activeElevationM : 0;
	return base + EYE_HEIGHT_M;
}

/** Camera orbit radius that comfortably frames the given bounds. */
export function orbitRadiusForBounds(bounds: ViewBounds): number {
	const bw = Math.max(1, bounds.maxX - bounds.minX);
	const bd = Math.max(1, bounds.maxZ - bounds.minZ);
	const span = Math.max(6, Math.hypot(bw, bd, bounds.stackedHeight * 1.2));
	return span * 1.15;
}
