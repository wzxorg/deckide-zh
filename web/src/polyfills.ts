type PromiseWithResolvers = <T>() => {
  promise: Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
};

const promiseWithResolvers = (Promise as PromiseConstructor & {
  withResolvers?: PromiseWithResolvers;
}).withResolvers;

if (typeof promiseWithResolvers !== 'function') {
  (Promise as PromiseConstructor & { withResolvers: PromiseWithResolvers }).withResolvers =
    function <T>() {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
}

type AbortSignalWithAny = typeof AbortSignal & {
  any?: (signals: AbortSignal[]) => AbortSignal;
};

const abortSignalCtor = AbortSignal as AbortSignalWithAny;

if (typeof abortSignalCtor.any !== 'function') {
  abortSignalCtor.any = (signals: AbortSignal[]) => {
    const controller = new AbortController();
    const abortedSignal = signals.find((signal) => signal.aborted);
    if (abortedSignal) {
      controller.abort((abortedSignal as AbortSignal & { reason?: unknown }).reason);
      return controller.signal;
    }
    const onAbort = (event: Event) => {
      const signal = event.target as AbortSignal & { reason?: unknown };
      for (const entry of signals) {
        entry.removeEventListener('abort', onAbort);
      }
      controller.abort(signal.reason);
    };
    for (const signal of signals) {
      signal.addEventListener('abort', onAbort);
    }
    return controller.signal;
  };
}
