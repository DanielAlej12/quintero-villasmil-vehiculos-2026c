import { recalculateVehicleOdometer } from '../domain/calculations.js';
import { displayUnitToKm, escapeHtml, formatDistance, formatDateTime, kmToDisplayUnit, roundMoney, toLocalIsoMinute } from '../domain/formatters.js';
import { validateFuelLog } from '../domain/validators.js';
import { Modal } from './Modal.js';

export class FuelFormModal {
  constructor(context, fuelLog = null, triggerEl = null) {
    this.ctx = context;
    this.fuelLog = fuelLog;
    this.triggerEl = triggerEl;
    this.modal = null;
  }

  async open() {
    const vehicles = await this.ctx.db.getAll('vehicles');
    const activeVehicles = vehicles.filter((v) => v.active || (this.fuelLog && Number(v.id) === Number(this.fuelLog.vehicleId)));
    
    if (activeVehicles.length === 0) {
      this.ctx.toast.show('No hay vehículos activos disponibles.', 'error');
      return false;
    }

    const isEdit = Boolean(this.fuelLog);
    const { distanceUnit, dateFormat } = this.ctx.prefs;
    
    const prefVehId = this.ctx.prefs.defaultVehicleId;
    const defaultVeh = this.fuelLog 
      ? vehicles.find((v) => Number(v.id) === Number(this.fuelLog.vehicleId)) 
      : (activeVehicles.find(v => Number(v.id) === Number(prefVehId)) || activeVehicles[0]);

    const initOdoDisp = this.fuelLog
      ? Number(kmToDisplayUnit(this.fuelLog.odometer, distanceUnit).toFixed(distanceUnit === 'mi' ? 3 : 0))
      : Number(kmToDisplayUnit(defaultVeh?.odometer || 0, distanceUnit).toFixed(distanceUnit === 'mi' ? 3 : 0));

    const vehOptions = activeVehicles
      .map((v) => `<option value="${v.id}" ${Number(defaultVeh?.id) === Number(v.id) ? 'selected' : ''}>${escapeHtml(v.alias)} (${escapeHtml(formatDistance(v.odometer, distanceUnit))})</option>`)
      .join('');

    const currentDate = this.fuelLog?.date || toLocalIsoMinute();

    const bodyHtml = `
      <form data-fuel-form novalidate>
        <div class="field-group">
          <label for="f-veh">Vehículo *</label>
          <select id="f-veh" name="vehicleId">${vehOptions}</select>
          <span class="field-error" data-err="vehicleId"></span>
        </div>
        <div class="field-group">
          <label for="f-date">Fecha y hora *</label>
          <input id="f-date" name="date" type="datetime-local" max="${toLocalIsoMinute()}" value="${escapeHtml(currentDate)}" />
          <small style="color:var(--text-muted);font-size:0.85rem;">Se verá como: ${escapeHtml(formatDateTime(currentDate, dateFormat))}</small>
          <span class="field-error" data-err="date"></span>
        </div>
        <div class="field-group">
          <label for="f-odo">Odómetro (${distanceUnit === 'mi' ? 'mi' : 'km'}) *</label>
          <input id="f-odo" name="odometer" type="number" min="0" step="${distanceUnit === 'mi' ? '0.001' : '1'}" value="${escapeHtml(initOdoDisp)}" />
          <span class="field-error" data-err="odometer"></span>
        </div>
        <div class="field-group">
          <label for="f-liters">Litros *</label>
          <input id="f-liters" name="liters" type="number" step="0.01" min="0.01" max="500" value="${escapeHtml(this.fuelLog?.liters ?? '')}" />
          <span class="field-error" data-err="liters"></span>
        </div>
        <div class="field-group">
          <label for="f-price">Precio por litro (USD) *</label>
          <input id="f-price" name="pricePerLiter" type="number" step="0.01" min="0" value="${escapeHtml(this.fuelLog?.pricePerLiter ?? 0)}" />
          <span class="field-error" data-err="pricePerLiter"></span>
        </div>
        <div class="field-group">
          <label for="f-total">Costo total (USD)</label>
          <input id="f-total" name="totalCost" type="number" step="0.01" min="0" value="${escapeHtml(this.fuelLog?.totalCost ?? 0)}" />
          <span class="field-error" data-err="totalCost"></span>
        </div>
        <div class="field-group">
          <label for="f-station">Estación (opcional)</label>
          <input id="f-station" name="station" type="text" value="${escapeHtml(this.fuelLog?.station || '')}" />
        </div>
        <div class="field-group">
          <label style="flex-direction:row;align-items:center;gap:0.5rem;">
            <input id="f-full" name="fullTank" type="checkbox" ${this.fuelLog?.fullTank ? 'checked' : ''} />
            <span>Tanque lleno</span>
          </label>
        </div>
        <div class="field-group">
          <label for="f-notes">Notas (opcional)</label>
          <textarea id="f-notes" name="notes" rows="2">${escapeHtml(this.fuelLog?.notes || '')}</textarea>
        </div>
        <div class="actions-row" style="justify-content:flex-end;">
          <button type="button" class="btn" data-modal-close>Cancelar</button>
          <button type="submit" class="btn btn-primary" data-f-submit>${isEdit ? 'Guardar cambios' : 'Guardar carga'}</button>
        </div>
      </form>
    `;

    return new Promise((resolve) => {
      this.modal = new Modal(this.ctx.modalSlot, {
        title: isEdit ? 'Editar carga de combustible' : 'Registrar carga de combustible',
        bodyHtml,
        triggerEl: this.triggerEl,
        onClose: () => resolve(false)
      });

      const bodyEl = this.modal.getBodyElement();
      const form = bodyEl.querySelector('[data-fuel-form]');

      // ACTUALIZAR TEXTO DE FECHA EN VIVO
      const dateInput = form.querySelector('#f-date');
      const dateHint = dateInput.nextElementSibling;
      dateInput.addEventListener('input', () => {
        if (dateInput.value) {
          dateHint.textContent = `Se verá como: ${formatDateTime(dateInput.value, dateFormat)}`;
        }
      });

      const calcTotal = () => {
        const l = Number(form.liters.value) || 0;
        const p = Number(form.pricePerLiter.value) || 0;
        form.totalCost.value = roundMoney(l * p).toFixed(2);
      };
      form.liters.addEventListener('input', calcTotal);
      form.pricePerLiter.addEventListener('input', calcTotal);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        bodyEl.querySelectorAll('[data-err]').forEach((el) => { el.textContent = ''; });

        const selectedVeh = vehicles.find((v) => Number(v.id) === Number(form.vehicleId.value)) || null;
        const liters = Number(form.liters.value);
        const pricePerLiter = Number(form.pricePerLiter.value);
        const totalCost = form.totalCost.value === '' ? roundMoney(liters * pricePerLiter) : Number(form.totalCost.value);

        const input = {
          vehicleId: Number(form.vehicleId.value),
          date: form.date.value,
          odometer: form.odometer.value,
          liters,
          pricePerLiter: roundMoney(pricePerLiter),
          totalCost: roundMoney(totalCost),
          station: form.station.value.trim(),
          fullTank: Boolean(form.fullTank.checked),
          notes: form.notes.value.trim()
        };

        const errors = validateFuelLog(input, { vehicle: selectedVeh, isEdit, currentLog: this.fuelLog, distanceUnit });

        if (Object.keys(errors).length > 0) {
          for (const [k, msg] of Object.entries(errors)) {
            const el = bodyEl.querySelector(`[data-err="${k}"]`);
            if (el) el.textContent = msg;
          }
          return;
        }

        const btn = form.querySelector('[data-f-submit]');
        btn.disabled = true;

        const record = { ...input, odometer: displayUnitToKm(input.odometer, distanceUnit) };

        try {
          if (isEdit) {
            await this.ctx.db.update('fuelLogs', this.fuelLog.id, record);
          } else {
            await this.ctx.db.add('fuelLogs', record);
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
          this.ctx.toast.show(isEdit ? 'Carga actualizada.' : 'Carga registrada.', 'success');
          resolve(true);
        } catch (err) {
          btn.disabled = false;
          this.ctx.toast.show(err.message, 'error');
        }
      });
    });
  }
}