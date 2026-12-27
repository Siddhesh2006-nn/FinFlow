# Employer evidence and Project 3: AgencyOps AI
Research checked December 27, 2026; listings demonstrate skills demand, not a guarantee of open roles or internship eligibility.
| Source | Employer needs | Portfolio proof |
|---|---|---|
| [YourfriendlyHR — Automation Developer (n8n)](https://in.linkedin.com/jobs/view/automation-developer-n8n-at-yourfriendlyhr-4504969757) | Reusable workflows, REST integrations, databases, human review | FinFlow workflow exports, server API, validation and approval |
| [TechNET — AI Automation Engineer](https://in.linkedin.com/jobs/view/ai-automation-engineer-at-technet-4504206188) | Self-hosted n8n, webhook/REST integration, execution monitoring, troubleshooting | Actual n8n executions, test receipts, failure triage |
| [Flair Network Systems — Business Automation Executive](https://in.linkedin.com/jobs/view/business-automation-executive-%E2%80%93-ai-%23038-erp-integration-at-flair-network-systems-pvt-ltd-4465599956) | Automate repetitive processes, ERP/CRM and APIs | Three-way matching, transaction workflow and dashboard |
| [Equantis — Marketing Automation and Lead Scoring Specialist](https://in.linkedin.com/jobs/view/marketing-automation-and-lead-scoring-specialist-at-equantis-4504336921) | CRM and ad integration, lead validation and scoring, offline conversion tracking, SQL dashboards | AgencyOps attribution, quality scoring, performance analysis |
| [GrowthSpree — RevOps Executive](https://in.linkedin.com/jobs/view/revops-executive-at-growthspree-best-marketing-agency-for-b2b-saas-and-b2b-4500881295) | HubSpot lead routing, attribution, SOPs, reporting and troubleshooting | Client onboarding, marketing operations and alerting |
| [Set 2 Close — AI Marketing Automation Specialist](https://in.linkedin.com/jobs/view/ai-marketing-automation-specialist-gtm-at-set-2-close-b-corp%E2%84%A2-4490692362) | Content review, campaign execution, source-traceable reporting and human quality control | Approval flow, automated client reporting |
| [Upwork — AI Automation Expert for Marketing Agency](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-for-Marketing-Agency-n8n-Agents_~022136373674673179932/) | Client onboarding, lead operations, reporting, internal admin | AgencyOps multi-client operations system |

## AgencyOps AI (next after FinFlow)
A multi-client agency performance and operations control center. Avoid duplicating the existing real estate CRM: specialize in cross-channel reporting and operational follow-through.
1. Client onboarding: intake form → service agreement checklist → approved project setup and permissions.
2. Campaign ingestion: Google Ads, Meta Ads, GA4, CRM sandbox exports → normalized campaign events → attribution table.
3. Client-specific dashboard: spend, lead count, qualified leads, cost per qualified lead and conversion rate, with source and freshness.
4. Alerting: sudden spend changes, missing lead sync, tracking anomalies, stale reports, unusual CPA; notify assigned internal owner.
5. AI insights: use computed metrics and provenance, draft observations, never fabricate performance or autonomously change ad budget.
6. Weekly report: compile separate per-client reports; human approves before external client delivery.
7. Lead quality feedback loop: rule-based scoring + booked meeting and sales outcomes; no personal sensitive inference. Consent, opt-outs, contact validation.
8. Client portal, audit, role access, error retries, synthetic data and reproducible tests.

Suggested tools: n8n, Supabase/PostgreSQL, CRM (HubSpot sandbox), GA4 export/demo data, Google Ads and Meta Ads mock or approved sandbox, Gemini, React/Node or a lightweight dashboard. Do not send campaigns or change ad budgets without explicit real-world authorization.

Acceptance: multi-tenant isolation, report totals reconcile against raw synthetic records, duplicate lead deduplication, attribution rules, alert thresholds, approval-required communications, API retry/failure tests, dashboard and proof of work. This system is proposed, not implemented.
