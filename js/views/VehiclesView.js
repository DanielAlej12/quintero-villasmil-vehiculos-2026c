import { FUEL_TYPES, VEHICLE_CATALOG, VEHICLE_TYPES } from '../data/vehicleCatalog.js';
import { displayUnitToKm, escapeHtml, formatDistance, kmToDisplayUnit, toLocalIsoMinute } from '../domain/formatters.js';
import { validateVehicle } from '../domain/validators.js';
import { LoadingState } from '../components/LoadingState.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorState } from '../components/ErrorState.js';
import { FilterBar } from '../components/FilterBar.js';
import { VehicleCard } from '../components/VehicleCard.js';
import { Modal } from '../components/Modal.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';

export class VehiclesView {
  constructor(container, context) {
    this.container = container;
    this.ctx = context;
    this.filters = { search: '', type: 'all', fuelType: 'all', status: 'all' };
    this.cardInstances = [];
    this.filterBar = null;
    this.destroyed = false;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">Vehículos</h1>
        <button type="button" class="btn btn-primary" data-add-vehicle>+ Agregar vehículo</button>
      </div>
      <div data-vehicles-filters></div>
      <div data-vehicles-list></div>
    `;

    this._onAddClick = (e) => {
      if (e.target.closest('[data-add-vehicle]')) {
        this.openVehicleModal(null, e.target);
      }
    };
    this.container.addEventListener('click', this._onAddClick);
    await this.loadAndRenderList();
  }

  destroyCards() {
    this.cardInstances.forEach((c) => c.destroy());
    this.cardInstances = [];
    if (this.filterBar) {
      this.filterBar.destroy();
      this.filterBar = null;
    }
  }

  async loadAndRenderList() {
    const listSlot = this.container.querySelector('[data-vehicles-list]');
    const filtersSlot = this.container.querySelector('[data-vehicles-filters]');
    if (!listSlot || !filtersSlot) return;

    this.destroyCards();
    const loader = new LoadingState(listSlot, { rows: 2 });

    try {
      const vehicles = await this.ctx.db.getAll('vehicles');
      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 800));
      loader.destroy();

      if (!this.filterBar) {
        this.filterBar = new FilterBar(filtersSlot, {
          fields: [
            { key: 'search', label: 'Buscar', type: 'search', placeholder: 'Alias, marca, modelo o placa' },
            {
              key: 'type',
              label: 'Tipo',
              type: 'select',
              options: [{ value: 'all', label: 'Todos' }, ...VEHICLE_TYPES.map((t) => ({ value: t.value, label: t.label }))]
            },
            {
              key: 'fuelType',
              label: 'Combustible',
              type: 'select',
              options: [{ value: 'all', label: 'Todos' }, ...FUEL_TYPES.map((f) => ({ value: f, label: f }))]
            },
            {
              key: 'status',
              label: 'Estado',
              type: 'select',
              options: [
                { value: 'all', label: 'Todos' },
                { value: 'active', label: 'Activos' },
                { value: 'archived', label: 'Archivados' }
              ]
            }
          ],
          values: this.filters,
          onChange: (next) => {
            this.filters = next;
            this.applyFiltersAndRender(vehicles, listSlot);
          },
          onReset: () => {
            this.filters = { search: '', type: 'all', fuelType: 'all', status: 'all' };
            this.applyFiltersAndRender(vehicles, listSlot);
          }
        });
      }

      this.applyFiltersAndRender(vehicles, listSlot);
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(listSlot, {
        title: 'Error cargando vehículos',
        message: err.message,
        onRetry: () => this.loadAndRenderList()
      });
    }
  }

  applyFiltersAndRender(vehicles, listSlot) {
    this.cardInstances.forEach((c) => c.destroy());
    this.cardInstances = [];

    if (vehicles.length === 0) {
      new EmptyState(listSlot, {
        title: 'Sin vehículos registrados',
        message: 'Aún no has agregado ningún vehículo al sistema.',
        actionLabel: 'Agregar vehículo',
        onAction: () => this.openVehicleModal(null, this.container.querySelector('[data-add-vehicle]'))
      });
      return;
    }

    const q = (this.filters.search || '').trim().toLowerCase();
    const filtered = vehicles.filter((v) => {
      if (this.filters.type !== 'all' && v.type !== this.filters.type) return false;
      if (this.filters.fuelType !== 'all' && v.fuelType !== this.filters.fuelType) return false;
      if (this.filters.status === 'active' && !v.active) return false;
      if (this.filters.status === 'archived' && v.active) return false;
      if (q) {
        const hay = `${v.alias} ${v.make} ${v.model} ${v.plate || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      new EmptyState(listSlot, {
        title: 'Sin coincidencias',
        message: 'No hay vehículos que cumplan con los filtros seleccionados.'
      });
      return;
    }

    listSlot.innerHTML = '<div class="grid-cards" data-v-grid></div>';
    const grid = listSlot.querySelector('[data-v-grid]');

    filtered.forEach((v) => {
      const wrap = document.createElement('div');
      grid.appendChild(wrap);
      const card = new VehicleCard(wrap, {
        vehicle: v,
        distanceUnit: this.ctx.prefs.distanceUnit,
        locale: this.ctx.prefs.dateFormat,
        onEdit: (veh, btn) => this.openVehicleModal(veh, btn),
        onToggleActive: async (veh) => {
          try {
            await this.ctx.db.update('vehicles', veh.id, { active: !veh.active });
            this.ctx.toast.show(veh.active ? 'Vehículo archivado.' : 'Vehículo reactivado.', 'success');
            await this.loadAndRenderList();
          } catch (err) {
            this.ctx.toast.show(err.message, 'error');
          }
        },
        onDelete: (veh, btn) => this.confirmDeleteVehicle(veh, btn)
      });
      this.cardInstances.push(card);
    });
  }

