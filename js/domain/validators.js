import { displayUnitToKm, formatDistance, roundMoney, toLocalIsoMinute } from './formatters.js';

// Acepta solo números finitos >= 0 con como máximo 2 decimales REALES.
// Antes: 10.123 pasaba (Math.round(10.123*100)/100 === Number(10.123.toFixed(2)) → true)
// Ahora: 10.123 se rechaza porque |10.123 - 10.12| > 1e-9
function isValidTwoDecimals(num) {
  if (typeof num !== 'number' || !Number.isFinite(num) || num < 0) return false;
  const rounded = Math.round(num * 100) / 100;
  return Math.abs(num - rounded) < 1e-9;
}

// Odómetro: entero no negativo, tope de seguridad.
function isValidOdometerKm(odoKm) {
  return Number.isInteger(odoKm) && odoKm >= 0 && odoKm <= 9999999;
}

export function validateVehicle(input, { vehicles = [], currentVehicle = null, distanceUnit = 'km' }) {
  const errors = {};
  const alias = (input.alias || '').trim();
  const make = (input.make || '').trim();
  const model = (input.model || '').trim();
  const year = Number(input.year);
  const plate = (input.plate || '').trim().toUpperCase();
  const maxYear = new Date().getFullYear() + 1;

  if (alias.length < 1 || alias.length > 40) {
    errors.alias = 'El alias es obligatorio y debe tener entre 1 y 40 caracteres.';
  }
  if (make.length < 1 || make.length > 40) {
    errors.make = 'La marca es obligatoria y debe tener entre 1 y 40 caracteres.';
  }
  if (model.length < 1 || model.length > 40) {
    errors.model = 'El modelo es obligatorio y debe tener entre 1 y 40 caracteres.';
  }
  if (!Number.isInteger(year) || year < 1950 || year > maxYear) {
    errors.year = `El año debe ser un entero entre 1950 y ${maxYear}.`;
  }
  if (plate) {
    if (!/^[A-Z0-9-]{1,12}$/.test(plate)) {
      errors.plate = 'La placa debe tener hasta 12 caracteres alfanuméricos.';
    } else {
      const duplicateActive = vehicles.some(
        (v) => v.active && v.id !== currentVehicle?.id && (v.plate || '').toUpperCase() === plate
      );
      if (duplicateActive) {
        errors.plate = 'Ya existe un vehículo activo con esa placa.';
      }
    }
  }

  const rawOdo = Number(input.odometer);
  if (!Number.isFinite(rawOdo) || rawOdo < 0) {
    errors.odometer = 'El odómetro debe ser un número mayor o igual a 0.';
  } else {
    const odoKm = displayUnitToKm(rawOdo, distanceUnit);
    if (!isValidOdometerKm(odoKm)) {
      errors.odometer = `El odómetro debe ser un entero entre ${formatDistance(0, distanceUnit)} y ${formatDistance(9999999, distanceUnit)}.`;
    } else if (currentVehicle && odoKm < currentVehicle.odometer) {
      errors.odometer = `El odómetro no puede ser menor al actual (${formatDistance(currentVehicle.odometer, distanceUnit)}).`;
    }
  }

  return errors;
}

