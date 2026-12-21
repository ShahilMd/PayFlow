
interface BucketState {
  tokens: number,
  lastRefillMs: number
}

export class TokenBucketLimiter{
    private readonly buckets = new Map<string, BucketState>();
  
  constructor(
    private readonly capacity : number,
    private readonly refillRatePerSec : number
  ) { }

  consume(
    key: string,
    cost = 1
  ): {
      allowed: boolean,
      remaningToken: number,
      retryAfterSec: number
  }
  { 
    // take current time 

    const now = Date.now()
    
    // get bucket if avaliable else create bucket

    const bucket = this.buckets.get(key) ?? {
      tokens: this.capacity,
      lastRefillMs: now
    }

    // 1.
    // Lazy refill based on elapsed time

    // find total delay from last request 
    const delay = (now - bucket.lastRefillMs) / 1000
    // find refilled amount
    const refilledToken = bucket.tokens + (delay * this.refillRatePerSec)
    bucket.lastRefillMs = now
    // set token into the bucket mininum will set so token will never exceed the capacity
    bucket.tokens = Math.min(this.capacity, refilledToken)
    
    //  2. Check if enough tokens exist

    if (bucket.tokens >= cost) {
      bucket.tokens -= cost
      this.buckets.set(key, bucket)
      return {
        allowed: true,
        remaningToken: Math.floor(bucket.tokens),
        retryAfterSec: 0
      }
    }

    // 3. Not enough tokens -> calculate how long until `cost` is available

    const missingTokens = cost - bucket.tokens;
    const retryAfterSec = Math.ceil(missingTokens / this.refillRatePerSec)

    this.buckets.set(key, bucket)

    // return retry after 
    return {
      allowed: false,
      remaningToken: Math.floor(bucket.tokens),
      retryAfterSec
    }
  }
}
