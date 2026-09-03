/** Simple fixed-behavior object pool to avoid GC churn from bullets/missiles/particles. */
export class ObjectPool<T> {
  private readonly items: T[] = [];
  private readonly active = new Set<T>();
  private readonly create: () => T;
  private readonly reset: (item: T) => void;

  constructor(create: () => T, reset: (item: T) => void) {
    this.create = create;
    this.reset = reset;
  }

  acquire(): T {
    const item = this.items.pop() ?? this.create();
    this.active.add(item);
    return item;
  }

  release(item: T): void {
    if (!this.active.delete(item)) return;
    this.reset(item);
    this.items.push(item);
  }

  forEachActive(fn: (item: T) => void): void {
    this.active.forEach(fn);
  }

  get activeCount(): number {
    return this.active.size;
  }
}
