---
name: "Law Firm (AI Support Team)"
description: "An AI legal support team for a law practice: research, contract review, intake and business development, with every output a draft for licensed attorney review."
schema: agentcompanies/v1
slug: law-firm
category: companies
key: paperclipai/optional/companies/law-firm
manager: agents/chief-of-staff/AGENTS.md
includes:
  - agents/legal-research-lead/AGENTS.md
  - agents/contracts-specialist/AGENTS.md
  - agents/legal-researcher/AGENTS.md
  - agents/intake-coordinator/AGENTS.md
  - agents/business-developer/AGENTS.md
  - skills/standup-brief/SKILL.md
  - skills/hire-proposal/SKILL.md
  - skills/revenue-review/SKILL.md
  - skills/team-room/SKILL.md
  - skills/legal-research-memo/SKILL.md
  - skills/contract-review/SKILL.md
  - skills/client-intake/SKILL.md
  - skills/sales-pipeline/SKILL.md
  - skills/email-outreach/SKILL.md
  - skills/follow-up-cadence/SKILL.md
  - skills/meeting-booking/SKILL.md
  - projects/company-ops/PROJECT.md
  - projects/matters/PROJECT.md
  - projects/practice-growth/PROJECT.md
defaultInstall: false
recommendedForCompanyTypes:
  - legal
  - professional-services
tags:
  - legal
  - contracts
  - research
  - intake
  - compliance
requiredSkills:
  - paperclipai/bundled/paperclip-operations/task-planning
  - paperclipai/bundled/paperclip-operations/summarize-status
---

# Law Firm (AI Support Team)

A zero-company template: a whole AI team that runs like a real company. The
Chief of Staff is the head agent. It hosts the morning and evening standups
(see the `zero.company-ops` plugin for the live LiveKit meeting and Slack),
proposes new hires for CEO approval, and runs the weekly revenue review.

## Team

- `chief-of-staff` — head agent, team root, hiring and standups.
- `legal-research-lead` — Legal Research Lead.
- `contracts-specialist` — Contracts Specialist.
- `legal-researcher` — Legal Researcher.
- `intake-coordinator` — Client Intake Coordinator.
- `business-developer` — Business Development Lead.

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
