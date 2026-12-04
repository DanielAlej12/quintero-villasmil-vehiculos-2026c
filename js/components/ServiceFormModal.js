import { SERVICE_CATEGORIES } from '../data/vehicleCatalog.js';
import { recalculateVehicleOdometer } from '../domain/calculations.js';
import { displayUnitToKm, escapeHtml, formatDistance, formatMoney, formatDateTime, kmToDisplayUnit, roundMoney, toLocalIsoMinute } from '../domain/formatters.js';
import { validateService } from '../domain/validators.js';
import { Modal } from './Modal.js';

export class ServiceFormModal {
  constructor(context, service = null, triggerEl = null) {
    this.ctx = context;
    this.service = service;
    this.triggerEl = triggerEl;
    this.modal = null;
  }

  async open() {
    const vehicles = await this.ctx.db.getAll('vehicles');
    const activeVehicles = vehicles.filter((v) => v.active || (this.service && Number(v.id) === Number(this.service.vehicleId)));

    if (activeVehicles.length === 0) {
      this.ctx.toast.show('No hay vehículos activos disponibles para registrar un servicio.', 'error');
      return false;
    }

    const isEdit = Boolean(this.service);
    const { distanceUnit, dateFormat } = this.ctx.prefs;
    
    const prefVehId = this.ctx.prefs.defaultVehicleId;
    const defaultVeh = this.service 
      ? vehicles.find((v) => Number(v.id) === Number(this.service.vehicleId)) 
      : (activeVehicles.find(v => Number(v.id) === Number(prefVehId)) || activeVehicles[0]);

    const initOdoDisp = this.service
      ? Number(kmToDisplayUnit(this.service.odometer, distanceUnit).toFixed(distanceUnit === 'mi' ? 3 : 0))
      : Number(kmToDisplayUnit(defaultVeh?.odometer || 0, distanceUnit).toFixed(distanceUnit === 'mi' ? 3 : 0));

    let tasks = Array.isArray(this.service?.tasks) ? this.service.tasks.map((t) => ({ ...t })) : [];

    const vehOptions = activeVehicles
      .map((v) => `<option value="${v.id}" ${Number(defaultVeh?.id) === Number(v.id) ? 'selected' : ''}>${escapeHtml(v.alias)} (${escapeHtml(formatDistance(v.odometer, distanceUnit))})</option>`)
      .join('');

    const catOptions = SERVICE_CATEGORIES
      .map((c) => `<option value="${escapeHtml(c)}" ${this.service?.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`)
      .join('');

    const currentDate = this.service?.date || toLocalIsoMinute();

    const bodyHtml = `
      <form data-service-form novalidate>
        <div class="field-group">
          <label for="s-vehicle">Vehículo *</label>
          <select id="s-vehicle" name="vehicleId">${vehOptions}</select>
          <span class="field-error" data-err="vehicleId"></span>
        </div>

        <div class="field-group">
          <label for="s-type">Tipo *</label>
          <select id="s-type" name="type">
            <option value="maintenance" ${this.service?.type === 'maintenance' ? 'selected' : ''}>Mantenimiento</option>
            <option value="repair" ${this.service?.type === 'repair' ? 'selected' : ''}>Reparación</option>
          </select>
        </div>

        <div class="field-group">
          <label for="s-category">Categoría *</label>
          <select id="s-category" name="category">${catOptions}</select>
        </div>

        <div class="field-group">
          <label for="s-date">Fecha y hora *</label>
          <input id="s-date" name="date" type="datetime-local" value="${escapeHtml(currentDate)}" />
          <small style="color:var(--text-muted);font-size:0.85rem;">Se verá como: ${escapeHtml(formatDateTime(currentDate, dateFormat))}</small>
          <span class="field-error" data-err="date"></span>
        </div>

        <div class="field-group">
          <label for="s-odo">Odómetro (${distanceUnit === 'mi' ? 'mi' : 'km'}) *</label>
          <input id="s-odo" name="odometer" type="number" min="0" step="${distanceUnit === 'mi' ? '0.001' : '1'}" value="${escapeHtml(initOdoDisp)}" />
          <span class="field-error" data-err="odometer"></span>
        </div>

        <div class="field-group">
          <label for="s-workshop">Taller (opcional)</label>
          <input id="s-workshop" name="workshop" type="text" value="${escapeHtml(this.service?.workshop || '')}" />
        </div>

        <div class="field-group">
          <label for="s-desc">Descripción</label>
          <textarea id="s-desc" name="description" rows="2">${escapeHtml(this.service?.description || '')}</textarea>
        </div>

        <fieldset class="card" style="margin-bottom:0.85rem;">
          <legend><strong>Tareas realizadas (Costos en USD)</strong></legend>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.5rem;">
            <input type="text" placeholder="Nombre de tarea" data-task-name style="flex:2;min-width:140px;" aria-label="Nombre de tarea" />
            <input type="number" step="0.01" min="0" placeholder="Costo (USD)" data-task-cost style="width:100px;" aria-label="Costo de tarea" />
            <input type="text" placeholder="Notas" data-task-notes style="flex:1;min-width:110px;" aria-label="Notas de tarea" />
            <button type="button" class="btn btn-sm btn-primary" data-add-task>Agregar tarea</button>
          </div>
          <ul data-task-list style="padding-left:1.2rem;margin:0;"></ul>
          <span class="field-error" data-err="content"></span>
        </fieldset>

        <div class="field-group">
          <label for="s-labor">Mano de obra adicional (opcional, en USD)</label>
          <input id="s-labor" name="laborCost" type="number" step="0.01" min="0" value="${escapeHtml(this.service?.laborCost ?? 0)}" />
          <small style="color:var(--warning);font-weight:700;">Registra la mano de obra aquí o dentro de las tareas, no en ambos conceptos: se sumarían dos veces.</small>
          <span class="field-error" data-err="laborCost"></span>
        </div>

        <div class="field-group">
          <label for="s-status">Estado</label>
          <select id="s-status" name="status">
            <option value="completed" ${this.service?.status !== 'pending' ? 'selected' : ''}>Completado</option>
            <option value="pending" ${this.service?.status === 'pending' ? 'selected' : ''}>Pendiente</option>
          </select>
        </div>

        <div class="field-group">
          <label for="s-notes">Notas (opcional)</label>
          <textarea id="s-notes" name="notes" rows="2">${escapeHtml(this.service?.notes || '')}</textarea>
        </div>

        <div class="actions-row" style="justify-content:flex-end;">
          <button type="button" class="btn" data-modal-close>Cancelar</button>
          <button type="submit" class="btn btn-primary" data-s-submit>${isEdit ? 'Guardar cambios' : 'Guardar servicio'}</button>
        </div>
      </form>
    `;

    return new Promise((resolve) => {
      this.modal = new Modal(this.ctx.modalSlot, {
        title: isEdit ? `Editar servicio #${this.service.id}` : 'Registrar servicio',
        bodyHtml,
        triggerEl: this.triggerEl,
        onClose: () => resolve(false)
      });

      const bodyEl = this.modal.getBodyElement();
      const form = bodyEl.querySelector('[data-service-form]');
      const taskListEl = bodyEl.querySelector('[data-task-list]');
      const contentErrEl = bodyEl.querySelector('[data-err="content"]');

      const dateInput = form.querySelector('#s-date');
      const dateHint = dateInput.nextElementSibling;
      dateInput.addEventListener('input', () => {
        if (dateInput.value) {
          dateHint.textContent = `Se verá como: ${formatDateTime(dateInput.value, dateFormat)}`;
        }
      });

      const renderTasks = () => {
        taskListEl.innerHTML = tasks.map((t, idx) => `
          <li style="margin-bottom:0.35rem;">
            <strong>${escapeHtml(t.name)}</strong> — ${escapeHtml(formatMoney(t.cost, 'USD', dateFormat))} (base)
            ${t.notes ? `<em>(${escapeHtml(t.notes)})</em>` : ''}
            <button type="button" class="btn btn-sm" data-rm-task="${idx}">Quitar</button>
          </li>
        `).join('');
      };
      renderTasks();

      bodyEl.querySelector('[data-add-task]').addEventListener('click', () => {
        const nameEl = bodyEl.querySelector('[data-task-name]');
        const costEl = bodyEl.querySelector('[data-task-cost]');
        const notesEl = bodyEl.querySelector('[data-task-notes]');
        const name = (nameEl.value || '').trim();
        if (!name) {
          contentErrEl.textContent = 'La tarea debe tener un nombre.';
          return;
        }
        const rawCost = costEl.value === '' ? 0 : Number(costEl.value);
        if (!Number.isFinite(rawCost) || rawCost < 0) {
          contentErrEl.textContent = 'El costo de la tarea no puede ser negativo.';
          return;
        }
        contentErrEl.textContent = '';
        tasks.push({ name, cost: roundMoney(rawCost), notes: (notesEl.value || '').trim() });
        nameEl.value = '';
        costEl.value = '';
        notesEl.value = '';
        renderTasks();
      });

      taskListEl.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-rm-task]');
        if (!rm) return;
        const idx = Number(rm.getAttribute('data-rm-task'));
        tasks.splice(idx, 1);
        renderTasks();
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        bodyEl.querySelectorAll('[data-err]').forEach((el) => { el.textContent = ''; });

        const selectedVeh = vehicles.find((v) => Number(v.id) === Number(form.vehicleId.value)) || null;
        const rawInput = {
          vehicleId: Number(form.vehicleId.value),
          type: form.type.value,
          category: form.category.value,
          date: form.date.value,
          odometer: form.odometer.value,
          workshop: form.workshop.value.trim(),
          description: form.description.value.trim(),
          tasks,
          laborCost: roundMoney(form.laborCost.value || 0),
          status: form.status.value,
          notes: form.notes.value.trim(),
          partIds: Array.isArray(this.service?.partIds) ? this.service.partIds.map(Number) : []
        };

        const errors = validateService(rawInput, {
          vehicle: selectedVeh,
          isEdit,
          currentService: this.service,
          distanceUnit
        });

        if (Object.keys(errors).length > 0) {
          for (const [k, msg] of Object.entries(errors)) {
            const target = bodyEl.querySelector(`[data-err="${k}"]`);
            if (target) target.textContent = msg;
          }
          return;
        }

        const submitBtn = form.querySelector('[data-s-submit]');
        submitBtn.disabled = true;

        const odoKm = displayUnitToKm(rawInput.odometer, distanceUnit);
        const completedAt = rawInput.status === 'completed' ? (this.service?.completedAt || toLocalIsoMinute()) : null;
        const record = { ...rawInput, odometer: odoKm, completedAt };

        try {
          if (isEdit) {
            await this.ctx.db.update('services', this.service.id, record);
          } else {
            await this.ctx.db.add('services', record);
          }

          if (selectedVeh) {
            const [allServices, allFuel] = await Promise.all([
              this.ctx.db.getAll('services'),
              this.ctx.db.getAll('fuelLogs')
            ]);
            const nextOdo = recalculateVehicleOdometer(selectedVeh, allServices, allFuel);
            if (nextOdo > selectedVeh.odometer) {
              await this.ctx.db.update('vehicles', selectedVeh.id, { odometer: nextOdo });
            }
          }

          this.modal.close();
          this.ctx.toast.show(isEdit ? 'Servicio actualizado.' : 'Servicio registrado.', 'success');
          resolve(true);
        } catch (err) {
          submitBtn.disabled = false;
          this.ctx.toast.show(err.message || 'No se pudo guardar el servicio.', 'error');
        }
      });
    });
  }
}