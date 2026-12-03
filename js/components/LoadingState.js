export class LoadingState {
  constructor(container, { rows = 3 } = {}) {
    this.container = container;
    this.render();
  }

  render() {
    this.container.innerHTML = `
      <div class="tactical-loader-container">
        <div class="tactical-radar"></div>
        <p class="tactical-text">Estableciendo conexión de datos...</p>
      </div>
    `;
  }

  destroy() {
    this.container.innerHTML = '';
  }
}