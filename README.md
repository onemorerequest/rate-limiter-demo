# Rate limiter demo

The code from the video [I Built a Rate Limiter. Then I Broke It.](https://youtu.be/6P3wtYSXhDE) on [One More Request](https://www.youtube.com/@OneMoreRequest).

It is a small simulation. It sends no real network traffic, so it is safe to run.

## Run it

You need Node.js 14 or newer. There is nothing to install.

```
node rate-limiter-demo.js
```

## What it shows

**1. One script floods the server.** 50 normal users send 50 requests a second between them. After 5 seconds, one script starts sending 400 a second. The server can finish 100 a second, and users give up after 2 seconds.

| | Normal requests answered in time | Script requests let in |
|---|---|---|
| No limiter | 279 of 1,000 | 6,000 of 6,000 |
| Fixed window, 10 a second per user | 1,000 of 1,000 | 150 of 6,000 |
| Token bucket, 10 a second, burst of 10 | 1,000 of 1,000 | 159 of 6,000 |

**2. The edge of the clock.** One user sends 10 requests just before a new second and 10 just after it. The fixed window lets in all 20. The token bucket lets in 10.

**3. Four servers.** One user sends 100 requests a second for 10 seconds. When each server counts alone, 436 get in. With one shared count, 109 get in.

## Try changing

- `TIMEOUT`: how long a user waits before giving up
- `new TokenBucket(10, 10)`: the first number is the refill speed, the second is the burst size

This is teaching code. A real system also needs a shared store, and a plan for when that store is down.
