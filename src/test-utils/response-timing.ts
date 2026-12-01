import { flushPromises } from '@vue/test-utils';
import { onTestFinished, vi } from 'vitest';

/**
 * When an app callback or a server answers: at once (an already settled promise), on the next macrotask, after
 * longer than every animation and debounce of the components, or with a rejection at once or later.
 */
export type ResponseTiming = 'immediate' | 'macrotask' | 'delayed' | 'rejected' | 'rejected later';

/** the answering timings, without rejection */
export const RESOLVING_TIMINGS: ResponseTiming[] = ['immediate', 'macrotask', 'delayed'];
/** the rejecting timings */
export const REJECTING_TIMINGS: ResponseTiming[] = ['rejected', 'rejected later'];
export const RESPONSE_TIMINGS: ResponseTiming[] = [...RESOLVING_TIMINGS, ...REJECTING_TIMINGS];

/** milliseconds of a `delayed` answer: longer than the components' transitions (300 ms) and debounces */
export const DELAYED_MS = 1500;

export const isRejecting = (timing: ResponseTiming) => REJECTING_TIMINGS.includes(timing);
/** whether the answer arrives on a later task: under fake timers, only once the test advances them */
export const answersOnLaterTask = (timing: ResponseTiming) => timing !== 'immediate' && timing !== 'rejected';

/** an error a server answers with */
export class ServerError extends Error {
  constructor() {
    super('server error');
  }
}

const realSetImmediate = globalThis.setImmediate;

const later = <T>(ms: number, settle: () => T) => new Promise<void>((resolve) => setTimeout(resolve, ms)).then(settle);

/** A promise that resolves to `value`, or rejects with a {@link ServerError}, with `timing`. */
export function respond<T>(timing: ResponseTiming, value: T): Promise<T> {
  switch (timing) {
    case 'immediate':
      return Promise.resolve(value);
    case 'macrotask':
      return later(0, () => value);
    case 'delayed':
      return later(DELAYED_MS, () => value);
    case 'rejected':
      return Promise.reject(new ServerError());
    case 'rejected later':
      return later(DELAYED_MS, () => {
        throw new ServerError();
      });
  }
}

/** A function answering every call with `value(...args)` with `timing`; a `vi.fn`. */
export function responder<A extends unknown[], T>(timing: ResponseTiming, value: (...args: A) => T) {
  return vi.fn((...args: A) => respond(timing, value(...args)));
}

/** Lets every answer given with any timing arrive (fake timers). */
export async function settleResponses() {
  await vi.advanceTimersByTimeAsync(DELAYED_MS);
  await flushPromises();
}

/**
 * Collects the promise rejections nobody handles until `stop()` is called, instead of failing the test run with them.
 * Returns the reasons collected so far from `stop()`. The listeners it replaced are back after the first `stop()`, or
 * once the test finishes, also a failed one.
 */
export function collectUnhandledRejections() {
  const reasons: unknown[] = [];
  const own = (reason: unknown) => reasons.push(reason);
  const previous = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', own);
  let stopped = false;
  function restore() {
    if (stopped) return;
    stopped = true;
    process.off('unhandledRejection', own);
    previous.forEach((listener) => process.on('unhandledRejection', listener as (...args: any[]) => void));
  }
  onTestFinished(restore);
  return {
    reasons,
    async stop() {
      // a rejection is reported as unhandled once the microtasks after it ran
      if (!stopped) await new Promise((resolve) => realSetImmediate(resolve));
      restore();
      return reasons;
    },
  };
}
