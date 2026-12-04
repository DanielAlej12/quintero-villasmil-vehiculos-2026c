import { getVehicleImageByType } from '../data/vehicleCatalog.js';
import { calculateServiceCost, sortByDateDescThenCreated } from '../domain/calculations.js';
import { escapeHtml, formatDateTime, formatDistance, formatMoney } from '../domain/formatters.js';
import { LoadingState } from '../components/LoadingState.js';
import { ErrorState } from '../components/ErrorState.js';

export class VehicleDetailView {
  constructor(container, context, params) {
    this.container = container;
    this.ctx = context;
    this.vehicleId = params.id;
    this.destroyed = false;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <button type="button" class="btn" data-go-back>← Volver</button>
        <a class="btn btn-primary" href="#fuel">Registrar carga de combustible</a>
      </div>
      <div data-vdetail-content></div>
    `;

    this._onBack = (e) => {
      if (e.target.closest('[data-go-back]')) {
        this.ctx.goBack('#vehicles');
      }
    };
    this.container.addEventListener('click', this._onBack);

    const slot = this.container.querySelector('[data-vdetail-content]');
    const loader = new LoadingState(slot, { rows: 2 });

    try {
      const [vehicle, services, parts, fuelLogs] = await Promise.all([
        this.ctx.db.getById('vehicles', this.vehicleId),
        this.ctx.db.getAll('services'),
        this.ctx.db.getAll('parts'),
        this.ctx.db.getAll('fuelLogs')
      ]);

      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 800));
      loader.destroy();

      if (!vehicle) {
        new ErrorState(slot, {
          title: 'Vehículo no encontrado',
          message: `No existe ningún vehículo con el ID #${this.vehicleId}.`,
          retryLabel: null,
          onRetry: null,
          homeLink: true
        });
        return;
      }

      const partsMap = new Map(parts.map((p) => [Number(p.id), p]));
      const vServices = services
        .filter((s) => Number(s.vehicleId) === Number(vehicle.id))
        .sort(sortByDateDescThenCreated);
      const vFuel = fuelLogs
        .filter((f) => Number(f.vehicleId) === Number(vehicle.id))
        .sort(sortByDateDescThenCreated);

      const completedServicesCost = vServices
        .filter((s) => s.status === 'completed')
        .reduce((acc, s) => acc + calculateServiceCost(s, partsMap), 0);
      const fuelCost = vFuel.reduce((acc, f) => acc + (Number(f.totalCost) || 0), 0);
      const { currency, distanceUnit, dateFormat } = this.ctx.prefs;

      const historyItems = [
        ...vServices.map((s) => ({
          date: s.date,
          createdAt: s.createdAt,
          tipo: s.type === 'repair' ? 'Reparación' : 'Mantenimiento',
          estado: s.status === 'pending' ? 'Pendiente' : 'Completado',
          detalle: s.description || s.category,
          odo: s.odometer,
          monto: s.status === 'completed' ? calculateServiceCost(s, partsMap) : 0,
          link: `#service/${s.id}`
        })),
        ...vFuel.map((f) => ({
          date: f.date,
          createdAt: f.createdAt,
          tipo: 'Combustible',
          estado: f.fullTank ? 'Tanque lleno' : 'Parcial',
          detalle: f.station || `${f.liters} L`,
          odo: f.odometer,
          monto: Number(f.totalCost) || 0,
          link: '#fuel'
        }))
      ].sort(sortByDateDescThenCreated);

      const rowsHtml = historyItems.length
        ? historyItems.map((it) => `
            <tr>
              <td data-label="Fecha">${escapeHtml(formatDateTime(it.date, dateFormat))}</td>
              <td data-label="Tipo">${escapeHtml(it.tipo)}</td>
              <td data-label="Estado">${escapeHtml(it.estado)}</td>
              <td data-label="Detalle">${escapeHtml(it.detalle)}</td>
              <td data-label="Odómetro">${escapeHtml(formatDistance(it.odo, distanceUnit, dateFormat))}</td>
              <td data-label="Costo">${escapeHtml(formatMoney(it.monto, currency, dateFormat))}</td>
              <td data-label="Acción"><a class="btn btn-sm" href="${it.link}">Abrir</a></td>
            </tr>
          `).join('')
        : '<tr><td colspan="7">Sin historial registrado para este vehículo.</td></tr>';

      slot.innerHTML = `
        <section class="card" style="margin-bottom:1.25rem;">
          <div style="display:flex;gap:1.25rem;flex-wrap:wrap;align-items:center;">
            <img src="${escapeHtml(getVehicleImageByType(vehicle.type))}" alt="${escapeHtml(vehicle.type)}" style="width:160px;height:100px;object-fit:contain;" />
            <div>
              <h1 style="margin:0;">${escapeHtml(vehicle.alias)} <span class="badge">${vehicle.active ? 'Activo' : 'Archivado'}</span></h1>
              <p style="margin:0.35rem 0;color:var(--text-muted);">${escapeHtml(vehicle.make)} / ${escapeHtml(vehicle.model)} (${escapeHtml(vehicle.year)})</p>
              <p style="margin:0.25rem 0;"><strong>Odómetro actual:</strong> ${escapeHtml(formatDistance(vehicle.odometer, distanceUnit, dateFormat))}</p>
              <p style="margin:0.25rem 0;"><strong>Tipo / Combustible:</strong> ${escapeHtml(vehicle.type)} · ${escapeHtml(vehicle.fuelType)}${vehicle.plate ? ` · Placa: ${escapeHtml(vehicle.plate)}` : ''}</p>
              ${vehicle.notes ? `<p style="margin:0.35rem 0;"><strong>Notas:</strong> ${escapeHtml(vehicle.notes)}</p>` : ''}
            </div>
          </div>
        </section>

        <section class="grid-kpis">
          <div class="card">
            <div class="kpi-label">Total servicios completados</div>
            <div class="kpi-value">${escapeHtml(formatMoney(completedServicesCost, currency, dateFormat))}</div>
          </div>
          <div class="card">
            <div class="kpi-label">Total combustible</div>
            <div class="kpi-value">${escapeHtml(formatMoney(fuelCost, currency, dateFormat))}</div>
          </div>
          <div class="card">
            <div class="kpi-label">Total acumulado</div>
            <div class="kpi-value">${escapeHtml(formatMoney(completedServicesCost + fuelCost, currency, dateFormat))}</div>
          </div>
        </section>

        <section class="card">
          <h2 style="margin:0 0 0.75rem;font-size:1.15rem;">Historial del vehículo</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                  <th>Odómetro</th>
                  <th>Costo</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </section>
      `;
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(slot, {
        title: 'Error al cargar ficha del vehículo',
        message: err.message,
        onRetry: () => this.render()
      });
    }
  }

  destroy() {
    this.destroyed = true;
    this.container.removeEventListener('click', this._onBack);
    this.container.innerHTML = '';
  }
}
