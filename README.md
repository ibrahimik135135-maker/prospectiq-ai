# ProspectIQ AI

**AI-Powered B2B Prospecting & Outreach Automation**

Semester project — Artificial Intelligence and its Applications  
Instructor: Muzammil Ur Rehman

[Live Prototype](https://prospectiq-ai.vercel.app) · [Source Repository](https://github.com/ibrahimik135135-maker/prospectiq-ai)

## 1. Overview

ProspectIQ AI is a working web-based prototype that helps businesses discover potential B2B clients, research their public company websites, evaluate their relevance to a target customer profile, and prepare personalized, evidence-backed outreach drafts for human approval.

The project combines AI-assisted research and language generation with workflow automation, a web dashboard, a relational database, and an approval-based sending process. Its goal is to reduce repetitive research work while keeping the human user in control of outreach decisions.

## 2. Problem Statement

Traditional B2B prospecting requires manually finding companies, reviewing websites, assessing relevance, and writing individual emails. This process can be time-consuming and inconsistent. Generic outreach may also lack relevant evidence.

ProspectIQ AI provides a structured pipeline from campaign creation to research and draft generation, minimizing repetitive work and making the information behind each recommendation visible.

## 3. Project Objectives

- Discover businesses matching a user-defined industry, geography, and Ideal Customer Profile (ICP).
- Use a language model to analyze public company information and generate research insights.
- Evaluate prospect suitability with discovery and research fit scores.
- Generate personalized outreach drafts supported by source evidence.
- Require human review and approval before any sending action.
- Maintain campaign analytics, activity history, and suppression controls.

## 4. Core Features

| Module | Function |
| --- | --- |
| Campaign Management | Define target industry, location, ICP, service, exclusions, and prospect volume. |
| Discovery Engine | Discover relevant companies, deduplicate records, and assign preliminary fit scores. |
| AI Research Engine | Analyze public company website content, extract evidence, and generate business insights and opportunity hypotheses. |
| Email Draft Engine | Generate editable, personalized email drafts based on verified research evidence. |
| Human Approval | Review evidence, edit drafts, approve or reject content, and retain draft versions. |
| Outreach & Suppression | Simulated email sending, separate authorized Gmail integration, suppression list, and unsubscribe controls. |
| Analytics & Run History | Track campaigns, prospect counts, research coverage, approvals, sends, and manually recorded replies and meetings. |
| CSV Export | Export discovered prospects for further review. |

## 5. How Artificial Intelligence Is Used

The project uses the Google Gemini language model in its n8n workflow pipeline.

- **Prospect qualification:** AI evaluates discovered company data against the campaign criteria to produce a preliminary fit score and rationale.
- **Evidence-based research:** AI analyzes permitted public website excerpts to identify business facts and possible opportunities. The workflow checks that selected evidence quotes occur in the source text.
- **Personalized generation:** AI prepares outreach drafts using prospect research and source evidence rather than inventing business facts.

Opportunity suggestions are hypotheses for human review, not verified business needs. Discovery and research scores are heuristic decision-support indicators rather than predictions of a successful sale.

## 6. System Architecture

```mermaid
flowchart LR
    U[User] --> F[React / Vite Dashboard]
    F --> A[Express REST API]
    F -. Sign-in .-> C[Clerk Authentication]
    A --> D[(Neon PostgreSQL)]
    A --> N[n8n Workflows]
    N --> P[Apify Company and Website Data]
    N --> G[Google Gemini AI]
    N --> D
    A --> R[Resend Test Sending]
    N --> M[Gmail API - Authorized Sending]
```

The frontend communicates with the Express API. Clerk provides authentication and organization context. The backend validates requests, reads or writes workspace-scoped data in Neon, and starts protected n8n workflows. Workflows use public company data and Gemini, then store their results in PostgreSQL.

## 7. Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Node.js, Express.js, REST APIs |
| Database | Neon PostgreSQL |
| Authentication | Clerk |
| AI Model | Google Gemini |
| Workflow Automation | n8n |
| Company and Website Data | Apify |
| Email Integration | Resend test API; Gmail API with OAuth 2.0 |
| Hosting | Vercel |
| Version Control | Git and GitHub |

## 8. Working Prototype — Demonstration

1. Open the [live prototype](https://prospectiq-ai.vercel.app) and sign in to an authorized workspace.
2. Create a campaign with a target industry, country, ICP, service, and prospect volume.
3. Run discovery and review the returned companies and fit scores.
4. Select a prospect and run AI research.
5. Review business insights, source evidence, and the research fit score.
6. Generate an email draft, review the evidence, and approve the draft.
7. Demonstrate simulated email sending and inspect the run history, analytics, or CSV export.

**Validation status:** The hosted core pipeline has been demonstrated with real discovered company records, AI research and evidence, generated drafts, human approval, and Resend test-email acceptance. The separate Gmail integration has been implemented and configured, but final end-to-end Gmail inbox delivery remains to be verified. No actual prospect needs to be emailed during the semester demonstration.

## 9. Repository Structure

```text
prospectiq-ai/
├── src/                    # React application and UI modules
├── public/                 # Static frontend assets
├── server/
│   ├── index.js            # Express API and application routes
│   ├── gmail-send.js       # Authorized Gmail sending route
│   └── package.json        # Backend dependencies
├── package.json            # Frontend dependencies and scripts
├── vite.config.js
└── README.md
```

The n8n workflows and Neon database are external services used by the hosted prototype. A fully independent installation requires the configured database schema, published workflow definitions, and the corresponding credentials.

## 10. Local Development

### Prerequisites

- Node.js and npm (the application was developed with Node.js 24)
- Git
- A configured Neon database and n8n workflow instance
- Clerk application credentials
- Appropriate Apify and Google Gemini credentials in n8n
- Resend credentials for simulation; Gmail OAuth credentials only for optional authorized sending

Clone the repository and install dependencies:

```bash
git clone https://github.com/ibrahimik135135-maker/prospectiq-ai.git
cd prospectiq-ai
npm ci
cd server
npm ci
cd ..
```

Repository access is required if it remains private.

Create a root `.env` file:

```env
VITE_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
VITE_API_URL=http://127.0.0.1:5000
```

Create `server/.env` with your own configured values:

```env
PORT=5000
DATABASE_URL=your_neon_connection_string
CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://127.0.0.1:5000

N8N_WEBHOOK_URL=https://your-n8n-instance.example/webhook/prospectiq-discovery
N8N_WEBHOOK_HEADER=x-api-key
N8N_WEBHOOK_SECRET=your_discovery_webhook_secret
N8N_RESEARCH_WEBHOOK_URL=https://your-n8n-instance.example/webhook/prospectiq-research
N8N_RESEARCH_WEBHOOK_SECRET=your_research_and_draft_webhook_secret
N8N_DRAFT_WEBHOOK_URL=https://your-n8n-instance.example/webhook/prospectiq-draft

RESEND_API_KEY=your_resend_key
EMAIL_FROM=ProspectIQ AI <onboarding@resend.dev>
EMAIL_TEST_TO=delivered@resend.dev
EMAIL_MODE=Test

GMAIL_SEND_ENABLED=false
GMAIL_ALLOWED_ORG_ID=your_authorized_clerk_org_id
GMAIL_ALLOWED_RECIPIENTS=your_authorized_receiving_email
N8N_GMAIL_WEBHOOK_URL=your_configured_gmail_webhook
N8N_GMAIL_WEBHOOK_SECRET=your_dedicated_gmail_webhook_secret
```

All values above are placeholders, except the local URLs and test-mode configuration. The optional Gmail workflow is deliberately disabled in this example. Its webhook origin and approved recipients must match the backend and workflow configuration. Keep all secrets out of GitHub.

Run the backend in one terminal:

```bash
cd server
node index.js
```

Run the frontend in a second terminal, from the project root:

```bash
npm run dev
```

Open `http://localhost:5173`. To check the frontend production build, run `npm run build`.

## 11. Responsible AI and Security

- AI output is reviewed by a human before approval or sending.
- Source evidence is retained so users can review the basis of generated claims.
- Organization-scoped queries, admin checks, authenticated webhooks, suppression and rate limits are used to control access and email actions.
- The prototype uses public company information; it does not require personal contact data collection for research.
- Real sending is restricted to explicitly authorized recipients and approved content. It is not intended for bulk unsolicited email.
- Test sends are distinguished from genuine send records. Reply and meeting outcomes are manually recorded, not automatically inferred.
- Credentials are configured through environment variables and n8n credentials rather than committed to the repository.

## 12. Limitations and Future Work

- Website availability, external API capacity, and provider quotas affect workflow results.
- Fit scores and opportunity hypotheses require human interpretation.
- The hosted demonstration uses Clerk development authentication and external workflow services.
- Gmail OAuth testing requires periodic reauthorization; final inbox delivery, production authentication, operational monitoring, and formal security testing are outside the verified prototype scope.
- Future improvements could include stronger evaluation of AI quality, additional approved data connectors, improved error recovery, and opt-in reply tracking.

## 13. Conclusion

ProspectIQ AI demonstrates how artificial intelligence can be applied to a real business problem. It integrates AI-driven qualification, evidence-backed research, language generation, and human-supervised automation into a working web application. The prototype illustrates practical AI engineering while emphasizing transparency and responsible use.
