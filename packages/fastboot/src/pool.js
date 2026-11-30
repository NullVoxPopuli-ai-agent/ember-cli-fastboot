import { Worker } from 'node:worker_threads';

const WORKER_URL = new URL('./worker.js', import.meta.url);

/**
 * Worker threads that each load the app once.
 * A task goes to the worker with the fewest tasks in progress.
 *
 * With `recycleAfter`, a worker that got that many tasks is replaced by a new one.
 * The old worker finishes its tasks, and then stops.
 */
export class WorkerPool {
  #workers = [];
  /** Replaced workers that still have tasks in progress. */
  #retired = new Set();
  #nextId = 0;
  #workerData;
  #recycleAfter;
  #destroyed = false;

  constructor({ size, workerData, recycleAfter }) {
    this.#workerData = workerData;
    this.#recycleAfter = recycleAfter;

    for (let i = 0; i < size; i++) {
      this.#workers.push(this.#spawn());
    }
  }

  /**
   * Resolves when every worker has loaded the app.
   * Rejects with the error of the first worker that failed to load it.
   */
  ready() {
    return Promise.all(this.#workers.map((entry) => entry.ready));
  }

  async run(task) {
    if (this.#destroyed) {
      throw new Error('This FastBoot instance is destroyed.');
    }

    let entry = this.#workers[0];

    for (let candidate of this.#workers) {
      if (candidate.pending.size < entry.pending.size) entry = candidate;
    }

    await entry.ready;

    let id = this.#nextId++;
    let result = new Promise((resolve, reject) => {
      entry.pending.set(id, { resolve, reject });
      entry.worker.postMessage({ id, task });
    });

    entry.tasks++;

    if (this.#recycleAfter && entry.tasks >= this.#recycleAfter) this.#retire(entry);

    return result;
  }

  async destroy() {
    this.#destroyed = true;

    await Promise.all(this.#workers.concat(Array.from(this.#retired)).map((entry) => entry.worker.terminate()));
  }

  /**
   * A new worker takes the place of `entry` for the next tasks.
   */
  #retire(entry) {
    let index = this.#workers.indexOf(entry);

    if (index < 0) return;

    this.#workers[index] = this.#spawn();
    this.#retired.add(entry);
    this.#stopWhenIdle(entry);
  }

  #stopWhenIdle(entry) {
    if (!this.#retired.has(entry) || entry.pending.size > 0) return;

    this.#retired.delete(entry);
    entry.worker.terminate();
  }

  #spawn() {
    let worker = new Worker(WORKER_URL, { workerData: this.#workerData });
    let entry = { worker, pending: new Map(), tasks: 0 };

    entry.ready = new Promise((resolve, reject) => {
      worker.on('message', (message) => {
        if (message.ready) {
          entry.loaded = true;
          resolve();
          return;
        }

        let task = entry.pending.get(message.id);

        entry.pending.delete(message.id);
        task?.resolve(message.result);
        this.#stopWhenIdle(entry);
      });

      worker.on('error', (error) => {
        reject(error);
        this.#failAll(entry, error);
      });

      worker.on('exit', (code) => {
        this.#failAll(entry, new Error(`A FastBoot worker stopped with exit code ${code}.`));

        /** A worker that never loaded the app fails again, so it is not replaced. */
        if (!this.#destroyed && entry.loaded) {
          let index = this.#workers.indexOf(entry);

          if (index >= 0) this.#workers[index] = this.#spawn();
        }
      });
    });

    /** `ready()` reports the error. A failed worker is not an unhandled rejection. */
    entry.ready.catch(() => {});

    return entry;
  }

  #failAll(entry, error) {
    for (let task of entry.pending.values()) {
      task.reject(error);
    }

    entry.pending.clear();
  }
}
