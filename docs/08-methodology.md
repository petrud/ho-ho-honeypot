# 08: Methodology notes

These notes explain the public counter in plain language. They will also appear on the public methodology page.

## What the trap counts

The live counter reports three honest tiers:

- **Bots that fell in:** each request in which a bot, or a visitor that followed the invisible chimney link, opened a `/chimney/` page. Repeat floor requests count again. Bots that share an IP are not collapsed into one.
- **Ignored Santa’s rules:** each request in which a crawler-type bot opened a path that `robots.txt` asks bots not to visit.
- **Tried to steal Santa’s key:** anyone submitted a `SANTA-KEY-…` value to the workshop form.

Likely humans are not counted as bots.

## Curious humans

**Curious humans** are likely humans who open a chimney page or the workshop admin page. A likely human is a normal browser with no bot signals. The public label is “Likely humans who opened a chimney or admin page”.

A visit to the home page, the game, `robots.txt`, or `llms.txt` is not a curious-human count. In production those files are static assets and do not go through the trap Worker.

## Public numbers whose meaning changes

- **Curious humans:** now explicitly limited to likely humans who open `/chimney/` or `/santa-admin`. Home-page visits are not included. The stored count already used that rule, because the Worker never recorded home-page visits. The public label now says so.
- **Bots that fell in** and **Ignored Santa’s rules:** now count every matching request, not one visit per hashed IP per day.
- **Tried to steal Santa’s key, user-initiated thieves, deepest-dive leaderboard, closed attempts, and 429 counts:** meaning unchanged.

## Caps and incomplete counts

The trap has three global caps:

- an hourly pace limit
- a daily limit
- a campaign total that never resets

`/api/stats` includes `trap_status`:

- `open`
- `hourly_cap`
- `daily_cap`
- `campaign_cap`

If the trap is closed by the hourly or daily cap, `reopens_at` is the UTC time it can open again. The campaign cap does not reopen.

A per-visitor floor limit is different. After 1,000 floors in a day, that visitor still sees the closed page, and the attempt is still counted.