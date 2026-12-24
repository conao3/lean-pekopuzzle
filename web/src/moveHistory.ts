export const DEFAULT_HISTORY_LIMIT = 500;

// Snapshots belong to one attempt. They contain board state, not score or lives.
export class MoveHistory<T> {
  private past: T[] = [];
  private future: T[] = [];

  private readonly limit: number;

  constructor(limit = DEFAULT_HISTORY_LIMIT) {
    this.limit = limit;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  record(snapshot: T): void {
    this.past.push(snapshot);
    if (this.past.length > this.limit) this.past.shift();
    this.future.length = 0;
  }

  undo(current: T): T | undefined {
    if (!this.canUndo) return undefined;
    this.future.push(current);
    return this.past.pop();
  }

  redo(current: T): T | undefined {
    if (!this.canRedo) return undefined;
    this.past.push(current);
    return this.future.pop();
  }

  reset(): void {
    this.past.length = 0;
    this.future.length = 0;
  }
}
