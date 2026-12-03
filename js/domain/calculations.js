import { roundMoney } from './formatters.js';

export function sortByDateDescThenCreated(a, b) {
  const dA = String(a.date || '');
  const dB = String(b.date || '');
  if (dB !== dA) return dB.localeCompare(dA);
  const cA = String(a.createdAt || '');
  const cB = String(b.createdAt || '');
  return cB.localeCompare(cA);
}

export function getAllReferencedPartIdsSet(services) {
  const set = new Set();
  for (const s of services || []) {
    if (Array.isArray(s.partIds)) {
      s.partIds.forEach((id) => set.add(Number(id)));
    }
  }
  return set;
}

export function calculateServiceCost(service, partsMap) {
  if (!service || service.status !== 'completed') return 0;
  const tasksSum = (service.tasks || []).reduce((acc, t) => acc + (Number(t.cost) || 0), 0);
  const labor = Number(service.laborCost) || 0;
  const uniqueIds = Array.from(new Set((service.partIds || []).map(Number)));
  const partsSum = uniqueIds.reduce((acc, pId) => {
    const part = partsMap.get(pId);
    return acc + (part ? Number(part.totalCost) || 0 : 0);
  }, 0);
  return roundMoney(tasksSum + labor + partsSum);
}

export function calculateServicePartsCost(service, partsMap) {
  if (!service || service.status !== 'completed') return 0;
  const uniqueIds = Array.from(new Set((service.partIds || []).map(Number)));
  const sum = uniqueIds.reduce((acc, pId) => {
    const part = partsMap.get(pId);
    return acc + (part ? Number(part.totalCost) || 0 : 0);
  }, 0);
  return roundMoney(sum);
}

export function recalculateVehicleOdometer(vehicle, services, fuelLogs) {
  let maxOdo = Number(vehicle.odometer) || 0;
  for (const s of services) {
    if (Number(s.vehicleId) === Number(vehicle.id) && Number(s.odometer) > maxOdo) {
      maxOdo = Number(s.odometer);
    }
  }
  for (const f of fuelLogs) {
    if (Number(f.vehicleId) === Number(vehicle.id) && Number(f.odometer) > maxOdo) {
      maxOdo = Number(f.odometer);
    }
  }
  return maxOdo;
}

export function calculateFuelEfficiencySeries(vehicleFuelLogs) {
  const sorted = [...(vehicleFuelLogs || [])].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return Number(a.odometer) - Number(b.odometer);
  });

  const points = [];
  let lastFullIndex = -1;

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i];
    if (current.fullTank) {
      if (lastFullIndex !== -1) {
        const prevFull = sorted[lastFullIndex];
        const kmDiff = Number(current.odometer) - Number(prevFull.odometer);
        let litersSum = 0;
        
        for (let j = lastFullIndex; j <= i; j++) {
          litersSum += Number(sorted[j].liters) || 0;
        }
        
        if (litersSum > 0 && kmDiff >= 0) {
          points.push({
            logId: current.id,
            date: current.date,
            odometer: Number(current.odometer),
            kmPerLiter: kmDiff / litersSum
          });
        }
      }
      lastFullIndex = i;
    }
  }

  return points;
}

export function getPeriodBounds(period, customStart = '', customEnd = '', now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();

  if (period === 'quarter') {
    const qStartMonth = Math.floor(month / 3) * 3;
    return {
      start: new Date(year, qStartMonth, 1, 0, 0, 0),
      end: new Date(year, qStartMonth + 3, 0, 23, 59, 59)
    };
  }

  if (period === 'year') {
    return {
      start: new Date(year, 0, 1, 0, 0, 0),
      end: new Date(year, 11, 31, 23, 59, 59)
    };
  }

  if (period === 'custom' && customStart && customEnd) {
    const start = new Date(`${customStart}T00:00:00`);
    const end = new Date(`${customEnd}T23:59:59`);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      return { start, end };
    }
  }

  return {
    start: new Date(year, month, 1, 0, 0, 0),
    end: new Date(year, month + 1, 0, 23, 59, 59)
  };
}

function isWithinRange(isoDate, start, end) {
  if (!isoDate) return false;
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return false;
  return dt >= start && dt <= end;
}

