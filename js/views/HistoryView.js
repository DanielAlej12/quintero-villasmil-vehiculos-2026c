import { calculateServiceCost, sortByDateDescThenCreated } from '../domain/calculations.js';
import { escapeHtml, formatDateTime, formatDistance, formatMoney, roundMoney } from '../domain/formatters.js';
import { LoadingState } from '../components/LoadingState.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorState } from '../components/ErrorState.js';
import { FilterBar } from '../components/FilterBar.js';

const PAGE_SIZE = 50;
const PAGE_THRESHOLD = 100;

export class HistoryView {
  constructor(container, context) {
    this.container = container;
    this.ctx = context;
    this.filters = { vehicleId: 'all', kind: 'all', dateFrom: '', dateTo: '', search: '' };
    this.filterBar = null;
    this.destroyed = false;
    this.currentPage = 1;
    this._data = null;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">Historial</h1>
      </div>
      <div data-history-totals></div>
      <div data-history-filters></div>
      <div data-history-list></div>
    `;

    this._onClick = (e) => {
      if (e.target.closest('[data-page-prev]')) {
        if (this.currentPage > 1) {
          this.currentPage -= 1;
          this.renderItems();
        }
      } else if (e.target.closest('[data-page-next]')) {
        this.currentPage += 1;
        this.renderItems();
      }
    };
    this.container.addEventListener('click', this._onClick);

    const totalsSlot = this.container.querySelector('[data-history-totals]');
    const filtersSlot = this.container.querySelector('[data-history-filters]');
    const listSlot = this.container.querySelector('[data-history-list]');
    const loader = new LoadingState(listSlot, { rows: 3 });

    try {
      const [vehicles, services, parts, fuelLogs] = await Promise.all([
        this.ctx.db.getAll('vehicles'),
        this.ctx.db.getAll('services'),
        this.ctx.db.getAll('parts'),
        this.ctx.db.getAll('fuelLogs')
      ]);

      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 800));
      loader.destroy();

      this._data = { vehicles, services, parts, fuelLogs, totalsSlot, listSlot };

      this.filterBar = new FilterBar(filtersSlot, {
        fields: [
          {
            key: 'vehicleId',
            label: 'Vehículo',
            type: 'select',
            options: [{ value: 'all', label: 'Todos' }, ...vehicles.map((v) => ({ value: String(v.id), label: v.alias }))]
          },
          {
            key: 'kind',
            label: 'Tipo',
            type: 'select',
            options: [
              { value: 'all', label: 'Todos' },
              { value: 'service', label: 'Servicio' },
              { value: 'fuel', label: 'Combustible' }
            ]
          },
          { key: 'dateFrom', label: 'Desde', type: 'date' },
          { key: 'dateTo', label: 'Hasta', type: 'date' },
          { key: 'search', label: 'Buscar', type: 'search', placeholder: 'Descripción, taller, estación o notas' }
        ],
        values: this.filters,
        onChange: (next) => {
          this.filters = next;
          this.currentPage = 1;
          this.renderItems();
        },
        onReset: () => {
          this.filters = { vehicleId: 'all', kind: 'all', dateFrom: '', dateTo: '', search: '' };
          this.currentPage = 1;
          this.renderItems();
        }
      });

      this.renderItems();
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(listSlot, {
        title: 'Error cargando historial',
        message: err.message,
        onRetry: () => this.render()
      });
    }
  }

  renderItems() {
    if (!this._data) return;
    const { vehicles, services, parts, fuelLogs, totalsSlot, listSlot } = this._data;
    const vMap = new Map(vehicles.map((v) => [Number(v.id), v]));
    const pMap = new Map(parts.map((p) => [Number(p.id), p]));

    const combined = [
      ...services.map((s) => {
        const partNames = (s.partIds || [])
          .map((id) => pMap.get(Number(id))?.name)
          .filter(Boolean);
        return {
          kind: 'service',
          id: s.id,
          vehicleId: s.vehicleId,
          date: s.date,
          createdAt: s.createdAt,
          odometer: s.odometer,
          status: s.status,
          labelTipo: s.type === 'repair' ? 'Servicio · Reparación' : 'Servicio · Mantenimiento',
          labelEstado: s.status === 'pending' ? 'Pendiente' : 'Completado',
          badgeClass: s.status === 'pending' ? 'badge-pending' : 'badge-completed',
          detalle: `${s.description || s.category || 'Servicio'}${partNames.length ? ` [Repuestos: ${partNames.join(', ')}]` : ''}`,
          searchBlob: `${s.description || ''} ${s.workshop || ''} ${s.notes || ''} ${partNames.join(' ')}`.toLowerCase(),
          amount: s.status === 'completed' ? calculateServiceCost(s, pMap) : 0,
          link: `#service/${s.id}`
        };
      }),
      ...fuelLogs.map((f) => ({
        kind: 'fuel',
        id: f.id,
        vehicleId: f.vehicleId,
        date: f.date,
        createdAt: f.createdAt,
        odometer: f.odometer,
        status: 'completed',
        labelTipo: 'Combustible',
        labelEstado: f.fullTank ? 'Tanque lleno' : 'Parcial',
        badgeClass: 'badge-fuel',
        detalle: f.station || `${f.liters} L`,
        searchBlob: `${f.station || ''} ${f.notes || ''}`.toLowerCase(),
        amount: roundMoney(f.totalCost),
        link: '#fuel'
      }))
    ]
      .filter((item) => {
        if (this.filters.vehicleId !== 'all' && Number(item.vehicleId) !== Number(this.filters.vehicleId)) return false;
        if (this.filters.kind !== 'all' && item.kind !== this.filters.kind) return false;
        if (this.filters.dateFrom && String(item.date || '').slice(0, 10) < this.filters.dateFrom) return false;
        if (this.filters.dateTo && String(item.date || '').slice(0, 10) > this.filters.dateTo) return false;
        if (this.filters.search && !item.searchBlob.includes(this.filters.search.toLowerCase())) return false;
        return true;
      })
      .sort(sortByDateDescThenCreated);

    const servicesTotal = roundMoney(
      combined.filter((i) => i.kind === 'service').reduce((a, b) => a + b.amount, 0)
    );
    const fuelTotal = roundMoney(
      combined.filter((i) => i.kind === 'fuel').reduce((a, b) => a + b.amount, 0)
    );
    const grandTotal = roundMoney(servicesTotal + fuelTotal);
    const { currency, distanceUnit, dateFormat } = this.ctx.prefs;

    totalsSlot.innerHTML = `
      <section class="grid-kpis">
        <div class="card">
          <div class="kpi-label">Total general</div>
          <div class="kpi-value">${escapeHtml(formatMoney(grandTotal, currency, dateFormat))}</div>
        </div>
        <div class="card">
          <div class="kpi-label">Servicios completados</div>
          <div class="kpi-value">${escapeHtml(formatMoney(servicesTotal, currency, dateFormat))}</div>
        </div>
        <div class="card">
          <div class="kpi-label">Combustible</div>
          <div class="kpi-value">${escapeHtml(formatMoney(fuelTotal, currency, dateFormat))}</div>
        </div>
      </section>
    `;

    if (combined.length === 0) {
      new EmptyState(listSlot, {
        title: 'Sin registros en el historial',
        message: 'No hay servicios ni cargas que coincidan con el filtro actual.'
      });
      return;
    }

    const usePagination = combined.length > PAGE_THRESHOLD;
    const totalPages = usePagination ? Math.ceil(combined.length / PAGE_SIZE) : 1;
    this.currentPage = Math.min(Math.max(1, this.currentPage), totalPages);
    const pageItems = usePagination
      ? combined.slice((this.currentPage - 1) * PAGE_SIZE, this.currentPage * PAGE_SIZE)
      : combined;

    const paginationHtml = usePagination
      ? `<div style="display:flex;gap:0.5rem;justify-content:center;align-items:center;margin-top:1rem;flex-wrap:wrap;">
           <button class="btn btn-sm" data-page-prev ${this.currentPage <= 1 ? 'disabled' : ''}>← Anterior</button>
           <span style="font-size:0.9rem;">Página ${this.currentPage} de ${totalPages} · ${combined.length} registros</span>
           <button class="btn btn-sm" data-page-next ${this.currentPage >= totalPages ? 'disabled' : ''}>Siguiente →</button>
         </div>`
      : '';

    listSlot.innerHTML = `
      <div class="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Vehículo</th>
              <th>Tipo</th>
              <th>Estado</th>
              <th>Detalle</th>
              <th>Odómetro</th>
              <th>Costo</th>
              <th>Ver</th>
            </tr>
          </thead>
          <tbody>
            ${pageItems.map((it) => {
              const veh = vMap.get(Number(it.vehicleId));
              return `
                <tr>
                  <td data-label="Fecha">${escapeHtml(formatDateTime(it.date, dateFormat))}</td>
                  <td data-label="Vehículo">${escapeHtml(veh ? veh.alias : `#${it.vehicleId}`)}</td>
                  <td data-label="Tipo"><span class="badge ${it.badgeClass}">${escapeHtml(it.labelTipo)}</span></td>
                  <td data-label="Estado">${escapeHtml(it.labelEstado)}</td>
                  <td data-label="Detalle">${escapeHtml(it.detalle)}</td>
                  <td data-label="Odómetro">${escapeHtml(formatDistance(it.odometer, distanceUnit, dateFormat))}</td>
                  <td data-label="Costo">${escapeHtml(formatMoney(it.amount, currency, dateFormat))}</td>
                  <td data-label="Ver"><a class="btn btn-sm" href="${it.link}">Abrir</a></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      ${paginationHtml}
    `;
  }

  destroy() {
    this.destroyed = true;
    if (this.filterBar) this.filterBar.destroy();
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}