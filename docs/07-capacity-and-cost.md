# 07: Capacity and cost for production

Checked 19 December 2026 against Cloudflare’s current docs. Nothing in this report was deployed to production. Production config was not changed.

The D1 write counts below were measured again on staging database `chimney-lab` after the incremental flush and the `events_source` index drop. Probe rows were deleted afterwards. Lab tier counts were left unchanged.

## One-page summary for the Valtech owner

Please approve **Workers Paid** before the trap is public. The plan starts at **$5 per month**. Staging can stay small. A public launch week cannot safely sit on the Free plan.

The trap writes a database row for every counted visit. That is what keeps the counter honest. Those writes, not the pretty pages, drive the bill.

The counter now writes only the summary rows that changed. A 7-day launch at the recommended cap is still about **$5.15**. Uncapped traffic is cheaper than the old full rewrite, and it is still not safe to leave uncapped.

If we cap trap traffic at **100,000 requests per day**:

- A 7-day launch week is about **$5.15**.
- Almost all of that is the $5 subscription.
- The live counter can still collect a week of real numbers.

If traffic is **not** capped:

| Trap requests per day | 7-day cost, current code | Main risk |
|---|---|---|
| 100,000 | about $5.15 | Fits the paid plan’s included usage |
| 1,000,000 | about $237 if Durable Object SQLite writes match the planning estimate of 40 per trap request | Durable Object SQLite writes, which were not measured on a live object |
| 10,000,000 | about $3,001 on that same estimate | Writes, and the database may fill its 10 GB limit |

These figures cover the trap Worker, its database, and its Durable Object. They do not include the later game site, tax, or a full month of uncapped traffic.

The 1,000,000 and 10,000,000 rows are planning figures. D1 writes were measured. Durable Object SQLite writes were not. If those SQLite writes stay near the old planning figure of 12 per trap request, the same two weeks cost about **$41** and **$1,041**. Either way, a viral spike must not be able to run up a surprise bill.

Please set all of the following before launch:

1. **Workers Paid** on the Cloudflare account.
2. Production caps: **100,000 trap requests per day**, **1,000 floors per visitor per day**.
3. A **Workers spending limit of $5** and a **Durable Objects spending limit of $5**. These pause those products if charges after included usage reach the limit. They apply to the whole Cloudflare account, including staging.
4. A **budget alert at $15** for the account. This emails you. It does not stop usage.
5. A **D1 rows-written notification at 40 million**. D1 has no hard spending cap, so the daily trap cap is what actually stops database writes.

Spending limits are a backstop. They are not an exact maximum invoice. Usage reporting can lag, and some charges continue during a pause. The daily trap cap is the control that keeps a spike inside the numbers above.

The trap wastes a rule-breaking bot’s time and records what happened. It does not stop hackers.

---

## 1. Workers Paid limits and prices that matter

Sources, checked 19 December 2026:

- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
- [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/)
- [Spending limits and alerts](https://developers.cloudflare.com/billing/manage/spend-management/)
- [Workers spending limits](https://developers.cloudflare.com/workers/platform/spend-management/)
- [Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/)
- [D1 billing](https://developers.cloudflare.com/d1/observability/billing/)

Workers Paid minimum charge: **$5 USD per month**. Included usage is monthly.

| Item | Workers Paid, current docs |
|---|---|
| Worker requests | 10 million included per month, then **$0.30 per additional million**. Paid has no daily request cap. |
| Worker CPU time | 30 million CPU milliseconds included per month, then **$0.02 per additional million CPU milliseconds**. Default CPU limit **30 seconds** per invocation, configurable up to **5 minutes**. The 2–5 s chimney delay is waiting time, not CPU time. |
| D1 rows read | First **25 billion / month** included, then **$0.001 / million rows**. |
| D1 rows written | First **50 million / month** included, then **$1.00 / million rows**. |
| D1 storage | First **5 GB** included, then **$0.75 / GB-month**. One D1 database can grow to **10 GB**. That 10 GB cap cannot be raised. |
| Durable Object requests | **1 million / month** included, then **$0.15 / million**. This includes RPC calls and alarm invocations. Billable overage is rounded up to the next million. |
| Durable Object duration | **400,000 GB-s / month** included, then **$12.50 / million GB-s**. Duration uses 128 MB of memory for the whole time the object is active. |
| Durable Object SQLite rows written | First **50 million / month** included, then **$1.00 / million rows**. Each `setAlarm()` counts as one row written. Deletes count as writes. |
| Durable Object SQLite rows read | First **25 billion / month** included, then **$0.001 / million rows**. |
| Durable Object SQLite storage | **5 GB-month** included, then **$0.20 / GB-month**. One object can store up to **10 GB**. |

D1 write rule from the pricing page: an index adds another written row when a write includes the indexed column.

Measured on `chimney-lab` after the index drop:

| Statement | `rows_written` |
|---|---|
| `INSERT` one `events` row | **3** (table row, primary key, `events_timestamp`) |
| `INSERT` one `applied_flushes` row | **2** |
| First `INSERT` of an `aggregates` or `ua_stats` row | **2** |
| Additive `aggregates` update, or `updated_at` replace | **1** |
| `ua_stats` update of visits and deepest floor | **1** |
| `SELECT` of one `applied_flushes` id | **0** written, **1** read |
| `DELETE` one probe row | **1** |

### What I could not verify

- Production CPU time. Production is not deployed. Staging’s last sample was p50 0.74 ms and p99 2.53 ms over 51 invocations. The cost tables below use **3 ms per Worker request** as a planning figure, not a production measurement.
- Durable Object SQLite `rowsWritten` for our exact statements. Those counts live on the object’s SQL cursor. I did not change code to log them. Section 3 uses a conservative **40 SQLite writes per trap request**, counted from the statements the Durable Object now runs. The old report used 12.
- Exact bytes per stored event. Storage notes use **400 bytes per event**, including indexes. That is an estimate.
- Whether this Cloudflare account is already on Workers Paid.
- The later game site on Pages. This report prices the trap only.
- Tax, and any usage already on the account from other projects.

## 2. What one trap request costs in the current code

Canonical case: one successful `/chimney/{n}` request. Rate-limited and “closed for the night” requests also call the Durable Object twice and still write an event. A request that hits the global daily cap calls the Durable Object once and writes no event.

### Durable Object requests

`src/worker/index.js` calls the Durable Object twice:

1. `admit()` for the rate limit, floor cap, and daily cap.
2. `record()` for the event and the live counts.

**One successful trap request = 2 Durable Object requests.**

A later alarm is a third Durable Object request. Under steady low traffic the object sets a 2-second alarm, so alarms add up to **43,200 Durable Object requests per day**. After a batch of 8, the alarm is cleared. An empty alarm writes nothing. `/api/stats` is cached for 20 seconds and is not part of this per-trap count.

### D1 rows

The request itself usually writes **0 D1 rows**. The Durable Object keeps the event and the pending deltas in SQLite storage and flushes later:

- after **8** pending events, or
- after **2 seconds**, via the alarm.

When that event is flushed, the measured cost is:

| D1 write caused by the event | Rows written |
|---|---|
| Event table row | 1 |
| Primary key on `id` | 1 |
| Index `events_timestamp` | 1 |
| **Event total** | **3** |

Each flush also writes:

| Flush overhead, already-counted crawler traffic | Rows written |
|---|---|
| `applied_flushes` id, so a retry cannot add the same deltas twice | 2 |
| `updated_at` | 1 |
| One or two `ua_stats` rows that changed | 1 each |
| **Planning overhead used below** | **5** |

A unique visitor, naughty, thief, or curious count adds one more aggregate write the first time that daily hash is seen in that tier. Repeat requests do not add that write. Deepest floor uses `MAX()`, and only sequential descents can raise it.

Before this change, one event cost 4 D1 rows, and every flush rewrote every summary row: **66** D1 rows with the planning mix of 8 aggregate rows and 25 user-agent names. A flush of 8 repeat crawler floors cost **98** D1 rows. It now costs **29**. An empty alarm cost **66**. It now costs **0**.

At 100,000 trap requests per day, one request now causes about **5.16** D1 rows: 3 for the event, plus a share of the 5-row flush overhead across 43,200 flushes. The old model was about **32.5**.

The 30-day `events` table is required by `docs/04`. Repeat visits still create events. The live counter itself is the aggregate tables.

`applied_flushes` rows are not deleted by the nightly purge. They are small next to the events table. They are included in the write counts above.

## 3. Seven-day launch cost, current code

Assumptions:

- Every request in the scenario is a trap request.
- At 100,000 requests/day, traffic is about 1.16 requests/second, so flushes are driven by the 2-second alarm: **43,200 flushes/day**.
- At 1,000,000 and 10,000,000 requests/day, traffic fills a batch of 8 before 2 seconds, so flushes are **requests / 8**. Continuous traffic does not add empty alarms.
- Each flush writes 5 overhead rows, plus 3 D1 rows per event.
- Worker CPU: 3 ms per request.
- Durable Object SQLite writes: 40 per trap request, plus one per alarm. This part is estimated from the statements in `src/worker/trap-state.js`.
- Duration: one Durable Object kept active for 7 × 86,400 seconds × 0.125 GB = **75,600 GB-s**, inside the 400,000 GB-s included amount.
- Included monthly amounts are applied once. The rest of the month is treated as idle.
- Add the **$5** subscription.

### 100,000 trap requests per day

- Worker requests: `100,000 × 7 = 700,000`. Included. **$0**.
- CPU: `700,000 × 3 = 2,100,000` ms. Included. **$0**.
- D1 event writes: `700,000 × 3 = 2,100,000`.
- Flushes: `43,200 × 7 = 302,400`. Overhead: `302,400 × 5 = 1,512,000`.
- D1 writes total: `2,100,000 + 1,512,000 = 3,612,000`. Included. **$0**.
- Durable Object requests: `700,000 × 2 + 302,400 = 1,702,400`. Overage `702,400`, rounded up to 1 million × $0.15 = **$0.15**.
- Duration: included. **$0**.
- Durable Object SQLite writes, estimated: `700,000 × 40 + 302,400 = 28,302,400`. Included. **$0**.
- **Total: $5.00 + $0.15 = $5.15**.

The old full-rewrite model for this same week was 22,758,400 D1 writes, still inside the included 50 million, and the same **$5.15**.

### 1,000,000 trap requests per day

- Worker requests: `1,000,000 × 7 = 7,000,000`. Included. **$0**.
- CPU: `7,000,000 × 3 = 21,000,000` ms. Included. **$0**.
- D1 event writes: `7,000,000 × 3 = 21,000,000`.
- Flushes: `1,000,000 / 8 × 7 = 875,000`. Overhead: `875,000 × 5 = 4,375,000`.
- D1 writes total: `21,000,000 + 4,375,000 = 25,375,000`. Included. **$0**.
- Durable Object requests: `7,000,000 × 2 = 14,000,000`. Overage `13,000,000` × $0.15 / million = **$1.95**.
- Duration: included. **$0**.
- Durable Object SQLite writes, estimated: `7,000,000 × 40 = 280,000,000`. Overage `230,000,000` × $1 / million = **$230.00**.
- **Total: $5.00 + $1.95 + $230.00 = $236.95**.

If Durable Object SQLite writes are 12 per trap request, that line is `84,000,000`, overage **$34.00**, and the week is about **$40.95**. The old full-rewrite week was about **$97**, mostly D1.

Storage estimate: `7,000,000 × 400` bytes ≈ 2.8 GB for the week. That fits in 10 GB. Thirty days at this rate would not: `30,000,000 × 400` bytes ≈ 12 GB.

### 10,000,000 trap requests per day

- Worker requests: `10,000,000 × 7 = 70,000,000`. Overage `60,000,000` × $0.30 / million = **$18.00**.
- CPU: `70,000,000 × 3 = 210,000,000` ms. Overage `180,000,000` × $0.02 / million = **$3.60**.
- D1 event writes: `70,000,000 × 3 = 210,000,000`.
- Flushes: `10,000,000 / 8 × 7 = 8,750,000`. Overhead: `8,750,000 × 5 = 43,750,000`.
- D1 writes total: `210,000,000 + 43,750,000 = 253,750,000`.
- D1 overage: `253,750,000 − 50,000,000 = 203,750,000` × $1 / million = **$203.75**.
- Durable Object requests: `70,000,000 × 2 = 140,000,000`. Overage `139,000,000` × $0.15 / million = **$20.85**.
- Duration: included. **$0**.
- Durable Object SQLite writes, estimated: `70,000,000 × 40 = 2,800,000,000`. Overage `2,750,000,000` × $1 / million = **$2,750.00**.
- **Total: $5.00 + $18.00 + $3.60 + $203.75 + $20.85 + $2,750.00 = $3,001.20**.

If Durable Object SQLite writes are 12 per trap request, that line is `840,000,000`, overage **$790.00**, and the week is about **$1,041.20**. The old full-rewrite week was about **$1,665**.

Storage estimate: `70,000,000 × 400` bytes ≈ 28 GB. That is over the **10 GB** D1 database limit. At this rate the database can fill before the week ends, even if the bill is paid.

### What still costs money after the flush change

D1 is no longer the main launch-week risk at 100,000 or 1,000,000 requests per day. At 100,000 requests per day for **31 days**, D1 writes are about `31 × 516,000 = 15,996,000`, still inside the included 50 million. The old model gave about 101 million D1 writes for that month.

Durable Object SQLite writes are the remaining uncertainty. On every counted request the object currently rewrites its aggregate table, its user-agent table, and the pending deltas. That is why the planning figure rose from 12 to 40. Those writes were not measured on a live object.

## 4. Write savings that were kept, and savings that were refused

These checks used the honesty rules in `docs/04` and `docs/01`. Public counts stay the same.

| Change | Status | Why |
|---|---|---|
| Incremental summary updates | Done | Only changed rows are written. Unique tier counts still rise only on the first daily hash. Deepest floor still uses `MAX()` from sequential descents. |
| Skip the summary rewrite when an alarm finds no pending events | Done | An empty flush writes nothing. |
| Clear the 2-second alarm after a batch-of-8 flush | Done | Leftover events still flush on the next alarm if traffic stops mid-batch. |
| Write a user-agent row only when visits or deepest floor change | Done | Jumps still do not raise the deepest floor. Rate-limited and closed attempts still do not update the leaderboard. |
| Drop the `events_source` index | Done | Code, stats, cleanup, and tests were searched. Nothing filters or groups by `source`. The column stays. Staging uses `chimney-lab`. Production is configured for `chimney-wild`. |
| Keep `events_timestamp` | Kept | The nightly 30-day purge deletes by timestamp. |
| Store repeat-floor visits only in aggregates, not as events | Refused | `docs/04` keeps an `events` row for the audit trail and the 30-day retention. |
| Stop writing events for rate-limited or closed attempts | Refused | Those attempts are counted on purpose. |

## 5. Recommended production caps and billing controls

Current production placeholders, not changed by this report:

- `GLOBAL_DAILY_CAP = 50000` with the comment `REVISIT BEFORE LAUNCH`
- `MAX_FLOORS_PER_DAY = 1000`

### `GLOBAL_DAILY_CAP = 100000`

This is the spike brake. After 100,000 trap requests in a UTC day, the Worker returns the closed/capped response and logs the alert. D1 has no spending limit, so this cap is what stops database writes.

Why 100,000:

- A 7-day launch at the cap stays near **$5.15** with the current code, including the higher Durable Object SQLite estimate.
- Thirty days of events at 400 bytes is about 1.2 GB, inside the 10 GB database limit.
- 50,000 would also be safe, and is the current placeholder. 100,000 leaves more room for a real crawl day without opening the 1,000,000/day cost case.

Home page, `robots.txt`, `llms.txt`, and `/api/stats` do not count toward this trap cap. They still count as Worker requests. At this cap they remain inside the paid plan’s included 10 million requests for a launch month.

### `MAX_FLOORS_PER_DAY = 1000`

Keep 1,000. One visitor walking 1,000 floors is the trap doing its job: about 33 to 83 minutes of 2–5 s pages. That visitor can write at most 3,000 D1 event rows, which is small next to the daily cap. After 1,000 floors the visitor still gets “The chimney is closed for the night”, and the attempt is still counted.

A lower value such as 250 would save writes from one persistent crawler, but it would also shorten the time-wasting. The daily global cap is the bill control. The per-visitor floor cap is the fairness and abuse control.

### Spending limits, checked against current Cloudflare docs

Checked 19 December 2026. A hard spending limit here means Cloudflare’s docs say the product can be paused or blocked when a dollar or usage threshold is reached. A notification or budget alert only emails. It does not stop usage.

| Product | Hard spending limit? | What the docs say |
|---|---|---|
| Workers | **Yes.** | [Spending limits and alerts](https://developers.cloudflare.com/billing/manage/spend-management/): “Set spending limits for Workers and Durable Objects.” When a Workers limit is reached, Cloudflare blocks supported operations. [Workers spending limits](https://developers.cloudflare.com/workers/platform/spend-management/): the limit covers requests and CPU time after included usage, excludes the monthly subscription fee, and “is not an exact maximum bill.” [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) also point to this spending limit. |
| Durable Objects | **Yes.** | Same billing page: Durable Objects have their own product-wide spending limit. Counted charges are requests, duration, and SQLite rows read and written. Stored data is excluded and can continue during a pause. [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/) both say to set a Durable Objects spending limit. |
| D1 | **No hard spending limit found.** | [Spending limits and alerts](https://developers.cloudflare.com/billing/manage/spend-management/) lists Workers and Durable Objects, and says “Support for more products is coming soon.” [D1 billing](https://developers.cloudflare.com/d1/observability/billing/) offers notifications for rows read and rows written. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) says that on Paid, usage above the included amounts is billed. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) lists size and query limits, not a dollar spending cap. |
| Whole account | **No.** Budget alerts email only. | [Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/): “Budget alerts are informational only. They do not pause or limit usage.” [Usage-based billing](https://developers.cloudflare.com/billing/understand/usage-based-billing/) says the same for spending limits vs alerts. |

What I could not verify:

- Whether this Cloudflare account already has Workers or Durable Objects spending limits turned on. I did not open billing settings, and I did not ask for tokens.
- Whether D1 usage notifications are available on this account’s plan. The D1 billing page says the notifications exist. The usage-based billing page says some notifications need Professional or higher.
- Whether a spending limit would fire in time to stop a sudden spike. The docs say reporting and blocking take time, and a limit is not an exact invoice ceiling.
- Any future D1 spending-limit feature. The current billing page says more products are coming soon.

### What to ask the Valtech owner to set

Cloudflare spending limits are account-wide. A limit on this account also covers the staging Worker. See [Spending limits and alerts](https://developers.cloudflare.com/billing/manage/spend-management/).

| Control | Where | Suggested value | What it does |
|---|---|---|---|
| Workers Paid | Billing | On, before production | Removes the Free daily caps. $5/month minimum. |
| Workers spending limit | Billing → Spend Management | **$5** | Hard limit for Workers request and CPU charges after included usage. Pauses Workers on the account. Does not include the $5 subscription. Does not include D1 or Durable Objects. [Workers spending limits](https://developers.cloudflare.com/workers/platform/spend-management/) |
| Durable Objects spending limit | Billing → Spend Management | **$5** | Hard limit for Durable Object charges after included usage, except stored data. [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) |
| Budget alert | Billing → Billable Usage | **$15** | Emails when account usage charges cross $15. Does not stop anything. [Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/) |
| D1 rows-written notification | D1 billing / Notifications | **40 million rows** | Emails before the 50 million included writes are used up. D1 will keep writing after that. [D1 billing](https://developers.cloudflare.com/d1/observability/billing/) |

Also add an email address on the Workers and Durable Objects spending limits. Dashboard limits do not send mail unless a notification address is set. [Spending limits and alerts](https://developers.cloudflare.com/billing/manage/spend-management/)

These controls do **not** make a surprise bill impossible on their own:

- D1 has notifications, not a hard spending limit, in the current docs.
- Workers and Durable Objects spending limits can lag, and they are not an exact invoice ceiling.
- The production daily trap cap is required even after the billing limits are set, because it is the control that stops D1 writes.

If the owner wants a stricter ceiling, keep `GLOBAL_DAILY_CAP` at **50,000** until production CPU and Durable Object SQLite writes have been measured. Do not launch with the cap unset.

## 6. What this means for launch

Approve Workers Paid, set the caps and the billing controls, then confirm the production domain and D1 id. After that, production can be prepared. This report is not a deploy.

The open-source kit should ship the same caps, and a README note that a public trap needs Workers Paid plus a daily cap. Free-plan daily limits are too small for a crawled launch, and they fail closed by erroring, not by a planned chimney page.
