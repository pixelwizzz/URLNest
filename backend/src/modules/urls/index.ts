/**
 * Public exports for the URLNest URL management and redirect module.
 */

export { decodeBase62, encodeBase62 } from "./base62.js";
export {
  buildUrlCacheKey,
  createUrlCache,
  URL_CACHE_TTL_SECONDS,
  URL_INVALIDATED_TTL_SECONDS,
  URL_MISSING_TTL_SECONDS,
  type UrlCache,
} from "./url-cache.js";
export {
  createUrlRepository,
  ShortCodeUniqueViolationError,
  type UrlRepository,
} from "./url-repository.js";
export {
  createUrlService,
  MAX_CODE_GENERATION_ATTEMPTS,
  type RedirectResolution,
  type UrlService,
} from "./url-service.js";
export {
  computeUrlStatus,
  isReservedShortCode,
  isValidRedirectCode,
  parseFutureExpiry,
  validateAndNormalizeOriginalUrl,
} from "./url-validator.js";
