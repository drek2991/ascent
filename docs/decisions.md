# Decision Log

All entries below are approved and locked unless the Technical Lead and Product Owner approve a change.

| Decision | Status | Rationale |
| --- | --- | --- |
| Build Ascent around assisted automation and first-class job tracking. | Approved | Automation differentiates the product; the dashboard and tracker make it actionable throughout the hiring process. |
| Target one authorized user on macOS with installed Google Chrome for the MLP. | Approved | This matches the initial personal-use goal and keeps the zero-budget MLP focused. |
| Keep the MLP budget exactly zero and use an unsigned local build. | Approved | Paid infrastructure, signing, and distribution are not required to validate the product. |
| Make Job the primary aggregate and application URL its only required business field. | Approved | Tracking can begin with minimal friction while optional data can be added later. |
| Allow zero or one Application per Job and defer reapplication. | Approved | This keeps MLP lifecycle semantics clear. |
| Use the approved hiring stages with Decision subtypes instead of an Outcome entity. | Approved | Offer, Rejected, and Other are stage details, avoiding a redundant model. |
| Support complete manual tracking independently of automation. | Approved | Unsupported ATS workflows must remain useful in Ascent. |
| Preserve separate Apply, Review Changes, Approve, and Submit actions; editing revokes approval. | Approved | Explicit boundaries make the final application inspectable and prevent stale approval. |
| Treat Submitted as terminal and enforce a hard final pre-submission boundary. | Approved | Zero unintended submissions is non-negotiable. |
| Use an action-first dashboard and a dense default Jobs list or table. | Approved | Repeated desktop use should prioritize next actions rather than analytics or board movement. |
| Use a generic application engine with ATS-specific enhancements. | Approved | Shared behavior remains reusable while ATS differences stay isolated. |
| Implement and stabilize Workday before Greenhouse. | Approved | Sequential validation reduces adapter uncertainty before expanding coverage. |
| Build a near-complete local replica and verify edits by ATS round trip. | Approved | Users must review the exact intended values and trust that changes reached the ATS. |
| Resolve fields deterministically first and use AI only for semantic ambiguity. | Approved | This improves predictability, cost control, and auditability. |
| Exclude AI-generated prose and resume tailoring from the MLP. | Approved | The MLP focuses AI on interpretation and mapping, while users own open-ended writing. |
| Use Electron Forge, React, TypeScript, and Vite with automation outside the renderer. | Approved | The stack supports a desktop UI while preserving trusted process boundaries. |
| Use SQLite locally and Supabase for durable records, private documents, and single-user auth. | Approved | Local active state supports recovery; cloud records provide durable synchronization. |
| Keep desktop authority over browser state and submission; prohibit cloud initiation. | Approved | ATS sessions and final actions must remain local and user-controlled. |
| Route limited AI through a Supabase Edge Function to Groq free tier with Zero Data Retention. | Approved | The gateway protects provider access while meeting privacy and zero-budget constraints. |
| Treat Figma as visual truth and approved repository handoffs as implementation truth. | Approved | Design exploration stays in Figma while implementation receives durable, reviewable requirements. |

Related context: [project overview](project-overview.md), [MLP scope](mlp-scope.md), and [architecture](architecture.md).
