import { escapeHtml, formatDateOnly, formatMoney } from '../domain/formatters.js';
import { LoadingState } from '../components/LoadingState.js';
import { ErrorState } from '../components/ErrorState.js';

export class PartDetailView {
  constructor(container, context, params) {
    this.container = container;
    this.ctx = context;
    this.partId = params.id;
    this.destroyed = false;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <button type="button" class="btn" data-pdetail-back>← Volver</button>
      </div>
      <div data-pdetail-body></div>
    `;

    this._onBack = (e) => {
      if (e.target.closest('[data-pdetail-back]')) {
        this.ctx.goBack('#parts');
      }
    };
    this.container.addEventListener('click', this._onBack);

    const slot = this.container.querySelector('[data-pdetail-body]');
    const loader = new LoadingState(slot, { rows: 2 });

    try {
      const [part, vehicles, services] = await Promise.all([
        this.ctx.db.getById('parts', this.partId),
        this.ctx.db.getAll('vehicles'),
        this.ctx.db.getAll('services')
      ]);

      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 800));
      loader.destroy();

      if (!part) {
        new ErrorState(slot, {
          title: 'Repuesto no encontrado',
          message: `No existe ningún repuesto con el ID #${this.partId}.`,
          retryLabel: null,
          onRetry: null,
          homeLink: true
        });
        return;
      }

      const veh = part.vehicleId ? vehicles.find((v) => Number(v.id) === Number(part.vehicleId)) : null;
      const linkedService = services.find((s) => Array.isArray(s.partIds) && s.partIds.map(Number).includes(Number(part.id)));
      const { currency, dateFormat } = this.ctx.prefs;

      slot.innerHTML = `
        <section class="card">
          <h1 style="margin-top:0;">${escapeHtml(part.name)}</h1>
          <p><strong>Estado:</strong> <span class="badge ${linkedService ? 'badge-completed' : 'badge-pending'}">${linkedService ? 'Asociado' : 'Pendiente'}</span></p>
          <p><strong>Categoría:</strong> ${escapeHtml(part.category)}</p>
          <p><strong>Fecha:</strong> ${escapeHtml(formatDateOnly(part.date, dateFormat))}</p>
          <p><strong>Vehículo:</strong> ${escapeHtml(veh ? veh.alias : 'No asignado')}</p>
          <p><strong>Cantidad:</strong> ${escapeHtml(part.quantity)}</p>
          <p><strong>Costo unitario:</strong> ${escapeHtml(formatMoney(part.unitCost, currency, dateFormat))}</p>
          <p><strong>Costo total:</strong> ${escapeHtml(formatMoney(part.totalCost, currency, dateFormat))}</p>
          ${part.brand ? `<p><strong>Marca:</strong> ${escapeHtml(part.brand)}</p>` : ''}
          ${part.partNumber ? `<p><strong>Número de parte:</strong> ${escapeHtml(part.partNumber)}</p>` : ''}
          ${part.provider ? `<p><strong>Proveedor:</strong> ${escapeHtml(part.provider)}</p>` : ''}
          ${part.notes ? `<p><strong>Notas:</strong> ${escapeHtml(part.notes)}</p>` : ''}
          ${linkedService
            ? `<p><strong>Servicio asociado:</strong> <a href="#service/${linkedService.id}">Ver servicio #${linkedService.id} (${escapeHtml(linkedService.category)})</a></p>`
            : '<p style="color:var(--text-muted);">No está asociado a ningún servicio.</p>'}
        </section>
      `;
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(slot, {
        title: 'Error al cargar repuesto',
        message: err.message,
        onRetry: () => this.render()
      });
    }
  }

  destroy() {
    this.destroyed = true;
    this.container.removeEventListener('click', this._onBack);
    this.container.innerHTML = '';
  }
}
