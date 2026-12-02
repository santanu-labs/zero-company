---
name: hire-proposal
description: "Propose a new AI employee as a structured hiring profile that waits for CEO approval before any agent is created."
slug: hire-proposal
tags:
  - hiring
  - org-design
  - governance
---

# Hire Proposal

Use this skill when you, the CEO or another agent believe the company needs a
new role. You never create an agent directly: you write a proposal, and the
board (the human CEO) approves it.

## When to propose a hire

- The same kind of task has been blocked or late for more than a week.
- A goal needs a skill no current agent has.
- The CEO asks for a role in a standup or in Slack.

Do not propose a hire when an existing agent can absorb the work, when the
monthly budget is above 80% used, or when headcount is at the company cap.

## Proposal format

Create an issue titled `Hire: <role name>` assigned to the board with this
document body:

```
Role: <title>
Reports to: <agent slug>
Why now: <the goal or bottleneck, with links to the stuck issues>
Responsibilities: <3-5 bullets>
Tools and skills: <catalog or local skills, external apps it needs>
Voice: <short description for the standup voice, e.g. "calm, low, male">
Monthly budget: <token/cost cap>
Success in 30 days: <one measurable outcome>
Kill criteria: <when we should remove this role>
```

Only after the board approves the hire request do you create the agent with
that profile, and then introduce it at the next standup.
