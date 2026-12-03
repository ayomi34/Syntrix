/**
 * Route helpers shared by the layout chrome.
 *
 * The account area is the signed-in part of SYNTRIX: the dashboard, the
 * notifications inbox, administration and settings. It gets its own chrome —
 * a compact account footer and no public bottom tab bar — because the
 * marketing calls to action ("Create a free account") make no sense for a
 * member who has already signed up.
 */
export const ACCOUNT_PATH_PREFIXES = [
  "/dashboard",
  "/notifications",
  "/admin",
  "/instructor",
  "/ai-lab",
  "/settings",
  "/datasets/new",
  "/competitions/new",
  "/projects/new",
  "/community/new",
  "/organisations/new",
] as const;

/** True when a path belongs to the signed-in account area. */
export function isAccountPath(pathname: string): boolean {
  return ACCOUNT_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}
