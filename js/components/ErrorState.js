import { escapeHtml } from '../domain/formatters.js';

export class ErrorState {
  constructor(container, { title = 'Ocurrió un error', message = '', retryLabel = 'Reintentar', onRetry = null, homeLink = true } = {}) {
    this.container = container;
    this.title = title;
    this.message = message;
    this.retryLabel = retryLabel;
    this.onRetry = onRetry;
    this.homeLink = homeLink;
    this._onClick = (e) => {
      if (e.target.closest('[data-error-retry]') && typeof this.onRetry === 'function') {
        this.onRetry();
      }
    };
    this.render();
    this.container.addEventListener('click', this._onClick);
  }

  render() {
    const retryBtn = this.onRetry
      ? `<button type="button" class="btn btn-primary" data-error-retry>${escapeHtml(this.retryLabel)}</button>`
      : '';
    const homeBtn = this.homeLink
      ? `<a class="btn" href="#dashboard">Ir al Resumen</a>`
      : '';
    this.container.innerHTML = `
      <div class="state-box" role="alert">
        <h3 style="margin-top:0;color:var(--danger);">${escapeHtml(this.title)}</h3>
        <p>${escapeHtml(this.message)}</p>
        <div class="actions-row" style="justify-content:center;">
          ${retryBtn}
          ${homeBtn}
        </div>
      </div>
    `;
  }

  destroy() {
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}
