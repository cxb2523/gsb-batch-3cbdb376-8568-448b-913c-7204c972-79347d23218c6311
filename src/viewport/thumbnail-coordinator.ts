/**
 * A coalescing, single-flight scheduler for thumbnail passes.
 *
 * Invariants the storyboard's edit burst needs:
 *  - At most one pass runs at a time (a pass renders shots sequentially on
 *    the one shared WebGL renderer).
 *  - Every request resets a trailing debounce, so a burst of edits (dozens
 *    of store updates in a second) starts at most one pass after the burst
 *    settles.
 *  - A request that arrives while a pass is in flight marks a single
 *    `pending` flag; when the current pass finishes, at most one more pass
 *    runs against the latest document. Any number of mid-pass requests merge
 *    into that one follow-up. Requests are never enqueued as individual
 *    jobs, so a fast editor can never build a backlog of thumbnail renders.
 *
 * The scheduler is framework-free and its timer is injectable so the
 * coalescing/serial semantics can be tested with fake timers and a
 * controllable pass.
 */
export type CoordinatorTimerId = ReturnType<typeof setTimeout>;

export type CoordinatorTimers = {
  setTimeout: (handler: () => void, timeoutMs: number) => CoordinatorTimerId;
  clearTimeout: (timerId: CoordinatorTimerId) => void;
};

export type ThumbnailCoordinatorOptions = {
  runPass: () => Promise<void> | void;
  debounceMs?: number;
  timers?: Partial<CoordinatorTimers>;
};

const DEFAULT_DEBOUNCE_MS = 300;

const defaultTimers: CoordinatorTimers = {
  setTimeout: (handler, timeoutMs) => setTimeout(handler, timeoutMs),
  clearTimeout: (timerId) => clearTimeout(timerId),
};

export class ThumbnailCoordinator {
  private readonly runPass: () => Promise<void> | void;
  private readonly debounceMs: number;
  private readonly timers: CoordinatorTimers;

  private timerId: CoordinatorTimerId | null = null;
  private running = false;
  /** A pass (or a debounced kick) is owed after the current activity. */
  private pending = false;
  private disposed = false;

  constructor(options: ThumbnailCoordinatorOptions) {
    this.runPass = options.runPass;
    this.debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
    this.timers = { ...defaultTimers, ...options.timers };
  }

  /**
   * Signal that the document (or mount state) changed and a reconciliation
   * is wanted. Safe to call in a tight loop: each call just re-arms the
   * trailing debounce and sets the coalescing flag.
   */
  request(): void {
    if (this.disposed) return;
    this.pending = true;
    if (this.timerId !== null) {
      this.timers.clearTimeout(this.timerId);
    }
    this.timerId = this.timers.setTimeout(() => {
      this.timerId = null;
      void this.kick();
    }, this.debounceMs);
  }

  private async kick(): Promise<void> {
    // A debounced timer fired while a pass is still running: leave
    // `pending` set; the active drain loop picks up the coalesced follow-up.
    if (this.running) return;
    this.running = true;
    try {
      // Drain until no request has accumulated during the last pass. Each
      // iteration invokes runPass, which reads the latest store document,
      // so the follow-up always draws the newest content rather than a
      // queued snapshot.
      while (this.pending && !this.disposed) {
        this.pending = false;
        try {
          await this.runPass();
        } catch (error) {
          // The production pass already contains its own failure boundary;
          // this keeps the single-flight loop alive if a injected/test pass
          // rejects so the next request still runs.
          console.error("Thumbnail coordinator pass failed", error);
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** Cancels the pending debounce and marks the coordinator dead. An
   *  in-flight pass is allowed to settle (its own error handling contains
   *  failures); callers unmounting a canvas do not need to await it. */
  dispose(): void {
    this.disposed = true;
    this.pending = false;
    if (this.timerId !== null) {
      this.timers.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** True when a debounce is armed or a coalesced follow-up is owed. */
  get isPending(): boolean {
    return this.pending || this.timerId !== null;
  }
}
