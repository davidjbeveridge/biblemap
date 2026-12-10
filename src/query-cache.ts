/** LRU cost counts uncompressed UTF-8 payload bytes, not JS heap size. */
export class JsonCache {
  private values = new Map<string, {value: unknown; bytes: number}>();
  private pending = new Map<string, {controller:AbortController; users:number; promise:Promise<unknown>}>();
  private bytes = 0;
  private active = 0;
  private queue = new Set<() => void>();

  constructor(private base:string, private request:typeof fetch, private maxBytes:number, private maxFiles:number) {}
  stats() {return {bytes:this.bytes, files:this.values.size, pending:this.pending.size, active:this.active};}

  private async acquire(signal:AbortSignal) {
    signal.throwIfAborted();
    if (this.active < 4) {this.active++; return;}
    await new Promise<void>((resolve,reject) => {
      const abort = () => {this.queue.delete(start); reject(signal.reason);};
      const start = () => {this.queue.delete(start); signal.removeEventListener('abort',abort); this.active++; resolve();};
      this.queue.add(start);
      signal.addEventListener('abort',abort,{once:true});
    });
  }

  private async load(path:string, signal:AbortSignal) {
    await this.acquire(signal);
    try {
      signal.throwIfAborted();
      const response = await this.request(this.base + path, {signal});
      if (!response.ok) throw new Error(`Dataset could not load ${path} (HTTP ${response.status}). Retry after checking the data build.`);
      const buffer = await response.arrayBuffer();
      signal.throwIfAborted();
      let value:unknown;
      try { value = JSON.parse(new TextDecoder().decode(buffer)); }
      catch { throw new Error(`Invalid dataset file ${path}. Rebuild or reload the dataset.`); }
      const bytes = buffer.byteLength;
      if (bytes <= this.maxBytes && this.maxFiles > 0) {
        while (this.values.size >= this.maxFiles || this.bytes + bytes > this.maxBytes) {
          const oldest = this.values.keys().next().value;
          if (oldest === undefined) break;
          this.bytes -= this.values.get(oldest)!.bytes;
          this.values.delete(oldest);
        }
        this.values.set(path,{value,bytes}); this.bytes += bytes;
      }
      return value;
    } finally {
      this.active--; this.queue.values().next().value?.();
    }
  }

  async read<T>(path:string, signal:AbortSignal):Promise<T> {
    signal.throwIfAborted();
    const hit = this.values.get(path);
    if (hit) {
      this.values.delete(path); this.values.set(path,hit);
      return hit.value as T;
    }
    let entry = this.pending.get(path);
    if (!entry || entry.controller.signal.aborted) {
      const controller = new AbortController();
      const fresh = {controller, users:0, promise:this.load(path,controller.signal)};
      this.pending.set(path,fresh);
      fresh.promise.finally(() => {
        if (this.pending.get(path) === fresh) this.pending.delete(path);
      }).catch(() => {});
      entry = fresh;
    }
    const shared = entry;
    shared.users++;
    return new Promise<T>((resolve,reject) => {
      let ended = false;
      const finish = () => {
        if (ended) return false;
        ended = true; signal.removeEventListener('abort',abort);
        if (--shared.users === 0 && this.pending.get(path) === shared) shared.controller.abort();
        return true;
      };
      const abort = () => { if (finish()) reject(signal.reason); };
      signal.addEventListener('abort',abort,{once:true});
      shared.promise.then(value => {if (finish()) resolve(value as T);}, reason => {if (finish()) reject(reason);});
    });
  }
}
