# CloudGlide

[English](README.md) · 中文

一个 [OpenClaw](https://docs.openclaw.ai) 插件：在固定时刻唤醒**任意一个 agent**，
让它像人一样刷视频、看新闻，把见闻写进**它自己工作区的本地记忆**。

它不依赖任何聊天渠道，也不向任何人发消息。

> **状态：早期。** 设置、文本筛选、调度器、预算、agent 绑定已实现并有单元测试（44 个）。
> 抓取与写记忆尚未接入：定时触发时只记录一次、排好下一次。

---

## 1. 它做什么

| 时刻 | 看什么 | 结果 |
| --- | --- | --- |
| 03:00 | 几条它觉得有意思的视频 | 攒进缓冲区 |
| 08:00 | 几个新闻首页的标题 | 攒进缓冲区 |
| 09:00–13:00 内随机 | —— | 把缓冲区写进当日记忆 |
| 15:00 | 再来几条视频 | 攒进缓冲区 |
| 16:00–22:00 内随机 | —— | 把缓冲区写进当日记忆 |

- 记忆文件由 **agent 自己**写（`memory/YYYY-MM-DD.md`），插件不落盘。
- 单次运行有硬上限（默认 120 秒），并且不会重入：上一轮没跑完就跳过。
- 到点没跑（关机等）时，2 小时内会在启动后补跑一次。

---

## 2. 安装

要求 Node.js ≥ 24.22.1，OpenClaw ≥ 2026.11.5。

### 2.1 普通用户（已发布包）

```bash
openclaw plugins install npm:openclaw-cloud-glide --accept-capabilities
openclaw plugins enable cloud-glide
openclaw plugins inspect cloud-glide --runtime --json   # loaded 即成功
openclaw skills list                                    # 应看到 cloud-glide（ready）
```

注意两点：

- 前缀 `npm:` 不能省——OpenClaw 默认从 ClawHub 找包，指定 `npm:` 才去 npm registry。
- 不要用 `npm install openclaw-cloud-glide` 直接装：那样只是把它当普通依赖塞进当前目录，
  不会关联已安装的 OpenClaw，还会把 OpenClaw 本体再拉一份。

### 2.2 从源码构建（开发者）

> ⚠️ 必须安装**打包产物**。用 `plugins install --link .` 或 `plugins.load.paths` 会在
> Gateway sidecar 启动阶段报 `Plugin entry is outside its captured source package`，
> 导致 Gateway 起不来。

```bash
# 1. 构建（TypeScript → dist/）
npm install
npm run build

# 2. 打包
npm pack
# → openclaw-cloud-glide-0.1.1.tgz

# 3. 安装
openclaw plugins install npm-pack:./openclaw-cloud-glide-0.1.1.tgz --force --accept-capabilities

# 4. 启用
openclaw plugins enable cloud-glide

# 5. 验证加载
openclaw plugins inspect cloud-glide --runtime --json
```

正常结果：`status=loaded`、`imported=true`、`diagnostics=0`，
`services` 含 `cloud-glide.scheduler`，`tools` 含 `cloud_glide_status`。

卸载：

```bash
openclaw plugins uninstall cloud-glide --force
```

---

## 3. 配置

打开 **设置 → 插件 → CloudGlide**，或在 `openclaw.json` 里写
`plugins.entries.cloud-glide.config`。所有字段都会按 schema 校验，填错会被拒绝。

### 3.1 节奏（`video` / `news` / `runMaxMs`）

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `video.enabled` | `true` | 视频流程开关 |
| `video.times` | `["03:00","15:00"]` | 什么时候刷视频（24 小时制，可多值） |
| `video.chainLength` | `5` | 每次看几个视频（1–10） |
| `video.candidates` | `40` | 交给模型的候选数量（5–100） |
| `news.enabled` | `true` | 新闻流程开关 |
| `news.times` | `["08:00"]` | 什么时候看新闻首页 |
| `news.perSite` | `40` | 每站保留多少条标题（5–100） |
| `runMaxMs` | `120000` | 单次运行硬上限，30 秒–10 分钟，超时中止 |

写入窗口固定在 **09:00–13:00** 和 **16:00–22:00** 内随机，不在配置里。

### 3.2 绑定（`agentId` / `accountId`）

```json5
{
  "agentId": "main",     // 刷手机并写记忆的 agent；会话键 = agent:<agentId>:subagent:cloud-glide
  "accountId": ""        // 预留，当前不使用
}
```

`agentId` 决定**哪个 agent 刷手机**：采集与写记忆都挂在这个 agent 名下，记忆落在
**那个 agent 的工作区**，写记忆的回合带上**它自己的人设**。想用哪个就填哪个 id。

`cloud_glide_status` 会直接列出**宿主可用 agent 名单**，并检查你填的 id 是否存在：

```
绑定 agent：main
宿主可用 agent：main、news、work
会话键：agent:main:subagent:cloud-glide
⚠️ 宿主配置中不存在 agent "foo"，可用：main、news、work
```

填了不存在的 id 不会崩，只出 ⚠️；把 `agentId` 改成名单里的值即可。

### 3.3 内容偏好（`tags` / `seedBvids`）

```json5
{
  "tags": ["AI 工具", "独立开发"],   // 用来给视频候选排序（匹配标题，不区分大小写）
  "seedBvids": ["BV1xx411c7mD"]     // 起点视频；留空则沿用上一轮选中的
}
```

---

## 4. 验证与排查

```bash
npm test                 # 44 个单元测试
npm run build            # 类型检查 + 产出 dist/
openclaw plugins doctor  # 插件发现、加载、兼容性
openclaw skills list     # 应看到 cloud-glide（ready）——给 agent 的使用说明
```

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `Plugin entry is outside its captured source package`，Gateway 起不来 | 用 `--link` 或 `plugins.load.paths` 装的，sidecar 拿不到源码 | 改用 `npm pack` + `npm-pack:` 安装；并删掉 `plugins.load.paths` 里的该目录 |
| `package owner ... has conflicting child rows` | 同一插件有两条安装记录 | `openclaw plugins uninstall cloud-glide --force` 后重装 |
| `Gateway start blocked: existing config is missing gateway.mode` | 配置文件缺 `gateway.mode` | 加 `gateway: { mode: "local" }`，或 `openclaw onboard --mode local` |
| 设置面板是空的 | manifest 的 `configSchema` 没生效 | 确认装的是新包：`inspect cloud-glide --runtime --json` 看 `configSchema` |
| 改了代码没生效 | 装的是打包副本 | 重新 `npm run build && npm pack` 并重装 |

让 agent 调用 **`cloud_glide_status`** 查看运行状态：

```
绑定 agent：main
宿主可用 agent：main、news、work
会话键：agent:main:subagent:cloud-glide
持久化：宿主 keyed store
单次上限：120 秒（超时即中止）
视频：开｜03:00、15:00｜每次 5 个
新闻：开｜08:00｜每站 40 条
下一次：采集 03:00
今日：采集 0 次、写入 0 次、待写 0 条
```

「持久化」显示状态是落在宿主 keyed store（重启保留）还是内存（重启丢失）。

---

## 5. 已知限制

- **抓取与写记忆未实现**：定时 tick 只记录、重排；不会访问网络、不会写文件、不会调模型。
- `accountId`（顶层）目前只存储不使用。
- 不发送任何消息，也不依赖任何聊天渠道。

---

## 6. 许可与引用

MIT，见 [LICENSE](LICENSE)。

```bibtex
@software{cloudglide,
  author  = {aaaLittleCloud},
  title   = {CloudGlide: an OpenClaw plugin that browses the news and videos},
  year    = {2026},
  url     = {https://github.com/aaaLittleCloud/CloudGlide}
}
```
