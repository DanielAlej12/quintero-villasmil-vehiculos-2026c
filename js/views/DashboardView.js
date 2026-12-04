import { buildDashboardMetrics, calculateFuelEfficiencySeries, getPeriodBounds } from '../domain/calculations.js';
import { escapeHtml, formatDateTime, formatDistance, formatMoney, roundMoney } from '../domain/formatters.js';
import { LoadingState } from '../components/LoadingState.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorState } from '../components/ErrorState.js';
import { ChartCard } from '../components/ChartCard.js';

export class DashboardView {
  constructor(container, context) {
    this.container = container;
    this.ctx = context;
    this.charts = [];
    this.destroyed = false;
    this.filters = { ...this.ctx.prefs.dashboardFilters };
    this._onChange = (e) => this.handleFilterChange(e);
    this.render();
  }

  handleFilterChange(e) {
    const periodEl = this.container.querySelector('[data-dash-period]');
    const vehicleEl = this.container.querySelector('[data-dash-vehicle]');
    const startEl = this.container.querySelector('[data-dash-start]');
    const endEl = this.container.querySelector('[data-dash-end]');

    if (!periodEl || !vehicleEl) return;

    this.filters = {
      period: periodEl.value,
      vehicleId: vehicleEl.value,
      customStart: startEl ? startEl.value : this.filters.customStart,
      customEnd: endEl ? endEl.value : this.filters.customEnd
    };

    this.ctx.onUpdateDashboardFilters(this.filters);
    this.loadData();
  }

