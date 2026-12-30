# URLNest v1.0.0 Benchmark Report

Measured against the production 3-container Docker Compose stack (`app`, `postgres`, `redis`) using `scripts/benchmarks/redirect.k6.js`.

## Test Environment & Conditions

| Parameter            | Observed Value                                                                         |
| -------------------- | -------------------------------------------------------------------------------------- |
| Target               | `http://app:3000/launch-docs` (over Docker Compose bridge network)                     |
| Application runtime  | `urlnest/urlnest:1.0.0` (`node:24-alpine`, Node `v24.24.0`, `tini` + Node supervisor)  |
| Cache & stream store | `redis:8-alpine` (`appendonly yes`, `appendfsync everysec`, `volatile-lru`)            |
| Primary database     | `postgres:17-alpine`                                                                   |
| Load generator       | `grafana/k6:latest` on Docker Desktop `4.103.0` (Windows host)                         |
| Scenario             | `constant-arrival-rate`: `200 req/s` for `15s`, `25` pre-allocated VUs, `redirects: 0` |
| Cache state          | Warm (`urlnest:url:launch-docs` populated in Redis)                                    |

## Measured Results

| Metric                                    | Target        | Measured                    |
| ----------------------------------------- | ------------- | --------------------------- |
| Completed requests                        | ~3,000 in 15s | `3,001` (`200.04 req/s`)    |
| Failed requests                           | `< 1.00%`     | `0.00%` (`0 / 3,001`)       |
| Checks (`status === 302`, `Location` set) | 100%          | `100.00%` (`6,002 / 6,002`) |
| Average duration                          | —             | `1.37 ms`                   |
| Median (`p50`)                            | —             | `1.16 ms`                   |
| `p90`                                     | —             | `1.90 ms`                   |
| `p95`                                     | `< 50 ms`     | `2.20 ms`                   |
| Max duration                              | —             | `21.38 ms`                  |

## Command Used

```bash
docker run --rm --network <compose-network> \
  -v "${PWD}/scripts/benchmarks:/scripts:ro" \
  grafana/k6 run --no-color \
  -e BASE_URL=http://app:3000 \
  -e SHORT_CODE=launch-docs \
  /scripts/redirect.k6.js
```
