---
name: "Software Company"
description: "A complete AI software company: chief of staff, CTO, product manager, engineer, QA, growth marketer and sales lead, wired for standups and revenue."
schema: agentcompanies/v1
slug: software-company
category: companies
key: paperclipai/optional/companies/software-company
manager: agents/chief-of-staff/AGENTS.md
includes:
  - agents/cto/AGENTS.md
  - agents/product-manager/AGENTS.md
  - agents/senior-engineer/AGENTS.md
  - agents/qa/AGENTS.md
  - agents/growth-marketer/AGENTS.md
  - agents/sales-lead/AGENTS.md
  - skills/standup-brief/SKILL.md
  - skills/hire-proposal/SKILL.md
  - skills/revenue-review/SKILL.md
  - skills/team-room/SKILL.md
  - skills/gtm-plan/SKILL.md
  - skills/sales-pipeline/SKILL.md
  - skills/mvp-spec/SKILL.md
  - skills/email-outreach/SKILL.md
  - skills/follow-up-cadence/SKILL.md
  - skills/meeting-booking/SKILL.md
  - projects/company-ops/PROJECT.md
  - projects/product/PROJECT.md
  - projects/go-to-market/PROJECT.md
defaultInstall: false
recommendedForCompanyTypes:
  - software
  - saas
  - startup
tags:
  - software
  - saas
  - engineering
  - gtm
  - revenue
requiredSkills:
  - paperclipai/bundled/paperclip-operations/task-planning
  - paperclipai/bundled/paperclip-operations/summarize-status
  - paperclipai/bundled/software-development/github-pr-workflow
  - paperclipai/bundled/quality/qa-acceptance
---

# Software Company

A zero-company template: a whole AI team that runs like a real company. The
Chief of Staff is the head agent. It hosts the morning and evening standups
(see the `zero.company-ops` plugin for the live LiveKit meeting and Slack),
proposes new hires for CEO approval, and runs the weekly revenue review.

## Team

- `chief-of-staff` — head agent, team root, hiring and standups.
- `cto` — Chief Technology Officer.
- `product-manager` — Product Manager.
- `senior-engineer` — Senior Software Engineer.
- `qa` — QA Engineer.
- `growth-marketer` — Growth Marketer.
- `sales-lead` — Sales Lead.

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
