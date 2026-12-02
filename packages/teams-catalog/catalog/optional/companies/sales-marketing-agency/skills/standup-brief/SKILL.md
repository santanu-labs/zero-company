---
name: standup-brief
description: "Prepare a spoken standup briefing (done, next, blocked, needs-CEO) that a fast voice agent can read in under 60 seconds."
slug: standup-brief
tags:
  - standup
  - voice
  - reporting
---

# Standup Brief

Use this skill before every morning and evening standup. The voice layer that
speaks for you in the meeting is a small, fast model: it can only say what this
brief contains. Write it so it can be read aloud in under 60 seconds.

## Steps

1. List the issues you own that changed since the last standup.
2. Write the brief as an issue document named `standup-brief` on the current
   standup issue (or as a comment if no standup issue exists). Use exactly
   these headings:

   ```
   ## Done
   - <one line each, with a link to the output>
   ## Next
   - <the next one to three things, with expected finish time>
   ## Blocked
   - <what is blocked and who can unblock it>
   ## Needs CEO
   - <decisions or approvals only the CEO can give>
   ## Revenue impact
   - <leads, deals, revenue or cost change caused by today's work, or "none">
   ```

3. Keep each line under 20 words. No markdown tables, no code.
4. Never report work as done unless it links to a real output (issue, doc,
   PR, file, URL). "Done" without evidence is reported as "in progress".
