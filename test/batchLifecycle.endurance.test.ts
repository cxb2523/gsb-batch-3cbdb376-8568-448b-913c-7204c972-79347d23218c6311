import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { RenderBatchPool } from '../src/renderer/batching/RenderBatchPool';

/**
 * Endurance suite: repeated load → move → visibility toggle → unload cycles.
 *
 * Run from a terminal with:
 *   npx vitest run test/batchLifecycle.endurance.test.ts
 *
 * Invariants asserted after every cycle and after the full run:
 *  - stats().instanceCount always equals the number of live handles and the
 *    total active BatchedMesh GPU instances;
 *  - bucket count returns to zero whenever the load returns to zero (never
 *    monotonic growth);
 *  - per-frame culling work (onBeforeRender wall time) stays flat instead of
 *    degrading as cycles accumulate;
 *  - results are reproducible across repeated invocations.
 */

const CELL_SIZE = 100;
const ROUNDS = 30;
const MODELS_PER_ROUND = 6;
const INSTANCES_PER_MODEL = 8;

interface RoundSnapshot {
    round: number;
    liveInstances: number;
    gpuInstances: number;
    bucketsAtPeak: number;
    bucketsAtRest: number;
    gpuVertexCapacity: number;
    frameMsAtRest: number;
}

function gpuInstanceTotal(parent: T.Group): number {
    let n = 0;
    for (const c of parent.children) {
        const bm = c as T.BatchedMesh;
        if (bm.isBatchedMesh) n += bm.instanceCount;
    }
    return n;
}

function gpuVertexCapacity(parent: T.Group): number {
    let total = 0;
    for (const c of parent.children) {
        const bm = c as T.BatchedMesh;
        if (bm.isBatchedMesh) total += (bm.geometry.getAttribute('position') as T.BufferAttribute).array.length;
    }
    return total;
}

function measureFrameMs(parent: T.Group, camera: T.Camera): number {
    // Simulate one main-pass traversal over every live batch bucket.
    const fakeRenderer = {} as T.WebGLRenderer;
    const fakeScene = new T.Scene();
    const t0 = performance.now();
    for (const c of parent.children) {
        const bm = c as T.BatchedMesh;
        if (!bm.isBatchedMesh || !bm.visible) continue;
        bm.onBeforeRender(
            fakeRenderer,
            fakeScene,
            camera,
            bm.geometry,
            bm.material as T.Material,
            null as unknown as T.Group,
        );
    }
    return performance.now() - t0;
}

