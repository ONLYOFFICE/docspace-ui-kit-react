/**
 * The `localStorage` key of the chat's debug mode. The value is `"false"`
 * until somebody changes it to `"true"` by hand, in the browser's developer
 * tools; the page has to be reloaded after that.
 */
export const DEBUG_MODE_KEY = "docspace.ai-agent.debug";

/**
 * Whether the chat's debug mode is on in this browser. With it on, every
 * reply shows what its requests spent (tokens, cache, price, time) and an
 * export writes the whole transcript, tool calls and reasoning included.
 *
 * The first read stores `"false"` under {@link DEBUG_MODE_KEY}, so the key
 * is there to be found and changed instead of having to be known. A
 * storage that cannot be read or written (private mode, a blocked site)
 * leaves the mode off.
 */
export const readDebugMode = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    const stored = window.localStorage.getItem(DEBUG_MODE_KEY);
    if (stored === null) {
      window.localStorage.setItem(DEBUG_MODE_KEY, "false");
      return false;
    }
    return stored === "true";
  } catch {
    return false;
  }
};
