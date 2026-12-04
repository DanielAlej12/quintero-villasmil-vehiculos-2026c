import { escapeHtml } from '../domain/formatters.js';

export class ChartCard {
  constructor(container, { title = '', subtitle = '', emptyMessage = 'Sin datos para este período.' } = {}) {
    this.container = container;
    this.title = title;
    this.subtitle = subtitle;
    this.emptyMessage = emptyMessage;
    this.chartInstance = null;
    this.canvasId = `chart-${Math.random().toString(36).slice(2, 9)}`;
    this.renderShell();
  }

  renderShell() {
    this.container.innerHTML = `
      <section class="card">
        <h3 style="margin:0 0 0.25rem;font-size:1.05rem;">${escapeHtml(this.title)}</h3>
        ${this.subtitle ? `<p style="margin:0 0 0.75rem;color:var(--text-muted);font-size:0.84rem;">${escapeHtml(this.subtitle)}</p>` : ''}
        <div data-chart-body style="min-height:220px;position:relative;"></div>
      </section>
    `;
  }

  setChart(config, hasData) {
    if (this.chartInstance) {
      this.chartInstance.destroy();
      this.chartInstance = null;
    }

    const body = this.container.querySelector('[data-chart-body]');
    if (!body) return;

    if (!hasData || typeof window.Chart !== 'function') {
      body.innerHTML = `<div class="state-box" style="padding:1.25rem;"><p style="margin:0;color:var(--text-muted);">${escapeHtml(this.emptyMessage)}</p></div>`;
      return;
    }

    body.innerHTML = `<canvas id="${this.canvasId}" style="width:100%;height:220px;display:block;"></canvas>`;
    const canvas = body.querySelector(`#${this.canvasId}`);
    const ctx = canvas.getContext('2d');
    this.chartInstance = new window.Chart(ctx, config);
  }

  destroy() {
    if (this.chartInstance) {
      this.chartInstance.destroy();
      this.chartInstance = null;
    }
    this.container.innerHTML = '';
  }
}
