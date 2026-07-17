# Design Handoffs

An approved handoff is required before a major UI implementation ticket begins. Each handoff should cover one bounded screen, workflow, or coherent ticket and must identify its approval status.

## Required contents

1. **Figma frame link** — direct link to the approved frame or frame set.
2. **Screen purpose** — the user need and approved product outcome.
3. **User flow** — entry points, ordered actions, decision points, and exits.
4. **Component inventory** — Ascent components, accessible primitives, variants, and reuse expectations.
5. **States** — loading, empty, populated, validation, error, disabled, review, approved, and other applicable states.
6. **Interactions** — triggers, keyboard behavior, focus behavior, confirmations, reversibility, and state transitions.
7. **Accessibility requirements** — semantics, labels, reading order, focus management, contrast, target sizes, and announcements.
8. **Motion rules** — purpose, duration guidance, reduced-motion behavior, and where motion is prohibited.
9. **React Bits components permitted** — exact approved components and purpose, or `None`.
10. **Minimum window behavior** — minimum supported dimensions and expected resizing, overflow, and density behavior.
11. **Visual acceptance checklist** — observable criteria for layout, hierarchy, spacing, typography, states, and responsive behavior.
12. **Explicit non-goals** — nearby behavior or redesign work that the implementation must not include.

## Handoff rules

- Use realistic synthetic data only.
- Preserve approved product semantics and architecture; record unresolved questions rather than inventing answers.
- Distinguish `Apply`, `Review Changes`, `Approve`, `Edit Application`, and `Submit` behavior wherever they appear.
- React Bits is opt-in per handoff and cannot replace the Ascent component system.
- A handoff is not implementation authorization by itself; an approved implementation ticket is also required.

See the [design workflow](../README.md) and [shared repository instructions](../../CLAUDE.md).
