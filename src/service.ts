import type { Config } from "./config.ts";
import { withBudget } from "./budget.ts";
import { formatClock, planNext, type Planned } from "./schedule.ts";
import { rollOver, type StateHandle } from "./state.ts";

type Logger = { info: (msg: string) => void; warn: (msg: string) => void };

type HostScheduler = {
  schedule(params: { id: string; atMs: number; run: () => void | Promise<unknown> }): { cancel: () => void };
  readonly signal: AbortSignal;
};

const GRACE_MS = 2 * 60 * 60_000; // a missed tick is still honoured for two hours

export type Scheduler = {
  start: (ctx: { scheduler: HostScheduler }) => Promise<void>;
  stop: () => Promise<void>;
};

/**
 * Fires browse/write ticks through the host scheduler.
 *
 * Two guarantees, both independent of how slow the future collectors are:
 *   - a tick never runs twice at once (a late finish does not queue another);
 *   - a tick is always bounded by `config.runMaxMs`, aborted through its signal.
 */
export function createScheduler(config: Config, logger: Logger, state: StateHandle): Scheduler {
  let scheduler: HostScheduler | undefined;
  let handle: { cancel: () => void } | undefined;
  let stopped = false;
  let running = false;

  const seconds = Math.round(config.runMaxMs / 1000);

  async function scheduleNext(): Promise<void> {
    if (stopped || !scheduler) return;
    const now = Date.now();
    state.set(rollOver(state.get(), now));

    const plan = planNext(config, now);
    if (!plan) {
      logger.warn("cloud-glide: no browse or write slot enabled; scheduler idle");
      return;
    }

    state.update((current) => ({
      ...current,
      next: { kind: plan.kind, atMs: plan.atMs, label: plan.label },
    }));
    await state.flush();

    handle?.cancel();
    handle = scheduler.schedule({
      id: "cloud-glide.tick",
      atMs: plan.atMs,
      run: () => fire(plan),
    });
    logger.info(`cloud-glide: next ${plan.kind} at ${formatClock(plan.atMs)}`);
  }

  /** One tick's work. Every stage must check `signal` before spending time. */
  async function runTick(plan: Planned, signal: AbortSignal): Promise<void> {
    const now = Date.now();
    state.set(rollOver(state.get(), now));

    if (plan.kind === "browse") {
      state.update((current) => ({
        ...current,
        counters: { ...current.counters, browse: current.counters.browse + 1 },
      }));
      logger.info(`cloud-glide: browse tick at ${formatClock(now)} (collection not implemented yet)`);
    } else {
      const pending = state.get().pending;
      state.update((current) => ({
        ...current,
        counters: { ...current.counters, write: current.counters.write + 1 },
      }));
      logger.info(
        pending > 0
          ? `cloud-glide: write tick at ${formatClock(now)} with ${pending} pending item(s) (writer not implemented yet)`
          : `cloud-glide: write tick at ${formatClock(now)} skipped — nothing pending`,
      );
    }

    signal.throwIfAborted();
    await state.flush();
  }

  async function fire(plan: Planned): Promise<void> {
    if (stopped) return;
    if (running) {
      logger.warn("cloud-glide: previous tick is still running; skipping this one");
      return;
    }

    running = true;
    const startedAt = Date.now();
    try {
      const outcome = await withBudget((signal) => runTick(plan, signal), config.runMaxMs);
      if (outcome.status === "timeout") {
        logger.warn(`cloud-glide: tick exceeded its ${seconds}s budget and was aborted`);
      }
    } catch (error) {
      logger.warn(`cloud-glide: tick failed — ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      running = false;
      logger.info(`cloud-glide: tick took ${Date.now() - startedAt}ms`);
      void scheduleNext();
    }
  }

  return {
    async start(ctx) {
      scheduler = ctx.scheduler;
      const saved = state.get().next;
      const now = Date.now();

      // Honour a tick the host missed while the Gateway was down, but not forever.
      if (saved && saved.atMs <= now && now - saved.atMs <= GRACE_MS) {
        logger.info(`cloud-glide: catching up missed ${saved.kind} tick from ${formatClock(saved.atMs)}`);
        void fire({ kind: saved.kind, atMs: saved.atMs, label: saved.label });
        return;
      }

      await scheduleNext();
    },

    async stop() {
      stopped = true;
      handle?.cancel();
      handle = undefined;
      await state.flush();
    },
  };
}
