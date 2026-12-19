# 07: Capacity and cost for production

Checked 19 December 2026 against Cloudflare’s current docs. Nothing in this report was deployed to production. Production config was not changed.

Staging load test on `chimney-lab` and Worker `down-the-chimney-staging`: 2,000 trap requests, 10 at a time, delays 0 ms and a raised rate limit for that lab run only. Those vars were restored afterwards. Production never received them.

This report uses the load test after the flush-race fix and the Durable Object write reduction. Earlier staging figures of 53.56 billed Durable Object writes per request, and 1,045 stored events from 2,000 HTTP 200s, are historical. They are not the current planning numbers.

## One-page summary for the Valtech owner

**Workers Paid** is on. The plan starts at **$5 per month**. A public launch week should stay on Paid. The Free plan is documented below as a fallback only.

The live staging measurement is **7.968 Durable Object SQLite rows written per trap request**, plus **0.0005 `setAlarm()` calls**. Cloudflare bills each `setAlarm()` as one row written, so the billed figure is **7.9685** per trap request. D1 writes were **3.242 rows per stored event**. All of those figures were **measured on staging**.

The same load test stored every event: **2,000** HTTP 200s and **2,000** new D1 events. Unique tier counts stayed at 1 because every request came from one lab address.

A 7-day launch at the current staging/production placeholder cap of **150,000 trap requests per day**, with no extra closed-page flood, is about **$5.30**. A campaign of **800,000** counted requests is about **$5.15**. At **100,000 trap requests per day**, the counted week is about **$5.15**.

Closed pages after a cap still run the Worker on `/chimney/*` and `/santa-admin`. Those hits write no D1 events. They still count as Worker requests. At **10 million closed-page hits per day** for 7 days, a 150,000 counted week is about **$27.28**. At **50 million closed-page hits per day**, it is about **$128.08**. Caps on counted trap requests do not stop that flood.

To keep a worst case under **$40** for one launch week, with the measured write rates:

- Counted trap traffic alone: daily cap at most **1,465,000**. Hourly cap **183,125**. A 7-day campaign at that daily rate is **10,255,000**.
- Counted traffic plus **10 million closed-page hits per day**: daily cap at most **1,048,000**. Hourly cap **131,000**. A 7-day campaign at that daily rate is **7,336,000**.
- Counted traffic plus **50 million closed-page hits per day**: **no trap cap keeps the week under $40**. Worker requests dominate. A Workers spending limit is required for that flood.

Recommended for launch: keep **Workers Paid**, keep the current placeholders **150,000 per day**, **18,750 per hour**, **800,000 for the campaign**, and set a Workers spending limit. Those caps stay well under $40 even with 10 million closed-page hits per day. Raising the counted caps toward the figures above is possible later. It does not protect against a closed-page flood.

Please set all of the following before launch:

1. **Workers Paid** is already on. Keep it on.
2. Production caps: **150,000 trap requests per day**, **18,750 per hour**, **800,000 for the campaign**, **1,000 floors per visitor per day**, unless you choose a higher counted cap from the table below.
3. A **Workers spending limit** and a **Durable Objects spending limit**. These pause those products if charges after included usage reach the limit. They apply to the whole Cloudflare account, including staging.
4. **Budget alerts at $25 and $40**. These email you. They do not stop usage.
5. A **D1 rows-written notification**. D1 has no hard spending cap, so the daily trap cap is what actually stops database writes.
6. The production domain and the production D1 id.
7. Closed-page flood mitigation, still a proposal: a Cloudflare rate-limiting rule once there is a domain, and a kill switch.

Spending limits are a backstop. They are not an exact maximum invoice. Usage reporting can lag, and some charges continue during a pause.

The trap wastes a rule-breaking bot’s time and records what happened. It does not stop hackers.

---

## 1. Measured staging writes

Sources for the live counters:

