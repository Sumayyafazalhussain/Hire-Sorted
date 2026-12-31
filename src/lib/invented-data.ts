// The "Invented data" switch. It exists while developing, and in a copy of the
// app put online to show it to people. Then the screens not yet connected to
// the database can be viewed with invented jobs and candidates. In the live
// app for customers it never shows and never works.

/**
 * A copy of the app for showing it. Set NEXT_PUBLIC_DEMO to "on" before the
 * build. It's not a secret, and it only brings back the switch: importing and
 * opening real CVs still need a virus scanner.
 */
export const isDemo = process.env.NEXT_PUBLIC_DEMO === "on";

export const inventedDataAllowed = process.env.NODE_ENV === "development" || isDemo;

/** Remembers the switch in this browser. Read only by the server. */
export const INVENTED_DATA_COOKIE = "hs_invented_data";
