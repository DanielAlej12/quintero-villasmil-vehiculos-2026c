import { calculateFuelEfficiencySeries, sortByDateDescThenCreated } from '../domain/calculations.js';
import { escapeHtml, formatDateTime, formatDistance, formatMoney, roundMoney } from '../domain/formatters.js';
import { LoadingState } from '../components/LoadingState.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorState } from '../components/ErrorState.js';
import { FilterBar } from '../components/FilterBar.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { FuelFormModal } from '../components/FuelFormModal.js';

const PAGE_SIZE = 50;
const PAGE_THRESHOLD = 100;

export class FuelView {
  constructor(container, context) {
    this.container = container;
    this.ctx = context;
    this.filters = { vehicleId: 'all', dateFrom: '', dateTo: '' };
    this.filterBar = null;
    this.destroyed = false;
    this.currentPage = 1;
    this._data = null;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">Combustible</h1>
        <button type="button" class="btn btn-primary" data-new-fuel>+ Registrar carga</button>
      </div>
      <div data-fuel-summary></div>
      <div data-fuel-filters></div>
      <div data-fuel-list></div>
    `;

    this._onClick = async (e) => {
      if (e.target.closest('[data-new-fuel]')) {
        const modal = new FuelFormModal(this.ctx, null, e.target);
        const saved = await modal.open();
        if (saved) await this.loadData();
      } else if (e.target.closest('[data-edit-fuel]')) {
        const id = Number(e.target.closest('[data-edit-fuel]').getAttribute('data-edit-fuel'));
        const log = await this.ctx.db.getById('fuelLogs', id);
        if (log) {
          const modal = new FuelFormModal(this.ctx, log, e.target);
          const saved = await modal.open();
          if (saved) await this.loadData();
        }
      } else if (e.target.closest('[data-delete-fuel]')) {
        const id = Number(e.target.closest('[data-delete-fuel]').getAttribute('data-delete-fuel'));
        const log = await this.ctx.db.getById('fuelLogs', id);
        if (log) this.confirmDeleteFuel(log, e.target);
      } else if (e.target.closest('[data-page-prev]')) {
        if (this.currentPage > 1) { this.currentPage -= 1; this.renderFuel(); }
      } else if (e.target.closest('[data-page-next]')) {
        this.currentPage += 1; this.renderFuel();
      }
    };
    this.container.addEventListener('click', this._onClick);

    await this.loadData();
  }

  async loadData() {
    const summarySlot = this.container.querySelector('[data-fuel-summary]');
    const filtersSlot = this.container.querySelector('[data-fuel-filters]');
    const listSlot = this.container.querySelector('[data-fuel-list]');
    if (!summarySlot || !filtersSlot || !listSlot) return;

    if (this.filterBar) { this.filterBar.destroy(); this.filterBar = null; }

    const loader = new LoadingState(listSlot, { rows: 2 });
    try {
      const [vehicles, fuelLogs] = await Promise.all([
        this.ctx.db.getAll('vehicles'),
        this.ctx.db.getAll('fuelLogs')
      ]);

      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 800));
      loader.destroy();

      this._data = { vehicles, fuelLogs, summarySlot, listSlot };

      this.filterBar = new FilterBar(filtersSlot, {
        fields: [
          { key: 'vehicleId', label: 'Vehículo', type: 'select', options: [{ value: 'all', label: 'Todos' }, ...vehicles.map((v) => ({ value: String(v.id), label: v.alias }))] },
          { key: 'dateFrom', label: 'Desde', type: 'date' },
          { key: 'dateTo', label: 'Hasta', type: 'date' }
        ],
        values: this.filters,
        onChange: (next) => { this.filters = next; this.currentPage = 1; this.renderFuel(); },
        onReset: () => { this.filters = { vehicleId: 'all', dateFrom: '', dateTo: '' }; this.currentPage = 1; this.renderFuel(); }
      });

      this.renderFuel();
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(listSlot, { title: 'Error cargando combustible', message: err.message, onRetry: () => this.loadData() });
    }
  }

  renderFuel() {
    if (!this._data) return;
    const { vehicles, fuelLogs, summarySlot, listSlot } = this._data;
    const vMap = new Map(vehicles.map((v) => [Number(v.id), v]));

    const filtered = fuelLogs.filter((f) => {
      if (this.filters.vehicleId !== 'all' && Number(f.vehicleId) !== Number(this.filters.vehicleId)) return false;
      if (this.filters.dateFrom && String(f.date || '').slice(0, 10) < this.filters.dateFrom) return false;
      if (this.filters.dateTo && String(f.date || '').slice(0, 10) > this.filters.dateTo) return false;
      return true;
    });

    const totalLiters = roundMoney(filtered.reduce((acc, f) => acc + (Number(f.liters) || 0), 0));
    const totalCost = roundMoney(filtered.reduce((acc, f) => acc + (Number(f.totalCost) || 0), 0));

    const effByLogId = new Map();
    const allEffValues = [];

    const byVeh = new Map();
    for (const f of fuelLogs) {
      const list = byVeh.get(Number(f.vehicleId)) || [];
      list.push(f);
      byVeh.set(Number(f.vehicleId), list);
    }

    for (const [, list] of byVeh.entries()) {
      const pts = calculateFuelEfficiencySeries(list);
      for (const pt of pts) {
        effByLogId.set(Number(pt.logId), pt.kmPerLiter);
        if (this.filters.vehicleId === 'all' || filtered.some((x) => Number(x.id) === Number(pt.logId))) {
          allEffValues.push(pt.kmPerLiter);
        }
      }
    }

    const avgEfficiency = allEffValues.length > 0 ? (allEffValues.reduce((a, b) => a + b, 0) / allEffValues.length).toFixed(2) : '-';
    const { currency, distanceUnit, dateFormat } = this.ctx.prefs;

    summarySlot.innerHTML = `
      <section class="grid-kpis">
        <div class="card"><div class="kpi-label">Litros cargados</div><div class="kpi-value">${escapeHtml(totalLiters.toFixed(2))} L</div></div>
        <div class="card"><div class="kpi-label">Costo combustible</div><div class="kpi-value">${escapeHtml(formatMoney(totalCost, currency, dateFormat))}</div></div>
        <div class="card"><div class="kpi-label">Rendimiento promedio</div><div class="kpi-value">${avgEfficiency !== '-' ? `${escapeHtml(avgEfficiency)} km/L` : '-'}</div></div>
      </section>
    `;

    const sorted = [...filtered].sort(sortByDateDescThenCreated);
    if (sorted.length === 0) {
      new EmptyState(listSlot, {
        title: 'Sin cargas de combustible',
        message: 'Registra una carga de combustible para iniciar el seguimiento.',
        actionLabel: 'Registrar carga',
        onAction: () => {
          const modal = new FuelFormModal(this.ctx, null, this.container.querySelector('[data-new-fuel]'));
          modal.open().then((saved) => { if (saved) this.loadData(); });
        }
      });
      return;
    }

    const usePagination = sorted.length > PAGE_THRESHOLD;
    const totalPages = usePagination ? Math.ceil(sorted.length / PAGE_SIZE) : 1;
    this.currentPage = Math.min(Math.max(1, this.currentPage), totalPages);
    const pageItems = usePagination ? sorted.slice((this.currentPage - 1) * PAGE_SIZE, this.currentPage * PAGE_SIZE) : sorted;

    const rows = pageItems.map((f) => {
      const veh = vMap.get(Number(f.vehicleId));
      const eff = effByLogId.get(Number(f.id));
      const effText = f.fullTank && typeof eff === 'number' && Number.isFinite(eff) ? `${eff.toFixed(2)} km/L` : '-';

      return `
        <tr>
          <td data-label="Fecha">${escapeHtml(formatDateTime(f.date, dateFormat))}</td>
          <td data-label="Vehículo">${escapeHtml(veh ? veh.alias : `#${f.vehicleId}`)}</td>
          <td data-label="Odómetro">${escapeHtml(formatDistance(f.odometer, distanceUnit, dateFormat))}</td>
          <td data-label="Litros">${escapeHtml(Number(f.liters).toFixed(2))} L</td>
          <td data-label="Costo">${escapeHtml(formatMoney(f.totalCost, currency, dateFormat))}</td>
          <td data-label="Tipo carga">${f.fullTank ? '<span class="badge badge-completed">Tanque lleno</span>' : '<span class="badge">Parcial</span>'}</td>
          <td data-label="Rendimiento">${escapeHtml(effText)}</td>
          <td data-label="Acciones">
            <div class="actions-row" style="margin-top:0; justify-content: flex-end; flex-direction: row;">
              <button type="button" class="btn btn-sm" data-edit-fuel="${f.id}">Editar</button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-fuel="${f.id}">Eliminar</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const paginationHtml = usePagination
      ? `<div style="display:flex;gap:0.5rem;justify-content:center;align-items:center;margin-top:1rem;flex-wrap:wrap;">
           <button class="btn btn-sm" data-page-prev ${this.currentPage <= 1 ? 'disabled' : ''}>← Anterior</button>
           <span style="font-size:0.9rem;">Página ${this.currentPage} de ${totalPages} · ${sorted.length} registros</span>
           <button class="btn btn-sm" data-page-next ${this.currentPage >= totalPages ? 'disabled' : ''}>Siguiente →</button>
         </div>`
      : '';

    listSlot.innerHTML = `
      <div class="card table-wrap">
        <table>
          <thead><tr><th>Fecha</th><th>Vehículo</th><th>Odómetro</th><th>Litros</th><th>Costo</th><th>Tipo carga</th><th>Rendimiento</th><th>Acciones</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${paginationHtml}
    `;
  }

  confirmDeleteFuel(fuelLog, triggerEl) {
    new ConfirmDialog(this.ctx.modalSlot, {
      title: 'Eliminar carga de combustible',
      message: '¿Eliminar esta carga de combustible?',
      confirmText: 'Eliminar',
      triggerEl,
      onConfirm: async () => {
        await this.ctx.db.deleteById('fuelLogs', fuelLog.id);
        this.ctx.toast.show('Carga eliminada.', 'success');
        await this.loadData();
      }
    });
  }

  destroy() {
    this.destroyed = true;
    if (this.filterBar) this.filterBar.destroy();
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}