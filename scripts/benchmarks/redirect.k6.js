/**
 * k6 redirect benchmark measuring warm-cache redirect latency (p50/p95/p99) and throughput.
 *
 * Usage:
 *   k6 run -e BASE_URL=http://127.0.0.1:3000 -e SHORT_CODE=Q0u scripts/benchmarks/redirect.k6.js
 */

import http from "k6/http";
import { check } from "k6";

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3000";
const SHORT_CODE = __ENV.SHORT_CODE || "Q0u";

export const options = {
  scenarios: {
    warm_redirect: {
      executor: "constant-arrival-rate",
      rate: 200,
      timeUnit: "1s",
      duration: "15s",
      preAllocatedVUs: 25,
      maxVUs: 100,
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<50"],
    http_req_failed: ["rate<0.01"],
  },
};

/** Sends a non-following GET request to measure redirect response time directly. */
export default function () {
  const response = http.get(`${BASE_URL}/${SHORT_CODE}`, { redirects: 0 });
  check(response, {
    "status is 302": (r) => r.status === 302,
    "location header set": (r) => Boolean(r.headers["Location"] || r.headers["location"]),
  });
}
