/**
 * Host agent roster discovery, mirroring the host's own rules (agents.entries
 * keys, then agents.list[].id, then the legacy implicit "main").
 *
 * This is how CloudGlide knows which agents exist on this host — including the
 * QQ Bot setup where one main agent has several small agents under it — so the
 * user can pick exactly which one browses.
 */

export const AGENT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export function isValidAgentId(id: unknown): id is string {
  return typeof id === "string" && AGENT_ID_RE.test(id.trim());
}

export function normalizeAgentId(id: unknown): string | undefined {
  if (typeof id !== "string") return undefined;
  const trimmed = id.trim().toLowerCase();
  return AGENT_ID_RE.test(trimmed) ? trimmed : undefined;
}

type RosterEntry = { id?: unknown };

export function listAgentIds(config: unknown): string[] {
  const cfg = (config ?? {}) as {
    agents?: { entries?: Record<string, unknown>; list?: RosterEntry[] };
  };
  const agents = cfg.agents;
  const ids: string[] = [];

  if (agents?.entries && typeof agents.entries === "object") {
    for (const key of Object.keys(agents.entries)) {
      const normalized = normalizeAgentId(key);
      if (normalized) ids.push(normalized);
    }
  } else if (Array.isArray(agents?.list)) {
    for (const entry of agents.list) {
      const normalized = normalizeAgentId(entry?.id);
      if (normalized) ids.push(normalized);
    }
  }

  const unique = [...new Set(ids)];
  // No roster configured at all → the host's implicit default agent.
  if (unique.length === 0 && !agents) return ["main"];
  return unique;
}

export type HostAgentFacts = { available: string[]; readable: boolean };

/** Best-effort read of the host's agent roster from the config snapshot. */
export function readHostAgents(api: unknown): HostAgentFacts {
  try {
    const runtime = (api as { runtime?: { config?: { current?: () => unknown } } }).runtime;
    const current = runtime?.config?.current;
    if (typeof current !== "function") return { available: [], readable: false };
    const available = listAgentIds(current());
    return { available, readable: true };
  } catch {
    return { available: [], readable: false };
  }
}
