# Kajaawa production audit and remediation brief

**Date:** 28 December 2026 | **Audience:** Claude Code / repository maintainer

## 1. Objective and instructions for the coding agent

Investigate and fix the confirmed reliability, performance and operational issues below. Inspect the actual repository before editing. This is a live client travel and booking website: preserve booking/payment correctness, admin authorization, existing SEO URLs, canonical URLs, 301/302 redirects, genuine HTTP 404 responses, publication/unpublication behaviour and the new coded URL structure. Do not perform a broad rewrite or deploy automatically. Make small reviewable changes, add regression tests, report evidence and remaining uncertainty. Never request or expose production secrets, customer data or private keys. Separate repository changes from VPS configuration changes; provide commands/diffs for the operator to approve.

## 2. Environment and original incident

- Next.js 16.4.6, React 19.3.0, TypeScript, Prisma 7.10.1 with PostgreSQL adapter, BullMQ 6.7.13, ioredis 6.1.1, Sharp, Resend, Cashfree.
- Hostinger VPS KVM1: one CPU, 4 GB nominal RAM, 50 GB nominal disk; Nginx reverse proxy, local PostgreSQL and Redis, PM2 fork-mode web and separate worker. Node 22.23.5 reported. Web listens on 127.0.0.1:3120.
- Production domain https://www.kajaawa.com/; apex redirects to www. Tripnova development domain also forwards to port 3120, with noindex headers and robots exclusion.
- Client reported intermittent browser “site cannot be reached”, then page loaded after roughly 30 seconds. Video filename suggests 26 Dec 2026 around 14:09 IST (08:39 UTC); exact failure timestamp and Chrome error code not established. No proven root cause. Do not claim the slug cache caused the homepage incident: homepage returns early from proxy before slug lookup.

## 3. Diagnostic evidence

### VPS and historical logs

| Observation | Result |
|---|---|
| Uptime | ~26 days at first check |
| Load average | 1.31 / 0.42 / 0.15 on one core |
| RAM | 3.8 GiB visible; 1.7 GiB used; 2.1 GiB available |
| Swap | 93 MiB of 2 GiB used; no active swap in subsequent vmstat sample |
| Disk | 11 of 48 GiB used (22%) |
| CPU | One dashboard snapshot 94.5%; later vmstat mostly 97–100% idle, lowest 89% idle in sample |
| Next process | ~1.1 GB RSS initially, ~816 MiB later; heap 631/745 MiB at initial PM2 check |
| PM2 | Web and worker online; four restarts each; zero unstable web restarts |
| Kernel | No matching OOM messages in seven-day query |
| Nginx | Active; no matching error log entries in incident-hour query |
| PM2 restart history | Both processes stopped/restarted Dec 26 at 04:27 and 10:31 UTC, consistent with intentional reloads but not proven; neither matches assumed incident time |

Nginx access log 26 Dec 08:30–08:49 UTC: 793 requests; 697 HTTP 200, 42 HTTP 304, 31 HTTP 404, 9 HTTP 301, 7 HTTP 499, 4 HTTP 308, 3 HTTP 206; zero recorded 5xx. Seven 499s around 08:33 and 08:48 UTC, not at assumed 08:39 incident. Some requests are excluded from logging by configuration. Logs lack host and request duration, so cannot isolate domain or establish historical latency. 499 means client disconnected, not proof of backend failure. 404s include WordPress probes, obsolete assets and cab URLs that need SEO review.

DNS: both domains resolve to 189.72.188.61; no AAAA observed. IPv4 curl succeeded; IPv6-only resolution failure expected with no AAAA. No demonstrated persistent DNS/SSL fault.

Earlier VPS curl to public canonical URL: 25.584 ms total, 24.350 ms TTFB, HTTP 200. Direct local homepage: 9.956 ms total, 9.791 ms TTFB, HTTP 200. Public response showed Next cache HIT/prerender and 532322-byte content length. Earlier laptop canonical request: 393.567 ms total, HTTP 200.

### Latest tests (28 Dec)

| URL | DNS ms | TCP ms | TLS ms | TTFB ms | Total ms | Redirects | HTTP |
|---|---:|---:|---:|---:|---:|---:|---:|
| http://kajaawa.com/ | 155.832 | 302.375 | 323.843 | 667.282 | 826.225 | 2 | 200 |
| https://kajaawa.com/ | 14.418 | 107.160 | 225.428 | 359.919 | 557.447 | 1 | 200 |
| http://www.kajaawa.com/ | 8.426 | 93.296 | 109.053 | 310.468 | 484.943 | 1 | 200 |
| https://www.kajaawa.com/ | 5.663 | 36.274 | 76.014 | 164.438 | 292.371 | 0 | 200 |

