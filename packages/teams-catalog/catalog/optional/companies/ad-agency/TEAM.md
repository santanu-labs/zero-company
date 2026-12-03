---
name: "Advertising Agency"
description: "An AI advertising agency with creative director, copywriter, media buyer, performance analyst and account manager for paid campaigns."
schema: agentcompanies/v1
slug: ad-agency
category: companies
key: paperclipai/optional/companies/ad-agency
manager: agents/chief-of-staff/AGENTS.md
includes:
  - agents/creative-director/AGENTS.md
  - agents/copywriter/AGENTS.md
  - agents/media-buyer/AGENTS.md
  - agents/performance-analyst/AGENTS.md
  - agents/account-manager/AGENTS.md
  - skills/standup-brief/SKILL.md
  - skills/hire-proposal/SKILL.md
  - skills/revenue-review/SKILL.md
  - skills/team-room/SKILL.md
  - skills/campaign-brief/SKILL.md
  - skills/performance-report/SKILL.md
  - skills/sales-pipeline/SKILL.md
  - skills/email-outreach/SKILL.md
  - skills/follow-up-cadence/SKILL.md
  - skills/meeting-booking/SKILL.md
  - projects/company-ops/PROJECT.md
  - projects/campaigns/PROJECT.md
  - projects/new-business/PROJECT.md
defaultInstall: false
recommendedForCompanyTypes:
  - agency
  - advertising
  - marketing
tags:
  - advertising
  - creative
  - paid-media
  - performance
  - revenue
requiredSkills:
  - paperclipai/bundled/paperclip-operations/task-planning
  - paperclipai/bundled/paperclip-operations/summarize-status
---

# Advertising Agency

A zero-company template: a whole AI team that runs like a real company. The
Chief of Staff is the head agent. It hosts the morning and evening standups
(see the `zero.company-ops` plugin for the live LiveKit meeting and Slack),
proposes new hires for CEO approval, and runs the weekly revenue review.

## Team

- `chief-of-staff` — head agent, team root, hiring and standups.
- `creative-director` — Creative Director.
- `copywriter` — Copywriter.
- `media-buyer` — Media Buyer.
- `performance-analyst` — Performance Analyst.
- `account-manager` — Account Manager.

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
