/**
 * Replays the `fetch` responses that the server recorded with the `fetchShoebox` option of FastBoot.
 * Returns a function that restores the original `fetch`.
 */
export function replayFetchShoebox(): () => void;
