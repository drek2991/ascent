/**
 * Reserved boundary for future browser automation.
 *
 * M0-001 intentionally contains no browser launch, Playwright, IPC, or
 * process-management implementation. Worker isolation and its command protocol
 * belong to M0-002.
 */
export const AUTOMATION_WORKER_STATUS = "not-implemented" as const;

export type AutomationWorkerStatus = typeof AUTOMATION_WORKER_STATUS;
