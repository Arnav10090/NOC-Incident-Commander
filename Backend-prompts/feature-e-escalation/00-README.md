# Feature E — Escalation System Implementation Prompts

Run these prompts **in order** (01 through 07). Each prompt is a self-contained
instruction for a fresh Claude Code session.

**Before each session:**
1. Open a new Claude Code session in `NOC_Incident_Commander/`
2. Paste the prompt contents
3. Let it run to completion
4. Manually verify the output, run tests, and commit

**Dependencies between prompts:**
```
01-data-layer          (no dependencies)
  └── 02-crud-api      (needs models + schemas from 01)
  └── 03-grouping      (needs models + schemas from 01)
  └── 04-assignment    (needs schemas from 01)
       └── 05-notification  (needs config from 01, models from 01)
            └── 06-retry     (needs notifier from 05, models from 01)
                 └── 07-integration  (needs everything above)
```

Prompts 03 and 04 are pure logic with no DB access — they can run in parallel
after 01 is done.
