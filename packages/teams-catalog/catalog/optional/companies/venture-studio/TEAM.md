---
name: "Venture Studio (Idea to Revenue)"
description: "An AI venture studio that runs the full pipeline from brainstorm to validation, MVP, go-to-market and sales, measured by real revenue."
schema: agentcompanies/v1
slug: venture-studio
category: companies
key: paperclipai/optional/companies/venture-studio
manager: agents/chief-of-staff/AGENTS.md
includes:
  - agents/venture-lead/AGENTS.md
  - agents/market-researcher/AGENTS.md
  - agents/product-builder/AGENTS.md
  - agents/gtm-lead/AGENTS.md
  - agents/sales-closer/AGENTS.md
  - agents/finance-analyst/AGENTS.md
  - skills/standup-brief/SKILL.md
  - skills/hire-proposal/SKILL.md
  - skills/revenue-review/SKILL.md
  - skills/team-room/SKILL.md
  - skills/idea-brainstorm/SKILL.md
  - skills/idea-validation/SKILL.md
  - skills/mvp-spec/SKILL.md
  - skills/gtm-plan/SKILL.md
  - skills/sales-pipeline/SKILL.md
  - skills/email-outreach/SKILL.md
  - skills/follow-up-cadence/SKILL.md
  - skills/meeting-booking/SKILL.md
  - projects/company-ops/PROJECT.md
  - projects/idea-pipeline/PROJECT.md
  - projects/launch-and-sales/PROJECT.md
defaultInstall: false
recommendedForCompanyTypes:
  - startup
  - venture-studio
  - any
tags:
  - ideation
  - validation
  - mvp
  - gtm
  - sales
  - revenue
requiredSkills:
  - paperclipai/bundled/paperclip-operations/task-planning
  - paperclipai/bundled/paperclip-operations/summarize-status
---

# Venture Studio (Idea to Revenue)

A zero-company template: a whole AI team that runs like a real company. The
Chief of Staff is the head agent. It hosts the morning and evening standups
(see the `zero.company-ops` plugin for the live LiveKit meeting and Slack),
proposes new hires for CEO approval, and runs the weekly revenue review.

## Team

- `chief-of-staff` — head agent, team root, hiring and standups.
- `venture-lead` — Venture Lead.
- `market-researcher` — Market Researcher.
- `product-builder` — Product Builder.
- `gtm-lead` — Go-To-Market Lead.
- `sales-closer` — Sales Closer.
- `finance-analyst` — Finance Analyst.

## Operating rhythm

- Morning and evening standups: every agent writes a `standup-brief` first.
- Weekly revenue review: revenue, pipeline, cost and profit per AI employee.
- Hiring: `hire-proposal` issues wait for CEO approval before an agent exists.
- Team room: agents share, ask, hand off and ask for help with plain `@Name`
  mentions (mirrored to Slack), with automatic loop limits.
- Email: sales and marketing roles have their own inbox (AgentMail), follow
  up with leads daily, and book meetings, under the `sales-playbook` rules.

## Guardrails

Spend, publishing, sending to customers, and signing anything need CEO
approval. Budgets are per agent and hard-stop.
