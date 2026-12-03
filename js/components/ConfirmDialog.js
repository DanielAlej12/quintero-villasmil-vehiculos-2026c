import { escapeHtml } from '../domain/formatters.js';
import { Modal } from './Modal.js';

export class ConfirmDialog {
  constructor(container, {
    title = 'Confirmar acción',
    message = '',
    confirmText = 'Confirmar',
    cancelText = 'Cancelar',
    danger = true,
    triggerEl = null,
    onConfirm = null
  } = {}) {
    this.onConfirm = onConfirm;
    const btnClass = danger ? 'btn btn-danger' : 'btn btn-primary';
    const bodyHtml = `
      <p style="margin-top:0;">${escapeHtml(message)}</p>
      <div class="actions-row" style="justify-content:flex-end;">
        <button type="button" class="btn" data-confirm-cancel>${escapeHtml(cancelText)}</button>
        <button type="button" class="${btnClass}" data-confirm-ok>${escapeHtml(confirmText)}</button>
      </div>
    `;

    this.modal = new Modal(container, {
      title,
      bodyHtml,
      triggerEl
    });

    const bodyEl = this.modal.getBodyElement();
    bodyEl.querySelector('[data-confirm-cancel]').addEventListener('click', () => {
      this.modal.close();
    });
    bodyEl.querySelector('[data-confirm-ok]').addEventListener('click', async () => {
      const okBtn = bodyEl.querySelector('[data-confirm-ok]');
      okBtn.disabled = true;
      try {
        if (typeof this.onConfirm === 'function') {
          await this.onConfirm();
        }
        this.modal.close();
      } catch {
        okBtn.disabled = false;
      }
    });
  }
}
