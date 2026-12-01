import assert from "node:assert/strict";
import test from "node:test";

import {
  isNavigational,
  normalizeText,
  pickHeadlines,
  rankCandidates,
  scoreTitle,
  truncate,
} from "../src/filter.ts";

test("normalizeText collapses whitespace and strips zero-width characters", () => {
  assert.equal(normalizeText("  你好\u200b\n\n世界  "), "你好 世界");
  assert.equal(normalizeText("a\t b"), "a b");
  assert.equal(normalizeText(undefined), "");
});

test("isNavigational flags chrome links but not headlines", () => {
  assert.equal(isNavigational("首页"), true);
  assert.equal(isNavigational("关于我们"), true);
  assert.equal(isNavigational("English"), true);
  assert.equal(isNavigational("考研数学冲刺：三个月从 60 到 130"), false);
});

test("pickHeadlines drops short, navigational and non-http anchors", () => {
  const anchors = [
    { text: "短", href: "https://a.com/1" },
    { text: "首页", href: "https://a.com/home" },
    { text: "这是一条足够长的新闻标题", href: "https://a.com/news/1" },
    { text: "这是一条足够长的新闻标题", href: "https://a.com/news/2" },
    { text: "另一条可以用的新闻标题内容", href: "javascript:void(0)" },
    { text: "第三条合格的标题在这里", href: "https://a.com/news/3#frag" },
  ];

  assert.deepEqual(pickHeadlines(anchors), [
    { title: "这是一条足够长的新闻标题", url: "https://a.com/news/1" },
    { title: "第三条合格的标题在这里", url: "https://a.com/news/3#frag" },
  ]);
});

test("pickHeadlines deduplicates by url ignoring query and hash", () => {
  const anchors = [
    { text: "标题一号码内容测试", href: "https://a.com/x?id=1" },
    { text: "另一条不同措辞的标题", href: "https://a.com/x?id=2" },
  ];
  assert.equal(pickHeadlines(anchors).length, 1);
});

test("pickHeadlines respects the limit", () => {
  const anchors = Array.from({ length: 50 }, (_, i) => ({
    text: `这是第 ${i} 条足够长的新闻标题`,
    href: `https://a.com/${i}`,
  }));
  assert.equal(pickHeadlines(anchors, { limit: 3 }).length, 3);
});

test("pickHeadlines tolerates empty input", () => {
  assert.deepEqual(pickHeadlines([]), []);
  assert.deepEqual(pickHeadlines(undefined), []);
});

test("scoreTitle counts tag matches case-insensitively", () => {
  assert.equal(scoreTitle("AI 工具周报", ["ai", "工具"]), 2);
  assert.equal(scoreTitle("AI 工具周报", ["摄影"]), 0);
  assert.equal(scoreTitle("AI 工具周报", []), 0);
});

test("rankCandidates puts tag matches first, then most played", () => {
  const items = [
    { id: "BV1", title: "摄影入门", play: 999 },
    { id: "BV2", title: "AI 工具推荐", play: 10 },
    { id: "BV3", title: "AI 工具与独立开发", play: 5 },
  ];
  const ranked = rankCandidates(items, ["AI", "独立开发"]);
  assert.deepEqual(
    ranked.map((x) => x.id),
    ["BV3", "BV2", "BV1"],
  );
});

test("rankCandidates falls back to play count when no tags match", () => {
  const items = [
    { id: "a", title: "甲", play: 1 },
    { id: "b", title: "乙", play: 100 },
    { id: "c", title: "丙", play: 50 },
  ];
  assert.deepEqual(
    rankCandidates(items, []).map((x) => x.id),
    ["b", "c", "a"],
  );
});

test("rankCandidates keeps input order as the final tie-break", () => {
  const items = [
    { id: "first", title: "同名", play: 7 },
    { id: "second", title: "同名", play: 7 },
  ];
  assert.deepEqual(
    rankCandidates(items, []).map((x) => x.id),
    ["first", "second"],
  );
});

test("truncate cuts on code points and adds an ellipsis", () => {
  assert.equal(truncate("一二三四五", 10), "一二三四五");
  assert.equal(truncate("一二三四五", 3), "一二…");
  assert.equal(truncate("😀😀😀", 2), "😀…");
});
