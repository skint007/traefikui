/** Slightly under the 15 second polling default, so each poll of a single tab is new. */
const MAX_AGE_MS = 14_000;
/** Unreachable servers can take the full deadline to fail, so ask them less often. */
const FAILURE_MAX_AGE_MS = 55_000;
/** Traefik groups file changes for 2 seconds before it applies them. */
const SETTLE_MS = 3_000;

export interface Snapshot<T> {
  /** The last good result, even if a newer load failed. */
  data?: T;
  error?: unknown;
  /** A load is still running. */
  pending?: true;
}

interface Entry {
  data?: unknown;
  error?: unknown;
  /** When the latest finished load started. */
  startedAt: number;
  running?: { promise: Promise<unknown>; change: number };
}

type Load<T> = () => Promise<T>;

/** Shares recent results between every tab and user, with at most one load at a time for each. */
export class Snapshots {
  private readonly servers = new Map<string, Map<string, Entry>>();
  /** The latest change to each server. The number tells changes in the same millisecond apart. */
  private readonly changes = new Map<string, { number: number; at: number }>();

  /** Resolves with a recent result, or rejects if the most recent load failed. */
  async get<T>(server: string, kind: string, load: Load<T>): Promise<T> {
    const entry = this.entry(server, kind);
    while (!this.isFresh(server, entry)) {
      const { running } = entry;
      if (!running) return this.start(server, entry, load);
      if (running.change === this.changeNumber(server)) return running.promise as Promise<T>;
      // This load may have read the state from before the change.
      await running.promise.catch(() => undefined);
    }
    if (entry.error !== undefined) throw entry.error;
    return entry.data as T;
  }

  /** Never rejects, and answers within the wait even if the load takes longer. */
  async peek<T>(server: string, kind: string, load: Load<T>, waitMs: number): Promise<Snapshot<T>> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waited = new Promise<"waited">((resolve) => {
      timer = setTimeout(() => resolve("waited"), waitMs);
    });
    const loaded = this.get(server, kind, load).then(() => "loaded", () => "loaded");
    const pending = await Promise.race([loaded, waited]) === "waited";
    clearTimeout(timer);

    const { data, error } = this.entry(server, kind);
    return {
      ...(data !== undefined && { data: data as T }),
      ...(error !== undefined && { error }),
      ...(pending && { pending }),
    };
  }

  /** Call when a server's config may have changed. */
  changed(server: string) {
    this.changes.set(server, { number: this.changeNumber(server) + 1, at: Date.now() });
  }

  /** Call when a server is edited, removed or known to be back. */
  forget(server: string) {
    this.servers.delete(server);
  }

  private changeNumber(server: string): number {
    return this.changes.get(server)?.number ?? 0;
  }

  private entry(server: string, kind: string): Entry {
    let kinds = this.servers.get(server);
    if (!kinds) this.servers.set(server, kinds = new Map());
    let entry = kinds.get(kind);
    if (!entry) kinds.set(kind, entry = { startedAt: -Infinity });
    return entry;
  }

  private isFresh(server: string, entry: Entry): boolean {
    const maxAge = entry.error === undefined ? MAX_AGE_MS : FAILURE_MAX_AGE_MS;
    const changedAt = this.changes.get(server)?.at;
    return Date.now() - entry.startedAt < maxAge &&
      (changedAt === undefined || entry.startedAt >= changedAt + SETTLE_MS);
  }

  private start<T>(server: string, entry: Entry, load: Load<T>): Promise<T> {
    const startedAt = Date.now();
    const promise = load().then(
      (data) => {
        Object.assign(entry, { data, error: undefined, startedAt, running: undefined });
        return data;
      },
      (error: unknown) => {
        Object.assign(entry, { error: error ?? new Error("Request failed"), startedAt, running: undefined });
        throw error;
      },
    );
    entry.running = { promise, change: this.changeNumber(server) };
    return promise;
  }
}
