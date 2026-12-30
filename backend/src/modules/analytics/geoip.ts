/**
 * Optional local MaxMind (.mmdb) GeoIP lookup reader.
 * Resolves only the 2-letter ISO country code in memory so raw IPs are never stored.
 */

import maxmind, { type CountryResponse, type Reader } from "maxmind";

/** Interface providing in-memory IP-to-country lookup. */
export interface GeoIpLookup {
  /** Resolves an IPv4/IPv6 address to an uppercase 2-letter ISO country code or null. */
  lookupCountry(ip: string): string | null;
}

/** Opens an optional `.mmdb` database file; returns a null-returning lookup if unset. */
export async function createGeoIpLookup(geoIpDbPath: string | undefined): Promise<GeoIpLookup> {
  if (!geoIpDbPath) {
    return {
      lookupCountry(): string | null {
        return null;
      },
    };
  }

  const reader: Reader<CountryResponse> = await maxmind.open<CountryResponse>(geoIpDbPath);

  return {
    lookupCountry(ip: string): string | null {
      try {
        const result = reader.get(ip);
        const code = result?.country?.iso_code;
        if (code && /^[A-Za-z]{2}$/.test(code)) {
          return code.toUpperCase();
        }
        return null;
      } catch {
        return null;
      }
    },
  };
}
