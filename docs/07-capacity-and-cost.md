# 07: Capacity and cost for production

Checked 19 December 2026 against Cloudflare’s current docs. Nothing in this report was deployed to production. Production config was not changed.

Staging load test on `chimney-lab` and Worker `down-the-chimney-staging`: 2,000 trap requests, 10 at a time, delays 0 ms and a raised rate limit for that lab run only. Those two vars were restored afterwards. Production never received them.

## One-page summary for the Valtech owner

Please approve **Workers Paid** before the trap is public. The plan starts at **$5 per month**. A public launch week cannot safely sit on the Free plan.

The live staging measurement is **53.48 Durable Object SQLite rows written per trap request**, plus **0.08 `setAlarm()` calls**. Cloudflare bills each `setAlarm()` as one row written, so the billed figure is **53.56** per trap request. That is above the earlier planning figures of 12 and 40. D1 writes were **3.94 rows per stored event**.

The same load test also found a counter bug: 2,000 requests returned HTTP 200, but only **1,045** events were stored. Concurrent flushes can overwrite events that arrive while D1 is writing. Unique tier counts stayed at 1 because every request came from one lab address. The public counter is not safe to treat as complete until that flush race is fixed.

A 7-day launch at the current staging/production placeholder cap of **150,000 trap requests per day**, with no extra closed-page flood, is about **$11.54**. Almost all of the usage charge is Durable Object SQLite writes.

Closed pages after a cap still run the Worker on `/chimney/*` and `/santa-admin`. Those hits write no D1 events. They still count as Worker requests. At **10 million closed-page hits per day** for 7 days, the same week is about **$33.51**. At **50 million closed-page hits per day**, it is about **$134**. Caps on counted trap requests do not stop that flood.

To keep a worst case under **$40** for one launch week, with the measured write rates:

- Counted trap traffic alone: daily cap at most **225,000**. Hourly cap **28,125**. Campaign cap can stay **800,000**.
- Counted traffic plus **10 million closed-page hits per day**: daily cap at most **167,000**.
- Counted traffic plus **50 million closed-page hits per day**: **no trap cap keeps the week under $40**. Worker requests dominate. A Workers spending limit, or serving the closed page as a static asset, is required for that flood.

Recommended until the flush race and the write count are fixed: keep **Workers Paid**, set the daily trap cap to **100,000**, hourly **12,500**, campaign **800,000**, and set a Workers spending limit. A 7-day week at 100,000 counted requests is about **$5.15**. The same week plus 10 million closed-page hits per day is about **$27.00**.

Please set all of the following before launch:

1. **Workers Paid** on the Cloudflare account.
2. Production caps: **100,000 trap requests per day**, **12,500 per hour**, **800,000 for the campaign**, **1,000 floors per visitor per day**. Revisit after the flush race is fixed and Durable Object writes are measured again.
3. A **Workers spending limit** and a **Durable Objects spending limit**. These pause those products if charges after included usage reach the limit. They apply to the whole Cloudflare account, including staging.
4. A **budget alert** for the account. This emails you. It does not stop usage.
5. A **D1 rows-written notification**. D1 has no hard spending cap, so the daily trap cap is what actually stops database writes.

Spending limits are a backstop. They are not an exact maximum invoice. Usage reporting can lag, and some charges continue during a pause.

The trap wastes a rule-breaking bot’s time and records what happened. It does not stop hackers.

---

## 1. Measured staging writes

Sources for the live counters:

