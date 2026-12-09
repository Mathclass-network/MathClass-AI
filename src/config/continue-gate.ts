/**
 * Settings for the "Continue to chat" popup.
 *
 * Add your link to `link`. When the user clicks Continue, the app opens that
 * link in a background tab, then does the action the user clicked.
 */
export const CONTINUE_GATE = {
  /**
   * Your link. Example: "https://example.com".
   * Leave it empty and no tab opens — the popup just closes.
   */
  link: "https://asiafilm.org/4/a4cde414575965d242593c10e8c5b999",

  /** How often the popup appears while the page stays open: 6 minutes. */
  intervalMs: 6 * 60 * 1000,

  /** Show the popup on every Nth click of the send and new chat buttons. */
  everyClicks: 2,
} as const;
