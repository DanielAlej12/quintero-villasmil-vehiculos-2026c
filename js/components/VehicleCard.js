import { getVehicleImageByType } from '../data/vehicleCatalog.js';
import { escapeHtml, formatDistance } from '../domain/formatters.js';

export class VehicleCard {
  constructor(container, { vehicle, distanceUnit = 'km', locale = 'es-ES', onEdit = null, onToggleActive = null, onDelete = null } = {}) {
    this.container = container;
    this.vehicle = vehicle;
    this.distanceUnit = distanceUnit;
    this.locale = locale;
    this.onEdit = onEdit;
    this.onToggleActive = onToggleActive;
    this.onDelete = onDelete;
    this._onClick = (e) => this.handleClick(e);
    this.render();
    this.container.addEventListener('click', this._onClick);
  }

  handleClick(e) {
    if (e.target.closest('[data-v-edit]') && typeof this.onEdit === 'function') {
      this.onEdit(this.vehicle, e.target);
    } else if (e.target.closest('[data-v-toggle]') && typeof this.onToggleActive === 'function') {
      this.onToggleActive(this.vehicle);
    } else if (e.target.closest('[data-v-delete]') && typeof this.onDelete === 'function') {
      this.onDelete(this.vehicle, e.target);
    }
  }

  render() {
    const v = this.vehicle;
    const imgSrc = getVehicleImageByType(v.type);
    const statusBadge = v.active
      ? '<span class="badge badge-completed">Activo</span>'
      : '<span class="badge badge-pending">Archivado</span>';

    this.container.innerHTML = `
      <article class="card">
        <img class="vehicle-thumb" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(v.type)}" />
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.65rem;gap:0.5rem;">
          <h3 style="margin:0;font-size:1.1rem;">${escapeHtml(v.alias)}</h3>
          ${statusBadge}
        </div>
        <p style="margin:0.35rem 0;color:var(--text-muted);font-size:0.9rem;">
          ${escapeHtml(v.make)} / ${escapeHtml(v.model)} (${escapeHtml(v.year)})
        </p>
        <p style="margin:0.25rem 0;font-size:0.88rem;">
          <strong>Odómetro:</strong> ${escapeHtml(formatDistance(v.odometer, this.distanceUnit, this.locale))}
        </p>
        <p style="margin:0.25rem 0;font-size:0.85rem;color:var(--text-muted);">
          ${escapeHtml(v.type)} · ${escapeHtml(v.fuelType)}${v.plate ? ` · Placa: ${escapeHtml(v.plate)}` : ''}
        </p>
        <div class="actions-row">
          <a class="btn btn-primary btn-sm" href="#vehicle/${v.id}">Ver ficha</a>
          <button type="button" class="btn btn-sm" data-v-edit>Editar</button>
          <button type="button" class="btn btn-sm" data-v-toggle>${v.active ? 'Archivar' : 'Reactivar'}</button>
          <button type="button" class="btn btn-danger btn-sm" data-v-delete>Eliminar</button>
        </div>
      </article>
    `;
  }

  destroy() {
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}
