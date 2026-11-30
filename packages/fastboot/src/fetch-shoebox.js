import { sendsCookies } from './cookies.js';

/**
 * Records the `fetch` responses of a render, for the `fetchShoebox` option.
 * `boot()` of `ember-cli-fastboot` replays them in the browser,
 * so that the browser does not request the same data again.
 *
 * Not recorded:
 *
 * - a method other than GET
 * - a request with an `Authorization` or `Cookie` header, or that sends cookies: its data can be for one user only
 * - a response that is not text, JSON, or XML
 * - the `Set-Cookie` header of a response
 */
let records = null;
let installed = false;

/**
 * Starts to record for the render in progress.
 * Renders do not overlap, so one list is enough.
 */
export function recordFetches(window) {
  if (!installed) {
    installed = true;
    wrapFetch(window);
  }

  records = [];

  return records;
}

export function stopRecording() {
  records = null;
}

function wrapFetch(window) {
  let original = window.fetch;

  window.fetch = async function (input, init) {
    /**
     * A render that timed out can leave a request in flight.
     * Its response goes to the list of that render, not of the next one.
     */
    let list = records;

    /** Before the request: its response can set cookies. */
    let withCookies = Boolean(list) && sendsCookies(window, input?.url ?? String(input));
    let response = await original.call(this, input, init);

    if (!list || withCookies || !shouldRecord(input, init, response)) return response;

    let entry = await record(window, input, response);

    list.push(entry);

    return copyOf(window, response, entry.body);
  };
}

/**
 * In happy-dom, `response.clone()` empties the body of both responses.
 * So the recorder reads the body once, and the app gets a copy with the same body.
 */
function copyOf(window, response, body) {
  let copy = new window.Response(isNullBodyStatus(response.status) ? null : body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });

  Object.defineProperty(copy, 'url', { value: response.url });
  Object.defineProperty(copy, 'redirected', { value: response.redirected });

  return copy;
}

function isNullBodyStatus(status) {
  return status === 204 || status === 205 || status === 304;
}

function shouldRecord(input, init, response) {
  let method = init?.method ?? input?.method ?? 'GET';
  let headers = new Headers(init?.headers ?? input?.headers);

  if (method.toUpperCase() !== 'GET') return false;
  if (headers.has('authorization') || headers.has('cookie')) return false;

  return /json|xml|^text\//i.test(response.headers.get('content-type') ?? '');
}

async function record(window, input, response) {
  let headers = {};

  for (let [name, value] of response.headers) {
    if (name.toLowerCase() !== 'set-cookie') headers[name] = value;
  }

  return {
    url: keyOf(window, input?.url ?? String(input)),
    status: response.status,
    statusText: response.statusText,
    headers,
    body: await response.text(),
  };
}

/**
 * The server and the browser have different origins,
 * so a URL of the same origin as the page is stored as its path:
 *
 *   'http://localhost/api/posts?page=2' → '/api/posts?page=2'
 *   'https://api.example.com/posts'     → 'https://api.example.com/posts'
 *
 * `replayFetchShoebox()` in `ember-cli-fastboot` uses the same rule.
 */
function keyOf(window, url) {
  let parsed = new URL(url, window.location.href);

  return parsed.origin === window.location.origin ? parsed.pathname + parsed.search : parsed.href;
}
