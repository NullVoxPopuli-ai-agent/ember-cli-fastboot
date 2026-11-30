import Route from '@ember/routing/route';

/** The number of renders of this route in this worker. */
let renders = 0;

export default class CountRoute extends Route {
  model() {
    return ++renders;
  }
}
