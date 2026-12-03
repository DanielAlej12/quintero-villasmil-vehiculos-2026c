export class OfflineBanner {
  constructor(container) {
    this.container = container;
    this._onStatus = () => this.render();
    this.render();
    window.addEventListener('online', this._onStatus);
    window.addEventListener('offline', this._onStatus);
  }

  render() {
    if (navigator.onLine) {
      this.container.innerHTML = '';
      return;
    }
    this.container.innerHTML = `
      <div class="banner-bar" role="status">
        Estás sin conexión. Trabajando en modo local con IndexedDB.
      </div>
    `;
  }

  destroy() {
    window.removeEventListener('online', this._onStatus);
    window.removeEventListener('offline', this._onStatus);
    this.container.innerHTML = '';
  }
}
