const DB_NAME = 'TranZitMotorDB';
const DB_VERSION = 1;

export class StorageError extends Error {
  constructor(code, message, cause = null) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
    this.cause = cause;
  }
}

let dbInstance = null;
let onVersionChangeCallback = null;

export function setOnVersionChange(cb) {
  onVersionChangeCallback = cb;
}

function wrapDbError(err, fallbackMsg = 'Error en operación de base de datos.') {
  if (err instanceof StorageError) return err;
  if (err?.name === 'QuotaExceededError') {
    return new StorageError(
      'QUOTA',
      'Espacio de almacenamiento agotado. Se recomienda exportar un respaldo JSON desde Ajustes.',
      err
    );
  }
  return new StorageError('TRANSACTION', err?.message || fallbackMsg, err);
}

export function openDatabase() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('vehicles')) {
        const vehicles = db.createObjectStore('vehicles', { keyPath: 'id', autoIncrement: true });
        vehicles.createIndex('alias', 'alias', { unique: false });
        vehicles.createIndex('type', 'type', { unique: false });
        vehicles.createIndex('fuelType', 'fuelType', { unique: false });
        vehicles.createIndex('active', 'active', { unique: false });
      }

      if (!db.objectStoreNames.contains('services')) {
        const services = db.createObjectStore('services', { keyPath: 'id', autoIncrement: true });
        services.createIndex('vehicleId', 'vehicleId', { unique: false });
        services.createIndex('date', 'date', { unique: false });
        services.createIndex('type', 'type', { unique: false });
        services.createIndex('category', 'category', { unique: false });
        services.createIndex('status', 'status', { unique: false });
        services.createIndex('partIds', 'partIds', { unique: false, multiEntry: true });
      }

      if (!db.objectStoreNames.contains('parts')) {
        const parts = db.createObjectStore('parts', { keyPath: 'id', autoIncrement: true });
        parts.createIndex('vehicleId', 'vehicleId', { unique: false });
        parts.createIndex('date', 'date', { unique: false });
        parts.createIndex('category', 'category', { unique: false });
      }

      if (!db.objectStoreNames.contains('fuelLogs')) {
        const fuelLogs = db.createObjectStore('fuelLogs', { keyPath: 'id', autoIncrement: true });
        fuelLogs.createIndex('vehicleId', 'vehicleId', { unique: false });
        fuelLogs.createIndex('date', 'date', { unique: false });
        fuelLogs.createIndex('fullTank', 'fullTank', { unique: false });
      }
    };

    request.onsuccess = () => {
      dbInstance = request.result;
      dbInstance.onversionchange = () => {
        if (typeof onVersionChangeCallback === 'function') {
          onVersionChangeCallback();
        }
      };
      resolve(dbInstance);
    };

    request.onerror = () => {
      reject(wrapDbError(request.error, 'No se pudo abrir IndexedDB.'));
    };

    request.onblocked = () => {
      reject(
        new StorageError(
          'BLOCKED',
          'Otra pestaña tiene una versión anterior abierta. Cierra o recarga las demás pestañas.'
        )
      );
    };
  });
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(wrapDbError(req.error));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(wrapDbError(tx.error, 'La transacción fue abortada.'));
    tx.onerror = () => reject(wrapDbError(tx.error, 'Error en la transacción.'));
  });
}