- Durable Object SQL cursor `rowsWritten` / `rowsRead`, documented at [SQLite storage API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).
- D1 `meta.rows_written` / `meta.rows_read`, documented at [D1 return objects](https://developers.cloudflare.com/d1/worker-api/return-object/).
- `setAlarm()` billed as one row written, documented at [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

Load-test window, lab `/api/stats` `lab_writes`. All figures in this table were **measured on staging**:

| Counter | Before | After | Delta |
|---|---|---|---|
| Durable Object SQLite rows written | 108,915 | 124,851 | **15,936** |
| Durable Object SQLite rows read | 218,665 | 425,265 | **206,600** |
| D1 rows written | 4,563 | 11,047 | **6,484** |
| D1 rows read | 1,976 | 3,670 | **1,694** |
| `setAlarm()` calls | 198 | 199 | **1** |
| HTTP 200 trap responses | | | **2,000** |
| HTTP 429 responses | | | **0** |
| Closed-page responses | | | **0** |
| Events stored in D1 | 1,217 | 3,217 | **2,000** |
| `/santa-admin` events | 1,154 | 3,154 | **2,000** |
| `rate_limited` aggregate | 4 | 4 | **0** |

Per trap request, **measured on staging**:

| Item | Value | Label |
|---|---|---|
| Durable Object SQLite rows written | 15,936 / 2,000 = **7.968** | measured on staging |
| `setAlarm()` calls | 1 / 2,000 = **0.0005** | measured on staging |
| Billed Durable Object rows written, including `setAlarm()` | **7.9685** | measured on staging, plus documented alarm billing |
| Durable Object SQLite rows read | 206,600 / 2,000 = **103.3** | measured on staging |
| D1 rows written per HTTP trap request | 6,484 / 2,000 = **3.242** | measured on staging |
| D1 rows written per stored event | 6,484 / 2,000 = **3.242** | measured on staging |
| Unique visitors | **1** | measured on staging; Cloudflare sets `CF-Connecting-IP`, so one machine is one daily hash |

The lab counter excludes the extra SQLite writes used only to persist these measurement totals. Production will not have that table.

After the load test, 60 seconds passed with no further trap traffic. D1 events stayed at **3,217**. A following `/api/stats` flush left that total unchanged. `applied_flushes` had **307** rows and **0** duplicate ids. The pending queue had drained. Those drain figures were **measured on staging**.

`/api/stats` after the load test: `source` **lab**, `trap_status` **open**, GPTBot deepest floor **12**. Jumped floor 40 was not on the leaderboard. **Measured on staging**.

Local harness SQLite changes, **measured locally**, are not Cloudflare billed rows and are not used in the cost tables: trap request **6**, repeat floor **6**, 429 **4**, closed floor-cap attempt **5**. Staging billed rows are higher because indexes count.

Cloudflare dashboard CPU metrics were not readable from this session: the GraphQL Analytics API needs an Account Analytics token, and none was requested or used. CPU p50/p99 were not remeasured in this run. The previous staging sample was p50 **0.74 ms** and p99 **2.53 ms**. Cost tables below still use **3 ms per Worker request** as an **estimated** planning figure.

### Flush race, now fixed

The earlier load test stored 1,045 of 2,000 events because a flush could write back a stale snapshot. Flush now snapshots pending rows by sequence, applies one atomic D1 batch, and deletes only that sequence range. The 2,000-request rerun stored 2,000 events.

## 2. Prices and Free-plan limits

Checked 19 December 2026:

- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
- [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/)

Workers Paid minimum: **$5 per month**. Included usage is monthly.

| Item | Workers Paid | Workers Free |
|---|---|---|
| Worker requests | 10 million / month included, then **$0.30 / million**. Static asset requests are free and unlimited. | **100,000 / day** |
| Worker CPU | 30 million CPU-ms / month included, then **$0.02 / million**. Free: **10 ms CPU** per invocation. | 10 ms CPU / request, 100,000 requests / day |
| D1 rows written | 50 million / month included, then **$1.00 / million** | **100,000 / day** |
| D1 rows read | 25 billion / month included, then **$0.001 / million** | **5 million / day** |
| D1 database size | 10 GB, cannot be raised | 500 MB |
| Durable Object requests | 1 million / month included, then **$0.15 / million** | **100,000 / day** |
| Durable Object SQLite rows written | 50 million / month included, then **$1.00 / million**. `setAlarm()` counts as one row written. | **100,000 / day** |
| Durable Object SQLite rows read | 25 billion / month included, then **$0.001 / million** | **5 million / day** |
| Durable Object duration | 400,000 GB-s / month included, then **$12.50 / million GB-s** | **13,000 GB-s / day** |

Free daily limits reset at 00:00 UTC. Going over a Free limit errors. Fail-soft now returns the closed page with HTTP 503 and `Retry-After` if the Worker throws. That is a backstop, not a reason to launch on Free.

## 3. Worst-case 7-day cost, including closed-page hits

Assumptions:

- Counted trap requests use the **measured on staging** 7.9685 billed Durable Object writes and **3.242** D1 writes per stored event.
- Closed-page hits after a cap: **estimated** 0 extra D1 writes and 0 extra Durable Object writes once the isolate has cached the closed state. Each closed hit is still **1 Worker request**. That Worker-request count is the worst case for a flood.
- CPU: **3 ms** per Worker request, **estimated**.
- Duration: one Durable Object kept active for 7 × 86,400 × 0.125 GB = **75,600 GB-s**, inside the included 400,000 GB-s. **Estimated**.
- Included monthly amounts are applied once. The rest of the month is treated as idle.
- Durable Object request overage is rounded up to the next million, as Cloudflare describes for that product. Other overages use the exact amount.
- Add the **$5** subscription.
- Durable Object requests per counted trap request: **estimated** 2, plus 1 flush per 8 events.

### Counted trap traffic only, current placeholder cap 150,000 per day

- Trap requests: `150,000 × 7 = 1,050,000`. Worker requests included. **$0**. **Estimated** from the cap.
- D1 writes: `1,050,000 × 3.242 = 3,404,100`. Included. **$0**. **Estimated** from the measured per-event rate.
- Durable Object requests: `1,050,000 × 2 + 1,050,000 / 8 = 2,231,250`. Overage rounded up to 2 million × $0.15 = **$0.30**. **Estimated**.
- Durable Object SQLite writes: `1,050,000 × 7.9685 = 8,366,925`. Included. **$0**. **Estimated** from the measured per-request rate.
- **Total: $5.30**.

### Current hourly and campaign caps, counted traffic only

- Hourly cap **18,750**, if every hour of 7 days hits that cap: `18,750 × 24 × 7 = 3,150,000` counted requests. **Total: $5.90**. **Estimated**.
- Campaign cap **800,000** counted requests, with no closed-page flood: **Total: $5.15**. **Estimated**.
- Daily **100,000** for 7 days: `700,000` counted requests. **Total: $5.15**. **Estimated**.

### Closed-page flood after the 150,000 daily cap

| Closed-page hits per day | 7-day Worker requests, including 1,050,000 counted | 7-day cost | Label |
|---|---|---|---|
| 1,000,000 | 8,050,000 | **$5.30** | estimated; still inside 10 million included Worker requests |
| 10,000,000 | 71,050,000 | **$27.28** | estimated; Worker request and CPU overage appear |
| 50,000,000 | 351,050,000 | **$128.08** | estimated; Worker requests dominate |

Arithmetic for 10 million closed hits per day:

- Worker requests: `1,050,000 + 70,000,000 = 71,050,000`. Overage `61,050,000 × $0.30 / million` = **$18.32**.
- CPU: `71,050,000 × 3 = 213,150,000` ms. Overage `183,150,000 × $0.02 / million` = **$3.66**.
- D1 and Durable Object writes stay at the counted-cap amounts, because closed hits write no events.
- Durable Object requests: **$0.30**.
- **Total: $5.00 + $18.32 + $3.66 + $0.30 = $27.28**.

Arithmetic for 50 million closed hits per day:

- Worker requests: `351,050,000`. Overage **$102.32**.
- CPU: **$20.46**.
- **Total: $128.08**.

A campaign of **800,000** counted requests plus 10 million closed-page hits per day is about **$27.04**. **Estimated**. The campaign cap alone does not bound a closed-page flood.

At **100,000 per day**:

- Counted only: **$5.15**
- Plus 10 million closed-page hits per day: **$27.00**
- Plus 50 million closed-page hits per day: **$127.80**

## 4. Caps that keep the worst case under $40

Budget for the launch week: **$50**. Worst case must stay under **$40**. Figures below are **estimated** from the write rates **measured on staging** and the 3 ms CPU planning figure.

| Worst case | Highest daily trap cap | Hourly cap, daily / 8 rounded | Campaign cap for that 7-day daily rate | 7-day cost at that cap |
|---|---|---|---|---|
| Counted trap requests only | **1,465,000** | **183,125** | **10,255,000** | **$39.96** |
| Counted requests plus 10 million closed-page hits per day | **1,048,000** | **131,000** | **7,336,000** | **$39.95** |
| Counted requests plus 50 million closed-page hits per day | **none** | **none** | **none** | even 0 counted requests plus that flood is **$127.40** |

Current placeholders, not changed by this report: daily **150,000**, hourly **18,750**, campaign **800,000**. At those caps the counted week is **$5.30**, and the same week plus 10 million closed-page hits per day is **$27.28**.

`MAX_FLOORS_PER_DAY = 1000` can stay. One visitor walking 1,000 floors is the trap doing its job.

## 5. Free-plan fallback caps

This is no longer the main plan. It stays here so a quiet lab can still be costed on Free.

Free plan, write rates **measured on staging**, with a 50% safety margin:

| Limit | Free daily allowance | Trap requests that would exhaust it | Cap with 50% margin |
|---|---|---|---|
| Durable Object SQLite rows written | 100,000 | `100,000 / 7.9685 = 12,549` | **6,274** |
| D1 rows written | 100,000 | `100,000 / 3.242 = 30,845` | 15,422 |
| Durable Object requests | 100,000 | `100,000 / 2 = 50,000` | 25,000 |
| Worker requests | 100,000 | 100,000, including closed-page hits | 50,000 |

The Free-plan brake is Durable Object SQLite writes. A Free-plan daily trap cap of **6,200**, hourly **775**, and a campaign cap of **43,400** for 7 days would stay inside that margin. Closed-page floods still consume the 100,000 Worker requests per day. Free is only for a quiet lab, not a public launch.

## 6. Spending limits, exact quotes

Checked 19 December 2026.

[Spending limits and alerts](https://developers.cloudflare.com/billing/manage/spend-management/):

> Set spending limits for Workers and Durable Objects, or receive email alerts when spending reaches a threshold. Support for more products is coming soon.

> When a product reaches its spending limit, Cloudflare blocks supported operations until the next billing period or until you change the limit. Email alerts notify you without blocking usage.

> A limit does not guarantee a maximum invoice amount. Usage reporting and blocking take time, and some charges continue during a pause.

[Workers spending limits](https://developers.cloudflare.com/workers/platform/spend-management/):

> Set a spending limit on Workers usage charges. The limit covers requests and CPU time across all Workers in your account, after included usage. It excludes the monthly subscription fee.

> A spending limit is not an exact maximum bill. Usage reporting and blocking take time, so usage can continue after the threshold is reached. The Workers Paid subscription fee remains payable.

[Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/):

> Set a Durable Objects spending limit for requests, duration, and storage operations after included usage. Stored data charges are excluded and can continue during a pause.

[D1 billing](https://developers.cloudflare.com/d1/observability/billing/):

> Notifications on the following metrics are available: Rows Read; Rows Written.

[Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/):

> Budget alerts are informational only. They do not pause or limit usage. Your monthly invoice remains the authoritative source for billing.

| Product | Hard spending limit? |
|---|---|
| Workers | Yes. Requests and CPU after included usage. |
| Durable Objects | Yes. Requests, duration, and SQLite rows read and written. Stored data excluded. |
| D1 | No hard spending limit found. Notifications only. |
| Whole account | No. Budget alerts email only. |

Suggested owner settings, not applied:

| Control | Suggested value | What it does |
|---|---|---|
| Workers Paid | Already on. Keep it on. | Removes the Free daily caps. $5/month minimum. |
| Workers spending limit | **$20** for a launch week that must stay under $40 after the $5 subscription | Hard limit for Workers request and CPU charges after included usage. |
| Durable Objects spending limit | **$15** | Hard limit for Durable Object charges after included usage, except stored data. |
| Budget alerts | **$25** and **$40** | Email when account usage charges cross those amounts. Does not stop anything. |
| D1 rows-written notification | **40 million rows** | Emails before the 50 million included writes are used up. D1 will keep writing after that. |

A Workers spending limit is the control that can stop a 50 million closed-page flood. The daily trap cap cannot.

## 7. What this means for launch

The concurrent staging load test stored every event. The public counter can be treated as complete for that lab run.

Keep Workers Paid, set the caps and the billing controls, then confirm the production domain and D1 id. After that, production can be prepared. This report is not a deploy.

The open-source kit should ship the same caps, and a README note that a public trap needs Workers Paid plus a daily cap. Free-plan daily limits are too small for a crawled launch, and they fail closed by erroring unless the fail-soft page is reached.
