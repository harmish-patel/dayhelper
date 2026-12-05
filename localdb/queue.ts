// One promise chain runs every data-layer call, read or write, one at a time on the one
// connection: two quick taps run in order, never interleaved, and a tick during an edit lands
// before or after it, never inside. A call that throws does not stop the chain.
export type Queue = <T>(job: () => Promise<T>) => Promise<T>;

export function createQueue(): Queue {
  let tail: Promise<unknown> = Promise.resolve();
  return (job) => {
    const result = tail.then(job);
    tail = result.catch(() => undefined);
    return result;
  };
}
