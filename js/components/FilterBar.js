import { escapeHtml } from '../domain/formatters.js';

export class FilterBar {
  constructor(container, { fields = [], values = {}, onChange = null, onReset = null } = {}) {
    this.container = container;
    this.fields = fields;
    this.values = { ...values };
    this.onChange = onChange;
    this.onReset = onReset;
    this._onInput = (e) => this.handleChange(e);
    this._onClick = (e) => {
      if (e.target.closest('[data-filter-reset]')) {
        this.values = {};
        this.render();
        if (typeof this.onReset === 'function') this.onReset();
      }
    };
    this.render();
    this.container.addEventListener('input', this._onInput);
    this.container.addEventListener('change', this._onInput);
    this.container.addEventListener('click', this._onClick);
  }

  setValues(nextValues) {
    this.values = { ...this.values, ...nextValues };
    this.render();
  }

  handleChange(e) {
    const el = e.target.closest('[data-filter-key]');
    if (!el) return;
    const key = el.getAttribute('data-filter-key');
    this.values[key] = el.value;
    if (typeof this.onChange === 'function') {
      this.onChange({ ...this.values });
    }
  }

  render() {
    const html = this.fields.map((f) => {
      const val = this.values[f.key] ?? f.defaultValue ?? '';
      const id = `filter-${f.key}`;
      if (f.type === 'select') {
        const opts = (f.options || [])
          .map((o) => `<option value="${escapeHtml(o.value)}" ${String(val) === String(o.value) ? 'selected' : ''}>${escapeHtml(o.label)}</option>`)
          .join('');
        return `
          <div class="field-group" style="margin-bottom:0;">
            <label for="${id}">${escapeHtml(f.label)}</label>
            <select id="${id}" data-filter-key="${escapeHtml(f.key)}" aria-label="${escapeHtml(f.label)}">${opts}</select>
          </div>
        `;
      }
      return `
        <div class="field-group" style="margin-bottom:0;">
          <label for="${id}">${escapeHtml(f.label)}</label>
          <input id="${id}" type="${escapeHtml(f.type || 'text')}" value="${escapeHtml(val)}" placeholder="${escapeHtml(f.placeholder || '')}" data-filter-key="${escapeHtml(f.key)}" aria-label="${escapeHtml(f.label)}" />
        </div>
      `;
    }).join('');

    this.container.innerHTML = `
      <div class="card filter-bar">
        ${html}
        <div class="field-group" style="margin-bottom:0;justify-content:flex-end;">
          <button type="button" class="btn btn-sm" data-filter-reset>Limpiar filtros</button>
        </div>
      </div>
    `;
  }

  destroy() {
    this.container.removeEventListener('input', this._onInput);
    this.container.removeEventListener('change', this._onInput);
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}