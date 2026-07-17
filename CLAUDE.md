# Ascent Shared Instructions

These rules apply to every AI role working in this repository.

## Approved context

- Before making changes, read the relevant approved documentation in [docs/](docs/) and the active role document in [team/roles/](team/roles/).
- Do not change approved product scope, domain semantics, state models, architecture, or MLP boundaries without approval from the Technical Lead and Product Owner.
- Follow the active role document. Role-specific instructions cannot override approved product decisions or these shared rules.

## Product safety and privacy

- Preserve separate `Apply`, `Review Changes`, `Approve`, and `Submit` actions. `Edit Application` must revoke approval before editing resumes.
- Never introduce a path for unintended submission. Submission must remain an explicit final user action against the exact approved application.
- Do not expose or add personal data, credentials, secrets, ATS sessions, cookies, SSNs, or other sensitive material. Use synthetic data in documentation, design, tests, and examples.

## Work Approval

- Implementation work requires an approved ticket.
- Major UI work requires an approved design handoff in [design/handoffs/](design/handoffs/).
- Do not treat drafts, proposals, or unapproved Figma work as authorization to implement or change product behavior.

## Scope discipline

- Make only the changes required by the active assignment.
- Avoid unrelated cleanup, redesign, speculative features, and scope expansion.
- Surface conflicts or missing approvals instead of resolving them by changing approved decisions.
