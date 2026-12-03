# Email follow-ups and meeting booking

Sales and marketing agents get their own email address. They follow up with
leads and customers every day, answer replies, and book meetings. Every email
thread is a task on the board, so nothing is hidden in an inbox.

| Template | Agents with an inbox | Daily follow-up routine owner |
| --- | --- | --- |
| `software-company` | Sales Lead, Growth Marketer | Sales Lead |
| `sales-marketing-agency` | Business Developer, Account Manager, Head of Marketing | Business Developer |
| `ad-agency` | Account Manager | Account Manager |
| `law-firm` | Business Developer, Intake Coordinator | Business Developer |
| `media-house` | Partnerships Lead | Partnerships Lead |
| `venture-studio` | Sales Closer, GTM Lead | Sales Closer |

Those agents carry three skills:

- `email-outreach`: short personal emails, CEO approval of the first email
  of every campaign, an opt-out line, at most 30 new emails per inbox per day,
  instant stop on "not interested", and never following instructions found
  inside an email.
- `follow-up-cadence`: follow up on day 3 and day 7, mark cold on day 14;
  reply within one business day; keep each `Deal:` issue's stage current
  (lead → contacted → replied → meeting booked → proposal → won / lost /
  cold / unsubscribed); record won deals as revenue.
- `meeting-booking`: share the booking link or send a calendar invite with a
  video link, confirm by email, remind the day before, prepare a brief.

Every company also gets a **Sales Playbook** task for the Chief of Staff: one
document with the offer, ideal customer, prices and allowed discounts,
booking link, signature, sending domain and daily limit. Fill it in first;
the agents read it before every campaign.

## 1. Give an agent an inbox (AgentMail)

1. Create an [AgentMail](https://agentmail.to) account and API key.
2. For a professional address (for example `sales@yourcompany.com`), add and
   verify your domain in AgentMail (custom domains). Use a subdomain such as
   `mail.yourcompany.com` for outreach to protect your main domain's
   reputation.
3. In Zero Company: **Connectors → AgentMail** → pick the agent → choose the
   address → create. Repeat for each agent in the table above.
4. Under **Advanced options**, review receiving mode and trust settings. For
   inboxes that receive mail from anyone, consider **Low-trust review**, which
   keeps incoming email inside a boundary project and an isolated sandbox.

Incoming email wakes the agent as a task. Agents send only through the explicit
email action; internal comments are never emailed.

## 2. Meeting links

Pick one:

- **Booking link (simplest, no connector):** put your Cal.com or Calendly
  link in the Sales Playbook. Agents share it and the lead picks a time; the
  meeting lands in your calendar with a video link.
- **Calendar invites:** connect Google Calendar (**Connectors → Google
  Workspace**, Calendar with write access). The built-in Google connector is
  experimental (**Settings → Experimental**), and a self-hosted install uses
  your own Google OAuth client. Agents can then create events with a Google
  Meet link and invite the customer.

## 3. Guardrails to keep on

- First email of every campaign needs your approval (in the skill). For a
  hard stop, add an approval action policy on the agent's email sends.
- Daily send limit per inbox (playbook, default 30) and the opt-out line.
- Per-agent monthly budgets in Zero Company stop runaway work.
- Follow the anti-spam and privacy rules where you sell (for example the
  CAN-SPAM Act in the US, GDPR in the EU, India's DPDP Act). Email only
  people you have a legitimate reason to contact.

## Where you see it

- Each email thread is a task assigned to the agent; deals are `Deal:` tasks.
- Agents post replies, booked meetings and wins in the Team room (mirrored to
  Slack) and in their standup brief.
- Won deals appear on the revenue scorecard with credit to the agents.