  async openVehicleModal(vehicle, triggerEl) {
    const allVehicles = await this.ctx.db.getAll('vehicles');
    const isEdit = Boolean(vehicle);
    const { distanceUnit, dateFormat } = this.ctx.prefs;
    const initOdoDisp = vehicle
      ? Number(kmToDisplayUnit(vehicle.odometer, distanceUnit).toFixed(distanceUnit === 'mi' ? 3 : 0))
      : 0;

    const currentYear = new Date().getFullYear();
    const maxYear = currentYear + 1;

    const makeOptions = Object.keys(VEHICLE_CATALOG)
      .map((m) => `<option value="${escapeHtml(m)}" ${vehicle?.make === m ? 'selected' : ''}>${escapeHtml(m)}</option>`)
      .join('');

    const typeOptions = VEHICLE_TYPES
      .map((t) => `<option value="${escapeHtml(t.value)}" ${vehicle?.type === t.value ? 'selected' : ''}>${escapeHtml(t.label)}</option>`)
      .join('');

    const fuelOptions = FUEL_TYPES
      .map((f) => `<option value="${escapeHtml(f)}" ${vehicle?.fuelType === f ? 'selected' : ''}>${escapeHtml(f)}</option>`)
      .join('');

    const bodyHtml = `
      <form data-vehicle-form novalidate>
        <div class="field-group">
          <label for="v-alias">Alias *</label>
          <input id="v-alias" name="alias" type="text" maxlength="40" value="${escapeHtml(vehicle?.alias || '')}" placeholder="Ej. El Corolla" />
          <span class="field-error" data-err="alias"></span>
        </div>

        <div class="field-group">
          <label for="v-make">Marca *</label>
          <input id="v-make" name="make" list="v-make-list" maxlength="40" value="${escapeHtml(vehicle?.make || '')}" placeholder="Selecciona o escribe una marca" />
          <datalist id="v-make-list">${makeOptions}</datalist>
          <span class="field-error" data-err="make"></span>
        </div>

        <div class="field-group">
          <label for="v-model">Modelo *</label>
          <input id="v-model" name="model" list="v-model-list" maxlength="40" value="${escapeHtml(vehicle?.model || '')}" placeholder="Selecciona o escribe un modelo" />
          <datalist id="v-model-list"></datalist>
          <span class="field-error" data-err="model"></span>
        </div>

        <div class="field-group">
          <label for="v-year">Año *</label>
          <input id="v-year" name="year" type="number"
                 min="1950" max="${maxYear}" step="1"
                 value="${escapeHtml(vehicle?.year || currentYear)}" />
          <span class="field-error" data-err="year"></span>
        </div>

        <div class="field-group">
          <label for="v-plate">Placa (opcional)</label>
          <input id="v-plate" name="plate" type="text" maxlength="12" value="${escapeHtml(vehicle?.plate || '')}" />
          <span class="field-error" data-err="plate"></span>
        </div>

        <div class="field-group">
          <label for="v-type">Tipo *</label>
          <select id="v-type" name="type">${typeOptions}</select>
        </div>

        <div class="field-group">
          <label for="v-fuel">Combustible *</label>
          <select id="v-fuel" name="fuelType">${fuelOptions}</select>
        </div>

        <div class="field-group">
          <label for="v-odo">Odómetro actual (${distanceUnit === 'mi' ? 'mi' : 'km'}) *</label>
          <input id="v-odo" name="odometer" type="number"
                 min="0" step="${distanceUnit === 'mi' ? '0.001' : '1'}"
                 value="${escapeHtml(initOdoDisp)}" />
          ${isEdit ? `<small style="color:var(--text-muted);">Actual en base: ${escapeHtml(formatDistance(vehicle.odometer, distanceUnit, dateFormat))}. Solo puede aumentar.</small>` : ''}
          <span class="field-error" data-err="odometer"></span>
        </div>

        <div class="field-group">
          <label for="v-notes">Notas (opcional)</label>
          <textarea id="v-notes" name="notes" rows="2">${escapeHtml(vehicle?.notes || '')}</textarea>
        </div>

        <div class="actions-row" style="justify-content:flex-end;">
          <button type="button" class="btn" data-modal-close>Cancelar</button>
          <button type="submit" class="btn btn-primary" data-v-submit>${isEdit ? 'Guardar cambios' : 'Registrar vehículo'}</button>
        </div>
      </form>
    `;

    const modal = new Modal(this.ctx.modalSlot, {
      title: isEdit ? `Editar vehículo: ${vehicle.alias}` : 'Nuevo vehículo',
      bodyHtml,
      triggerEl
    });

    const bodyEl = modal.getBodyElement();
    const form = bodyEl.querySelector('[data-vehicle-form]');
    const makeInput = form.querySelector('[name="make"]');
    const modelDatalist = form.querySelector('#v-model-list');

    const syncModels = () => {
      const models = VEHICLE_CATALOG[makeInput.value.trim()] || [];
      modelDatalist.innerHTML = models.map((m) => `<option value="${escapeHtml(m)}"></option>`).join('');
    };
    syncModels();
    makeInput.addEventListener('input', syncModels);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      bodyEl.querySelectorAll('[data-err]').forEach((el) => { el.textContent = ''; });

      const rawInput = {
        alias: form.alias.value,
        make: form.make.value,
        model: form.model.value,
        year: form.year.value,
        plate: form.plate.value,
        type: form.type.value,
        fuelType: form.fuelType.value,
        odometer: form.odometer.value,
        notes: form.notes.value
      };

      const errors = validateVehicle(rawInput, {
        vehicles: allVehicles,
        currentVehicle: vehicle,
        distanceUnit
      });

      if (Object.keys(errors).length > 0) {
        for (const [field, msg] of Object.entries(errors)) {
          const errEl = bodyEl.querySelector(`[data-err="${field}"]`);
          if (errEl) errEl.textContent = msg;
        }
        return;
      }

      const submitBtn = form.querySelector('[data-v-submit]');
      submitBtn.disabled = true;

      const odoKm = displayUnitToKm(rawInput.odometer, distanceUnit);
      const payload = {
        alias: rawInput.alias.trim(),
        make: rawInput.make.trim(),
        model: rawInput.model.trim(),
        year: Number(rawInput.year),
        plate: rawInput.plate.trim().toUpperCase(),
        type: rawInput.type,
        fuelType: rawInput.fuelType,
        odometer: isEdit ? Math.max(vehicle.odometer, odoKm) : odoKm,
        notes: rawInput.notes.trim(),
        registrationDate: vehicle?.registrationDate || toLocalIsoMinute(),
        active: vehicle ? vehicle.active : true
      };

      try {
        if (isEdit) {
          await this.ctx.db.update('vehicles', vehicle.id, payload);
          this.ctx.toast.show('Vehículo actualizado.', 'success');
        } else {
          await this.ctx.db.add('vehicles', payload);
          this.ctx.toast.show('Vehículo registrado.', 'success');
        }
        modal.close();
        await this.loadAndRenderList();
      } catch (err) {
        submitBtn.disabled = false;
        this.ctx.toast.show(err.message || 'No se pudo guardar el vehículo.', 'error');
      }
    });
  }

  async confirmDeleteVehicle(vehicle, triggerEl) {
    const [services, parts, fuelLogs] = await Promise.all([
      this.ctx.db.getAll('services'),
      this.ctx.db.getAll('parts'),
      this.ctx.db.getAll('fuelLogs')
    ]);

    const sCount = services.filter((s) => Number(s.vehicleId) === Number(vehicle.id)).length;
    const pCount = parts.filter((p) => Number(p.vehicleId) === Number(vehicle.id)).length;
    const fCount = fuelLogs.filter((f) => Number(f.vehicleId) === Number(vehicle.id)).length;

    const msg = `¿Eliminar "${vehicle.alias}"? Se eliminarán en cascada ${sCount} servicio(s), ${pCount} repuesto(s) y ${fCount} carga(s) de combustible asociadas.`;

    new ConfirmDialog(this.ctx.modalSlot, {
      title: 'Confirmar eliminación en cascada',
      message: msg,
      confirmText: 'Eliminar todo',
      triggerEl,
      onConfirm: async () => {
        await this.ctx.db.deleteVehicleCascade(vehicle.id);
        this.ctx.toast.show('Vehículo y su historial eliminados.', 'success');
        await this.loadAndRenderList();
      }
    });
  }

  destroy() {
    this.destroyed = true;
    this.destroyCards();
    this.container.removeEventListener('click', this._onAddClick);
    this.container.innerHTML = '';
  }
}