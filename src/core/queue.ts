export type Queue = <T>(task: () => Promise<T>) => Promise<T>;

/** Runs tasks one after another, whether or not the ones before succeeded */
export function makeQueue(): Queue {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const done = last.then(task);
    last = done.catch(() => {});
    return done;
  };
}
