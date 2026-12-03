import { dbService } from '../storage/dbService.js';
import { prefsStorage } from '../storage/prefsStorage.js';

export const BACKUP_SCHEMA_VERSION = 1;

export function buildBackupPayload(snapshot) {
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    app: 'vehicle-maintenance',
    exportedAt: new Date().toISOString().slice(0, 19),
    preferences: {
      theme: snapshot.preferences.theme,
      distanceUnit: snapshot.preferences.distanceUnit,
      currency: snapshot.preferences.currency,
      dateFormat: snapshot.preferences.dateFormat
    },
    data: {
      vehicles: snapshot.vehicles || [],
      services: snapshot.services || [],
      parts: snapshot.parts || [],
      fuelLogs: snapshot.fuelLogs || []
    }
  };
}

export function validateBackupStructure(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'El archivo no contiene un objeto JSON válido.' };
  }
  if (payload.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versión de esquema no soportada (${String(payload.schemaVersion)}). Se requiere schemaVersion ${BACKUP_SCHEMA_VERSION}.`
    };
  }
  if (payload.app !== 'vehicle-maintenance') {
    return { ok: false, error: 'El identificador de aplicación del respaldo no corresponde a este sistema.' };
  }
  if (!payload.data || typeof payload.data !== 'object') {
    return { ok: false, error: 'Falta la sección "data" en el archivo de respaldo.' };
  }

  const { vehicles, services, parts, fuelLogs } = payload.data;
  if (![vehicles, services, parts, fuelLogs].every(Array.isArray)) {
    return { ok: false, error: 'Las colecciones vehicles, services, parts y fuelLogs deben ser arreglos.' };
  }

  const vehicleIds = new Set();
  for (const v of vehicles) {
    if (!Number.isInteger(v.id) || v.id <= 0 || typeof v.alias !== 'string' || !v.alias.trim()) {
      return { ok: false, error: 'Estructura inválida en uno o más vehículos del respaldo.' };
    }
    vehicleIds.add(v.id);
  }

  const partIds = new Set();
  for (const p of parts) {
    if (!Number.isInteger(p.id) || p.id <= 0 || typeof p.name !== 'string' || !p.name.trim()) {
      return { ok: false, error: 'Estructura inválida en uno o más repuestos del respaldo.' };
    }
    if (p.vehicleId != null && !vehicleIds.has(Number(p.vehicleId))) {
      return {
        ok: false,
        error: `Integridad rota: el repuesto "${p.name}" referencia al vehículo #${p.vehicleId} inexistente.`
      };
    }
    partIds.add(p.id);
  }

  for (const s of services) {
    if (!Number.isInteger(s.id) || s.id <= 0 || !vehicleIds.has(Number(s.vehicleId))) {
      return {
        ok: false,
        error: `Integridad rota: el servicio #${s.id} referencia a un vehículo inexistente.`
      };
    }
    for (const pid of s.partIds || []) {
      if (!partIds.has(Number(pid))) {
        return {
          ok: false,
          error: `Integridad rota: el servicio #${s.id} referencia al repuesto #${pid} inexistente.`
        };
      }
    }
  }

  for (const f of fuelLogs) {
    if (!Number.isInteger(f.id) || f.id <= 0 || !vehicleIds.has(Number(f.vehicleId))) {
      return {
        ok: false,
        error: `Integridad rota: la carga de combustible #${f.id} referencia a un vehículo inexistente.`
      };
    }
  }

  return {
    ok: true,
    summary: {
      vehiclesCount: vehicles.length,
      servicesCount: services.length,
      partsCount: parts.length,
      fuelLogsCount: fuelLogs.length,
      hasPreferences: Boolean(payload.preferences && typeof payload.preferences === 'object')
    }
  };
}

export async function restoreBackup(payload, { applyPreferences = false } = {}) {
  const check = validateBackupStructure(payload);
  if (!check.ok) {
    throw new Error(check.error);
  }
  await dbService.replaceAllFromBackup(payload.data);
  if (applyPreferences && payload.preferences) {
    prefsStorage.applyImportedPrefs(payload.preferences);
  }
  return check.summary;
}
