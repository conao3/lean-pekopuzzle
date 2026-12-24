// Minimal Node.js built-in module declarations for local test and verification scripts
// checked via tsconfig.node.json (keeps package.json free of extra @types dependencies).

declare module "node:assert/strict" {
  type ErrorPredicate =
    | RegExp
    | (abstract new (...args: never[]) => Error)
    | ((err: unknown) => boolean);

  interface AssertStrict {
    (value: unknown, message?: string | Error): asserts value;
    ok(value: unknown, message?: string | Error): asserts value;
    equal<T>(actual: T, expected: T, message?: string | Error): void;
    notEqual(actual: unknown, expected: unknown, message?: string | Error): void;
    deepEqual<T>(actual: T, expected: T, message?: string | Error): void;
    notDeepEqual(actual: unknown, expected: unknown, message?: string | Error): void;
    match(value: string, regexp: RegExp, message?: string | Error): void;
    doesNotMatch(value: string, regexp: RegExp, message?: string | Error): void;
    throws(block: () => unknown, error?: ErrorPredicate, message?: string | Error): void;
    rejects(
      asyncFn: Promise<unknown> | (() => Promise<unknown>),
      error?: ErrorPredicate,
      message?: string | Error,
    ): Promise<void>;
    fail(message?: string | Error): never;
  }

  const assert: AssertStrict;
  export default assert;
}

declare module "node:test" {
  export interface MockTimers {
    enable(options?: { apis?: readonly string[] }): void;
    tick(milliseconds: number): void;
    reset(): void;
  }

  export interface TestContext {
    after(fn: () => void | Promise<void>): void;
    mock: {
      timers: MockTimers;
    };
  }

  export function test(
    name: string,
    fn: (t: TestContext) => void | Promise<void>,
  ): Promise<void>;
}

declare module "node:child_process" {
  export interface SpawnSyncOptionsWithStringEncoding {
    input?: string;
    encoding: "utf8" | "utf-8";
    maxBuffer?: number;
    cwd?: string;
  }

  export interface SpawnSyncReturns<T> {
    pid: number;
    output: Array<T | null>;
    stdout: T;
    stderr: T;
    status: number | null;
    signal: string | null;
    error?: Error;
  }

  export function spawnSync(
    command: string,
    args: readonly string[],
    options: SpawnSyncOptionsWithStringEncoding,
  ): SpawnSyncReturns<string>;
}

declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8" | "utf-8"): string;
  export function readFileSync(path: string): Uint8Array;
  export function existsSync(path: string): boolean;
}

declare module "node:http" {
  interface IncomingMessage {
    url?: string;
  }

  interface ServerResponse {
    setHeader(name: string, value: string): void;
    writeHead(status: number): void;
    end(body?: Uint8Array): void;
  }

  interface Server {
    listen(port: number, host: string, onListening: () => void): void;
    address(): { port: number };
    close(): void;
  }

  export function createServer(handler: (req: IncomingMessage, res: ServerResponse) => void): Server;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}

declare module "node:path" {
  interface PlatformPath {
    dirname(p: string): string;
    resolve(...paths: string[]): string;
    join(...paths: string[]): string;
    extname(p: string): string;
    basename(p: string): string;
    sep: string;
  }

  const path: PlatformPath;
  export default path;
}

declare const process: {
  argv: readonly string[];
  env: Record<string, string | undefined>;
  exit(code: number): never;
};

interface Buffer extends Uint8Array {
  toString(encoding?: string): string;
}

declare const Buffer: {
  from(data: string): Buffer;
};
