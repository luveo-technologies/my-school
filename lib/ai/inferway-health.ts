/** A short cooldown keeps a busy Inferway service from causing a queue of requests. */
const RETRY_AFTER_MS = 30_000;
let retryAt = 0;
let lastReason = '';

/** True while the last capacity/timeout failure is still in its cooldown. */
export function inferwayBusy(): boolean {
  return retryAt > Date.now();
}

export const INFERWAY_BUSY_MESSAGE = 'The AI service is busy right now, so the ready-made lesson will be used.';

/** Mark only provider capacity/timeout failures; bad model JSON is not a network outage. */
export function noteInferwayFailure(error: unknown): void {
  if (!(error instanceof Error)) return;
  if (/took too long|reached its limit|has a problem right now|did not answer/.test(error.message)) {
    retryAt = Date.now() + RETRY_AFTER_MS;
    lastReason = error.message;
  }
}

/** The real problem behind the last cooldown, so the message does not hide it. */
export function inferwayBusyMessage(): string {
  return lastReason ? `${INFERWAY_BUSY_MESSAGE} Last problem: ${lastReason}` : INFERWAY_BUSY_MESSAGE;
}

/** A valid AI outline or page clears the cooldown after a later successful attempt. */
export function noteInferwaySuccess(): void {
  retryAt = 0;
}

/** Tests can start with a clean provider state. */
export function resetInferwayHealth(): void {
  retryAt = 0;
  lastReason = '';
}
