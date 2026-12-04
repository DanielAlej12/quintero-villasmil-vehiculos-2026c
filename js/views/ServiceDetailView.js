import { PART_CATEGORIES } from '../data/vehicleCatalog.js';
import { calculateServiceCost, getAllReferencedPartIdsSet } from '../domain/calculations.js';
import { escapeHtml, formatDateTime, formatDistance, formatMoney, roundMoney, toLocalIsoMinute } from '../domain/formatters.js';
import { validatePart } from '../domain/validators.js';
import { LoadingState } from '../components/LoadingState.js';
import { ErrorState } from '../components/ErrorState.js';
import { EmptyState } from '../components/EmptyState.js';
import { Modal } from '../components/Modal.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';

export class ServiceDetailView {
  constructor(container, context, params) {
    this.container = container;
    this.ctx = context;
    this.serviceId = params.id;
    this.destroyed = false;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <button type="button" class="btn" data-sdetail-back>← Volver</button>
      </div>
      <div data-sdetail-body></div>
    `;

    this._onClick = async (e) => {
      if (e.target.closest('[data-sdetail-back]')) {
        this.ctx.goBack('#services');
      } else if (e.target.closest('[data-toggle-status]')) {
        await this.toggleServiceStatus();
      } else if (e.target.closest('[data-open-new-part-modal]')) {
        await this.openCreateAndAssociatePartModal(e.target);
      } else if (e.target.closest('[data-associate-existing]')) {
        await this.associateExistingPart();
      } else if (e.target.closest('[data-disassociate-part]')) {
        const pId = Number(e.target.closest('[data-disassociate-part]').getAttribute('data-disassociate-part'));
        this.confirmDisassociatePart(pId, e.target);
      }
    };
    this.container.addEventListener('click', this._onClick);

    await this.loadDetail();
  }

  async loadDetail() {
    const slot = this.container.querySelector('[data-sdetail-body]');
    if (!slot) return;
    const loader = new LoadingState(slot, { rows: 2 });

    try {
      const [service, vehicles, allParts, allServices] = await Promise.all([
        this.ctx.db.getById('services', this.serviceId),
        this.ctx.db.getAll('vehicles'),
        this.ctx.db.getAll('parts'),
        this.ctx.db.getAll('services')
      ]);

      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 800));
      loader.destroy();

      if (!service) {
        new ErrorState(slot, {
          title: 'Servicio no encontrado',
          message: `No existe ningún servicio con el ID #${this.serviceId}.`,
          retryLabel: null,
          onRetry: null,
          homeLink: true
        });
        return;
      }

      this.currentService = service;
      const veh = vehicles.find((v) => Number(v.id) === Number(service.vehicleId));
      const partsMap = new Map(allParts.map((p) => [Number(p.id), p]));
      const associatedParts = (service.partIds || [])
        .map((id) => partsMap.get(Number(id)))
        .filter(Boolean);

      const referencedSet = getAllReferencedPartIdsSet(allServices);
      const availablePendingParts = allParts.filter(
        (p) =>
          !referencedSet.has(Number(p.id)) &&
          (!p.vehicleId || Number(p.vehicleId) === Number(service.vehicleId))
      );

      const { currency, distanceUnit, dateFormat } = this.ctx.prefs;
      const totalCost = service.status === 'completed' ? calculateServiceCost(service, partsMap) : 0;

      const tasksHtml = (service.tasks || []).length
        ? `<ul>${service.tasks.map((t) => `<li><strong>${escapeHtml(t.name)}</strong> — ${escapeHtml(formatMoney(t.cost, currency, dateFormat))}${t.notes ? ` (${escapeHtml(t.notes)})` : ''}</li>`).join('')}</ul>`
        : '<p style="color:var(--text-muted);">Sin tareas individuales registradas.</p>';

      const pendingSelectOptions = availablePendingParts.length
        ? availablePendingParts.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${escapeHtml(formatMoney(p.totalCost, currency, dateFormat))})</option>`).join('')
        : '<option value="">No hay repuestos pendientes compatibles</option>';

      slot.innerHTML = `
        <section class="card" style="margin-bottom:1.25rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
            <div>
              <h1 style="margin:0;">${escapeHtml(service.type === 'repair' ? 'Reparación' : 'Mantenimiento')} · ${escapeHtml(service.category)}</h1>
              <p style="margin:0.25rem 0;color:var(--text-muted);">
                Vehículo: <strong>${escapeHtml(veh ? veh.alias : `#${service.vehicleId}`)}</strong> ·
                Fecha: ${escapeHtml(formatDateTime(service.date, dateFormat))} ·
                Odómetro: ${escapeHtml(formatDistance(service.odometer, distanceUnit, dateFormat))}
              </p>
              ${service.workshop ? `<p style="margin:0.25rem 0;"><strong>Taller:</strong> ${escapeHtml(service.workshop)}</p>` : ''}
              ${service.description ? `<p style="margin:0.25rem 0;"><strong>Descripción:</strong> ${escapeHtml(service.description)}</p>` : ''}
              ${service.notes ? `<p style="margin:0.25rem 0;"><strong>Notas:</strong> ${escapeHtml(service.notes)}</p>` : ''}
            </div>
            <div>
              <span class="badge ${service.status === 'pending' ? 'badge-pending' : 'badge-completed'}">
                ${service.status === 'pending' ? 'Pendiente' : 'Completado'}
              </span>
              <div class="actions-row">
                <button type="button" class="btn btn-sm btn-primary" data-toggle-status>
                  Marcar como ${service.status === 'pending' ? 'completado' : 'pendiente'}
                </button>
              </div>
            </div>
          </div>

          <hr style="border:none;border-top:1px solid var(--border);margin:1rem 0;" />
          <h2 style="margin:0 0 0.5rem;font-size:1.1rem;">Tareas</h2>
          ${tasksHtml}
          <p style="margin:0.5rem 0;"><strong>Mano de obra adicional:</strong> ${escapeHtml(formatMoney(service.laborCost || 0, currency, dateFormat))}</p>
          <p style="margin:0.5rem 0;font-size:1.1rem;">
            <strong>Costo total contabilizado:</strong> ${escapeHtml(formatMoney(totalCost, currency, dateFormat))}
            ${service.status === 'pending' ? '<small style="color:var(--warning);">(Pendiente: aporta 0 hasta completarse)</small>' : ''}
          </p>
        </section>

        <section class="card">
          <div class="view-header" style="margin-bottom:0.75rem;">
            <h2 style="margin:0;font-size:1.15rem;">Repuestos asociados</h2>
            <button type="button" class="btn btn-primary btn-sm" data-open-new-part-modal>Registrar repuesto</button>
          </div>

          <div class="actions-row" style="margin-bottom:1rem;">
            <select aria-label="Seleccionar repuesto pendiente" data-existing-part-select ${availablePendingParts.length === 0 ? 'disabled' : ''}>
              ${pendingSelectOptions}
            </select>
            <button type="button" class="btn btn-sm" data-associate-existing ${availablePendingParts.length === 0 ? 'disabled' : ''}>Asociar repuesto</button>
          </div>

          <div data-associated-parts-list></div>
        </section>
      `;

      const partsListEl = slot.querySelector('[data-associated-parts-list]');
      if (associatedParts.length === 0) {
        new EmptyState(partsListEl, {
          title: 'Sin repuestos asociados',
          message: 'Este servicio aún no tiene repuestos asociados.',
          actionLabel: 'Registrar repuesto',
          onAction: () => this.openCreateAndAssociatePartModal(slot.querySelector('[data-open-new-part-modal]'))
        });
      } else {
        partsListEl.innerHTML = `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Categoría</th>
                  <th>Cantidad</th>
                  <th>Costo total</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                ${associatedParts.map((p) => `
                  <tr>
                    <td data-label="Nombre"><a href="#part/${p.id}">${escapeHtml(p.name)}</a></td>
                    <td data-label="Categoría">${escapeHtml(p.category)}</td>
                    <td data-label="Cantidad">${escapeHtml(p.quantity)}</td>
                    <td data-label="Costo total">${escapeHtml(formatMoney(p.totalCost, currency, dateFormat))}</td>
                    <td data-label="Acción">
                      <button type="button" class="btn btn-sm" data-disassociate-part="${p.id}">Desasociar</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(slot, {
        title: 'Error al cargar el detalle del servicio',
        message: err.message,
        onRetry: () => this.loadDetail()
      });
    }
  }

  async toggleServiceStatus() {
    if (!this.currentService) return;
    const nextStatus = this.currentService.status === 'pending' ? 'completed' : 'pending';
    const patch = {
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? toLocalIsoMinute() : null
    };
    await this.ctx.db.update('services', this.currentService.id, patch);
    this.ctx.toast.show(`Servicio marcado como ${nextStatus === 'completed' ? 'completado' : 'pendiente'}.`, 'success');
    await this.loadDetail();
  }

  async associateExistingPart() {
    const sel = this.container.querySelector('[data-existing-part-select]');
    const partId = Number(sel?.value);
    if (!partId || !this.currentService) return;
    try {
      await this.ctx.db.associatePartToService(this.currentService.id, partId);
      this.ctx.toast.show('Repuesto asociado al servicio.', 'success');
      await this.loadDetail();
    } catch (err) {
      this.ctx.toast.show(err.message, 'error');
    }
  }

  confirmDisassociatePart(partId, triggerEl) {
    new ConfirmDialog(this.ctx.modalSlot, {
      title: 'Desasociar repuesto',
      message: '¿Desasociar este repuesto del servicio? Volverá a quedar pendiente y se descontará su importe del servicio.',
      confirmText: 'Desasociar',
      triggerEl,
      onConfirm: async () => {
        await this.ctx.db.disassociatePartFromService(this.currentService.id, partId);
        this.ctx.toast.show('Repuesto desasociado y devuelto a pendiente.', 'success');
        await this.loadDetail();
      }
    });
  }

  async openCreateAndAssociatePartModal(triggerEl) {
    const today = toLocalIsoMinute().slice(0, 10);
    const catOptions = PART_CATEGORIES
      .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
      .join('');

    const bodyHtml = `
      <form data-modal-part-form novalidate>
        <div class="field-group">
          <label for="mp-name">Nombre *</label>
          <input id="mp-name" name="name" type="text" maxlength="60" />
          <span class="field-error" data-err="name"></span>
        </div>
        <div class="field-group">
          <label for="mp-cat">Categoría *</label>
          <select id="mp-cat" name="category">${catOptions}</select>
        </div>
        <div class="field-group">
          <label for="mp-date">Fecha *</label>
          <input id="mp-date" name="date" type="date" max="${today}" value="${escapeHtml(today)}" />
          <span class="field-error" data-err="date"></span>
        </div>
        <div class="field-group">
          <label for="mp-qty">Cantidad *</label>
          <input id="mp-qty" name="quantity" type="number" min="1" step="1" value="1" />
          <span class="field-error" data-err="quantity"></span>
        </div>
        <div class="field-group">
          <label for="mp-unit">Costo unitario *</label>
          <input id="mp-unit" name="unitCost" type="number" step="0.01" min="0" value="0" />
          <span class="field-error" data-err="unitCost"></span>
        </div>
        <div class="field-group">
          <label for="mp-total">Costo total</label>
          <input id="mp-total" name="totalCost" type="number" step="0.01" min="0" value="0" />
          <span class="field-error" data-err="totalCost"></span>
        </div>
        <div class="actions-row" style="justify-content:flex-end;">
          <button type="button" class="btn" data-modal-close>Cancelar</button>
          <button type="submit" class="btn btn-primary" data-mp-submit>Guardar y asociar</button>
        </div>
      </form>
    `;

    const modal = new Modal(this.ctx.modalSlot, {
      title: 'Registrar y asociar repuesto',
      bodyHtml,
      triggerEl
    });

    const bodyEl = modal.getBodyElement();
    const form = bodyEl.querySelector('[data-modal-part-form]');

    const autoCalc = () => {
      const q = Number(form.quantity.value) || 0;
      const u = Number(form.unitCost.value) || 0;
      form.totalCost.value = roundMoney(q * u).toFixed(2);
    };
    form.quantity.addEventListener('input', autoCalc);
    form.unitCost.addEventListener('input', autoCalc);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      bodyEl.querySelectorAll('[data-err]').forEach((el) => { el.textContent = ''; });

      const qty = Number(form.quantity.value);
      const unitCost = Number(form.unitCost.value);
      const totalCost = form.totalCost.value === '' ? roundMoney(qty * unitCost) : Number(form.totalCost.value);

      const input = {
        vehicleId: Number(this.currentService.vehicleId),
        date: form.date.value,
        name: form.name.value.trim(),
        category: form.category.value,
        quantity: qty,
        unitCost: roundMoney(unitCost),
        totalCost: roundMoney(totalCost)
      };

      const errors = validatePart(input);
      if (Object.keys(errors).length > 0) {
        for (const [k, msg] of Object.entries(errors)) {
          const el = bodyEl.querySelector(`[data-err="${k}"]`);
          if (el) el.textContent = msg;
        }
        return;
      }

      const btn = form.querySelector('[data-mp-submit]');
      btn.disabled = true;

      try {
        const created = await this.ctx.db.add('parts', input);
        await this.ctx.db.associatePartToService(this.currentService.id, created.id);
        modal.close();
        this.ctx.toast.show('Repuesto creado y asociado al servicio.', 'success');
        await this.loadDetail();
      } catch (err) {
        btn.disabled = false;
        this.ctx.toast.show(err.message, 'error');
      }
    });
  }

  destroy() {
    this.destroyed = true;
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}