- Durable Object SQL cursor `rowsWritten` / `rowsRead`, documented at [SQLite storage API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).
- D1 `meta.rows_written` / `meta.rows_read`, documented at [D1 return objects](https://developers.cloudflare.com/d1/worker-api/return-object/).
- `setAlarm()` billed as one row written, documented at [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

Load-test window, lab `/api/stats` `lab_writes`:

| Counter | Before | After | Delta |
|---|---|---|---|
| Durable Object SQLite rows written | 1,212 | 108,175 | **106,963** |
| Durable Object SQLite rows read | 2,546 | 216,159 | **213,613** |
| D1 rows written | 209 | 4,331 | **4,122** |
| D1 rows read | 41 | 1,680 | **1,639** |
| `setAlarm()` calls | 21 | 176 | **155** |
| HTTP 200 trap responses | | | **2,000** |
| Events stored in D1 | 123 | 1,169 | **1,046**, of which **1,045** were `/santa-admin` after 14:24:20 UTC |

Per trap request, **measured**:

| Item | Value | Label |
|---|---|---|
| Durable Object SQLite rows written | 106,963 / 2,000 = **53.48** | measured |
| `setAlarm()` calls | 155 / 2,000 = **0.08** | measured |
| Billed Durable Object rows written, including `setAlarm()` | **53.56** | measured writes + documented alarm billing |
| Durable Object SQLite rows read | 213,613 / 2,000 = **106.81** | measured |
| D1 rows written per HTTP trap request | 4,122 / 2,000 = **2.06** | measured, and low because events were lost |
| D1 rows written per stored event | 4,122 / 1,045 = **3.94** | measured |
| Unique visitors | **1** | measured; Cloudflare sets `CF-Connecting-IP`, so one machine is one daily hash |

The lab counter excludes the extra SQLite writes used only to persist these measurement totals. Production will not have that table.

Cloudflare dashboard metrics were not readable from this session: the GraphQL Analytics API needs an Account Analytics token, and none was requested or used. `wrangler d1 info chimney-lab --env staging` later showed **1,810 rows written in 24h**. That dashboard figure had not yet caught up with the load test. Treat it as lagged, not as the load-test total.

CPU p50/p99 were not remeasured in this run. The previous staging sample was p50 **0.74 ms** and p99 **2.53 ms**. Cost tables below still use **3 ms per Worker request** as an **estimated** planning figure.

### Flush race found by the load test

`record()` and `flush()` both `await`. `flush()` loads pending events, waits for the D1 batch, then writes that old snapshot back:

```544:552:src/worker/trap-state.js
  async flush() {
    await this.ready;
    const state = this.loadCounter();
    if (!hasPending(state)) return;
    this.saveCounter({ ...state, flushId: state.flushId || crypto.randomUUID() });
    const locked = this.loadCounter();
    await flushCounter(locked, this.d1Adapter(), () => crypto.randomUUID());
    this.saveCounter(locked);
    if (!hasPending(locked)) await this.ctx.storage.deleteAlarm();
  }
```

A second request can `record()` during the D1 wait. The later `saveCounter(locked)` then drops that event. Sequential smoke tests did not hit this. The concurrent load test did.

Proposed fix, not applied: after the D1 batch, reload pending state and clear only the events and deltas that belonged to the flush id. Do not write back a stale snapshot. Then rerun the 2,000-request load test and confirm 2,000 stored events.

Because Durable Object writes per request are **53.56**, above 12, write-reduction options to consider after the race fix, not applied:

1. Stop rewriting every aggregate and user-agent row on every request. Write a row only when that value changed.
2. Keep rate, floor, and global counters, and delay summary writes until flush.
3. Leave the write count as measured and lower the daily cap.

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

Free daily limits reset at 00:00 UTC. Going over a Free limit errors. It does not serve the planned closed page.

## 3. Worst-case 7-day cost, including closed-page hits

Assumptions:

- Counted trap requests use the **measured** 53.56 billed Durable Object writes and **3.94** D1 writes per stored event. Using 3.94 rather than 2.06 is the honest worst case once the flush race is fixed.
- Closed-page hits after a cap: **estimated** 0 extra D1 writes and 0 extra Durable Object writes once the isolate has cached the closed state. Each closed hit is still **1 Worker request**. That Worker-request count is the worst case for a flood.
- CPU: **3 ms** per Worker request, **estimated**.
- Duration: one Durable Object kept active for 7 × 86,400 × 0.125 GB = **75,600 GB-s**, inside the included 400,000 GB-s. **Estimated**.
- Included monthly amounts are applied once. The rest of the month is treated as idle.
- Add the **$5** subscription.

### Counted trap traffic only, current placeholder cap 150,000 per day

- Trap requests: `150,000 × 7 = 1,050,000`. Worker requests included. **$0**. **Estimated** from the cap.
- D1 writes: `1,050,000 × 3.94 = 4,137,000`. Included. **$0**. **Estimated** from the measured per-event rate.
- Durable Object requests: `1,050,000 × 2 + 1,050,000 / 8 = 2,231,250`. Overage rounded up to 2 million × $0.15 = **$0.30**. **Estimated**.
- Durable Object SQLite writes: `1,050,000 × 53.56 = 56,238,000`. Overage `6,238,000 × $1 / million` = **$6.24**. **Estimated** from the measured per-request rate.
- **Total: $5.00 + $0.30 + $6.24 = $11.54**.

### Closed-page flood after that cap

| Closed-page hits per day | 7-day Worker requests, including 1,050,000 counted | 7-day cost | Label |
|---|---|---|---|
| 1,000,000 | 8,050,000 | **$11.54** | estimated; still inside 10 million included Worker requests |
| 10,000,000 | 71,050,000 | **$33.51** | estimated; Worker request and CPU overage appear |
| 50,000,000 | 351,050,000 | **$134.31** | estimated; Worker requests dominate |

Arithmetic for 10 million closed hits per day:

- Worker requests: `1,050,000 + 70,000,000 = 71,050,000`. Overage `61,050,000 × $0.30 / million` = **$18.31**.
- CPU: `71,050,000 × 3 = 213,150,000` ms. Overage `183,150,000 × $0.02 / million` = **$3.66**.
- D1 and Durable Object writes stay at the counted-cap amounts, because closed hits write no events.
- **Total: $5.00 + $18.31 + $3.66 + $0.30 + $6.24 = $33.51**.

Arithmetic for 50 million closed hits per day:

- Worker requests: `351,050,000`. Overage **$102.32**.
- CPU: **$20.46**.
- **Total: $134.31**.

A campaign of **800,000** counted requests, with no closed-page flood, is about **$5.15**. **Estimated** from the measured write rates. The campaign cap alone does not bound a closed-page flood.

## 4. Caps that keep the worst case under $40

Budget for the launch week: **$50**. Worst case must stay under **$40**. Figures below are **estimated** from the measured write rates and the 3 ms CPU planning figure.

| Worst case | Highest daily trap cap | Hourly cap, daily / 8 rounded | Campaign cap | 7-day cost at that cap |
|---|---|---|---|---|
| Counted trap requests only | **225,000** | **28,125** | **800,000** | **$39.81** |
| Counted requests plus 10 million closed-page hits per day | **167,000** | **20,875** | **800,000** | **$39.93** |
| Counted requests plus 50 million closed-page hits per day | **none** | **none** | **none** | even 0 counted requests plus that flood is **$127.40** |

Current placeholders, not changed by this report: daily **150,000**, hourly **18,750**, campaign **800,000**. At 150,000 per day, a 12.5 million closed-page flood per day is the last round figure that stays under $40 (**$39.81**). 50 million closed-page hits per day does not.

Until the flush race is fixed, prefer the lower daily cap **100,000**:

- Counted only: **$5.15**
- Plus 10 million closed-page hits per day: **$27.00**
- Plus 50 million closed-page hits per day: **$127.80**

`MAX_FLOORS_PER_DAY = 1000` can stay. One visitor walking 1,000 floors is the trap doing its job.

## 5. Free-plan fallback caps

Free plan, **measured** write rates, with a 50% safety margin:

| Limit | Free daily allowance | Trap requests that would exhaust it | Cap with 50% margin |
|---|---|---|---|
| Durable Object SQLite rows written | 100,000 | `100,000 / 53.56 = 1,867` | **933** |
| D1 rows written | 100,000 | `100,000 / 3.94 = 25,380` | 12,690 |
| Durable Object requests | 100,000 | `100,000 / 2 = 50,000` | 25,000 |
| Worker requests | 100,000 | 100,000, including closed-page hits | 50,000 |

The Free-plan brake is Durable Object SQLite writes. A Free-plan daily trap cap of **900**, hourly **113**, and a campaign cap of **6,300** for 7 days would stay inside that margin. Closed-page floods still consume the 100,000 Worker requests per day. Free is only for a quiet lab, not a public launch.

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
| Workers Paid | On, before production | Removes the Free daily caps. $5/month minimum. |
| Workers spending limit | **$20** for a launch week that must stay under $40 after the $5 subscription | Hard limit for Workers request and CPU charges after included usage. |
| Durable Objects spending limit | **$15** | Hard limit for Durable Object charges after included usage, except stored data. |
| Budget alert | **$40** | Emails when account usage charges cross $40. Does not stop anything. |
| D1 rows-written notification | **40 million rows** | Emails before the 50 million included writes are used up. D1 will keep writing after that. |

A Workers spending limit is the control that can stop a 50 million closed-page flood. The daily trap cap cannot.

## 7. What this means for launch

Do not treat the public counter as complete until the flush race is fixed and a concurrent load test stores every event.

Approve Workers Paid, set the caps and the billing controls, then confirm the production domain and D1 id. After that, production can be prepared. This report is not a deploy.

The open-source kit should ship the same caps, and a README note that a public trap needs Workers Paid plus a daily cap. Free-plan daily limits are too small for a crawled launch, and they fail closed by erroring, not by a planned chimney page.
