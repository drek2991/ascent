# Ascent Design Workflow

Design is an engineering workstream and must be resolved before major UI implementation begins.

## Sources of truth

- **Figma is the visual source of truth** for approved layouts, component appearance, visual states, and prototypes.
- **Approved repository handoffs are the implementation source of truth** for the behavior, constraints, accessibility requirements, and acceptance details a ticket may implement.

A Figma design alone does not authorize implementation. Major UI tickets require an approved handoff in [handoffs/](handoffs/).

## Design principles

Ascent should feel calm, precise, trustworthy, efficient, intelligent, and appropriate for repeated desktop use. It should not resemble a generic admin template, AI chatbot, analytics-first dashboard, unmodified component-library starter, or visually noisy animation showcase.

Use accessible primitives and custom Ascent components. Selective React Bits enhancements may be used only when explicitly approved in the design assignment and handoff. React Bits must not become the complete component system.

Approve, Edit Application, and Submit require distinct visual and interaction semantics consistent with their product consequences.

## Data and review rules

- All design assignments, explorations, reviews, screenshots, and prototypes use realistic synthetic data.
- Personal data, ATS credentials, sessions, cookies, SSNs, and secrets are prohibited.
- Product ambiguity is escalated to the UX and Design Lead; visual execution does not lock product changes.
- Approved revisions must be reflected in both Figma and the repository handoff before implementation.

See [figma-link.md](figma-link.md) for project references and [handoffs/README.md](handoffs/README.md) for required handoff contents.
