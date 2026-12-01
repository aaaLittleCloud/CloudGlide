/**
 * Pure scheduling math. No timers here — the host owns the timer; this module
 * only answers "what happens next, and when".
 */

export type Planned = { kind: "browse" | "write"; atMs: number; label: string };

export type ScheduleConfig = {
  video: { enabled: boolean; times: string[] };
  news: { enabled: boolean; times: string[] };
};

/** Write windows, local time. */
export const WRITE_WINDOWS: ReadonlyArray<{ start: string; end: string }> = [
  { start: "09:00", end: "13:00" },
  { start: "16:00", end: "22:00" },
];

const DAY_MS = 86_400_000;

export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function atLocal(dayMs: number, minutes: number): number {
  const d = new Date(dayMs);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.getTime();
}

export function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Every browse slot the config enables, in minutes after midnight. */
export function browseSlots(config: ScheduleConfig): number[] {
  const slots: number[] = [];
  if (config.video.enabled) for (const t of config.video.times) slots.push(minutesOf(t));
  if (config.news.enabled) for (const t of config.news.times) slots.push(minutesOf(t));
  return [...new Set(slots)].sort((a, b) => a - b);
}

/** Next browse slot strictly after `nowMs`, scanning today then tomorrow. */
export function nextBrowseAt(config: ScheduleConfig, nowMs: number): number | null {
  const slots = browseSlots(config);
  if (!slots.length) return null;
  const day = startOfLocalDay(nowMs);
  for (let offset = 0; offset <= 1; offset += 1) {
    for (const slot of slots) {
      const at = atLocal(day + offset * DAY_MS, slot);
      if (at > nowMs) return at;
    }
  }
  return null;
}

/**
 * Next write time: a random minute inside the next window that still has room.
 * `random` is injectable so tests are deterministic.
 */
export function nextWriteAt(nowMs: number, random: () => number = Math.random): number | null {
  const day = startOfLocalDay(nowMs);
  for (let offset = 0; offset <= 1; offset += 1) {
    for (const window of WRITE_WINDOWS) {
      const start = atLocal(day + offset * DAY_MS, minutesOf(window.start));
      const end = atLocal(day + offset * DAY_MS, minutesOf(window.end));
      const from = Math.max(start, nowMs + 60_000); // never in the past, keep 1 min of headroom
      if (from >= end) continue;
      const spanMinutes = Math.floor((end - from) / 60_000);
      const pick = Math.floor(random() * (spanMinutes + 1));
      return from + pick * 60_000;
    }
  }
  return null;
}

/** The earliest thing to do next, browse or write. */
export function planNext(
  config: ScheduleConfig,
  nowMs: number,
  random: () => number = Math.random,
): Planned | null {
  const browse = nextBrowseAt(config, nowMs);
  const write = nextWriteAt(nowMs, random);
  const candidates: Planned[] = [];
  if (browse !== null) candidates.push({ kind: "browse", atMs: browse, label: "browse" });
  if (write !== null) candidates.push({ kind: "write", atMs: write, label: "write" });
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.atMs - b.atMs);
  return candidates[0];
}

/** "HH:MM" in local time, for logs and status output. */
export function formatClock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
