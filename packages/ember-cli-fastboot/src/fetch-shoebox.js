/**
 * Replays the `fetch` responses that the server recorded with the `fetchShoebox` option of FastBoot.
 *
 * Until the returned function runs, a GET `fetch` of a recorded URL gets the recorded response,
 * and does not use the network. Each recorded response is used once.
 * After the last one, `fetch` is the original again.
 *
 * Classic builds put the source text of this function into the app's script,
 * so it must not use imports or outer variables.
 *
 * @returns {() => void} restores the original `fetch`
 */
export function replayFetchShoebox() {
  let script = document.querySelector('script[type="fastboot/fetch-shoebox"]');
  let original = window.fetch;
  let byURL = new Map();

  if (!script) return function () {};

  script.remove();

  try {
    let entries = JSON.parse(script.textContent);

    for (let i = 0; i < entries.length; i++) {
      let list = byURL.get(entries[i].url) || [];

      list.push(entries[i]);
      byURL.set(entries[i].url, list);
    }
  } catch {
    return function () {};
  }

  /** The same rule as the server: a URL of the page's origin is its path. */
  function keyOf(url) {
    let parsed = new URL(url, location.href);

    return parsed.origin === location.origin ? parsed.pathname + parsed.search : parsed.href;
  }

  function restore() {
    byURL.clear();

    if (window.fetch === replay) window.fetch = original;
  }

  function replay(input, init) {
    let method = (init && init.method) || (input && input.method) || 'GET';
    let key = keyOf((input && input.url) || String(input));
    let list = method.toUpperCase() === 'GET' ? byURL.get(key) : undefined;

    if (!list) return original.call(this, input, init);

    let entry = list.shift();

    if (list.length === 0) byURL.delete(key);
    if (byURL.size === 0) restore();

    /** These statuses must not have a body. */
    let empty = entry.status === 204 || entry.status === 205 || entry.status === 304;

    return Promise.resolve(
      new Response(empty ? null : entry.body, {
        status: entry.status,
        statusText: entry.statusText,
        headers: entry.headers,
      }),
    );
  }

  /**
   * Some libraries read `fetch.toString()` to find a mocked `fetch`,
   * and then act as in tests. This `fetch` is not a mock.
   */
  replay.toString = function () {
    return original.toString();
  };

  if (byURL.size > 0) window.fetch = replay;

  return restore;
}
