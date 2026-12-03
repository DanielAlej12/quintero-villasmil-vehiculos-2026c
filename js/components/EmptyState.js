import { escapeHtml } from '../domain/formatters.js';

export class EmptyState {
  constructor(container, { title = 'Sin registros', message = '', actionLabel = '', onAction = null } = {}) {
    this.container = container;
    this.title = title;
    this.message = message;
    this.actionLabel = actionLabel;
    this.onAction = onAction;
    this._onClick = (e) => {
      if (e.target.closest('[data-empty-action]') && typeof this.onAction === 'function') {
        this.onAction();
      }
    };
    this.render();
    this.container.addEventListener('click', this._onClick);
  }

  render() {
    const actionBtn = this.actionLabel
      ? `<div class="actions-row" style="justify-content:center;"><button type="button" class="btn btn-primary" data-empty-action>${escapeHtml(this.actionLabel)}</button></div>`
      : '';
    this.container.innerHTML = `
      <div class="state-box">
        <h3 style="margin-top:0;">${escapeHtml(this.title)}</h3>
        <p style="color:var(--text-muted);">${escapeHtml(this.message)}</p>
        ${actionBtn}
      </div>
    `;
  }

  destroy() {
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}
