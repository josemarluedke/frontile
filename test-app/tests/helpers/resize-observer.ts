/**
 * Replaces `window.ResizeObserver` with a fake that never fires on its own, so
 * a test decides exactly when a notification is delivered and can inspect what
 * happened while it was being delivered.
 *
 * A real notification arrives in the browser's resize-observation step, and
 * any render Ember schedules from it lands in a microtask inside that same
 * step. That is what raises "ResizeObserver loop completed with undelivered
 * notifications". `notify` reproduces the timing well enough to check for it:
 * call it, `await flushMicrotasks()`, and anything that rendered in between
 * would have rendered inside the observation step.
 */
export interface ResizeObserverStub {
  /** Delivers a notification for `target` to every observer watching it. */
  notify(target: Element): void;
}

interface Hooks {
  beforeEach(callback: () => void): void;
  afterEach(callback: () => void): void;
}

export function useResizeObserverStub(hooks: Hooks): ResizeObserverStub {
  let original: typeof ResizeObserver | undefined;
  const observers = new Set<FakeResizeObserver>();

  class FakeResizeObserver {
    #callback: ResizeObserverCallback;
    targets = new Set<Element>();

    constructor(callback: ResizeObserverCallback) {
      this.#callback = callback;
      observers.add(this);
    }

    observe(target: Element): void {
      this.targets.add(target);
    }

    unobserve(target: Element): void {
      this.targets.delete(target);
    }

    disconnect(): void {
      this.targets.clear();
      observers.delete(this);
    }

    deliver(target: Element): void {
      const entry = {
        target,
        contentRect: target.getBoundingClientRect()
      } as unknown as ResizeObserverEntry;
      this.#callback([entry], this as unknown as ResizeObserver);
    }
  }

  hooks.beforeEach(() => {
    original = window.ResizeObserver;
    window.ResizeObserver =
      FakeResizeObserver as unknown as typeof ResizeObserver;
  });

  hooks.afterEach(() => {
    if (original) {
      window.ResizeObserver = original;
    }
    observers.clear();
  });

  return {
    notify(target: Element): void {
      for (const observer of [...observers]) {
        if (observer.targets.has(target)) {
          observer.deliver(target);
        }
      }
    }
  };
}

/**
 * Lets every queued microtask run, including Ember's autorun, without letting
 * a task or an animation frame through.
 */
export async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}
