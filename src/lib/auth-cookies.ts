// Names of the small cookies the sign-in pages use. They are httpOnly, so the
// page's own code can't read them: only the server can.

/** The email waiting for its 6-digit code, kept out of the address bar. Lasts an hour. */
export const PENDING_EMAIL_COOKIE = "hs_signup_email";

/** Set once a reset link has been checked, so a turned-down password can be tried again. */
export const RECOVERY_COOKIE = "hs_recovery";
