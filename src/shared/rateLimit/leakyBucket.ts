interface BucketConfiguration {
  water: number;
  lastLeakMs: number;
}

export class LeakyBucketLimiter {
  private readonly buckets = new Map<string, BucketConfiguration>();

  constructor(
    private readonly capacity: number,
    private readonly leakRatePerSec: number,
  ) {}

  consume(
    key: string,
    cost = 1,
  ): {
    allowed: boolean;
    remainingSpace: number;
    retryAfterSec: number;
  } {
    const now = Date.now();
    const bucket = this.buckets.get(key) ?? {
      water: 0,
      lastLeakMs: now,
    };

    const elapsedSec = (now - bucket.lastLeakMs) / 1000;
    const leaked = elapsedSec * this.leakRatePerSec;

    bucket.water = Math.max(0, bucket.water - leaked);
    bucket.lastLeakMs = now;

    if (bucket.water + cost <= this.capacity) {
      bucket.water += cost;
      this.buckets.set(key, bucket);

      return {
        allowed: true,
        remainingSpace: Math.floor(this.capacity - bucket.water),
        retryAfterSec: 0,
      };
    }

    const overflow = bucket.water + cost - this.capacity;
    const retryAfterSec = Math.ceil(overflow / this.leakRatePerSec);

    this.buckets.set(key, bucket);

    return {
      allowed: false,
      remainingSpace: 0,
      retryAfterSec,
    };
  }
}
