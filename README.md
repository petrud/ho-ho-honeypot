# Ho Ho Honeypot

Live site: [https://hohohoneypot.site/](https://hohohoneypot.site/)

A Christmas site from Valtech with four parts:

1. A hidden, bottomless chimney of pages that wastes the time of bots that ignore the site’s rules.
2. A live counter of those visits, shown in honest tiers.
3. A browser game where people steer Santa down a chimney that has a bottom.
4. This open-source kit, so another team can deploy the trap on a system they own or are authorised to protect.

Bots never play the game. The game and the trap are two separate chimneys.

## Run locally

```
npm install
npm run db:local
npm run dev
```

Open `http://127.0.0.1:8787/`. Put `HASH_SALT` in `.dev.vars`. Never commit that file.

## Tests

```
npm test
```

## Deploy

Use Cloudflare Workers, D1, and a Durable Object. Staging is the lab environment. Production needs a confirmed domain, a real D1 id, `HASH_SALT` as a platform secret, rate limits, and spending caps.

Do not deploy this trap on systems you do not own or are not authorised to protect.

## Licence

MIT. See `LICENSE`.
