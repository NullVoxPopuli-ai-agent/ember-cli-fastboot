import Route from '@ember/routing/route';

export default class CookiesRoute extends Route {
  async model() {
    let documentCookie = document.cookie;
    let response = await fetch('/api/echo-cookie');
    let { cookie } = await response.json();

    document.cookie = 'fromRender=1; path=/';

    return { documentCookie, sent: cookie ?? 'none' };
  }
}
