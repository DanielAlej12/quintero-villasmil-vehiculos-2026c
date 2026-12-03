import { escapeHtml } from '../domain/formatters.js';

export class Modal {
  constructor(container, { title = '', bodyHtml = '', triggerEl = null, onClose = null } = {}) {
    this.container = container;
    this.title = title;
    this.bodyHtml = bodyHtml;
    this.triggerEl = triggerEl;
    this.onClose = onClose;
    this._onKeyDown = (e) => this.handleKeyDown(e);
    this._onClick = (e) => this.handleClick(e);
    this.render();
    document.addEventListener('keydown', this._onKeyDown);
    this.container.addEventListener('click', this._onClick);
    this.focusFirst();
  }

  getFocusable() {
    if (!this.modalCard) return [];
    return Array.from(
      this.modalCard.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
  }

  focusFirst() {
    const items = this.getFocusable();
    if (items.length > 0) {
      items[0].focus();
    }
  }

  handleKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    if (e.key === 'Tab') {
      const items = this.getFocusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  handleClick(e) {
    if (e.target.classList.contains('modal-backdrop') || e.target.closest('[data-modal-close]')) {
      this.close();
    }
  }

  render() {
    this.container.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
        <div class="modal-card">
          <div class="view-header" style="margin-bottom:0.75rem;">
            <h2 id="modal-heading" style="margin:0;font-size:1.2rem;">${escapeHtml(this.title)}</h2>
            <button type="button" class="btn btn-sm" data-modal-close aria-label="Cerrar ventana">✕</button>
          </div>
          <div data-modal-body>${this.bodyHtml}</div>
        </div>
      </div>
    `;
    this.modalCard = this.container.querySelector('.modal-card');
  }

  getBodyElement() {
    return this.container.querySelector('[data-modal-body]');
  }

  close() {
    document.removeEventListener('keydown', this._onKeyDown);
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
    if (this.triggerEl && typeof this.triggerEl.focus === 'function') {
      this.triggerEl.focus();
    }
    if (typeof this.onClose === 'function') {
      this.onClose();
    }
  }
}