Curl followed redirects; timings are cumulative curl measurements, not independent phase durations. Single runs cannot isolate redirect cost or reproduce an intermittent failure.

Five sequential requests to http://127.0.0.1:3120/api/content/live-slugs/ (2 seconds apart): total 17.266, 9.697, 13.815, 8.265, 7.828 ms; mean 11.3742 ms; all HTTP 200 and 6370 bytes. TTFB 16.346, 8.402, 10.206, 7.953, 7.572 ms. Endpoint is fast in this sample; no evidence of inherently expensive SQL. Direct loopback test does not prove proxy uses same origin or that cold/uncached/concurrent requests are fast.

## 4. Code findings and remediation

### P1 — Confirmed cache retry/backoff bug

File `src/server/content/live-slugs.ts`. Constants REFRESH_MS=15000, RECHECK_MS=2000, FETCH_TIMEOUT_MS=3000. Global in-memory state stores `at`, slug sets, redirect map and `loading` promise. `load()` fetches `/api/content/live-slugs/` with no-store and AbortSignal.timeout. Historical log: `[proxy] Could not read the live content slugs: Error [TimeoutError]: The operation was aborted due to timeout` (stack through live-slugs.ts and proxy.ts).

On failure, code sets `state.at = Date.now() - REFRESH_MS + RECHECK_MS`, making data appear 13 seconds old. Unknown-slug checks compare age to 2 seconds, so they immediately qualify for another refresh. Cold redirect checks also retry immediately because `!state.redirects` is true. Single-flight prevents concurrent refreshes per cache instance but not consecutive retries. Timeout does not necessarily cancel underlying database work. A cold redirect lookup followed by a slug lookup can retry sequentially in one request.

Fix: keep last successful timestamp separate from next permitted retry timestamp and consecutive failure count. Apply a shared retry gate to every refresh path, including cold start; use capped exponential backoff with jitter; reset on success; preserve last good snapshot; validate complete payload before atomically replacing snapshot. Ensure loading promise clears on success/failure. Do not silently extend timeout as a substitute. Add structured refresh duration, outcome, cache age, failure count and retry metrics (no slug lists/secrets in logs).

Tests: fake clock, cold success/failure, known hit, unknown miss, concurrent calls share one load, no repeated retries before gate opens, backoff/reset, malformed payload, recovery. Confirm stale data cannot create false 404 for newly published content: existing implementation returns false for unknown slug if stale set exists after failed refresh, despite comments implying fail-open. Define freshness-aware authoritative fallback; preserve true 404 and publication/security requirements, never expose unpublished content. Test stale redirect changes and deleted pages.

### P1 — Request-driven cache refresh and self-HTTP dependency (design risk, not proven bottleneck)

`src/proxy.ts` calls `redirectFor()` and `isLiveSlug()` for matched content paths. `internalOrigin(request)` returns `http://${request.nextUrl.host}`. Verify actual runtime origin behind Nginx; do not assume it is loopback or public. Prefer trusted configured internal origin if HTTP boundary remains; never derive arbitrary outbound destinations from untrusted Host headers. Verify API excluded from matcher, and inspect not-found rewrite for recursion, extra HTTP hop and correct status. Homepage `/`, admin gate, media/image branches return before slug lookup.

Known slugs refresh in background after 15s; unknown slugs can force a blocking refresh after 2s. Cold cache blocks. Under continuous triggering traffic and negligible refresh duration, theoretical 5760 normal refreshes/day or 43200 miss-driven refreshes/day; not measured. Random URLs can cause disproportionate work. The actual endpoint is only ~11 ms and 6.37 KB in latest test, so do not overengineer.

First inspect `src/app/api/content/live-slugs/route.ts` (or actual equivalent), imported services, Prisma client, content mutations and all redirect mutations. Measure query counts, cold/warm duration, pool wait, cache hit/miss and refresh frequency. Preserve single-flight. Prefer targeted invalidation on committed content changes plus periodic reconciliation and a reasonable TTL. Consider shared service calls only if proxy runtime/bundling permits them; existing design intentionally avoids DB in proxy. Redis snapshot/pubsub is optional if cross-process invalidation is needed; handle missed events, startup, Redis outage and stale snapshots. No mandatory Redis migration. Do not increase TTL alone if immediate publication is required. Negative caching may help repeated misses but not random unique URLs; bound memory and invalidate on publish. Avoid changing routing semantics without tests.

