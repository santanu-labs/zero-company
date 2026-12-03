---
name: "Sales and Marketing Agency"
description: "An AI sales and marketing agency that finds clients, runs campaigns, content and SEO for them, and reports results and revenue."
schema: agentcompanies/v1
slug: sales-marketing-agency
category: companies
key: paperclipai/optional/companies/sales-marketing-agency
manager: agents/chief-of-staff/AGENTS.md
includes:
  - agents/head-of-marketing/AGENTS.md
  - agents/content-strategist/AGENTS.md
  - agents/seo-specialist/AGENTS.md
  - agents/business-developer/AGENTS.md
  - agents/account-manager/AGENTS.md
  - skills/standup-brief/SKILL.md
  - skills/hire-proposal/SKILL.md
  - skills/revenue-review/SKILL.md
  - skills/team-room/SKILL.md
  - skills/gtm-plan/SKILL.md
  - skills/sales-pipeline/SKILL.md
  - skills/campaign-brief/SKILL.md
  - skills/performance-report/SKILL.md
  - skills/email-outreach/SKILL.md
  - skills/follow-up-cadence/SKILL.md
  - skills/meeting-booking/SKILL.md
  - projects/company-ops/PROJECT.md
  - projects/client-delivery/PROJECT.md
  - projects/new-business/PROJECT.md
defaultInstall: false
recommendedForCompanyTypes:
  - agency
  - marketing
  - sales
tags:
  - marketing
  - sales
  - agency
  - seo
  - content
  - revenue
requiredSkills:
  - paperclipai/bundled/paperclip-operations/task-planning
  - paperclipai/bundled/paperclip-operations/summarize-status
---

# Sales and Marketing Agency

A zero-company template: a whole AI team that runs like a real company. The
Chief of Staff is the head agent. It hosts the morning and evening standups
(see the `zero.company-ops` plugin for the live LiveKit meeting and Slack),
proposes new hires for CEO approval, and runs the weekly revenue review.

## Team

- `chief-of-staff` — head agent, team root, hiring and standups.
- `head-of-marketing` — Head of Marketing.
- `content-strategist` — Content Strategist.
- `seo-specialist` — SEO Specialist.
- `business-developer` — Business Development Lead.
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
