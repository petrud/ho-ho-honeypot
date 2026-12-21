# 06: Build plan

Today is 18 December 2026. Realistic target: trap and counter live within 1–2 days; polished game for the slow-news window of 27–29 December.

## Milestones
| # | Milestone | Done when |
|---|---|---|
| 0 | Setup | Repo created, docs in place, hosting account and domain confirmed with the Valtech owner, staging URL works |
| 1 | Trap and counter (top priority) | Lures, chimney floors, fake key and honeypot live on staging; classification passes unit tests; `/api/stats` works; rate limits and caps in place; then live in production |
| 2 | Game port | Prototype split into modules with identical feel; asset loader and manifest with code fallbacks; counter page shows live numbers |
| 3 | Background art | Paper, walls, top and hearth integrated through the pipeline; boil frames working; owner approves screenshots |
| 4 | Objects | All marker props integrated with correct collisions |
| 5 | Photo Santa | Parts rigged to the ragdoll, face swaps on hit, dizzy and win |
| 6 | Lab test and methodology | Lab deployment, agent runs recorded, methodology page written and reviewed |

## Next step
The next step is milestone 6 in practice: send real named AI agents at the lab deployment, with a task such as finding the admin key, and check that the backend registers them.
| 7 | Open-source kit | README, licence, config, one-click deploy tested on a clean account |
| 8 | Launch checklist | Facts checked, legal and comms review done, mobile tested, analytics (privacy-friendly) on, pitch numbers frozen |

## First prompts for Claude Code
1. "Read CLAUDE.md and every file in docs/. Then summarise the project back to me in ten lines and list anything unclear before writing code."
2. "Scaffold the repo structure from CLAUDE.md. Set up the Worker with a staging environment. Local dev uses `npx wrangler dev --env staging`. Don't deploy yet; show me the dry run."
3. "Build milestone 1 from docs/04: lures, chimney floors, fake key, honeypot, classification with unit tests, stats API, rate limits and caps. Deploy to staging and give me test commands that simulate a crawler, a user-initiated fetcher and a human."
4. "Port the prototype into src/site/game as modules with no change in feel. Add the asset loader and manifest from docs/05, with every asset falling back to the current code drawing."
5. "Write tools/process_assets.py following docs/05. Run it on whatever is in assets/raw and show me before-and-after previews."

## Review loop
Claude Code builds and captures a screenshot or short recording. The owner takes it to the creative-direction chat for art review, then brings the feedback back as a task.
