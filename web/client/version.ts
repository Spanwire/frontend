// The web UI's version (Spanwire/spanwire#694): which commit of Spanwire/web a build is. Every build writes it as version.json
// (scripts/web-version.ts) and carries the same in itself, as the app's pages may not fetch their own files (its CSP).

/** What version.json holds: the commit's full id and when it was committed (ISO 8601). */
export type Version = { commit: string; committedAt: string };

declare const SPANWIRE_BUILD_VERSION: Version | null | undefined;

/** This build's own version; null where the build knew none. */
export const OWN_VERSION: Version | null = typeof SPANWIRE_BUILD_VERSION === "undefined" ? null : SPANWIRE_BUILD_VERSION;

/** Whether `value` is what version.json holds. */
export function isVersion(value: unknown): value is Version {
  const v = value as Partial<Version> | null | undefined;
  return typeof v?.commit === "string" && typeof v.committedAt === "string" && !Number.isNaN(Date.parse(v.committedAt));
}