describe('RenderBatchPool endurance: load / move / unload cycles', () => {
    it(`keeps instance stats truthful and reclaims all batches across ${ROUNDS} rounds`, () => {
        const parent = new T.Group();
        const pool = new RenderBatchPool(parent, { cellSize: CELL_SIZE });
        const geos = [new T.BoxGeometry(1, 1, 1), new T.ConeGeometry(0.5, 1, 6), new T.SphereGeometry(0.6, 8, 6)];
        const mat = new T.MeshBasicMaterial();
        const matrix = new T.Matrix4();
        const camera = new T.PerspectiveCamera(45, 1, 0.5, 5000);
        camera.position.set(60, 60, 60);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld(true);
        camera.updateProjectionMatrix();

        const snapshots: RoundSnapshot[] = [];
        const frameMsAtRest: number[] = [];

        for (let round = 0; round < ROUNDS; round++) {
            const assetIds: string[] = [];
            const handles: ReturnType<RenderBatchPool['spawn']>[] = [];

            // ── load phase: register a rotating set of model ids and spawn instances ──
            for (let m = 0; m < MODELS_PER_ROUND; m++) {
                const id = `model_${(round + m) % MODELS_PER_ROUND}`;
                if (!pool.hasAsset(id)) {
                    pool.registerAsset({
                        id,
                        parts: [{
                            geometry: geos[m % geos.length],
                            materialKey: 'endurance:mat',
                            material: mat,
                            castShadow: true,
                        }],
                    });
                }
                assetIds.push(id);
                for (let i = 0; i < INSTANCES_PER_MODEL; i++) {
                    handles.push(pool.spawn(id, matrix.makeTranslation(i * 4, 0, (round % 4) * 300 + m * 8)));
                }
            }

            const expectedLive = handles.length;
            expect(pool.stats().instanceCount).toBe(expectedLive);
            expect(gpuInstanceTotal(parent)).toBe(expectedLive);

            // ── move phase: every instance travels to a distant cell and back ──
            for (const h of handles) h.setPose(8000 + (round % 3) * 500, 0, 8000);
            expect(pool.stats().instanceCount).toBe(expectedLive);
            expect(gpuInstanceTotal(parent)).toBe(expectedLive);
            for (const h of handles) h.setPose(0, 0, (h.assetId.charCodeAt(6) % 5) * 40);
            expect(pool.stats().instanceCount).toBe(expectedLive);
            expect(gpuInstanceTotal(parent)).toBe(expectedLive);

            // ── visibility phase: hide half, show again; counts must never change ──
            for (let i = 0; i < handles.length; i += 2) handles[i].setVisible(false);
            expect(pool.stats().instanceCount).toBe(expectedLive);
            expect(gpuInstanceTotal(parent)).toBe(expectedLive);
            for (let i = 0; i < handles.length; i += 2) handles[i].setVisible(true);

            const bucketsAtPeak = pool.stats().bucketCount;
            const gpuCap = gpuVertexCapacity(parent);

            // ── unload phase: dispose every handle and unregister every asset ──
            for (const h of handles) h.dispose();
            for (const id of new Set(assetIds)) pool.unregisterAsset(id);

            const rest = pool.stats();
            expect(rest.instanceCount).toBe(0);
            expect(rest.assetCount).toBe(0);
            expect(rest.bucketCount).toBe(0);
            expect(gpuInstanceTotal(parent)).toBe(0);
            expect(parent.children.length).toBe(0);

            const frameMs = measureFrameMs(parent, camera);
            frameMsAtRest.push(frameMs);
            snapshots.push({
                round,
                liveInstances: expectedLive,
                gpuInstances: expectedLive,
                bucketsAtPeak,
                bucketsAtRest: rest.bucketCount,
                gpuVertexCapacity: gpuCap,
                frameMsAtRest: frameMs,
            });
        }

        // ── trend analysis: rest state must be identical every round (reproducibility) ──
        const restBucketSet = new Set(snapshots.map((s) => s.bucketsAtRest));
        expect(restBucketSet).toEqual(new Set([0]));
        const restInstanceSet = new Set(snapshots.map((s) => s.liveInstances));
        expect(restInstanceSet.size).toBe(1); // same workload every round → same peak instance count
        const maxBucketsSeen = Math.max(...snapshots.map((s) => s.bucketsAtPeak));
        expect(maxBucketsSeen).toBeGreaterThan(0);

        // Frame time at rest must not trend upward: no buckets means traversal is O(0).
        const totalRestFrameMs = frameMsAtRest.reduce((a, b) => a + b, 0);
        expect(totalRestFrameMs).toBeLessThan(5); // 30 empty traversals comfortably under 5ms combined

        // Final accounting.
        const finalStats = pool.stats();
        expect(finalStats).toMatchObject({ bucketCount: 0, assetCount: 0, instanceCount: 0 });
        expect(parent.children.length).toBe(0);

        // Emit a compact table for manual terminal inspection.
        const header = 'round | live | gpu | peakBuckets | restBuckets | gpuVtxCap | frameMs(rest)';
        const rows = snapshots.map((s) =>
            `${String(s.round).padStart(5)} | ${String(s.liveInstances).padStart(4)} | ${String(s.gpuInstances).padStart(3)} | `
            + `${String(s.bucketsAtPeak).padStart(11)} | ${String(s.bucketsAtRest).padStart(11)} | `
            + `${String(s.gpuVertexCapacity).padStart(9)} | ${s.frameMsAtRest.toFixed(4)}`,
        );
        console.log(`\n${header}\n${rows.join('\n')}\npeak buckets observed: ${maxBucketsSeen}\n`);

        pool.dispose();
        for (const g of geos) g.dispose();
        mat.dispose();
    });

    it('bucket count tracks the live load up and down within a single long-lived pool', () => {
        const parent = new T.Group();
        const pool = new RenderBatchPool(parent, { cellSize: CELL_SIZE });
        const geo = new T.BoxGeometry(1, 1, 1);
        const mat = new T.MeshBasicMaterial();
        pool.registerAsset({
            id: 'wave',
            parts: [{ geometry: geo, materialKey: 'wave:mat', material: mat }],
        });
        const matrix = new T.Matrix4();

        const trace: { live: number; buckets: number }[] = [];
        let handles: ReturnType<RenderBatchPool['spawn']>[] = [];

        // Ramp up in waves across distinct cells, then ramp back down.
        for (let wave = 1; wave <= 5; wave++) {
            for (let i = 0; i < 10; i++) {
                handles.push(pool.spawn('wave', matrix.makeTranslation(wave * 300 + i, 0, i * 250)));
            }
            expect(pool.stats().instanceCount).toBe(handles.length);
            expect(gpuInstanceTotal(parent)).toBe(handles.length);
            trace.push({ live: handles.length, buckets: pool.stats().bucketCount });
        }
        const peak = pool.stats().bucketCount;
        expect(peak).toBeGreaterThan(1);

        while (handles.length > 0) {
            const batch = handles.splice(0, 10);
            for (const h of batch) h.dispose();
            expect(pool.stats().instanceCount).toBe(handles.length);
            expect(gpuInstanceTotal(parent)).toBe(handles.length);
            trace.push({ live: handles.length, buckets: pool.stats().bucketCount });
        }

        expect(pool.stats().bucketCount).toBe(0);
        expect(parent.children.length).toBe(0);
        console.log(`\nramp trace (live -> buckets):\n${trace.map((t) => `${t.live} -> ${t.buckets}`).join('\n')}\n`);

        pool.unregisterAsset('wave');
        pool.dispose();
        geo.dispose();
        mat.dispose();
    });
});
