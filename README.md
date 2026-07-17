# Ascent

Ascent is a desktop-first macOS job application assistant that reduces repetitive application work while preserving explicit user control. Its two product pillars are assisted job application automation and actionable job tracking with dashboard management.

## Status

Discovery, high-level architecture, domain and state models, ATS adapter architecture, technology choices, and dashboard direction are approved. Figma design work is next. **Implementation has not started**, and this repository currently contains documentation only.

## Core workflows

- **Manual tracking:** Add a Job from an application URL, track it without automation, apply independently, mark it submitted, manage hiring stages and tasks, and review its timeline. Unsupported ATS applications remain fully trackable.
- **Assisted application:** `Apply` starts browser automation, `Review Changes` opens an editable local replica, `Approve` freezes the exact application, and `Submit` remains a separate final action. `Edit Application` revokes approval and reopens editing.

Zero unintended submissions is a non-negotiable product requirement.

## MLP context

The minimum lovable product (MLP) is designed for one authorized user, primarily the project owner, on macOS with installed Google Chrome as the only supported browser. The MLP budget must remain exactly zero. The dashboard and tracker are first-class requirements alongside automation.

## Architecture at a glance

The approved desktop stack is Electron Forge, React, TypeScript, and Vite. Playwright controls an application-owned persistent profile in installed Google Chrome, with visible automation running outside the renderer. SQLite supports active local state and recovery; Supabase provides authenticated durable records and private document storage. AI assistance is narrowly routed through a Supabase Edge Function to the Groq free tier with Zero Data Retention.

See [docs/architecture.md](docs/architecture.md) for the approved boundaries and technology selections.

## Documentation map

- [Project overview](docs/project-overview.md) — product purpose, users, workflows, and priorities
- [MLP scope](docs/mlp-scope.md) — included, deferred, and excluded capabilities
- [Architecture](docs/architecture.md) — approved system, domain, state, and automation direction
- [Backlog](docs/backlog.md) — work grouped by planning horizon
- [Progress](docs/progress.md) — current phase status
- [Decision log](docs/decisions.md) — compact record of locked decisions
- [Team roles](team/roles/) — responsibilities and authority boundaries
- [Design workflow](design/README.md) — design sources of truth and handoff rules
- [Shared AI instructions](CLAUDE.md) — repository-wide operating rules
