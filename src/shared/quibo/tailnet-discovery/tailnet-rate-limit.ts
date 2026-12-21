/** Sliding-window limiter keyed by source address, with a global ceiling across all sources. */
export class TailnetRateLimiter {
  private readonly hits = new Map<string, number[]>()
  private global: number[] = []

  constructor(
    private readonly perSource: number,
    private readonly globalLimit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now
  ) {}

  admit(source: string): boolean {
    const cutoff = this.now() - this.windowMs
    this.global = this.global.filter((at) => at > cutoff)
    const recent = (this.hits.get(source) ?? []).filter((at) => at > cutoff)
    if (recent.length >= this.perSource || this.global.length >= this.globalLimit) {
      this.hits.set(source, recent)
      return false
    }
    const at = this.now()
    recent.push(at)
    this.global.push(at)
    this.hits.set(source, recent)
    if (this.hits.size > 1024) {
      for (const [key, list] of this.hits) {
        if (list.every((t) => t <= cutoff)) {
          this.hits.delete(key)
        }
      }
    }
    return true
  }
}
