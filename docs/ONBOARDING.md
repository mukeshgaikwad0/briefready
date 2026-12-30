# BriefReady Agency Onboarding Guide

Welcome to **BriefReady** — the evidence-backed Scope Intelligence & Agency Request Platform.

## Quick Start for Solo Users (No Login Required)
1. Open `/input`.
2. Paste any client email, Slack thread, or Hinglish WhatsApp note (or load a sample).
3. Review the sensitive-data warning and tick the processing consent checkbox.
4. Click **Analyze Request** → review clickable verbatim quotes on the split-screen dashboard (`/analysis`).
5. Review and edit your Confirmed-only **Project Brief** (`/brief`) and copy the **Top 5 Client Questions** (`/questions`).
6. When the client replies, paste it into **Reply & Conflict Check** (`/reply`) to detect budget, timeline, or scope contradictions.

## Setting Up Your Agency Workspace (`/app`)
1. **Create an Account:** Visit `/signup` and confirm your email, then sign in at `/login`.
2. **Create Your Organization:** Enter your Agency Name and unique slug (e.g., `northstar-studio`). You become the **Owner**.
3. **Invite Your Team:** Go to **Team & Roles** (`/app/team`) → **Invite Member**. Share the one-time link manually. Roles:
   - `viewer`: read-only access
   - `member`: analyze requests, edit findings, add internal comments, update status
   - `manager`: assign requests and convert approved requests into projects
   - `admin`: manage team invites/roles, retention policy, and Email/WhatsApp integrations
   - `owner`: full control including last-owner governance and permanent archive purge
4. **Share Your Public Intake Portal:** Copy `/request/<your-org-slug>` from the sidebar and share it with prospective clients. Submissions are spam-protected, rate-limited, deduplicated, stored immutably, and automatically queued in your **Unified Requests Inbox**.
5. **Convert Approved Requests into Projects:** Once a request is marked **Brief Ready** or **Approved**, managers/admins click **Convert to Project** to lock Brief v1, track scope changes across versions, and export **Markdown (`.md`)** or **structured JSON**.
6. **Optional Channel Integrations:** Admins can connect Resend/Postmark inbound email webhooks or the official Meta WhatsApp Business Cloud API under **Integrations** (`/app/settings/integrations`). All secrets are encrypted at rest and never exposed in the UI.
7. **Data Governance:** Configure retention periods and run owner-only purges of expired archived records under **Security & Retention** (`/app/settings/security`).
