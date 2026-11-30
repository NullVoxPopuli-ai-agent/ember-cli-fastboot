import Route from '@ember/routing/route';

export default class LazyComponentRoute extends Route {
  async model() {
    let { default: Chart } = await import('../components/chart.gjs');

    return { Chart };
  }
}
