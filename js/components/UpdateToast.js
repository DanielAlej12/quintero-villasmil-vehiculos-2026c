export class UpdateToast {
  constructor(container) {
    this.container = container;
    this._onClick = (e) => {
      if (e.target.closest('[data-sw-reload]')) {
        window.location.reload();
      }
    };
    this.container.addEventListener('click', this._onClick);
  }

  show() {
    this.container.innerHTML = `
      <div class="toast-item" role="status" style="position:fixed;bottom:1rem;left:1rem;z-index:130;border-left:4px solid var(--accent);">
        <strong>Nueva versión disponible.</strong>
        <div class="actions-row" style="margin-top:0.4rem;">
          <button type="button" class="btn btn-primary btn-sm" data-sw-reload>Actualizar ahora</button>
        </div>
      </div>
    `;
  }

  destroy() {
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}
