import { SERVICE_CATEGORIES } from '../data/vehicleCatalog.js';
import { calculateServiceCost, sortByDateDescThenCreated } from '../domain/calculations.js';
import { escapeHtml, formatDateTime, formatDistance, formatMoney } from '../domain/formatters.js';
import { LoadingState } from '../components/LoadingState.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorState } from '../components/ErrorState.js';
import { FilterBar } from '../components/FilterBar.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { ServiceFormModal } from '../components/ServiceFormModal.js';

const PAGE_SIZE = 50;
const PAGE_THRESHOLD = 100;

export class ServicesView {
  constructor(container, context, { openNewModal = false } = {}) {
    this.container = container;
    this.ctx = context;
    this.openNewModalInitially = openNewModal;
    this.filters = { vehicleId: 'all', type: 'all', category: 'all', status: 'all', workshop: '', search: '', dateFrom: '', dateTo: '' };
    this.filterBar = null;
    this.destroyed = false;
    this.currentPage = 1;
    this._data = null;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">Servicios (Mantenimientos y Reparaciones)</h1>
        <button type="button" class="btn btn-primary" data-new-service>+ Registrar servicio</button>
      </div>
      <div data-services-filters></div>
      <div data-services-list></div>
    `;

    this._onClick = async (e) => {
      if (e.target.closest('[data-new-service]')) {
        const modal = new ServiceFormModal(this.ctx, null, e.target);
        const saved = await modal.open();
        if (saved) await this.loadData();
      } else if (e.target.closest('[data-edit-service]')) {
        const id = Number(e.target.closest('[data-edit-service]').getAttribute('data-edit-service'));
        const srv = await this.ctx.db.getById('services', id);
        if (srv) {
          const modal = new ServiceFormModal(this.ctx, srv, e.target);
          const saved = await modal.open();
          if (saved) await this.loadData();
        }
      } else if (e.target.closest('[data-delete-service]')) {
        const id = Number(e.target.closest('[data-delete-service]').getAttribute('data-delete-service'));
        const srv = await this.ctx.db.getById('services', id);
        if (srv) this.confirmDeleteService(srv, e.target);
      } else if (e.target.closest('[data-page-prev]')) {
        if (this.currentPage > 1) {
          this.currentPage -= 1;
          this.renderTable();
        }
      } else if (e.target.closest('[data-page-next]')) {
        this.currentPage += 1;
        this.renderTable();
      }
    };
    this.container.addEventListener('click', this._onClick);

    await this.loadData();
    if (this.openNewModalInitially && !this.destroyed) {
      this.openNewModalInitially = false;
      const modal = new ServiceFormModal(this.ctx, null, this.container.querySelector('[data-new-service]'));
      const saved = await modal.open();
      if (saved) await this.loadData();
    }
  }

  async loadData() {
    const listSlot = this.container.querySelector('[data-services-list]');
    const filtersSlot = this.container.querySelector('[data-services-filters]');
    if (!listSlot || !filtersSlot) return;

    if (this.filterBar) {
      this.filterBar.destroy();
      this.filterBar = null;
    }

    const loader = new LoadingState(listSlot, { rows: 3 });
    try {
      const [vehicles, services, parts] = await Promise.all([
        this.ctx.db.getAll('vehicles'),
        this.ctx.db.getAll('services'),
        this.ctx.db.getAll('parts')
      ]);

      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 800));
      loader.destroy();

      this._data = { vehicles, services, parts, listSlot };

      this.filterBar = new FilterBar(filtersSlot, {
        fields: [
          { key: 'vehicleId', label: 'Vehículo', type: 'select', options: [{ value: 'all', label: 'Todos' }, ...vehicles.map((v) => ({ value: String(v.id), label: v.alias }))] },
          { key: 'type', label: 'Tipo', type: 'select', options: [{ value: 'all', label: 'Todos' }, { value: 'maintenance', label: 'Mantenimiento' }, { value: 'repair', label: 'Reparación' }] },
          { key: 'category', label: 'Categoría', type: 'select', options: [{ value: 'all', label: 'Todas' }, ...SERVICE_CATEGORIES.map((c) => ({ value: c, label: c }))] },
          { key: 'status', label: 'Estado', type: 'select', options: [{ value: 'all', label: 'Todos' }, { value: 'completed', label: 'Completados' }, { value: 'pending', label: 'Pendientes' }] },
          { key: 'workshop', label: 'Taller', type: 'text', placeholder: 'Taller o lugar' },
          { key: 'dateFrom', label: 'Desde', type: 'date' },
          { key: 'dateTo', label: 'Hasta', type: 'date' },
          { key: 'search', label: 'Texto', type: 'search', placeholder: 'Descripción o notas' }
        ],
        values: this.filters,
        onChange: (next) => { this.filters = next; this.currentPage = 1; this.renderTable(); },
        onReset: () => { this.filters = { vehicleId: 'all', type: 'all', category: 'all', status: 'all', workshop: '', search: '', dateFrom: '', dateTo: '' }; this.currentPage = 1; this.renderTable(); }
      });

      this.renderTable();
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(listSlot, { title: 'Error cargando servicios', message: err.message, onRetry: () => this.loadData() });
    }
  }

  renderTable() {
    if (!this._data) return;
    const { vehicles, services, parts, listSlot } = this._data;
    const vMap = new Map(vehicles.map((v) => [Number(v.id), v]));
    const pMap = new Map(parts.map((p) => [Number(p.id), p]));

    const filtered = services
      .filter((s) => {
        if (this.filters.vehicleId !== 'all' && Number(s.vehicleId) !== Number(this.filters.vehicleId)) return false;
        if (this.filters.type !== 'all' && s.type !== this.filters.type) return false;
        if (this.filters.category !== 'all' && s.category !== this.filters.category) return false;
        if (this.filters.status !== 'all' && s.status !== this.filters.status) return false;
        if (this.filters.workshop && !(s.workshop || '').toLowerCase().includes(this.filters.workshop.toLowerCase())) return false;
        if (this.filters.dateFrom && String(s.date || '').slice(0, 10) < this.filters.dateFrom) return false;
        if (this.filters.dateTo && String(s.date || '').slice(0, 10) > this.filters.dateTo) return false;
        if (this.filters.search) {
          const q = this.filters.search.toLowerCase();
          const txt = `${s.description || ''} ${s.notes || ''} ${s.workshop || ''}`.toLowerCase();
          if (!txt.includes(q)) return false;
        }
        return true;
      })
      .sort(sortByDateDescThenCreated);

    if (filtered.length === 0) {
      new EmptyState(listSlot, {
        title: 'Sin servicios registrados',
        message: vehicles.length === 0 ? 'Registra primero un vehículo para poder crear servicios.' : 'No hay servicios que coincidan con el filtro.',
        actionLabel: vehicles.length > 0 ? 'Registrar servicio' : '',
        onAction: () => {
          const modal = new ServiceFormModal(this.ctx, null, this.container.querySelector('[data-new-service]'));
          modal.open().then((saved) => { if (saved) this.loadData(); });
        }
      });
      return;
    }

    const { currency, distanceUnit, dateFormat } = this.ctx.prefs;
    const usePagination = filtered.length > PAGE_THRESHOLD;
    const totalPages = usePagination ? Math.ceil(filtered.length / PAGE_SIZE) : 1;
    this.currentPage = Math.min(Math.max(1, this.currentPage), totalPages);
    const pageItems = usePagination ? filtered.slice((this.currentPage - 1) * PAGE_SIZE, this.currentPage * PAGE_SIZE) : filtered;

    const rowsHtml = pageItems.map((s) => {
      const veh = vMap.get(Number(s.vehicleId));
      const total = s.status === 'completed' ? calculateServiceCost(s, pMap) : 0;
      const badgeClass = s.status === 'pending' ? 'badge-pending' : 'badge-completed';
      const statusLabel = s.status === 'pending' ? 'Pendiente' : 'Completado';
      const typeLabel = s.type === 'repair' ? 'Reparación' : 'Mantenimiento';

      return `
        <tr>
          <td data-label="Fecha">${escapeHtml(formatDateTime(s.date, dateFormat))}</td>
          <td data-label="Vehículo">${escapeHtml(veh ? veh.alias : `Vehículo #${s.vehicleId}`)}</td>
          <td data-label="Tipo">${escapeHtml(typeLabel)} · ${escapeHtml(s.category || 'General')}</td>
          <td data-label="Estado"><span class="badge ${badgeClass}">${escapeHtml(statusLabel)}</span></td>
          <td data-label="Odómetro">${escapeHtml(formatDistance(s.odometer, distanceUnit, dateFormat))}</td>
          <td data-label="Costo">${escapeHtml(formatMoney(total, currency, dateFormat))}</td>
          <td data-label="Acciones">
            <div class="actions-row" style="margin-top:0; justify-content: flex-end; flex-direction: row;">
              <a class="btn btn-sm" href="#service/${s.id}">Detalle</a>
              <button type="button" class="btn btn-sm" data-edit-service="${s.id}">Editar</button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-service="${s.id}">Eliminar</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const paginationHtml = usePagination
      ? `<div style="display:flex;gap:0.5rem;justify-content:center;align-items:center;margin-top:1rem;flex-wrap:wrap;">
           <button class="btn btn-sm" data-page-prev ${this.currentPage <= 1 ? 'disabled' : ''}>← Anterior</button>
           <span style="font-size:0.9rem;">Página ${this.currentPage} de ${totalPages} · ${filtered.length} registros</span>
           <button class="btn btn-sm" data-page-next ${this.currentPage >= totalPages ? 'disabled' : ''}>Siguiente →</button>
         </div>`
      : '';

    listSlot.innerHTML = `
      <div class="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th><th>Vehículo</th><th>Tipo / Categoría</th><th>Estado</th><th>Odómetro</th><th>Costo total</th><th>Acciones</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${paginationHtml}
    `;
  }

  async confirmDeleteService(service, triggerEl) {
    new ConfirmDialog(this.ctx.modalSlot, {
      title: 'Eliminar servicio',
      message: '¿Eliminar este servicio? Los repuestos asociados no se borrarán y volverán a quedar pendientes.',
      confirmText: 'Eliminar',
      triggerEl,
      onConfirm: async () => {
        await this.ctx.db.deleteServiceKeepPartsPending(service.id);
        this.ctx.toast.show('Servicio eliminado. Repuestos conservados.', 'success');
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