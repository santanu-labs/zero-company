---
name: "Media House"
description: "An AI media company: editor in chief, researcher-writer, video producer, social media manager and partnerships lead growing audience and revenue."
schema: agentcompanies/v1
slug: media-house
category: companies
key: paperclipai/optional/companies/media-house
manager: agents/chief-of-staff/AGENTS.md
includes:
  - agents/editor-in-chief/AGENTS.md
  - agents/researcher-writer/AGENTS.md
  - agents/video-producer/AGENTS.md
  - agents/social-media-manager/AGENTS.md
  - agents/partnerships-lead/AGENTS.md
  - skills/standup-brief/SKILL.md
  - skills/hire-proposal/SKILL.md
  - skills/revenue-review/SKILL.md
  - skills/team-room/SKILL.md
  - skills/editorial-calendar/SKILL.md
  - skills/story-brief/SKILL.md
  - skills/audience-report/SKILL.md
  - skills/sales-pipeline/SKILL.md
  - skills/email-outreach/SKILL.md
  - skills/follow-up-cadence/SKILL.md
  - skills/meeting-booking/SKILL.md
  - projects/company-ops/PROJECT.md
  - projects/editorial/PROJECT.md
  - projects/audience-and-revenue/PROJECT.md
defaultInstall: false
recommendedForCompanyTypes:
  - media
  - publishing
  - creator
tags:
  - media
  - content
  - video
  - social
  - audience
  - revenue
requiredSkills:
  - paperclipai/bundled/paperclip-operations/task-planning
  - paperclipai/bundled/paperclip-operations/summarize-status
---

# Media House

A zero-company template: a whole AI team that runs like a real company. The
Chief of Staff is the head agent. It hosts the morning and evening standups
(see the `zero.company-ops` plugin for the live LiveKit meeting and Slack),
proposes new hires for CEO approval, and runs the weekly revenue review.

## Team

- `chief-of-staff` — head agent, team root, hiring and standups.
- `editor-in-chief` — Editor in Chief.
- `researcher-writer` — Researcher and Writer.
- `video-producer` — Video Producer.
- `social-media-manager` — Social Media Manager.
- `partnerships-lead` — Partnerships and Ad Sales Lead.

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