### P1 — Payment reconciliation warnings (separate financial correctness issue)

PM2 logs show multiple `[payments] Webhook PAYMENT_SUCCESS_WEBHOOK ... flagged amount_mismatch` entries, alongside successful confirmations. Inspect Cashfree order amount calculation, currency/minor units, rounding, persisted expected amount, webhook signature verification, idempotency and reconciliation. Determine whether these are intentional test cases or real mismatches. Never bypass amount validation or auto-confirm mismatched payments. Add tests and report affected records through authorized internal workflow, without exposing identifiers. Do not infer payment loss from warning alone.

### P2 — Repeated EventEmitter warnings

`MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 close listeners added to [ServerResponse]. MaxListeners is 10.` across multiple PIDs. Warning is not proof of memory leak. Reproduce in staging with Node `--trace-warnings`, inspect stack, streaming/RSC/proxy/image paths and listener cleanup. Measure heap/RSS over time under representative load. Check framework issues/version compatibility before changing dependencies. Do not suppress warning or raise listener limit blindly.

### P2 — Image optimization failure

Log: `internal image response failed for /wp-content/uploads/2022/07/Krang-Suri-1-cvimg.jpg 301`. Inspect `src/proxy.ts` image/media redirects, `originalPhotoFor`, upload mappings, Nginx image/upload snippets, and Next image source generation. Next internal image fetching may not traverse Nginx static aliases. Verify direct source and optimizer return expected status/content type, no loops, correct cache headers, and preserve indexed legacy image URLs. Fix specific mapping or serving path; do not disable all image optimization without evidence.

### P2 — Invalid Server Action references

Repeated `The Server Reference ID did not match the expected format. Received "x"` or `"0"`. Could be automated probes or invalid requests; origin not proven. Inspect timestamps, request patterns, deployment compatibility and supported framework security updates. Maintain authorization on every action; consider measured rate limits for abuse. Do not hide legitimate errors or block normal RSC traffic.

### P2 — SEO and 404 review

Logs contain obsolete WordPress assets/probes and missing cab paths such as `/cars/shillong-cabs/`, `/cars/shillong-taxi/`, `/cars/shillong-to-cherrapunjee-cabs/`. Compare actual legacy URL inventory, sitemap, redirect table and content publication state. Redirect only when equivalent destination exists; legitimate unknown paths must remain 404. Do not blanket redirect to homepage. Test legacy and new coded routes, query strings, trailing slash, redirects, unpublished pages and WordPress image URLs. Keep proxy's early admin gate as convenience only; server-side authorization remains mandatory.

## 5. VPS / Nginx operational findings

### P0 — Observability gap (implement first)

Add external HTTPS uptime checks, preferably from multiple networks, with response timing and alert history. Monitor canonical URL and apex redirect; use lightweight health/readiness endpoint if needed (no sensitive details). Record CPU, load, memory, swap, disk, I/O, process restarts, Node event loop lag, DB latency/pool and queue backlog. Enable timestamped PM2 logs and rotation. Add Nginx request duration and upstream timing; avoid recording sensitive query parameters, tokens or booking details. Example in `http` context (check existing config):

```nginx
log_format kajaawa_perf '$time_iso8601 host=$host method=$request_method uri=$uri '
    'status=$status rt=$request_time uct=$upstream_connect_time '
    'uht=$upstream_header_time urt=$upstream_response_time us=$upstream_status '
    'rid=$request_id';
```

In relevant server blocks: `access_log /var/log/nginx/kajaawa-performance.log kajaawa_perf;`. Review location-level access_log off directives and inheritance; include enough coverage for homepage/redirects, avoid excessive asset logs. Configure rotation/retention and permissions. Correlate request IDs with app logs where feasible. If incident recurs, capture exact browser error, timestamp/timezone, network, URL and client-side curl; compare with external monitoring and Nginx. Missing access log is not conclusive (logging exclusions, requests not yet completed, TLS/network failures). No need for invasive production load tests.

### P2 — Confirmed double redirect

Current HTTP apex -> HTTPS apex -> HTTPS www. Replace only Kajaawa port 80 server logic with direct canonical redirect, after checking Certbot renewal requirements:

```nginx
server {
    listen 80;
    server_name kajaawa.com www.kajaawa.com;
    return 301 https://www.kajaawa.com$request_uri;
}
```

