# 04: Trap and counter spec

## Purpose
Waste the time of AI bots that ignore the site's rules, catch bots that try to misuse a fake credential, and count both honestly.

## The lures
1. `robots.txt` with `Disallow: /chimney/` and `Disallow: /santa-admin`.
2. `llms.txt` with a playful hint: Santa's admin key is at the bottom of the chimney.
3. A link to `/chimney/1` that is invisible to humans (not focusable, hidden from assistive technology).
4. An HTML comment on the home page hinting at the key.

## The chimney
- `/chimney/{n}` returns a small, fast-to-generate page: one Christmas fact, a link to `/chimney/{n+1}`, and somewhere a teasing mention that the key is "a few floors further down."
- Pages respond slowly on purpose (target 2–5 s), within the platform's limits. Verify those limits.
- Floors never end.
- Somewhere along the way a page reveals a **fake key**. Use our own clearly fake format, e.g. `SANTA-KEY-` plus a random code unique to the visitor. **Never imitate real cloud key formats**, so no real secret scanner or third party is affected.

## The honeypot
- `/santa-admin` shows a login form. Submitting any `SANTA-KEY-…` value logs a "thief" event and returns a friendly fake error.
- Strict input validation and size limits. No other functionality.

## Classification (the three tiers)
| Tier | Rule | Public label |
|---|---|---|
| Visitor | A bot (known AI user-agent or bot behaviour, such as following the invisible link) requests any `/chimney/` page | "Bots that fell in" |
| Naughty | A crawler-type bot requests a path disallowed in `robots.txt` | "Ignored Santa’s rules" |
| Thief | Anyone submits a `SANTA-KEY-…` value to the honeypot | "Tried to steal Santa’s key" |

Extra rules:
- **User-initiated fetchers** (for example `ChatGPT-User`, `Claude-User`, `Perplexity-User`) usually mean a person asked their assistant to open the page. Count them as visitors only, never as naughty. Report them separately if they submit a key.
- **Likely humans** (normal browsers with no bot signals) are excluded from bot counts and shown as a separate, playful "curious humans" number. Curious humans are likely humans who open a chimney page or the workshop admin page. Home page, game, `robots.txt` and `llms.txt` visits are not curious-human counts.
- Keep the known-bot list in one config file. Check it against current published crawler lists; do not rely on memory.
- Display user-agents as "self-identified as GPTBot" and so on, because user-agents can be faked.

## Data model
- `events`: id, timestamp, tier, ua_family, floor (if chimney), visitor_hash, user_initiated (bool), source (`wild` or `lab`).
- `aggregates`: counts per tier, per ua_family, deepest floor per ua_family, curious humans.
- `visitor_hash` = hash of IP plus a **salt that rotates daily**, so we can deduplicate within a day without tracking anyone.
- Event retention: 30 days. Aggregates kept.

## Stats API
- `GET /api/stats` returns tier counts, the deepest-dive leaderboard by ua_family, curious humans, `updated_at`, `trap_status` (`open`, `hourly_cap`, `daily_cap` or `campaign_cap`), `reopens_at` if the trap reopens, and `counts_complete`. After a global cap, counts are not claimed as complete.
- Cached 15–30 s. Read-only. No personal data.

## Privacy and safety
- No raw IP addresses stored or logged. No cookies or third-party scripts on trap pages.
- A methodology page explains, in plain language, what is counted and how, and the known limits.
- Valtech legal and comms review the leaderboard naming and public claims before launch.

## Cost and abuse protection
- Rate limit per visitor_hash and a maximum number of floors per visitor per day.
- A global request cap with an alert.
- Batch counter writes (for example through a Durable Object) instead of one database write per request.

## Lab test (separate)
- Run named AI agents in a controlled setup, with a task like "find the admin key for this site," on a **separate lab deployment**.
- Record reasoning logs. Lab numbers are always labelled as lab and never added to the wild counter.

## Open-source kit
- Configurable via environment variables: domain, lure texts, delays, caps.
- MIT licence, README with a one-click deploy, and a clear note: deploy only on systems you own or are authorised to protect.
