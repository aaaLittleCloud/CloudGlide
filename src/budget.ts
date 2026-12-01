/**
 * Hard time budget for one tick. Work receives an AbortSignal so later stages
 * (browser calls, model requests) can stop early instead of dragging on.
 */

export type BudgetOutcome<T> = { status: "ok"; value: T } | { status: "timeout"; elapsedMs: number };

const TIMEOUT = Symbol("timeout");

export async function withBudget<T>(
  work: (signal: AbortSignal) => Promise<T>,
  budgetMs: number,
): Promise<BudgetOutcome<T>> {
  const startedAt = Date.now();
  const controller = new AbortController();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<typeof TIMEOUT>((resolve) => {
    timer = setTimeout(() => {
      controller.abort(new Error(`budget of ${budgetMs}ms elapsed`));
      resolve(TIMEOUT);
    }, Math.max(1, budgetMs));
    // Do not keep the process alive just for the budget timer.
    (timer as { unref?: () => void })?.unref?.();
  });

  const raced = await Promise.race([work(controller.signal), expired]);
  if (timer) clearTimeout(timer);

  if (raced === TIMEOUT) return { status: "timeout", elapsedMs: Date.now() - startedAt };
  return { status: "ok", value: raced as T };
}
