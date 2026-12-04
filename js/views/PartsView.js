import { PART_CATEGORIES } from '../data/vehicleCatalog.js';
import { getAllReferencedPartIdsSet, sortByDateDescThenCreated } from '../domain/calculations.js';
import { escapeHtml, formatDateOnly, formatMoney, roundMoney } from '../domain/formatters.js';
import { LoadingState } from '../components/LoadingState.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorState } from '../components/ErrorState.js';
import { FilterBar } from '../components/FilterBar.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { PartFormModal } from '../components/PartFormModal.js';

const PAGE_SIZE = 50;
const PAGE_THRESHOLD = 100;

export class PartsView {
  constructor(container, context, { openNewModal = false } = {}) {
    this.container = container;
    this.ctx = context;
    this.openNewModalInitially = openNewModal;
    this.filters = { vehicleId: 'all', category: 'all', status: 'all', provider: '', search: '', dateFrom: '', dateTo: '' };
    this.filterBar = null;
    this.destroyed = false;
    this.currentPage = 1;
    this._data = null;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">Repuestos</h1>
        <button type="button" class="btn btn-primary" data-new-part>+ Registrar repuesto</button>
      </div>
      <div data-parts-pending-banner></div>
      <div data-parts-filters></div>
      <div data-parts-list></div>
    `;

    this._onClick = async (e) => {
      if (e.target.closest('[data-new-part]')) {
        const modal = new PartFormModal(this.ctx, null, e.target);
        const saved = await modal.open();
        if (saved) await this.loadData();
      } else if (e.target.closest('[data-edit-part]')) {
        const id = Number(e.target.closest('[data-edit-part]').getAttribute('data-edit-part'));
        const part = await this.ctx.db.getById('parts', id);
        if (part) {
          const modal = new PartFormModal(this.ctx, part, e.target);
          const saved = await modal.open();
          if (saved) await this.loadData();
        }
      } else if (e.target.closest('[data-delete-part]')) {
        const id = Number(e.target.closest('[data-delete-part]').getAttribute('data-delete-part'));
        const part = await this.ctx.db.getById('parts', id);
        if (part) this.confirmDeletePart(part, e.target);
      } else if (e.target.closest('[data-page-prev]')) {
        if (this.currentPage > 1) { this.currentPage -= 1; this.renderTable(); }
      } else if (e.target.closest('[data-page-next]')) {
        this.currentPage += 1; this.renderTable();
      }
    };
    this.container.addEventListener('click', this._onClick);

    await this.loadData();
    if (this.openNewModalInitially && !this.destroyed) {
      this.openNewModalInitially = false;
      const modal = new PartFormModal(this.ctx, null, this.container.querySelector('[data-new-part]'));
      const saved = await modal.open();
      if (saved) await this.loadData();
    }
  }

  async loadData() {
    const listSlot = this.container.querySelector('[data-parts-list]');
    const filtersSlot = this.container.querySelector('[data-parts-filters]');
    const bannerSlot = this.container.querySelector('[data-parts-pending-banner]');
    if (!listSlot || !filtersSlot || !bannerSlot) return;

    if (this.filterBar) { this.filterBar.destroy(); this.filterBar = null; }

    const loader = new LoadingState(listSlot, { rows: 2 });
    try {
      const [vehicles, parts, services] = await Promise.all([
        this.ctx.db.getAll('vehicles'),
        this.ctx.db.getAll('parts'),
        this.ctx.db.getAll('services')
      ]);

      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 800));
      loader.destroy();

      const referencedIds = getAllReferencedPartIdsSet(services);
      const pendingParts = parts.filter((p) => !referencedIds.has(Number(p.id)));
      const pendingTotal = roundMoney(pendingParts.reduce((a, p) => a + (Number(p.totalCost) || 0), 0));
      const { currency, dateFormat } = this.ctx.prefs;

      bannerSlot.innerHTML = `
        <div class="card" style="margin-bottom:1rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
          <div><strong>Repuestos pendientes:</strong> ${pendingParts.length} pieza(s) sin asociar a servicio.</div>
          <div><strong>Monto pendiente total:</strong> ${escapeHtml(formatMoney(pendingTotal, currency, dateFormat))} <small style="color:var(--text-muted);">(Informativo; no suma al Resumen)</small></div>
        </div>
      `;

      this._data = { vehicles, parts, referencedIds, listSlot };

      this.filterBar = new FilterBar(filtersSlot, {
        fields: [
          { key: 'vehicleId', label: 'Vehículo', type: 'select', options: [{ value: 'all', label: 'Todos' }, ...vehicles.map((v) => ({ value: String(v.id), label: v.alias }))] },
          { key: 'category', label: 'Categoría', type: 'select', options: [{ value: 'all', label: 'Todas' }, ...PART_CATEGORIES.map((c) => ({ value: c, label: c }))] },
          { key: 'status', label: 'Estado', type: 'select', options: [{ value: 'all', label: 'Todos' }, { value: 'associated', label: 'Asociado' }, { value: 'pending', label: 'Pendiente' }] },
          { key: 'provider', label: 'Proveedor', type: 'text', placeholder: 'Proveedor' },
          { key: 'dateFrom', label: 'Desde', type: 'date' },
          { key: 'dateTo', label: 'Hasta', type: 'date' },
          { key: 'search', label: 'Buscar', type: 'search', placeholder: 'Nombre, marca o ref.' }
        ],
        values: this.filters,
        onChange: (next) => { this.filters = next; this.currentPage = 1; this.renderTable(); },
        onReset: () => { this.filters = { vehicleId: 'all', category: 'all', status: 'all', provider: '', search: '', dateFrom: '', dateTo: '' }; this.currentPage = 1; this.renderTable(); }
      });

      this.renderTable();
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(listSlot, { title: 'Error cargando repuestos', message: err.message, onRetry: () => this.loadData() });
    }
  }

  renderTable() {
    if (!this._data) return;
    const { vehicles, parts, referencedIds, listSlot } = this._data;
    const vMap = new Map(vehicles.map((v) => [Number(v.id), v]));

    const filtered = parts
      .filter((p) => {
        const isAssoc = referencedIds.has(Number(p.id));
        if (this.filters.vehicleId !== 'all' && Number(p.vehicleId) !== Number(this.filters.vehicleId)) return false;
        if (this.filters.category !== 'all' && p.category !== this.filters.category) return false;
        if (this.filters.status === 'associated' && !isAssoc) return false;
        if (this.filters.status === 'pending' && isAssoc) return false;
        if (this.filters.provider && !(p.provider || '').toLowerCase().includes(this.filters.provider.toLowerCase())) return false;
        if (this.filters.dateFrom && String(p.date || '').slice(0, 10) < this.filters.dateFrom) return false;
        if (this.filters.dateTo && String(p.date || '').slice(0, 10) > this.filters.dateTo) return false;
        if (this.filters.search) {
          const q = this.filters.search.toLowerCase();
          const hay = `${p.name || ''} ${p.brand || ''} ${p.partNumber || ''} ${p.provider || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(sortByDateDescThenCreated);

    if (filtered.length === 0) {
      new EmptyState(listSlot, {
        title: 'Sin repuestos registrados',
        message: 'Aún no hay repuestos registrados o no coinciden con los filtros.',
        actionLabel: 'Registrar repuesto',
        onAction: () => {
          const modal = new PartFormModal(this.ctx, null, this.container.querySelector('[data-new-part]'));
          modal.open().then((saved) => { if (saved) this.loadData(); });
        }
      });
      return;
    }

    const { currency, dateFormat } = this.ctx.prefs;
    const usePagination = filtered.length > PAGE_THRESHOLD;
    const totalPages = usePagination ? Math.ceil(filtered.length / PAGE_SIZE) : 1;
    this.currentPage = Math.min(Math.max(1, this.currentPage), totalPages);
    const pageItems = usePagination ? filtered.slice((this.currentPage - 1) * PAGE_SIZE, this.currentPage * PAGE_SIZE) : filtered;

    const rows = pageItems.map((p) => {
      const isAssoc = referencedIds.has(Number(p.id));
      const veh = p.vehicleId ? vMap.get(Number(p.vehicleId)) : null;

      return `
        <tr>
          <td data-label="Fecha">${escapeHtml(formatDateOnly(p.date, dateFormat))}</td>
          <td data-label="Nombre"><a href="#part/${p.id}"><strong>${escapeHtml(p.name)}</strong></a></td>
          <td data-label="Vehículo">${escapeHtml(veh ? veh.alias : 'Sin vehículo')}</td>
          <td data-label="Categoría">${escapeHtml(p.category)}</td>
          <td data-label="Cantidad">${escapeHtml(p.quantity)}</td>
          <td data-label="Costo total">${escapeHtml(formatMoney(p.totalCost, currency, dateFormat))}</td>
          <td data-label="Estado"><span class="badge ${isAssoc ? 'badge-completed' : 'badge-pending'}">${isAssoc ? 'Asociado' : 'Pendiente'}</span></td>
          <td data-label="Acciones">
            <div class="actions-row" style="margin-top:0; justify-content: flex-end; flex-direction: row;">
              <button type="button" class="btn btn-sm" data-edit-part="${p.id}">Editar</button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-part="${p.id}">Eliminar</button>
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
              <th>Fecha</th><th>Nombre</th><th>Vehículo</th><th>Categoría</th><th>Cantidad</th><th>Costo total</th><th>Estado</th><th>Acciones</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${paginationHtml}
    `;
  }

  confirmDeletePart(part, triggerEl) {
    new ConfirmDialog(this.ctx.modalSlot, {
      title: 'Eliminar repuesto',
      message: `¿Eliminar "${part.name}"? Se removerá su referencia de cualquier servicio que lo utilice.`,
      confirmText: 'Eliminar',
      triggerEl,
      onConfirm: async () => {
        await this.ctx.db.deletePartAndCleanServices(part.id);
        this.ctx.toast.show('Repuesto eliminado.', 'success');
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