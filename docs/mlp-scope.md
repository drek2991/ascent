# MLP Scope

## Included in the MLP

### Job tracking

- A Job-centered tracker where the application URL is the only required business field.
- Optional employer, title, contact, description, location, compensation, and source fields.
- Duplicate application URLs redirect to the existing Job.
- Zero or one Application per Job and one editable Job description that freezes after submission.
- Hiring stages: Application, Assessment, Interview, Waiting for Response, and Decision.
- Decision subtype: Offer, Rejected, or Other; there is no separate Outcome entity.
- Job tasks, including a manual Follow-up type, and a timeline of meaningful Job, Application, stage, task, review, automation, and submission events.
- Rejected Jobs leave the active workflow. Offer Jobs remain active until manually archived.

### Manual application workflow

- Add and track applications even when automation or the ATS is unsupported.
- Apply independently, manually mark an Application submitted, update stages, create tasks, and review the timeline.
- Manual submission without requiring an Application Draft or Automation Run.

### Assisted application workflow

- Distinct `Apply`, `Review Changes`, `Approve`, and `Submit` actions.
- `Edit Application` revokes approval and reopens editing.
- Assisted states: Preparing, Needs Review, Ready for Approval, Approved, and terminal Submitted.
- A near-complete local replica of meaningful application fields for review and editing.
- Synchronization of local edits to the ATS, followed by read-back verification.
- Retraversal and supplemental review when an edit changes branching.

### Dashboard and Jobs view

- An action-first dashboard covering active automation, Jobs needing attention, upcoming and overdue tasks, applications requiring review, approved applications ready to submit, assessments and interviews, Jobs waiting for response, and recent activity.
- A dense list or table as the default Jobs view rather than a Kanban board.

### Automation and field matching

- A generic application engine with Workday-specific and Greenhouse-specific enhancements.
- Workday implemented and validated before Greenhouse; Greenhouse begins only after Workday stabilization.
- Page inspection, field normalization, provisional resolution, validation, and navigation only as far as the final pre-submission boundary.
- Consolidated review of uncertain fields when reversible provisional answers allow safe progress.
- Resolution in this order: deterministic mappings, ATS-specific mappings, structured compatibility checks, and AI semantic interpretation only when needed.
- Display of the exact ATS option that will be submitted.

### Limited AI assistance

AI may interpret unfamiliar field wording, map fields to deterministic profile facts and policies, and support confidence or ambiguity classification. AI does not process every field. AI-generated application prose is outside the MLP.

The user manually completes company-specific questions, open-ended written responses, and cover letters that do not already exist.

### Platform and quality

- One authorized user on macOS, using installed Google Chrome with visible browser execution.
- Local desktop recovery plus durable synchronized cloud records and private official document storage.
- An unsigned local macOS build while the budget remains zero.
- Automated testing with Vitest and Playwright Test.

## Post-MLP

These capabilities are explicitly deferred and require fresh approval and planning:

- AI-generated application responses.
- AI-generated cover letters.
- Resume tailoring.
- Automated follow-up recommendations and drafting.
- Email-assisted application-status detection.
- Job discovery.
- Handshake integration.
- GitHub job-list ingestion.
- Windows support.
- Mobile support.
- Signed and notarized macOS distribution.
- Automatic desktop updates.
- Reapplication workflows.

## Future

These are recognized future possibilities, not approved commitments:

- Multi-user SaaS support.
- ATS portal monitoring.
- Cloud-hosted browser automation.
- Less-visible browser execution.
- Automated recruiter-contact discovery.
- Advanced analytics.

## Out of scope

- Automatic, implicit, or remotely authorized submission.
- Treating analytics, Kanban, or chatbot interaction as the primary product experience.
- Cloud storage of ATS passwords, Chrome sessions, browser cookies, or SSNs.
- Storage or automated entry of SSNs; SSNs are always manual-entry only.
- AI completion of company-specific questions, open-ended responses, or unavailable cover letters during the MLP.
- Browsers other than Google Chrome during the MLP.
- Additional users during the MLP.
- Paid services or paid macOS signing and distribution during the MLP.

## MLP acceptance criteria

- Manual tracking works for supported and unsupported ATS applications.
- Dashboard and tracker requirements are delivered as first-class capabilities.
- `Apply`, `Review Changes`, `Approve`, `Edit Application`, and `Submit` have distinct behavior and interaction semantics.
- Supported Workday and Greenhouse workflows represent nearly 100% of meaningful ATS fields.
- At least 90% of eligible deterministic fields are matched correctly.
- Every uncertain mapping is correctly flagged, and review shows the exact ATS value.
- Local edits complete verified round-trip synchronization, including branch-aware retraversal when required.
- There are zero unintended submissions.
- Personal data and local browser authority stay within the approved boundaries.
- The MLP operates at exactly zero budget on the approved macOS and Chrome platform.

See [architecture](architecture.md) for system boundaries and [backlog](backlog.md) for planning horizons.