export const dbService = {
  async getAll(storeName) {
    const db = await openDatabase();
    const tx = db.transaction(storeName, 'readonly');
    const items = await reqToPromise(tx.objectStore(storeName).getAll());
    await txDone(tx);
    return items;
  },

  async getById(storeName, id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) return null;
    const db = await openDatabase();
    const tx = db.transaction(storeName, 'readonly');
    const item = await reqToPromise(tx.objectStore(storeName).get(numId));
    await txDone(tx);
    return item || null;
  },

  async add(storeName, record) {
    const db = await openDatabase();
    const tx = db.transaction(storeName, 'readwrite');
    const now = new Date().toISOString().slice(0, 16);
    const payload = { ...record, createdAt: record.createdAt || now, updatedAt: now };
    delete payload.id;
    const id = await reqToPromise(tx.objectStore(storeName).add(payload));
    await txDone(tx);
    return { ...payload, id };
  },

  async update(storeName, id, patch) {
    const numId = Number(id);
    const db = await openDatabase();
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const current = await reqToPromise(store.get(numId));
    if (!current) {
      throw new StorageError('INTEGRITY', `El registro #${numId} en ${storeName} no existe.`);
    }
    const now = new Date().toISOString().slice(0, 16);
    const updated = { ...current, ...patch, id: numId, updatedAt: now };
    await reqToPromise(store.put(updated));
    await txDone(tx);
    return updated;
  },

  async deleteById(storeName, id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      throw new StorageError('INVALID_ID', 'ID inválido para eliminar.');
    }
    const db = await openDatabase();
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(numId);
    await txDone(tx);
  },

  async deleteVehicleCascade(vehicleId) {
    const vId = Number(vehicleId);
    const db = await openDatabase();
    const tx = db.transaction(['vehicles', 'services', 'parts', 'fuelLogs'], 'readwrite');

    const vStore = tx.objectStore('vehicles');
    const sStore = tx.objectStore('services');
    const pStore = tx.objectStore('parts');
    const fStore = tx.objectStore('fuelLogs');

    const [services, parts, fuelLogs] = await Promise.all([
      reqToPromise(sStore.getAll()),
      reqToPromise(pStore.getAll()),
      reqToPromise(fStore.getAll())
    ]);

    vStore.delete(vId);
    services.filter((s) => Number(s.vehicleId) === vId).forEach((s) => sStore.delete(s.id));
    parts.filter((p) => Number(p.vehicleId) === vId).forEach((p) => pStore.delete(p.id));
    fuelLogs.filter((f) => Number(f.vehicleId) === vId).forEach((f) => fStore.delete(f.id));

    await txDone(tx);
  },

  async deletePartAndCleanServices(partId) {
    const pId = Number(partId);
    const db = await openDatabase();
    const tx = db.transaction(['parts', 'services'], 'readwrite');
    const pStore = tx.objectStore('parts');
    const sStore = tx.objectStore('services');

    const services = await reqToPromise(sStore.getAll());
    const now = new Date().toISOString().slice(0, 16);

    pStore.delete(pId);
    for (const s of services) {
      if (Array.isArray(s.partIds) && s.partIds.map(Number).includes(pId)) {
        const nextIds = s.partIds.map(Number).filter((id) => id !== pId);
        await reqToPromise(sStore.put({ ...s, partIds: nextIds, updatedAt: now }));
      }
    }

    await txDone(tx);
  },

  async deleteServiceKeepPartsPending(serviceId) {
    const sId = Number(serviceId);
    const db = await openDatabase();
    const tx = db.transaction(['services'], 'readwrite');
    tx.objectStore('services').delete(sId);
    await txDone(tx);
  },

  async associatePartToService(serviceId, partId) {
    const sId = Number(serviceId);
    const pId = Number(partId);
    const db = await openDatabase();
    const tx = db.transaction(['services', 'parts'], 'readwrite');
    const sStore = tx.objectStore('services');
    const pStore = tx.objectStore('parts');

    const [service, part, allServices] = await Promise.all([
      reqToPromise(sStore.get(sId)),
      reqToPromise(pStore.get(pId)),
      reqToPromise(sStore.getAll())
    ]);

    if (!service || !part) {
      throw new StorageError('INTEGRITY', 'El servicio o el repuesto no existe.');
    }

    const alreadyInOther = allServices.some(
      (s) => s.id !== sId && Array.isArray(s.partIds) && s.partIds.map(Number).includes(pId)
    );
    if (alreadyInOther) {
      throw new StorageError(
        'INTEGRITY',
        'Este repuesto ya está asociado a otro servicio. Desasócialo primero.'
      );
    }

    if (part.vehicleId && Number(part.vehicleId) !== Number(service.vehicleId)) {
      throw new StorageError(
        'INTEGRITY',
        'El repuesto pertenece a otro vehículo distinto al del servicio.'
      );
    }

    const now = new Date().toISOString().slice(0, 16);
    const currentPartIds = Array.from(new Set((service.partIds || []).map(Number)));
    if (!currentPartIds.includes(pId)) {
      currentPartIds.push(pId);
    }

    await reqToPromise(sStore.put({ ...service, partIds: currentPartIds, updatedAt: now }));
    await reqToPromise(
      pStore.put({
        ...part,
        vehicleId: part.vehicleId || Number(service.vehicleId),
        updatedAt: now
      })
    );

    await txDone(tx);
  },

  async disassociatePartFromService(serviceId, partId) {
    const sId = Number(serviceId);
    const pId = Number(partId);
    const db = await openDatabase();
    const tx = db.transaction(['services'], 'readwrite');
    const sStore = tx.objectStore('services');
    const service = await reqToPromise(sStore.get(sId));
    if (!service) return;

    const now = new Date().toISOString().slice(0, 16);
    const nextIds = (service.partIds || []).map(Number).filter((id) => id !== pId);
    await reqToPromise(sStore.put({ ...service, partIds: nextIds, updatedAt: now }));
    await txDone(tx);
  },

  async clearAllData() {
    const db = await openDatabase();
    const tx = db.transaction(['vehicles', 'services', 'parts', 'fuelLogs'], 'readwrite');
    tx.objectStore('vehicles').clear();
    tx.objectStore('services').clear();
    tx.objectStore('parts').clear();
    tx.objectStore('fuelLogs').clear();
    await txDone(tx);
  },

  async replaceAllFromBackup(data) {
    const db = await openDatabase();
    const tx = db.transaction(['vehicles', 'services', 'parts', 'fuelLogs'], 'readwrite');

    const stores = {
      vehicles: tx.objectStore('vehicles'),
      services: tx.objectStore('services'),
      parts: tx.objectStore('parts'),
      fuelLogs: tx.objectStore('fuelLogs')
    };

    Object.values(stores).forEach((st) => st.clear());

    for (const [name, list] of Object.entries(stores)) {
      for (const item of data[name] || []) {
        await reqToPromise(list.add(item));
      }
    }

    await txDone(tx);
  }
};