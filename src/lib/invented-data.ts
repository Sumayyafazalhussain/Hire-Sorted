// The "Show invented data" switch. It exists only while developing, so the
// screens not yet connected to the database can still be viewed with
// invented jobs and candidates. In the live app it never shows and never works.

export const inventedDataAllowed = process.env.NODE_ENV === "development";

/** Remembers the switch in this browser. Read only by the server. */
export const INVENTED_DATA_COOKIE = "hs_invented_data";
