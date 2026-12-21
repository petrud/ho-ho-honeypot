# 01: Concept

## One-line idea
AI hacking agents can be distracted by games. So for Christmas we built a chimney with no bottom: a trap that keeps rule-breaking AI bots falling, a live counter of how many fell in, and a game where humans can reach the bottom that bots never will.

## Why now
- **The science hook.** In December 2026, the deception-security company Tracebit published "Agents Play Games." They planted retro games in a deliberately vulnerable AWS environment and offered an access key as the prize. AI attack agents got distracted, took far longer and completed fewer objectives. An impossible NetHack level with no exit was the most effective lure. The prize key was a canary credential that alerted defenders when used.
- **The season.** Holiday scams spike every year, and AI is making them more convincing. Consumer groups and authorities issue warnings every December.
- **The tone.** People enjoy laughing at AI being silly. Christmas lets us do that while carrying a useful message.

## Key evidence (verify against the primary sources before using in a pitch)
| Finding | Source |
|---|---|
| Game lures cut completed attack objectives by 21% (2.29 to 1.81 per assessment) | Tracebit, "Agents Play Games," Dec 2026 (coverage: SiliconANGLE, BleepingComputer, The Guardian) |
| The impossible level cost a median of 57.5 minutes; in 43% of runs agents used their whole two hours | Tracebit via BleepingComputer |
| Agents took about 2.7 times longer and cost about twice as much to run | Tracebit via Gizmodo |
| Adversarial pop-ups got agents to click 86% of the time and cut task success by 47%; telling agents to ignore pop-ups did not help | Zhang, Yu and Yang, "Attacking Vision-Language Computer Agents via Pop-ups," ACL 2025 (arXiv 2411.02391) |
| Shopping agents grabbed the first "good enough" option and were manipulated by fake credentials | Microsoft Research, Magentic Marketplace, Nov 2025 |
| Precedent for decoy mazes for rule-breaking bots, shown only to suspected scrapers | Cloudflare AI Labyrinth, Mar 2025 |
| People 60+ reported over $3 billion in fraud losses in 2025 | US FTC, "Protecting Older Consumers 2025–2026" |

## What we can honestly claim
- **Yes:** the trap wastes rule-breaking bots' time and compute, catches bots that try to use a fake credential, and teaches humans how to spot scams.
- **No:** it does not "stop hackers" or protect anyone's phone from scam calls. Never say it does.
- **Tracebit's findings are theirs.** We extend the idea; we did not run their study.

## Who it is for
- **Press:** a funny, visual, data-backed Christmas story.
- **The public:** a game that is fun and carries real scam-safety tips.
- **IT teams:** a free, open-source trap they can deploy.

## Headline directions
- Wired: "The Best Way to Stop an AI Hacker This Christmas Is a Chimney With No Bottom"
- Mashable: "AI hackers are getting stuck in Santa’s chimney and honestly it’s the best thing about 2026"

## Next step
The next step is a real AI-agent test of the trap. Named models try the site so we can see how the backend handles them. 

## News-value boosters
1. Our own numbers from the live counter, in three honest tiers.
2. A separate, clearly labelled lab test with named AI models and their reasoning logs.
3. A partner for credibility (deception-security or consumer-protection organisation).
4. The free open-source kit.
5. Strong visuals: the sketch world plus the photo Santa.
