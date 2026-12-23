// Rate limiter demo: a small, repeatable simulation. Run: node rate-limiter-demo.js
// One tick = 10 ms. The server finishes 1 request per tick (100 per second).
// A caller gives up after 2 seconds, but the server still does the wasted work.
const TICK = 10, SECONDS = 20, TIMEOUT = 2000;

// Fixed window: count requests per user, reset every second.
class FixedWindow {
  constructor(limit) { this.limit = limit; this.seen = new Map(); }
  allow(user, now) {
    const w = Math.floor(now / 1000), e = this.seen.get(user);
    if (!e || e.w !== w) { this.seen.set(user, { w, n: 1 }); return true; }
    return ++e.n <= this.limit;
  }
}

// Token bucket: tokens refill steadily; each request spends one.
class TokenBucket {
  constructor(rate, burst) { this.rate = rate; this.burst = burst; this.b = new Map(); }
  allow(user, now) {
    const e = this.b.get(user) ?? { t: this.burst, at: now };
    e.t = Math.min(this.burst, e.t + ((now - e.at) / 1000) * this.rate);
    e.at = now;
    const ok = e.t >= 1 - 1e-9;
    if (ok) e.t -= 1;
    this.b.set(user, e);
    return ok;
  }
}

// 50 normal users send 1 request a second each. From second 5, one script sends 400 a second.
function run(limiter) {
  const queue = [], stats = { normal: { sent: 0, ok: 0, blocked: 0 }, script: { sent: 0, ok: 0, blocked: 0 } };
  const waits = [];
  let longest = 0;
  const arrive = (user, kind, now) => {
    stats[kind].sent++;
    if (limiter && !limiter.allow(user, now)) { stats[kind].blocked++; return; } // HTTP 429
    queue.push({ kind, now });
  };
  for (let now = 0; now < SECONDS * 1000; now += TICK) {
    if (now % 20 === 0) arrive("user" + ((now / 20) % 50), "normal", now);
    if (now >= 5000) for (let i = 0; i < 4; i++) arrive("script", "script", now);
    longest = Math.max(longest, queue.length);
    const r = queue.shift();
    if (r) {
      const wait = now - r.now + TICK;
      if (r.kind === "normal") waits.push(wait);
      if (wait <= TIMEOUT) stats[r.kind].ok++;
    }
  }
  waits.sort((a, b) => a - b);
  const n = stats.normal;
  return { "normal sent": n.sent, "normal answered in time": n.ok,
    "normal success %": +(100 * n.ok / n.sent).toFixed(1), "median wait ms": waits[waits.length >> 1],
    "script allowed": stats.script.sent - stats.script.blocked, "script blocked": stats.script.blocked, "longest queue": longest };
}

console.log("\n1. One script floods the server");
console.table({ "no limiter": run(null), "fixed window, 10/s per user": run(new FixedWindow(10)), "token bucket, 10/s, burst 10": run(new TokenBucket(10, 10)) });

// The edge trick: 10 requests just before the second ends, 10 just after.
function edge(limiter) {
  let ok = 0;
  for (let i = 0; i < 10; i++) ok += limiter.allow("sneaky", 990) ? 1 : 0;
  for (let i = 0; i < 10; i++) ok += limiter.allow("sneaky", 1000) ? 1 : 0;
  return ok;
}
console.log("\n2. Twenty requests within 10 ms, across a window edge (limit is 10 a second)");
console.table({ "fixed window": { allowed: edge(new FixedWindow(10)) }, "token bucket": { allowed: edge(new TokenBucket(10, 10)) } });

// Four servers, one user sending 100/s for 10 s, spread evenly.
function fleet(limiters) {
  let ok = 0, i = 0;
  for (let now = 0; now < 10000; now += 10) ok += limiters[i++ % limiters.length].allow("user", now) ? 1 : 0;
  return ok;
}
const shared = new TokenBucket(10, 10);
console.log("\n3. Four servers, one user sending 100 a second for 10 seconds");
console.table({ "each server counts alone": { allowed: fleet([1, 2, 3, 4].map(() => new TokenBucket(10, 10))) }, "one shared counter": { allowed: fleet([shared, shared, shared, shared]) } });
