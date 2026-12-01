/**
 * Pure text filters. No I/O, no network, no host dependencies — everything here
 * is unit-testable with `node --test`.
 */

export type Anchor = { text: string; href: string };
export type Headline = { title: string; url: string };
export type Candidate = { id: string; title: string; up?: string; play?: number };

/** Collapse whitespace, drop zero-width characters, trim. */
export function normalizeText(input: string): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Navigation, account, and boilerplate links that are not headlines. */
const NAV_WORDS: readonly string[] = [
  "首页", "登录", "注册", "退出", "下载", "客户端", "更多", "全部",
  "关于我们", "联系我们", "广告服务", "招聘", "版权", "免责声明",
  "隐私", "用户协议", "网站地图", "english", "中文", "繁體",
  "返回顶部", "刷新", "分享", "收藏",
];

export function isNavigational(text: string): boolean {
  const t = normalizeText(text).toLowerCase();
  if (!t) return true;
  return NAV_WORDS.some((w) => t === w || (t.length <= 6 && t.includes(w)));
}

/** Keep only usable http(s) links. */
function isHttpUrl(href: string): boolean {
  return /^https?:\/\//i.test(href.trim());
}

/**
 * Turn raw <a> anchors into deduplicated headlines.
 * Order is preserved; the first occurrence of a title or URL wins.
 */
export function pickHeadlines(
  anchors: readonly Anchor[],
  opts: { limit?: number; minLength?: number } = {},
): Headline[] {
  const limit = opts.limit ?? 40;
  const minLength = opts.minLength ?? 8;
  const seenTitles = new Set<string>();
  const seenUrls = new Set<string>();
  const out: Headline[] = [];

  for (const anchor of anchors ?? []) {
    const title = normalizeText(anchor?.text ?? "");
    const url = (anchor?.href ?? "").trim();
    if (title.length < minLength) continue;
    if (!isHttpUrl(url)) continue;
    if (isNavigational(title)) continue;

    const titleKey = title.toLowerCase();
    const urlKey = url.replace(/[?#].*$/, "");
    if (seenTitles.has(titleKey) || seenUrls.has(urlKey)) continue;

    seenTitles.add(titleKey);
    seenUrls.add(urlKey);
    out.push({ title, url });
    if (out.length >= limit) break;
  }

  return out;
}

/** How many preference tags appear in the title (case-insensitive). */
export function scoreTitle(title: string, tags: readonly string[]): number {
  const t = normalizeText(title).toLowerCase();
  if (!t) return 0;
  let score = 0;
  for (const raw of tags ?? []) {
    const tag = normalizeText(raw).toLowerCase();
    if (tag && t.includes(tag)) score += 1;
  }
  return score;
}

/**
 * Order candidates by tag matches, then by play count.
 * With no tags every score is 0, so the result is simply most-played first.
 */
export function rankCandidates<T extends Candidate>(
  items: readonly T[],
  tags: readonly string[],
  limit = 40,
): T[] {
  const scored = (items ?? []).map((item, index) => ({
    item,
    index,
    score: scoreTitle(item.title, tags),
  }));

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const playDiff = (b.item.play ?? 0) - (a.item.play ?? 0);
    if (playDiff !== 0) return playDiff;
    return a.index - b.index; // stable
  });

  return scored.slice(0, Math.max(0, limit)).map((entry) => entry.item);
}

/** Cut to `max` code points without splitting surrogate pairs. */
export function truncate(text: string, max: number): string {
  const chars = Array.from(normalizeText(text));
  if (chars.length <= max) return chars.join("");
  return `${chars.slice(0, Math.max(0, max - 1)).join("")}…`;
}