export function buildDashboardMetrics({ vehicles, services, parts, fuelLogs, filterState }) {
  const { start, end } = getPeriodBounds(
    filterState.period,
    filterState.customStart,
    filterState.customEnd
  );
  const vFilter = filterState.vehicleId;
  const matchesVehicle = (vId) => vFilter === 'all' || Number(vId) === Number(vFilter);

  const partsMap = new Map((parts || []).map((p) => [Number(p.id), p]));

  const periodCompletedServices = (services || []).filter(
    (s) => s.status === 'completed' && matchesVehicle(s.vehicleId) && isWithinRange(s.date, start, end)
  );

  const periodFuelLogs = (fuelLogs || []).filter(
    (f) => matchesVehicle(f.vehicleId) && isWithinRange(f.date, start, end)
  );

  let maintenanceSpend = 0;
  let repairSpend = 0;
  let associatedPartsSpend = 0;

  for (const s of periodCompletedServices) {
    const cost = calculateServiceCost(s, partsMap);
    associatedPartsSpend += calculateServicePartsCost(s, partsMap);
    if (s.type === 'repair') {
      repairSpend += cost;
    } else {
      maintenanceSpend += cost;
    }
  }

  const fuelSpend = periodFuelLogs.reduce((acc, f) => acc + (Number(f.totalCost) || 0), 0);
  const totalSpend = roundMoney(maintenanceSpend + repairSpend + fuelSpend);
  maintenanceSpend = roundMoney(maintenanceSpend);
  repairSpend = roundMoney(repairSpend);
  associatedPartsSpend = roundMoney(associatedPartsSpend);

  const referencedIds = getAllReferencedPartIdsSet(services);
  const pendingParts = (parts || []).filter(
    (p) =>
      !referencedIds.has(Number(p.id)) &&
      (vFilter === 'all' || !p.vehicleId || Number(p.vehicleId) === Number(vFilter))
  );
  const pendingPartsTotal = roundMoney(
    pendingParts.reduce((acc, p) => acc + (Number(p.totalCost) || 0), 0)
  );

  const readings = [];
  for (const s of services || []) {
    if (matchesVehicle(s.vehicleId) && s.date && Number.isFinite(Number(s.odometer))) {
      readings.push({ date: s.date, odo: Number(s.odometer) });
    }
  }
  for (const f of fuelLogs || []) {
    if (matchesVehicle(f.vehicleId) && f.date && Number.isFinite(Number(f.odometer))) {
      readings.push({ date: f.date, odo: Number(f.odometer) });
    }
  }
  readings.sort((a, b) => a.date.localeCompare(b.date));

  const inPeriodReadings = readings.filter((r) => isWithinRange(r.date, start, end));
  const beforePeriodReadings = readings.filter((r) => new Date(r.date) < start);

  let kmTraveled = null;
  if (inPeriodReadings.length >= 1 && beforePeriodReadings.length >= 1) {
    const lastIn = inPeriodReadings[inPeriodReadings.length - 1].odo;
    const lastBefore = beforePeriodReadings[beforePeriodReadings.length - 1].odo;
    const diff = lastIn - lastBefore;
    if (diff > 0) kmTraveled = diff;
  }

  if (kmTraveled !== null && kmTraveled < 0) {
    kmTraveled = null;
  }

  const costPerKm = kmTraveled !== null && kmTraveled > 0
    ? roundMoney(totalSpend / kmTraveled)
    : null;

  const spendByVehicle = new Map();
  for (const v of vehicles || []) {
    spendByVehicle.set(Number(v.id), { vehicle: v, spend: 0, serviceCount: 0 });
  }
  for (const s of (services || []).filter((x) => x.status === 'completed' && isWithinRange(x.date, start, end))) {
    const entry = spendByVehicle.get(Number(s.vehicleId));
    if (entry) {
      entry.spend = roundMoney(entry.spend + calculateServiceCost(s, partsMap));
      entry.serviceCount += 1;
    }
  }
  for (const f of (fuelLogs || []).filter((x) => isWithinRange(x.date, start, end))) {
    const entry = spendByVehicle.get(Number(f.vehicleId));
    if (entry) {
      entry.spend = roundMoney(entry.spend + (Number(f.totalCost) || 0));
    }
  }

  let topVehicle = null;
  for (const entry of spendByVehicle.values()) {
    if (entry.spend <= 0) continue;
    if (!topVehicle) {
      topVehicle = entry;
    } else if (entry.spend > topVehicle.spend) {
      topVehicle = entry;
    } else if (entry.spend === topVehicle.spend) {
      if (String(entry.vehicle.alias).localeCompare(String(topVehicle.vehicle.alias), 'es') < 0) {
        topVehicle = entry;
      }
    }
  }

  const unifiedRecent = [
    ...(services || [])
      .filter((s) => matchesVehicle(s.vehicleId))
      .map((s) => ({
        kind: 'service',
        id: s.id,
        vehicleId: s.vehicleId,
        date: s.date,
        createdAt: s.createdAt,
        status: s.status,
        title: s.type === 'repair' ? 'Reparación' : 'Mantenimiento',
        subtitle: s.description || s.category || 'Servicio',
        odometer: s.odometer,
        amount: s.status === 'completed' ? calculateServiceCost(s, partsMap) : 0
      })),
    ...(fuelLogs || [])
      .filter((f) => matchesVehicle(f.vehicleId))
      .map((f) => ({
        kind: 'fuel',
        id: f.id,
        vehicleId: f.vehicleId,
        date: f.date,
        createdAt: f.createdAt,
        status: 'completed',
        title: 'Combustible',
        subtitle: f.station || `${f.liters} L (${f.fullTank ? 'Tanque lleno' : 'Parcial'})`,
        odometer: f.odometer,
        amount: roundMoney(f.totalCost)
      }))
  ]
    .sort(sortByDateDescThenCreated)
    .slice(0, 5);

  return {
    totalSpend,
    maintenanceSpend,
    repairSpend,
    fuelSpend: roundMoney(fuelSpend),
    associatedPartsSpend,
    pendingPartsTotal,
    kmTraveled,
    costPerKm,
    topVehicle,
    recentRecords: unifiedRecent,
    periodCompletedServices,
    periodFuelLogs,
    vehicleComparison: Array.from(spendByVehicle.values())
  };
}
