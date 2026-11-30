import Route from '@ember/routing/route';

export default class FetchRoute extends Route {
  async model({ kind }) {
    let headers = kind === 'private' ? { authorization: 'Bearer secret' } : {};
    let response = await fetch('/api/post.json', { headers });

    return response.json();
  }
}
