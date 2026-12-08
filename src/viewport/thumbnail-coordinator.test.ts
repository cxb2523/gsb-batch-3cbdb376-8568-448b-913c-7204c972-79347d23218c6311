import { describe, expect, it, vi } from "vitest";

import {
  ThumbnailCoordinator,
  type CoordinatorTimerId,
  type CoordinatorTimers,
} from "./thumbnail-coordinator";

/**
 * Deterministic manual timers: the coordinator only needs arm/clear and the
 * test controls when the debounced callback fires. Async pass continuation
 * is pumped with real microtask ticks.
 */
function manualTimers() {
  let nextId = 1;
  const pending = new Map<CoordinatorTimerId, () => void>();
  const timers: CoordinatorTimers = {
    setTimeout: (handler) => {
      // The coordinator treats timer ids as opaque; a monotonically growing
      // number stands in for the platform's Timeout/number id.
      const id = nextId += 1;
      pending.set(id as unknown as CoordinatorTimerId, handler);
      return id as unknown as CoordinatorTimerId;
    },
    clearTimeout: (id) => {
      pending.delete(id);
    },
  };
  const fireLast = () => {
    const entries = [...pending.entries()];
    const last = entries[entries.length - 1];
    if (last) {
      const [id, handler] = last;
      pending.delete(id);
      handler();
    }
  };
  const pendingCount = () => pending.size;
  return { timers, fireLast, pendingCount };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("ThumbnailCoordinator", () => {
  it("coalesces a burst of requests into a single pass after the debounce", async () => {
    const { timers, fireLast, pendingCount } = manualTimers();
    const runPass = vi.fn(async () => {});
    const coordinator = new ThumbnailCoordinator({ debounceMs: 300, runPass, timers });

    for (let i = 0; i < 20; i += 1) coordinator.request();

    // Every request re-arms: only the latest debounce timer survives.
    expect(pendingCount()).toBe(1);
    expect(coordinator.isPending).toBe(true);
    expect(runPass).not.toHaveBeenCalled();

    fireLast();
    await tick();
    await tick();

    expect(runPass).toHaveBeenCalledTimes(1);
    expect(coordinator.isRunning).toBe(false);
  });

  it("runs at most one pass at a time and merges mid-pass requests into one follow-up", async () => {
    const { timers, fireLast, pendingCount } = manualTimers();
    let resolveFirstPass: () => void = () => {};
    let active = 0;
    let maxActive = 0;
    const runPass = vi.fn(() => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      if (runPass.mock.calls.length === 1) {
        return new Promise<void>((resolve) => {
          resolveFirstPass = () => {
            active -= 1;
            resolve();
          };
        });
      }
      active -= 1;
      return Promise.resolve();
    });

    const coordinator = new ThumbnailCoordinator({ debounceMs: 100, runPass, timers });
    coordinator.request();
    fireLast();
    await tick();

    expect(coordinator.isRunning).toBe(true);
    expect(runPass).toHaveBeenCalledTimes(1);
    expect(maxActive).toBe(1);

    // A rapid edit burst while the first render is in flight: all calls merge.
    for (let i = 0; i < 10; i += 1) coordinator.request();
    expect(pendingCount()).toBe(1);

    resolveFirstPass();
    // Pump the drain loop: pass 1 settles -> coalesced follow-up starts and
    // completes immediately.
    await tick();
    await tick();
    await tick();

    expect(maxActive).toBe(1);
    expect(runPass).toHaveBeenCalledTimes(2);
    expect(coordinator.isRunning).toBe(false);

    // The debounce timer armed by the mid-pass burst may fire afterwards; it
    // must not spawn another pass because nothing is pending.
    fireLast();
    await tick();
    await tick();
    expect(runPass).toHaveBeenCalledTimes(2);
  });

  it("starts a fresh pass for a later request after the queue drained", async () => {
    const { timers, fireLast } = manualTimers();
    const runPass = vi.fn(async () => {});
    const coordinator = new ThumbnailCoordinator({ debounceMs: 50, runPass, timers });

    coordinator.request();
    fireLast();
    await tick();
    expect(runPass).toHaveBeenCalledTimes(1);

    coordinator.request();
    fireLast();
    await tick();
    expect(runPass).toHaveBeenCalledTimes(2);
  });

  it("dispose cancels the pending debounce and ignores later requests", () => {
    const { timers, fireLast, pendingCount } = manualTimers();
    const runPass = vi.fn(async () => {});
    const coordinator = new ThumbnailCoordinator({ debounceMs: 100, runPass, timers });

    coordinator.request();
    expect(pendingCount()).toBe(1);
    coordinator.dispose();
    expect(pendingCount()).toBe(0);

    // Firing a stale timer is impossible because it was cleared; a request
    // after dispose is a no-op.
    coordinator.request();
    expect(pendingCount()).toBe(0);
    fireLast();
    expect(runPass).not.toHaveBeenCalled();
  });

  it("never lets a rejecting pass break the loop or block the next request", async () => {
    const { timers, fireLast } = manualTimers();
    const runPass = vi
      .fn()
      .mockRejectedValueOnce(new Error("render boom"))
      .mockResolvedValueOnce(undefined);
    const coordinator = new ThumbnailCoordinator({ debounceMs: 10, runPass, timers });

    coordinator.request();
    fireLast();
    await tick();
    await tick();
    expect(coordinator.isRunning).toBe(false);

    coordinator.request();
    fireLast();
    await tick();
    expect(runPass).toHaveBeenCalledTimes(2);
  });
});
