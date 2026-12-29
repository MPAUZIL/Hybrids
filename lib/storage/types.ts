/** What a storage backend can do. Keys are paths from the project root, such as "data/project_1/project.json". */
export interface Backend {
  /** null when there is no such document. */
  readJson<T>(key: string): Promise<T | null>;
  writeJson(key: string, data: unknown): Promise<void>;
  /** false when the document already exists (nothing is changed then). */
  createJson(key: string, data: unknown): Promise<boolean>;
  /** Reads, lets `fn` change it, and writes it back; one at a time per document. null when there is no such document. */
  updateJson<T>(key: string, fn: (data: T) => void | Promise<void>): Promise<T | null>;

  /** null when there is no such file. */
  readFile(key: string): Promise<Buffer | null>;
  writeFile(key: string, data: Buffer): Promise<void>;
  removeFile(key: string): Promise<void>;
  /** false when there is no such file. */
  renameFile(from: string, to: string): Promise<boolean>;
  /** When the file last changed (ms), or null when there is none. */
  fileTime(key: string): Promise<number | null>;

  /** Every key (documents and files) that starts with the prefix, which ends in "/". */
  list(prefix: string): Promise<string[]>;

  /** Takes the lease unless someone else holds it; also used to renew one's own. */
  claimLease(key: string, owner: string, ttlMs: number): Promise<boolean>;
  releaseLease(key: string, owner: string): Promise<void>;
  leaseHeld(key: string): Promise<boolean>;

  /** Tells every open screen, on every server, that a topic changed. */
  publish(topic: string): Promise<void>;
  /** Returns the function that stops listening. Rejects when listening can't start. */
  subscribe(fn: (topic: string) => void): Promise<() => void>;
}
