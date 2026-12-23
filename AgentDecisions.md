# Gravehook implementation decisions

| When | Decision | Reason and review point |
|---|---|---|
| v1.1 adoption | Use the two v1.1 documents directly under Docs as the specifications. Keep the supplied legacy copies for history. | The revised plan explicitly places P2.4 before steering and retains numbering for earlier evidence. |
| P2.4 | Preserve a locally tagged, runnable cast-and-reel baseline with test profiles. Build steering in Phaser and use the existing 30 Hz domain timebase. | Saves, replay investigation and past device observations remain reproducible without paying for two scrolling renderers. |
| S1–S3 starting assumptions | Start with a generous touch latch, no finishing lunge, ten world units per metre, and full integrity at the start of a dive. Start tuning from GDD §4.4. | These are reversible feel choices. Record actual route timing, wall contact and voluntary dives before changing them. |
| Gate evidence | Continue independent implementation while physical playtests are outstanding. Keep S0, S4 and S8 human observations open until someone actually plays. | Automated traces prove mechanics and parity. Voluntary replay and perceived control require player evidence. |
