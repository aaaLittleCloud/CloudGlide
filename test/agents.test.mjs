import assert from "node:assert/strict";
import test from "node:test";

import { isValidAgentId, listAgentIds, normalizeAgentId, readHostAgents } from "../src/agents.ts";

test("isValidAgentId enforces the host id shape", () => {
  assert.equal(isValidAgentId("main"), true);
  assert.equal(isValidAgentId("Work"), true); // case-insensitive pattern, trimmed later
  assert.equal(isValidAgentId("a-b_c"), true);
  assert.equal(isValidAgentId(""), false);
  assert.equal(isValidAgentId("has space"), false);
  assert.equal(isValidAgentId("-lead"), false);
  assert.equal(isValidAgentId(42), false);
  assert.equal(isValidAgentId(undefined), false);
});

test("normalizeAgentId trims and lowercases", () => {
  assert.equal(normalizeAgentId("  Main  "), "main");
  assert.equal(normalizeAgentId("bad/id"), undefined);
  assert.equal(normalizeAgentId(7), undefined);
});

test("listAgentIds reads agents.entries keys", () => {
  assert.deepEqual(
    listAgentIds({ agents: { entries: { main: {}, "News-Bot": {}, "invalid id": {} } } }),
    ["main", "news-bot"],
  );
});

test("listAgentIds reads agents.list[].id", () => {
  assert.deepEqual(listAgentIds({ agents: { list: [{ id: "main" }, { id: "BILI" }, {}] } }), ["main", "bili"]);
});

test("listAgentIds falls back to the implicit main agent", () => {
  assert.deepEqual(listAgentIds(undefined), ["main"]);
  assert.deepEqual(listAgentIds({}), ["main"]);
  assert.deepEqual(listAgentIds({ agents: {} }), []);
});

test("listAgentIds de-duplicates and ignores junk", () => {
  assert.deepEqual(listAgentIds({ agents: { entries: { MAIN: {}, main: {} } } }), ["main"]);
});

test("readHostAgents degrades gracefully without a host snapshot", () => {
  assert.deepEqual(readHostAgents(undefined), { available: [], readable: false });
  assert.deepEqual(readHostAgents({ runtime: {} }), { available: [], readable: false });
  const api = { runtime: { config: { current: () => ({ agents: { entries: { main: {}, qq: {} } } }) } } };
  assert.deepEqual(readHostAgents(api), { available: ["main", "qq"], readable: true });
});

test("readHostAgents tolerates a throwing snapshot reader", () => {
  const api = {
    runtime: {
      config: {
        current: () => {
          throw new Error("unavailable");
        },
      },
    },
  };
  assert.deepEqual(readHostAgents(api), { available: [], readable: false });
});
