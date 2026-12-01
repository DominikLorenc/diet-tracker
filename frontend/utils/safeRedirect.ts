const DEFAULT_AFTER_LOGIN = "/dashboard";

// Only same-site paths: "/oauth/consent?..." is fine, but "//evil.com" or "https://evil.com"
// would turn the login page into an open redirect (a trusted link that lands on a phishing page).
export const safeNextPath = (next: string | null | undefined): string =>
  next &&
  next.startsWith("/") &&
  !next.startsWith("//") &&
  !next.startsWith("/\\")
    ? next
    : DEFAULT_AFTER_LOGIN;