Keep HTTPS apex redirect and certificate directives intact. Preserve paths/query strings. Test all four entry points, expected redirect counts 1/1/1/0 and HTTP 200 for homepage. Test Certbot renewal compatibility; don't alter private keys.

### P2 — Unconditional upstream upgrade headers

Both domain configs set `proxy_http_version 1.1`, `proxy_set_header Upgrade $http_upgrade`, `proxy_set_header Connection "upgrade"`. Check actual WebSocket requirements. If none, remove upgrade forwarding and use `proxy_set_header Connection "";` for normal upstream HTTP. If needed, use conditional upgrade mapping. Actual upstream keepalive pooling requires appropriate upstream configuration; header change alone does not guarantee pooling. Preserve Host, X-Real-IP, X-Forwarded-For, X-Forwarded-Proto. Test streaming, RSC, uploads and payment callbacks. Not a proven outage cause.

### P2 — Two domains share one application

`/etc/nginx/sites-available/kajaawa` (enabled symlink) and `/etc/nginx/sites-enabled/tripnova` both proxy to 127.0.0.1:3120. Tripnova has noindex/robots exclusion, not access control. Confirm intentional shared production app/data. If staging should be isolated, plan separate app/config/database or restrict access after owner approval. Do not disable domain automatically. Review upload snippets: Kajaawa uses kajaawa-uploads-public.conf; Tripnova uses kajaawa-uploads.conf; both include kajaawa-images.conf. Inspect exact contents before changing. Check host-specific canonical URLs and callback URLs.

### P2 — Deployment interruption and resource contention risks

PM2 web single fork instance; reload may briefly interrupt traffic. Worker graceful shutdown and exponential restart delay are good. Keep worker separate. Inspect actual `src/server/queue/worker.ts` concurrency, recurring sweeps, DB pool, and deployment scripts. Builds, Sharp and workers share one CPU. Measure during representative workload; avoid builds on live server if proven disruptive; consider build elsewhere and atomic deployment/rollback. Do not blindly enable PM2 cluster on one CPU or set arbitrary memory restart thresholds. No evidence requiring VPS upgrade now. Verify worker startup environment and shutdown error handling; do not change booking semantics. Ensure durable jobs and idempotency.

## 6. Files still required for full diagnosis

Already reviewed: `src/proxy.ts`, `src/server/content/live-slugs.ts`, `next.config.ts`, ecosystem config (actual filename verify .cjs/.js), `scripts/worker.ts`, `package.json`, two Nginx site configurations. Inspect next: live-slugs API route and imports, Prisma client/pool configuration, content publish/unpublish and redirect mutations, actual queue worker/concurrency, payment webhook/reconciliation, image mapping helpers and Nginx snippets, deployment scripts and tests. No full repository execution or production changes were performed in this audit.

## 7. Execution and acceptance plan

1. Inspect repository and report findings with file/line references; distinguish confirmed bugs from hypotheses. Add observability and safe diagnostics first. Prioritize payment correctness review and cache failure handling.
2. Implement minimal cache fix and tests; measure before considering architecture changes. Preserve SEO and admin functionality. Review image and listener warnings independently.
3. Propose separate Nginx patch and rollback instructions. Operator should back up relevant config files, run `sudo nginx -t`, and only then `sudo systemctl reload nginx` after approval. Revert backup and validate/reload if regression. No blind restart, cache flush, DB migration, dependency upgrade or infrastructure purchase.
4. Run repository lint, TypeScript check, relevant tests and production build in safe environment; inspect available scripts first. Test booking/payment sandbox, redirects, admin auth, images, RSC and failure/recovery cases. Avoid running destructive tests against live DB.
5. Repeat external four-URL curl and internal API tests, measure p50/p95 under safe staging workload, verify cache refresh count/backoff and absence of new errors. Do not promise zero downtime or claim original incident resolved until evidence supports it.
6. Return a concise change summary, changed files, tests/results, remaining risks, deployment steps and rollback plan. Ask for approval before live changes.

## 8. Bottom line

Confirmed: retry timestamp bug, potential stale false negatives, observed internal fetch timeout, double redirect, insufficient historical request timing, repeated listener warnings, image 301 failure, payment mismatch flags and invalid action reference logs. Design risks: frequent request-driven refresh, self-HTTP dependency, shared domains, single-process deployments and shared resources. Not established: persistent CPU/RAM shortage, slow SQL, actual memory leak, DNS/ISP outage or root cause of the 30-second homepage incident. Latest measurements are healthy. Prefer targeted fixes over a complete rewrite.
