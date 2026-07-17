# Approved Architecture

This document records the approved high-level direction. It does not define implementation details or replace approved tickets.

## Desktop architecture

Ascent is an Electron desktop application with a React and TypeScript renderer. The Electron main process is the trusted desktop host. A narrow preload layer exposes semantic IPC operations, and browser automation runs in a separate utility process using Playwright against installed Google Chrome.

The MLP uses an application-owned persistent Chrome profile and visible browser execution. SQLite supports active local state and recovery. Supabase provides authentication, durable synchronized records, private official document storage, and the gateway for narrowly scoped AI assistance.

## Process boundaries

- The renderer has no direct Node.js, filesystem, Playwright, SQLite, secret, or ATS-session access.
- Preload exposes only a narrow semantic IPC interface.
- Electron main owns trusted desktop orchestration.
- A separate utility process owns browser automation.
- Cloud services cannot initiate or authorize an ATS submission.
- ATS passwords, Chrome sessions, cookies, and SSNs never enter cloud storage.
- SSNs are manual-entry only and are never stored.

## Domain model

Job is the primary aggregate. Its application URL is the only required business field; employer, title, contact, description, location, compensation, and source are optional. A duplicate URL resolves to the existing Job, and reapplication is not part of the MLP.

A Job has zero or one Application, may have zero or one current hiring stage, can own Tasks, and has a timeline of meaningful events. A Job with no Application and no stored hiring stage displays the derived status `Not Started`. Its single editable description freezes after submission.

Hiring stages are Application, Assessment, Interview, Waiting for Response, and Decision. Decision requires an Offer, Rejected, or Other subtype; there is no separate Outcome entity. Follow-up is a manual Task type. Rejected Jobs leave the active workflow, while Offer Jobs remain active until manually archived.

## Application state model

Assisted Applications move through Preparing, Needs Review, Ready for Approval, Approved, and Submitted. Submitted is terminal. A manually submitted Application does not require an Application Draft or Automation Run.

`Apply`, `Review Changes`, `Approve`, and `Submit` remain separate actions. `Edit Application` revokes approval and returns the Application to an editable state.

## Application engine and ATS enhancements

A generic engine inspects each page, normalizes fields, resolves and provisionally fills values, validates the page, and advances only to the next non-final page. It repeats until the final pre-submission boundary.

Workday-specific enhancements are implemented and validated first. Greenhouse-specific enhancements follow only after Workday is stable. ATS enhancements extend the generic engine rather than replacing it.

The engine builds a near-complete local replica of meaningful fields. It batches uncertainty into a consolidated review whenever reversible provisional answers permit safe progress. Local edits synchronize back to the ATS, are read back, and must be verified. Branch-changing edits require retraversal and may require supplemental review.

Field resolution proceeds from deterministic mappings to ATS-specific mappings, structured compatibility checks, and then AI semantic interpretation only when needed. The closest contextually valid ATS option may be selected, but review must display the exact option intended for submission.

## Hard finalization guard

Automation may navigate only to the final pre-submission boundary. Approval freezes the exact reviewed application. Crossing the submission boundary requires a separate, explicit user-triggered `Submit` action against that approved state. Editing revokes approval, and neither cloud services nor background automation can initiate or authorize submission.

Zero unintended submissions is a non-negotiable architecture requirement.

## Local and cloud authority

- **Cloud authoritative:** durable synchronized product records and official documents.
- **Desktop authoritative:** active browser state, ATS sessions, local recovery state, and submission control.

The desktop may synchronize durable product data with cloud records, but local browser authority and final submission authority never transfer to the cloud.

## Technology selections

| Area | Approved selection |
| --- | --- |
| Desktop shell | Electron with Electron Forge |
| Renderer | React, TypeScript, Vite |
| Browser automation | Playwright controlling installed Google Chrome |
| Browser state | Application-owned persistent Chrome profile |
| Active local data | SQLite |
| Durable records | Supabase PostgreSQL |
| Official documents | Supabase private Storage |
| Authentication | Supabase Auth for one authorized user |
| AI gateway | Supabase Edge Function |
| AI provider | Groq free tier with Zero Data Retention |
| Unit and integration testing | Vitest |
| End-to-end testing | Playwright Test |
| MLP distribution | Unsigned local macOS build |

Related documents: [MLP scope](mlp-scope.md) and [decision log](decisions.md).