  async render() {
    this.container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">Resumen (Dashboard)</h1>
        <div class="actions-row" style="margin-top:0;">
          <a class="btn btn-primary" href="#vehicles">Gestionar vehículos</a>
          <a class="btn" href="#services">Nuevo servicio</a>
        </div>
      </div>
      <div data-dash-filters></div>
      <div data-dash-content></div>
    `;

    this.container.addEventListener('change', this._onChange);
    await this.loadData();
  }

  renderFilters(vehicles) {
    const filtersSlot = this.container.querySelector('[data-dash-filters]');
    if (!filtersSlot) return;

    const vehicleOpts = [
      '<option value="all">Todos los vehículos</option>',
      ...vehicles.map((v) => `<option value="${v.id}" ${String(this.filters.vehicleId) === String(v.id) ? 'selected' : ''}>${escapeHtml(v.alias)}</option>`)
    ].join('');

    const customInputs = this.filters.period === 'custom'
      ? `
        <div class="field-group" style="margin-bottom:0;">
          <label for="dash-start">Desde</label>
          <input id="dash-start" type="date" value="${escapeHtml(this.filters.customStart)}" data-dash-start />
        </div>
        <div class="field-group" style="margin-bottom:0;">
          <label for="dash-end">Hasta</label>
          <input id="dash-end" type="date" value="${escapeHtml(this.filters.customEnd)}" data-dash-end />
        </div>
      `
      : '';

    filtersSlot.innerHTML = `
      <div class="card filter-bar">
        <div class="field-group" style="margin-bottom:0;">
          <label for="dash-period">Período</label>
          <select id="dash-period" data-dash-period>
            <option value="month" ${this.filters.period === 'month' ? 'selected' : ''}>Mes en curso</option>
            <option value="quarter" ${this.filters.period === 'quarter' ? 'selected' : ''}>Trimestre calendario</option>
            <option value="year" ${this.filters.period === 'year' ? 'selected' : ''}>Año en curso</option>
            <option value="custom" ${this.filters.period === 'custom' ? 'selected' : ''}>Rango personalizado</option>
          </select>
        </div>
        <div class="field-group" style="margin-bottom:0;">
          <label for="dash-vehicle">Vehículo</label>
          <select id="dash-vehicle" data-dash-vehicle>${vehicleOpts}</select>
        </div>
        ${customInputs}
      </div>
    `;
  }

  destroyCharts() {
    this.charts.forEach((c) => c.destroy());
    this.charts = [];
  }

  async loadData() {
    const contentSlot = this.container.querySelector('[data-dash-content]');
    if (!contentSlot) return;

    this.destroyCharts();
    const loader = new LoadingState(contentSlot, { rows: 3 });

    try {
      const [vehicles, services, parts, fuelLogs] = await Promise.all([
        this.ctx.db.getAll('vehicles'),
        this.ctx.db.getAll('services'),
        this.ctx.db.getAll('parts'),
        this.ctx.db.getAll('fuelLogs')
      ]);

      if (this.destroyed) return;
      await new Promise(resolve => setTimeout(resolve, 1000));
      loader.destroy();

      this.renderFilters(vehicles);

      if (vehicles.length === 0) {
        new EmptyState(contentSlot, {
          title: 'Aún no tienes vehículos registrados',
          message: 'Agrega tu primer vehículo para comenzar a controlar mantenimientos, repuestos, combustible y gastos.',
          actionLabel: 'Agregar vehículo',
          onAction: () => this.ctx.router.navigate('#vehicles')
        });
        return;
      }

      const metrics = buildDashboardMetrics({
        vehicles,
        services,
        parts,
        fuelLogs,
        filterState: this.filters
      });

      const { currency, distanceUnit, dateFormat } = this.ctx.prefs;
      const topVehicleText = metrics.topVehicle
        ? `${escapeHtml(metrics.topVehicle.vehicle.alias)} (${formatMoney(metrics.topVehicle.spend, currency, dateFormat)})`
        : '-';

      const recentRows = metrics.recentRecords.length
        ? metrics.recentRecords.map((r) => {
            const v = vehicles.find((item) => Number(item.id) === Number(r.vehicleId));
            const badgeClass = r.kind === 'fuel'
              ? 'badge-fuel'
              : (r.status === 'pending' ? 'badge-pending' : 'badge-completed');
            const statusText = r.kind === 'fuel'
              ? 'Combustible'
              : (r.status === 'pending' ? 'Pendiente' : 'Completado');

            return `
              <tr>
                <td data-label="Fecha">${escapeHtml(formatDateTime(r.date, dateFormat))}</td>
                <td data-label="Vehículo">${escapeHtml(v ? v.alias : `Vehículo #${r.vehicleId}`)}</td>
                <td data-label="Tipo">${escapeHtml(r.title)} · ${escapeHtml(statusText)}</td>
                <td data-label="Detalle">${escapeHtml(r.subtitle)}</td>
                <td data-label="Odómetro">${escapeHtml(formatDistance(r.odometer, distanceUnit, dateFormat))}</td>
                <td data-label="Importe">${escapeHtml(formatMoney(r.amount, currency, dateFormat))}</td>
              </tr>
            `;
          }).join('')
        : '<tr><td colspan="6">Sin registros recientes.</td></tr>';

      contentSlot.innerHTML = `
        <section class="grid-kpis" aria-label="Indicadores principales">
          <article class="card">
            <div class="kpi-label">Gasto total del período</div>
            <div class="kpi-value">${escapeHtml(formatMoney(metrics.totalSpend, currency, dateFormat))}</div>
          </article>
          <article class="card">
            <div class="kpi-label">Mantenimiento</div>
            <div class="kpi-value">${escapeHtml(formatMoney(metrics.maintenanceSpend, currency, dateFormat))}</div>
          </article>
          <article class="card">
            <div class="kpi-label">Reparación</div>
            <div class="kpi-value">${escapeHtml(formatMoney(metrics.repairSpend, currency, dateFormat))}</div>
          </article>
          <article class="card">
            <div class="kpi-label">Combustible</div>
            <div class="kpi-value">${escapeHtml(formatMoney(metrics.fuelSpend, currency, dateFormat))}</div>
          </article>
          <article class="card">
            <div class="kpi-label">Kilómetros recorridos</div>
            <div class="kpi-value">${metrics.kmTraveled !== null ? escapeHtml(formatDistance(metrics.kmTraveled, distanceUnit, dateFormat)) : '-'}</div>
          </article>
          <article class="card">
            <div class="kpi-label">Costo por kilómetro</div>
            <div class="kpi-value">${metrics.costPerKm !== null ? escapeHtml(formatMoney(metrics.costPerKm, currency, dateFormat)) : '-'}</div>
          </article>
          <article class="card">
            <div class="kpi-label">Repuestos pendientes (informativo)</div>
            <div class="kpi-value">${escapeHtml(formatMoney(metrics.pendingPartsTotal, currency, dateFormat))}</div>
            <div style="font-size:0.78rem;color:var(--text-muted);">Asociados en servicios: ${escapeHtml(formatMoney(metrics.associatedPartsSpend, currency, dateFormat))}</div>
          </article>
          <article class="card">
            <div class="kpi-label">Mayor gasto del período</div>
            <div class="kpi-value" style="font-size:1.05rem;">${topVehicleText}</div>
          </article>
        </section>

        <section class="grid-charts" aria-label="Gráficos estadísticos">
          <div data-chart-g1></div>
          <div data-chart-g2></div>
          <div data-chart-g3></div>
          <div data-chart-g4></div>
          <div data-chart-g5></div>
        </section>

        <section class="card">
          <h2 style="margin:0 0 0.75rem;font-size:1.15rem;">Últimos 5 registros</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Vehículo</th>
                  <th>Tipo / Estado</th>
                  <th>Detalle</th>
                  <th>Odómetro</th>
                  <th>Importe</th>
                </tr>
              </thead>
              <tbody>${recentRows}</tbody>
            </table>
          </div>
        </section>
      `;

      this.renderCharts(vehicles, services, parts, fuelLogs, metrics);
    } catch (err) {
      if (this.destroyed) return;
      loader.destroy();
      new ErrorState(contentSlot, {
        title: 'No se pudo cargar el Resumen',
        message: err.message || 'Error al consultar IndexedDB.',
        onRetry: () => this.loadData()
      });
    }
  }

  renderCharts(vehicles, services, parts, fuelLogs, metrics) {
    const partsMap = new Map((parts || []).map((p) => [Number(p.id), p]));
    const { start, end } = getPeriodBounds(this.filters.period, this.filters.customStart, this.filters.customEnd);

    // Color dinámico según el tema actual
    const isDark = this.ctx.prefs.theme === 'dark';
    const tickColor = isDark ? '#e2e8f0' : '#161a1f';
    const gridColor = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';

    const monthBuckets = new Map();
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      monthBuckets.set(key, {
        label: cursor.toLocaleDateString(this.ctx.prefs.dateFormat, { month: 'short', year: '2-digit' }),
        maint: 0,
        repair: 0,
        fuel: 0,
        spend: 0,
        readings: []
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }

    for (const s of metrics.periodCompletedServices) {
      const key = String(s.date || '').slice(0, 7);
      const b = monthBuckets.get(key);
      if (b) {
        const cost = roundMoney(s.tasks?.reduce((a, t) => a + (Number(t.cost) || 0), 0) + (Number(s.laborCost) || 0) + (s.partIds || []).reduce((a, id) => a + (Number(partsMap.get(Number(id))?.totalCost) || 0), 0));
        if (s.type === 'repair') b.repair = roundMoney(b.repair + cost);
        else b.maint = roundMoney(b.maint + cost);
        b.spend = roundMoney(b.spend + cost);
      }
    }

    for (const f of metrics.periodFuelLogs) {
      const key = String(f.date || '').slice(0, 7);
      const b = monthBuckets.get(key);
      if (b) {
        const cost = Number(f.totalCost) || 0;
        b.fuel = roundMoney(b.fuel + cost);
        b.spend = roundMoney(b.spend + cost);
      }
    }

    const vFilter = this.filters.vehicleId;
    const matchesVehicle = (vId) => vFilter === 'all' || Number(vId) === Number(vFilter);
    for (const s of services) {
      if (matchesVehicle(s.vehicleId) && s.date && Number.isFinite(Number(s.odometer))) {
        const key = String(s.date).slice(0, 7);
        if (monthBuckets.has(key)) monthBuckets.get(key).readings.push({ date: s.date, odo: Number(s.odometer) });
      }
    }
    for (const f of fuelLogs) {
      if (matchesVehicle(f.vehicleId) && f.date && Number.isFinite(Number(f.odometer))) {
        const key = String(f.date).slice(0, 7);
        if (monthBuckets.has(key)) monthBuckets.get(key).readings.push({ date: f.date, odo: Number(f.odometer) });
      }
    }

    const monthEntries = Array.from(monthBuckets.values());
    const monthLabels = monthEntries.map((m) => m.label);

    // G-01
    const g1 = new ChartCard(this.container.querySelector('[data-chart-g1]'), {
      title: 'G-01 · Gasto mensual por tipo',
      subtitle: 'Mantenimiento, reparación y combustible (repuestos incluidos en servicios).'
    });
    const hasG1 = monthEntries.some((m) => m.maint > 0 || m.repair > 0 || m.fuel > 0);
    g1.setChart({
      type: 'bar',
      data: {
        labels: monthLabels,
        datasets: [
          { label: 'Mantenimiento', data: monthEntries.map((m) => m.maint), backgroundColor: '#0f4c81' },
          { label: 'Reparación', data: monthEntries.map((m) => m.repair), backgroundColor: '#b91c1c' },
          { label: 'Combustible', data: monthEntries.map((m) => m.fuel), backgroundColor: '#0284c7' }
        ]
      },
      options: { 
        plugins: {
          legend: { labels: { color: tickColor } }
        },
        scales: { 
          x: { 
            stacked: true,
            ticks: { color: tickColor },
            grid: { color: gridColor }
          }, 
          y: { 
            stacked: true, 
            beginAtZero: true,
            ticks: { color: tickColor },
            grid: { color: gridColor }
          } 
        } 
      }
    }, hasG1);
    this.charts.push(g1);

    // G-02
    const catTotals = new Map();
    for (const s of metrics.periodCompletedServices) {
      const cat = s.category || 'General';
      const cost = roundMoney((s.tasks || []).reduce((a, t) => a + (Number(t.cost) || 0), 0) + (Number(s.laborCost) || 0) + (s.partIds || []).reduce((a, id) => a + (Number(partsMap.get(Number(id))?.totalCost) || 0), 0));
      catTotals.set(cat, roundMoney((catTotals.get(cat) || 0) + cost));
    }
    const g2 = new ChartCard(this.container.querySelector('[data-chart-g2]'), {
      title: 'G-02 · Distribución por categoría',
      subtitle: 'Porcentaje del gasto en servicios completados según categoría.'
    });
    const catEntries = Array.from(catTotals.entries()).filter(([, v]) => v > 0);
    g2.setChart({
      type: 'doughnut',
      data: {
        labels: catEntries.map(([k]) => k),
        datasets: [{ label: 'Categoría', data: catEntries.map(([, v]) => v) }]
      },
      options: {
        plugins: {
          legend: { labels: { color: tickColor } }
        }
      }
    }, catEntries.length > 0);
    this.charts.push(g2);

    // G-03
    const targetVehicleId = vFilter !== 'all' ? Number(vFilter) : (vehicles[0]?.id ? Number(vehicles[0].id) : null);
    const vehicleFuel = targetVehicleId
      ? fuelLogs.filter((f) => Number(f.vehicleId) === targetVehicleId)
      : [];
    const effSeries = calculateFuelEfficiencySeries(vehicleFuel);
    const g3 = new ChartCard(this.container.querySelector('[data-chart-g3]'), {
      title: 'G-03 · Rendimiento de combustible',
      subtitle: 'Evolución de km/L entre cargas llenas.'
    });
    g3.setChart({
      type: 'line',
      data: {
        labels: effSeries.map((pt, i) => `Carga #${i + 2}`),
        datasets: [{
          label: 'km/L',
          data: effSeries.map((pt) => Number(pt.kmPerLiter.toFixed(2))),
          borderColor: '#15803d'
        }]
      },
      options: {
        plugins: {
          legend: { labels: { color: tickColor } }
        },
        scales: {
          x: {
            ticks: { color: tickColor },
            grid: { color: gridColor }
          },
          y: {
            beginAtZero: true,
            ticks: { color: tickColor },
            grid: { color: gridColor }
          }
        }
      }
    }, effSeries.length > 0);
    this.charts.push(g3);

    // G-04
    const cpkLabels = [];
    const cpkValues = [];
    for (const m of monthEntries) {
      const sortedR = [...m.readings].sort((a, b) => a.date.localeCompare(b.date));
      if (sortedR.length >= 2) {
        const kmDiff = sortedR[sortedR.length - 1].odo - sortedR[0].odo;
        if (kmDiff > 0 && m.spend > 0) {
          cpkLabels.push(m.label);
          cpkValues.push(roundMoney(m.spend / kmDiff));
        }
      }
    }
    const g4 = new ChartCard(this.container.querySelector('[data-chart-g4]'), {
      title: 'G-04 · Costo por kilómetro',
      subtitle: 'Costo por km en meses con lecturas suficientes.'
    });
    g4.setChart({
      type: 'line',
      data: {
        labels: cpkLabels,
        datasets: [{ label: 'Costo / km', data: cpkValues, borderColor: '#b45309' }]
      },
      options: {
        plugins: {
          legend: { labels: { color: tickColor } }
        },
        scales: {
          x: {
            ticks: { color: tickColor },
            grid: { color: gridColor }
          },
          y: {
            beginAtZero: true,
            ticks: { color: tickColor },
            grid: { color: gridColor }
          }
        }
      }
    }, cpkValues.length > 0);
    this.charts.push(g4);

    // G-05
    const g5 = new ChartCard(this.container.querySelector('[data-chart-g5]'), {
      title: 'G-05 · Comparativa entre vehículos',
      subtitle: 'Gasto total y cantidad de servicios en el período.'
    });
    const hasG5 = metrics.vehicleComparison.some((x) => x.spend > 0 || x.serviceCount > 0);
    
    g5.setChart({
      type: 'bar',
      data: {
        labels: metrics.vehicleComparison.map((x) => x.vehicle.alias),
        datasets: [
          { 
            label: 'Gasto total', 
            data: metrics.vehicleComparison.map((x) => x.spend), 
            backgroundColor: '#0f4c81',
            yAxisID: 'y'
          },
          { 
            label: 'Servicios', 
            data: metrics.vehicleComparison.map((x) => x.serviceCount), 
            backgroundColor: '#0284c7',
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        plugins: {
          legend: { labels: { color: tickColor } }
        },
        scales: {
          x: {
            ticks: { color: tickColor },
            grid: { color: gridColor }
          },
          y: {
            type: 'linear',
            display: true,
            position: 'left',
            beginAtZero: true,
            ticks: { color: tickColor },
            grid: { color: gridColor }
          },
          y1: {
            type: 'linear',
            display: true,
            position: 'right',
            beginAtZero: true,
            grid: {
              drawOnChartArea: false
            },
            ticks: {
              stepSize: 1,
              color: tickColor
            }
          }
        }
      }
    }, hasG5);
    this.charts.push(g5);
  }

  destroy() {
    this.destroyed = true;
    this.destroyCharts();
    this.container.removeEventListener('change', this._onChange);
    this.container.innerHTML = '';
  }
}