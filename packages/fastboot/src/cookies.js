import WindowBrowserContext from 'happy-dom/lib/window/WindowBrowserContext.js';

/**
 * The cookie store of the window.
 * `fetch` sends its cookies, and `Set-Cookie` headers of responses go into it.
 *
 * happy-dom has no public API for it.
 */
function cookieContainerOf(window) {
  return new WindowBrowserContext(window).getBrowserFrame().page.context.cookieContainer;
}

/**
 * A worker renders the pages of many users with one window.
 * So the cookie store must be empty at the start and at the end of each render.
 */
export function clearCookies(window) {
  cookieContainerOf(window).clearCookies();
}

/**
 * Puts the cookies of the request into the store, for the host of the page.
 * A `fetch` to the origin of the page then sends them, as in a browser.
 *
 * They are HttpOnly, so `document.cookie` does not show them:
 * FastBoot does not know which of them the browser shows to scripts.
 */
export function forwardCookies(window, cookies) {
  let originURL = new URL(window.location.href);

  cookieContainerOf(window).addCookies(
    Object.entries(cookies).map(([key, value]) => ({
      key,
      value,
      originURL,
      domain: originURL.hostname,
      path: '/',
      httpOnly: true,
    })),
  );
}

/**
 * True when a `fetch` of `url` sends cookies.
 */
export function sendsCookies(window, url) {
  return cookieContainerOf(window).getCookies(new URL(url, window.location.href), false).length > 0;
}
