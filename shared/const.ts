export const COOKIE_NAME = "app_session_id";
export const ONE_YEAR_MS = 1000 * 60 * 60 * 24 * 365;
export const AXIOS_TIMEOUT_MS = 30_000;
export const UNAUTHED_ERR_MSG = 'Please login (10001)';
export const NOT_ADMIN_ERR_MSG = 'You do not have required permission (10002)';

/**
 * Version of the consumer terms/privacy text a member accepts at signup.
 * Bump when /terms or /privacy change materially (pending counsel review).
 */
export const CONSUMER_TERMS_VERSION = "2026-12-draft-1";

export const MERCHANT_CATEGORIES = [
  "Restaurant & Café",
  "Retail",
  "Health & Beauty",
  "Fitness",
  "Home Services",
  "Auto",
  "Professional Services",
  "Entertainment & Recreation",
  "Lodging",
  "Other",
] as const;
