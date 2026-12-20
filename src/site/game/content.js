/* Win card copy. TODO-COMMS: every string below is a draft and needs sign-off from comms. */
window.WIN_COPY={
  title:'Hearth reached.',                                     // TODO-COMMS
  line:'1,225 m. The bots are still falling.',                // TODO-COMMS
  timeLabel:'your time to the hearth',                        // TODO-COMMS
  again:'Fall again'                                          // TODO-COMMS
};

/* Live counter panel copy. TODO-COMMS: all strings are drafts. */
window.STATS_COPY={
  title:'bots trapped in the chimney',                        // TODO-COMMS
  soon:'counting starts soon',                                // TODO-COMMS
  humans:'curious humans peeked too',                         // TODO-COMMS
  atLeast:'at least ',                                        // TODO-COMMS: shown while the API says counts are not complete
  test:'test data'                                            // TODO-COMMS: shown when the API says its numbers are not from the real world
};

/* Scam stat line, game-over and win cards only. TODO-VERIFY: wording taken from docs/01-concept.md
   ("People 60+ reported over $3 billion in fraud losses in 2025", US FTC, Protecting Older Consumers 2025–2026).
   Check the primary FTC source before launch. */
window.SCAM_STAT='People 60+ reported over $3 billion in fraud losses in 2025 (FTC).';   // TODO-VERIFY, TODO-COMMS

/* Snowflake pickup, first grab at full lives. Same pop style and 1 s timing as "+1 UP". TODO-COMMS */
window.SNOW_COPY={
  full:'Power up!'                                            // TODO-COMMS
};

/* Personal best, stored on this device only. TODO-COMMS */
window.BEST_COPY={
  line:'your best: ',                                         // TODO-COMMS: followed by the depth, e.g. "your best: 450 m"
  saved:'best is saved on this device'                        // TODO-COMMS: game-over card only
};
