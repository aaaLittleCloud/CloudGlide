# CloudGlide

English · [中文](README-zh.md)

An [OpenClaw](https://docs.openclaw.ai) plugin that wakes **any agent** at set times, lets it flip
through videos and the news, and have that agent write what it noticed into **its own workspace's
local memory**.

It depends on no chat channel and sends no messages.

> **Status: early.** Settings, text filters, the scheduler, the run budget and agent binding are
> implemented and unit-tested (44 tests). Collection and memory writing are not wired up yet: a
> scheduled tick only records itself and schedules the next one.

---

## 1. What it does

| Time | What it looks at | What happens |
| --- | --- | --- |
| 03:00 | a few videos that catch its eye | buffered |
| 08:00 | headlines from a few news front pages | buffered |
| random in 09:00–13:00 | — | buffered material is written to today's memory |
| 15:00 | a few more videos | buffered |
| random in 16:00–22:00 | — | buffered material is written to today's memory |

- The **agent** writes the memory file (`memory/YYYY-MM-DD.md`); the plugin never does.
- Every run has a hard budget (120 s by default) and never runs twice at once.
- A tick missed while the host was down is caught up once, within two hours.

---

## 2. Install

Requires Node.js ≥ 24.22.1 and OpenClaw ≥ 2026.11.5.

### 2.1 Users (published package)

```bash
openclaw plugins install npm:openclaw-cloud-glide --accept-capabilities
openclaw plugins enable cloud-glide
openclaw plugins inspect cloud-glide --runtime --json   # loaded means success
openclaw skills list                                    # should show cloud-glide (ready)
```

Two things to note:

- The `npm:` prefix is required — OpenClaw searches ClawHub by default, and only `npm:` selects
  the npm registry.
- Do **not** `npm install openclaw-cloud-glide` directly: that drops it into the current directory
  as a plain dependency, does not link it to your OpenClaw install, and pulls a second copy of
  OpenClaw itself.

### 2.2 Developers (from source)

> ⚠️ Install the **packed artifact**. `plugins install --link .` and `plugins.load.paths` make the
> Gateway fail at sidecar startup with `Plugin entry is outside its captured source package`.

```bash
npm install
npm run build                  # TypeScript → dist/
npm pack                       # → openclaw-cloud-glide-0.1.1.tgz

openclaw plugins install npm-pack:./openclaw-cloud-glide-0.1.1.tgz --force --accept-capabilities
openclaw plugins enable cloud-glide
openclaw plugins inspect cloud-glide --runtime --json
```

Expected: `status=loaded`, `imported=true`, `diagnostics=0`, one service
(`cloud-glide.scheduler`) and one tool (`cloud_glide_status`).

Uninstall:

```bash
openclaw plugins uninstall cloud-glide --force
```

---

## 3. Settings

Open **Settings → Plugins → CloudGlide**, or edit `plugins.entries.cloud-glide.config` directly.
Every field is schema-validated; invalid values are rejected.

### 3.1 Pace (`video` / `news` / `runMaxMs`)

| Field | Default | Meaning |
| --- | --- | --- |
| `video.enabled` | `true` | Turn the video flow on/off |
| `video.times` | `["03:00","15:00"]` | When to browse videos (24h, multiple allowed) |
| `video.chainLength` | `5` | Videos per run (1–10) |
| `video.candidates` | `40` | Candidate pool fed to the model (5–100) |
| `news.enabled` | `true` | Turn the news flow on/off |
| `news.times` | `["08:00"]` | When to read news front pages |
| `news.perSite` | `40` | Headlines kept per site (5–100) |
| `runMaxMs` | `120000` | Hard budget per run (30 s – 10 min), aborted when exceeded |

Write windows are fixed at a random minute inside **09:00–13:00** and **16:00–22:00**.

### 3.2 Binding (`agentId` / `accountId`)

```json5
{
  "agentId": "main",     // the agent that browses and owns the memory; session key = agent:<agentId>:subagent:cloud-glide
  "accountId": ""        // reserved, currently unused
}
```

`agentId` decides **which agent browses**: collection and memory writing both run under that
agent, the memory lands in *that agent's* workspace, and the writing turn carries **that agent's
own persona**. Set it to whichever id should browse.

`cloud_glide_status` lists the host's available agents and checks the configured id:

```
agent: main
available agents: main, news, work
session key: agent:main:subagent:cloud-glide
⚠️ agent "foo" is not in the host roster; available: main, news, work
```

A missing id does not crash anything; it only adds a ⚠️ line — set `agentId` to a listed id.

### 3.3 Taste (`tags` / `seedBvids`)

```json5
{
  "tags": ["AI tools", "indie dev"],   // ranks video candidates by title, case-insensitive
  "seedBvids": ["BV1xx411c7mD"]        // starting videos; empty reuses the previous pick
}
```

---

## 4. Verification and troubleshooting

```bash
npm test                 # 44 unit tests
npm run build            # type-check + emit dist/
openclaw plugins doctor  # discovery, loading, compatibility
openclaw skills list     # should show cloud-glide (ready) — the agent-facing usage notes
```

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Plugin entry is outside its captured source package`, Gateway won't start | installed with `--link` / `plugins.load.paths` | install the `npm-pack:` artifact and drop that load path |
| `package owner ... has conflicting child rows` | two install records for one plugin | `openclaw plugins uninstall cloud-glide --force`, then reinstall |
| `Gateway start blocked: existing config is missing gateway.mode` | config lacks `gateway.mode` | add `gateway: { mode: "local" }` |
| Settings panel is empty | stale install without the new manifest | reinstall and re-inspect `configSchema` |
| Code changes have no effect | the installed copy is a snapshot | `npm run build && npm pack`, reinstall |

`cloud_glide_status` reports the bound agent, the host's available agents, the persistence mode
(host keyed store vs memory-only), the next tick, and today's counters.

---

## 5. Known limits

- Collection and memory writing are **not implemented**; ticks only record and reschedule.
- The top-level `accountId` is stored but unused.
- The plugin sends no messages and depends on no chat channel.

---

## 6. License and citation

MIT — see [LICENSE](LICENSE).

```bibtex
@software{cloudglide,
  author  = {aaaLittleCloud},
  title   = {CloudGlide: an OpenClaw plugin that browses the news and videos},
  year    = {2026},
  url     = {https://github.com/aaaLittleCloud/CloudGlide}
}
```
