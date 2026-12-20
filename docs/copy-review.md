# Copy review: every string in `src/site/game/content.js`

Sizes are CSS px, read from `src/site/game/index.html`. "Hand" is Chimney Hand, "Body" is Nunito Sans. Phone = screens 900 px wide or less.

| Key | Text | Shown where | Font, size | Status |
|---|---|---|---|---|
| `WIN_COPY.title` | Hearth reached. | Win card headline | Hand, 36 | TODO-COMMS |
| `WIN_COPY.line` | 1,225 m. The bots are still falling. | Win card, under your time | Body, 16 | TODO-COMMS |
| `WIN_COPY.timeLabel` | your time to the hearth | Win card, under the time | Body, 14 (grey) | TODO-COMMS |
| `WIN_COPY.again` | Fall again | Win card button | Hand, 27 | TODO-COMMS |
| `STATS_COPY.title` | bots trapped in the chimney | Left panel title | Hand, 19 (15 on phone) | TODO-COMMS |
| `STATS_COPY.soon` | counting starts soon | Left panel, when no real number | Hand, 21 (16 on phone) | TODO-COMMS |
| `STATS_COPY.humans` | curious humans peeked too | Left panel, small line under the number, only if the API sends a figure above 0 | Body, 12 (11 on phone) | TODO-COMMS |
| `STATS_COPY.atLeast` | at least | Left panel, before the number when counts are incomplete | Hand, 34 (24 on phone), same size as the number | TODO-COMMS |
| `STATS_COPY.test` | test data | Left panel tag, when the API says the numbers are not real-world | Body, 11, capitals | TODO-COMMS |
| `SCAM_STAT` | People 60+ reported over $3 billion in fraud losses in 2025 (FTC). | Game-over and win cards, under the scam tip | Body, 14 (grey) | **TODO-VERIFY** against the FTC source in docs/01, TODO-COMMS |

## Things to know when reviewing
- **Font rule:** the project rule is Hand at 20 px and above, Body below. Three left-panel strings break it today: the title (19 and 15 px) and "counting starts soon" on a phone (16 px) are set in Hand. Say if you want them moved to Body or made 20 px or larger.
- **Sentence case and apostrophes:** none of these strings has an apostrophe. All follow sentence case, except `title` and `soon`, which are all lower case to match the handwritten notes.
- **Not in content.js:** the other game copy (start card, game-over jokes, scam tips, bot toasts, level names, margin notes) is still inline in `index.html`.
