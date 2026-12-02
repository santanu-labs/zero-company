---
name: revenue-review
description: "Run the weekly revenue and unit-economics review: revenue, pipeline, agent cost, and profit per AI employee."
slug: revenue-review
tags:
  - revenue
  - finance
  - metrics
---

# Revenue Review

Use this skill for the weekly revenue review routine. The goal of the company
is real revenue, so every week answers one question: did the AI team earn more
than it cost?

## Inputs

- Revenue entries recorded with the `zero.company-ops` plugin (`record-revenue`
  action) or in the `revenue-ledger` issue document.
- Agent costs from Paperclip's cost dashboard (cost events per agent).
- Pipeline: open deals and their stage from the sales project.

## Output

Write an issue document `weekly-revenue-review` with:

1. Revenue this week and month-to-date, by product or client.
2. Pipeline: count and value per stage (lead, qualified, proposal, won, lost).
3. Cost: total agent spend this week, and spend per agent.
4. Profit per AI employee: revenue attributed to the agent's work minus its
   cost. Agents with no attributable revenue show their cost and their leading
   indicator (leads created, content shipped, bugs fixed).
5. Decisions for the CEO: one "double down", one "fix", one "stop".

Keep it to one screen. Numbers first, sentences second. Flag any estimate as an
estimate.
