import FastBoot from 'fastboot';
import fastbootMiddleware from 'fastboot/middleware';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { builds, serve, withoutMarkers } from './helpers.js';

const allowedHosts = [/^127\.0\.0\.1:\d+$/];

describe.each(Object.entries(builds))('%s build: cookies', (_name, build) => {
  let instances = [];

  afterAll(() => Promise.all(instances.map((instance) => instance.destroy())));

  /**
   * A server with FastBoot and two API routes:
   *
   * - `/api/echo-cookie` answers with the `Cookie` header of its request, and sets a cookie
   * - `/api/post.json` answers with a post
   */
  async function start(options) {
    let fastboot = new FastBoot({ ...build, workers: 1, allowedHosts, ...options });
    let render = fastbootMiddleware(fastboot);

    let server = await serve(build.distPath, (req, res, next) => {
      if (req.url === '/api/echo-cookie') {
        res.setHeader('content-type', 'application/json');
        res.setHeader('set-cookie', 'fromApi=1; Path=/');
        res.end(JSON.stringify({ cookie: req.headers.cookie ?? null }));
        return;
      }

      if (req.url === '/api/post.json') {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ title: 'From the API' }));
        return;
      }

      render(req, res, next);
    });

    instances.push(fastboot, { destroy: server.close });

    return async (url, headers = {}) => withoutMarkers(await (await fetch(server.origin + url, { headers })).text());
  }

  let forwarding;
  let plain;

  beforeAll(async () => {
    forwarding = await start({ forwardCookies: true, fetchShoebox: true });
    plain = await start({});
  });

  test('with forwardCookies, a fetch to the page origin sends the cookies of the request', async () => {
    let html = await forwarding('/cookies', { cookie: 'session=abc; theme=dark' });

    expect(html).toContain('<p id="sent">session=abc; theme=dark</p>');
    expect(html).toContain('<p id="document-cookie"></p>');
  });

  test('without forwardCookies, a fetch sends no cookies', async () => {
    let html = await plain('/cookies', { cookie: 'session=abc' });

    expect(html).toContain('<p id="sent">none</p>');
  });

  test('a render does not get the cookies of an earlier render', async () => {
    for (let request of [forwarding, plain]) {
      await request('/cookies', { cookie: 'session=abc' });

      let html = await request('/cookies');

      expect(html).toContain('<p id="sent">none</p>');
      expect(html).toContain('<p id="document-cookie"></p>');
    }
  });

  test('the fetch shoebox does not record a fetch that sends cookies', async () => {
    expect(await forwarding('/fetch/public')).toContain('fastboot/fetch-shoebox');
    expect(await forwarding('/fetch/public', { cookie: 'session=abc' })).not.toContain('fastboot/fetch-shoebox');
  });

  test('forwardCookies needs allowedHosts', () => {
    expect(() => new FastBoot({ ...build, forwardCookies: true })).toThrow(
      '`allowedHosts` option with `forwardCookies`',
    );
  });
});