export function validateService(input, { vehicle = null, isEdit = false, currentService = null, distanceUnit = 'km' }) {
  const errors = {};
  const nowIso = toLocalIsoMinute();

  if (!input.vehicleId) {
    errors.vehicleId = 'Debes seleccionar un vehículo.';
  }
  if (!input.date) {
    errors.date = 'La fecha del servicio es obligatoria.';
  } else if (input.status !== 'pending' && input.date > nowIso) {
    errors.date = 'La fecha no puede ser futura salvo que el servicio quede pendiente.';
  }

  const rawOdo = Number(input.odometer);
  const odoKm = displayUnitToKm(rawOdo, distanceUnit);
  if (!Number.isFinite(rawOdo) || rawOdo < 0 || !isValidOdometerKm(odoKm)) {
    errors.odometer = 'El odómetro debe ser un entero válido no negativo.';
  } else if (vehicle) {
    const minAllowed = isEdit && currentService && currentService.odometer === odoKm
      ? odoKm
      : vehicle.odometer;
    if (odoKm < minAllowed) {
      errors.odometer = `El odómetro no puede ser menor al actual (${formatDistance(vehicle.odometer, distanceUnit)}).`;
    }
  }

  const tasks = Array.isArray(input.tasks) ? input.tasks : [];
  const description = (input.description || '').trim();
  if (tasks.length === 0 && !description) {
    errors.content = 'Debes agregar al menos una tarea o escribir una descripción.';
  }

  for (const t of tasks) {
    const tCost = Number(t.cost ?? 0);
    if (!isValidTwoDecimals(tCost)) {
      errors.content = 'El costo de cada tarea debe ser >= 0 con hasta dos decimales.';
      break;
    }
  }

  const laborCost = Number(input.laborCost ?? 0);
  if (!isValidTwoDecimals(laborCost)) {
    errors.laborCost = 'La mano de obra debe ser >= 0 con hasta dos decimales.';
  }

  return errors;
}

export function validatePart(input) {
  const errors = {};
  const name = (input.name || '').trim();
  const qty = Number(input.quantity);
  const unitCost = Number(input.unitCost);
  const totalCost = input.totalCost === '' || input.totalCost == null
    ? roundMoney(qty * unitCost)
    : Number(input.totalCost);
  const todayIso = toLocalIsoMinute().slice(0, 10);

  if (name.length < 1 || name.length > 60) {
    errors.name = 'El nombre debe tener entre 1 y 60 caracteres.';
  }
  if (!Number.isInteger(qty) || qty < 1) {
    errors.quantity = 'La cantidad debe ser un entero mayor o igual a 1.';
  }
  if (!isValidTwoDecimals(unitCost)) {
    errors.unitCost = 'El costo unitario debe ser >= 0 con hasta dos decimales.';
  }
  if (!isValidTwoDecimals(totalCost)) {
    errors.totalCost = 'El costo total debe ser >= 0 con hasta dos decimales.';
  }
  if (!input.date) {
    errors.date = 'La fecha es obligatoria.';
  } else if (input.date.slice(0, 10) > todayIso) {
    errors.date = 'La fecha no puede ser posterior a hoy.';
  }

  return errors;
}

export function validateFuelLog(input, { vehicle = null, isEdit = false, currentLog = null, distanceUnit = 'km' }) {
  const errors = {};
  const nowIso = toLocalIsoMinute();

  if (!input.vehicleId) {
    errors.vehicleId = 'Debes seleccionar un vehículo.';
  }
  if (!input.date) {
    errors.date = 'La fecha es obligatoria.';
  } else if (input.date > nowIso) {
    errors.date = 'La fecha de carga no puede ser futura.';
  }

  const rawOdo = Number(input.odometer);
  const odoKm = displayUnitToKm(rawOdo, distanceUnit);
  if (!Number.isFinite(rawOdo) || rawOdo < 0 || !isValidOdometerKm(odoKm)) {
    errors.odometer = 'El odómetro debe ser un entero válido no negativo.';
  } else if (vehicle) {
    const minAllowed = isEdit && currentLog && currentLog.odometer === odoKm
      ? odoKm
      : vehicle.odometer;
    if (odoKm < minAllowed) {
      errors.odometer = `El odómetro no puede ser menor al actual (${formatDistance(vehicle.odometer, distanceUnit)}).`;
    }
  }

  const liters = Number(input.liters);
  if (!Number.isFinite(liters) || liters <= 0 || liters > 500) {
    errors.liters = 'Los litros deben ser mayor a 0 y menor o igual a 500.';
  }

  const pricePerLiter = Number(input.pricePerLiter);
  if (!isValidTwoDecimals(pricePerLiter)) {
    errors.pricePerLiter = 'El precio por litro debe ser >= 0 con hasta dos decimales.';
  }

  const totalCost = input.totalCost === '' || input.totalCost == null
    ? roundMoney(liters * pricePerLiter)
    : Number(input.totalCost);
  if (!isValidTwoDecimals(totalCost)) {
    errors.totalCost = 'El costo total debe ser >= 0 con hasta dos decimales.';
  }

  return errors;
}