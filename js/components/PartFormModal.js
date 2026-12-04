import { PART_CATEGORIES } from '../data/vehicleCatalog.js';
import { escapeHtml, formatDateOnly, roundMoney, toLocalIsoMinute } from '../domain/formatters.js';
import { validatePart } from '../domain/validators.js';
import { Modal } from './Modal.js';

export class PartFormModal {
  constructor(context, part = null, triggerEl = null) {
    this.ctx = context;
    this.part = part;
    this.triggerEl = triggerEl;
    this.modal = null;
  }

  async open() {
    const vehicles = await this.ctx.db.getAll('vehicles');
    const activeVehicles = vehicles.filter((v) => v.active);
    const isEdit = Boolean(this.part);
    const today = toLocalIsoMinute().slice(0, 10);
    const { dateFormat } = this.ctx.prefs;

    const prefVehId = this.ctx.prefs.defaultVehicleId;
    const defaultVehId = this.part?.vehicleId 
      ? Number(this.part.vehicleId) 
      : (activeVehicles.find(v => Number(v.id) === Number(prefVehId))?.id || null);

    const vehOptions = [
      '<option value="">Opcional / Sin vehículo</option>',
      ...activeVehicles.map((v) => `<option value="${v.id}" ${defaultVehId === Number(v.id) ? 'selected' : ''}>${escapeHtml(v.alias)}</option>`)
    ].join('');

    const catOptions = PART_CATEGORIES
      .map((c) => `<option value="${escapeHtml(c)}" ${this.part?.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`)
      .join('');

    const currentDate = (this.part?.date || today).slice(0, 10);

    const bodyHtml = `
      <form data-part-form novalidate>
        <div class="field-group">
          <label for="p-name">Nombre *</label>
          <input id="p-name" name="name" type="text" maxlength="60" value="${escapeHtml(this.part?.name || '')}" />
          <span class="field-error" data-err="name"></span>
        </div>
        <div class="field-group">
          <label for="p-veh">Vehículo (opcional)</label>
          <select id="p-veh" name="vehicleId">${vehOptions}</select>
        </div>
        <div class="field-group">
          <label for="p-cat">Categoría *</label>
          <select id="p-cat" name="category">${catOptions}</select>
        </div>
        <div class="field-group">
          <label for="p-date">Fecha *</label>
          <input id="p-date" name="date" type="date" max="${today}" value="${escapeHtml(currentDate)}" />
          <small style="color:var(--text-muted);font-size:0.85rem;">Se verá como: ${escapeHtml(formatDateOnly(currentDate, dateFormat))}</small>
          <span class="field-error" data-err="date"></span>
        </div>
        <div class="field-group">
          <label for="p-brand">Marca (opcional)</label>
          <input id="p-brand" name="brand" type="text" value="${escapeHtml(this.part?.brand || '')}" />
        </div>
        <div class="field-group">
          <label for="p-num">Número de parte (opcional)</label>
          <input id="p-num" name="partNumber" type="text" value="${escapeHtml(this.part?.partNumber || '')}" />
        </div>
        <div class="field-group">
          <label for="p-qty">Cantidad *</label>
          <input id="p-qty" name="quantity" type="number" min="1" step="1" value="${escapeHtml(this.part?.quantity ?? 1)}" />
          <span class="field-error" data-err="quantity"></span>
        </div>
        <div class="field-group">
          <label for="p-unit">Costo unitario (USD) *</label>
          <input id="p-unit" name="unitCost" type="number" step="0.01" min="0" value="${escapeHtml(this.part?.unitCost ?? 0)}" />
          <span class="field-error" data-err="unitCost"></span>
        </div>
        <div class="field-group">
          <label for="p-total">Costo total (USD)</label>
          <input id="p-total" name="totalCost" type="number" step="0.01" min="0" value="${escapeHtml(this.part?.totalCost ?? 0)}" />
          <span class="field-error" data-err="totalCost"></span>
        </div>
        <div class="field-group">
          <label for="p-prov">Proveedor (opcional)</label>
          <input id="p-prov" name="provider" type="text" value="${escapeHtml(this.part?.provider || '')}" />
        </div>
        <div class="field-group">
          <label for="p-notes">Notas (opcional)</label>
          <textarea id="p-notes" name="notes" rows="2">${escapeHtml(this.part?.notes || '')}</textarea>
        </div>
        <div class="actions-row" style="justify-content:flex-end;">
          <button type="button" class="btn" data-modal-close>Cancelar</button>
          <button type="submit" class="btn btn-primary" data-p-submit>${isEdit ? 'Guardar cambios' : 'Guardar repuesto'}</button>
        </div>
      </form>
    `;

    return new Promise((resolve) => {
      this.modal = new Modal(this.ctx.modalSlot, {
        title: isEdit ? `Editar repuesto: ${this.part.name}` : 'Registrar repuesto',
        bodyHtml,
        triggerEl: this.triggerEl,
        onClose: () => resolve(false)
      });

      const bodyEl = this.modal.getBodyElement();
      const form = bodyEl.querySelector('[data-part-form]');

      // ACTUALIZAR TEXTO DE FECHA EN VIVO
      const dateInput = form.querySelector('#p-date');
      const dateHint = dateInput.nextElementSibling;
      dateInput.addEventListener('input', () => {
        if (dateInput.value) {
          dateHint.textContent = `Se verá como: ${formatDateOnly(dateInput.value, dateFormat)}`;
        }
      });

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
          name: form.name.value.trim(),
          vehicleId: form.vehicleId.value ? Number(form.vehicleId.value) : null,
          category: form.category.value,
          date: form.date.value,
          brand: form.brand.value.trim(),
          partNumber: form.partNumber.value.trim(),
          quantity: qty,
          unitCost: roundMoney(unitCost),
          totalCost: roundMoney(totalCost),
          provider: form.provider.value.trim(),
          notes: form.notes.value.trim()
        };

        const errors = validatePart(input);
        if (Object.keys(errors).length > 0) {
          for (const [k, msg] of Object.entries(errors)) {
            const el = bodyEl.querySelector(`[data-err="${k}"]`);
            if (el) el.textContent = msg;
          }
          return;
        }

        const btn = form.querySelector('[data-p-submit]');
        btn.disabled = true;

        try {
          if (isEdit) {
            await this.ctx.db.update('parts', this.part.id, input);
          } else {
            await this.ctx.db.add('parts', input);
          }
          this.modal.close();
          this.ctx.toast.show(isEdit ? 'Repuesto actualizado.' : 'Repuesto registrado.', 'success');
          resolve(true);
        } catch (err) {
          btn.disabled = false;
          this.ctx.toast.show(err.message, 'error');
        }
      });
    });
  }
}