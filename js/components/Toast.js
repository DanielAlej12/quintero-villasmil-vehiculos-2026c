import { escapeHtml } from '../domain/formatters.js';

export class Toast {
  constructor(container) {
    this.container = container;
  }

  show(message, type = 'info', durationMs = 4000) {
    const existingToasts = Array.from(this.container.querySelectorAll('.toast-item span'));
    const isDuplicate = existingToasts.some(span => span.textContent === message);

    if (isDuplicate) {
      return; 
    }

    const item = document.createElement('div');
    item.className = 'toast-item';
    item.setAttribute('role', 'status');
    
    const borderColor = type === 'error' ? 'var(--danger)' : type === 'success' ? 'var(--success)' : 'var(--primary)';
    item.style.borderLeft = `4px solid ${borderColor}`;
    item.innerHTML = `<span>${escapeHtml(message)}</span>`;
    
    this.container.appendChild(item);

    setTimeout(() => {
      if (item.parentNode) {
        item.remove();
      }
    }, durationMs);
  }

  destroy() {
    this.container.innerHTML = '';
  }
}