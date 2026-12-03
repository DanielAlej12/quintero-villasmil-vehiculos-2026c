const PREFIX = 'vm.';
const KEYS = {
  theme: `${PREFIX}theme`,
  distanceUnit: `${PREFIX}distanceUnit`,
  currency: `${PREFIX}currency`,
  dateFormat: `${PREFIX}dateFormat`,
  defaultVehicleId: `${PREFIX}defaultVehicleId`,
  lastPeriod: `${PREFIX}lastPeriod`,
  dashboardFilters: `${PREFIX}dashboardFilters`,
  lastRoute: `${PREFIX}lastRoute`,
  dismissedNotices: `${PREFIX}dismissedNotices`
};

export const DEFAULT_PREFS = Object.freeze({
  theme: 'light',
  distanceUnit: 'km',
  currency: 'USD',
  dateFormat: 'es-ES',
  defaultVehicleId: 'all',
  lastPeriod: 'month',
  dashboardFilters: {
    period: 'month',
    vehicleId: 'all',
    customStart: '',
    customEnd: ''
  },
  lastRoute: '#dashboard',
  dismissedNotices: []
});

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return structuredClone(fallback);
    return JSON.parse(raw);
  } catch {
    return structuredClone(fallback);
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export const prefsStorage = {
  getAll() {
    const themeRaw = localStorage.getItem(KEYS.theme);
    const theme = themeRaw === 'dark' || themeRaw === 'light' ? themeRaw : DEFAULT_PREFS.theme;

    const unitRaw = localStorage.getItem(KEYS.distanceUnit);
    const distanceUnit = unitRaw === 'mi' || unitRaw === 'km' ? unitRaw : DEFAULT_PREFS.distanceUnit;

    const currencyRaw = localStorage.getItem(KEYS.currency);
    const currency = typeof currencyRaw === 'string' && /^[A-Z]{3}$/.test(currencyRaw)
      ? currencyRaw
      : DEFAULT_PREFS.currency;

    const dateFormatRaw = localStorage.getItem(KEYS.dateFormat);
    const dateFormat = ['es-ES', 'en-US'].includes(dateFormatRaw)
      ? dateFormatRaw
      : DEFAULT_PREFS.dateFormat;

    const defaultVehicleId = safeReadJson(KEYS.defaultVehicleId, DEFAULT_PREFS.defaultVehicleId);
    const lastPeriod = safeReadJson(KEYS.lastPeriod, DEFAULT_PREFS.lastPeriod);
    const dashboardFilters = safeReadJson(KEYS.dashboardFilters, DEFAULT_PREFS.dashboardFilters);
    const lastRoute = safeReadJson(KEYS.lastRoute, DEFAULT_PREFS.lastRoute);
    const dismissedNotices = safeReadJson(KEYS.dismissedNotices, DEFAULT_PREFS.dismissedNotices);

    return {
      theme,
      distanceUnit,
      currency,
      dateFormat,
      defaultVehicleId,
      lastPeriod,
      dashboardFilters: {
        period: ['month', 'quarter', 'year', 'custom'].includes(dashboardFilters?.period)
          ? dashboardFilters.period
          : 'month',
        vehicleId: dashboardFilters?.vehicleId ?? 'all',
        customStart: typeof dashboardFilters?.customStart === 'string' ? dashboardFilters.customStart : '',
        customEnd: typeof dashboardFilters?.customEnd === 'string' ? dashboardFilters.customEnd : ''
      },
      lastRoute: typeof lastRoute === 'string' && lastRoute.startsWith('#') ? lastRoute : '#dashboard',
      dismissedNotices: Array.isArray(dismissedNotices) ? dismissedNotices : []
    };
  },

  setPref(name, value) {
    if (!(name in KEYS)) return;
    if (typeof value === 'string') {
      localStorage.setItem(KEYS[name], value);
    } else {
      safeWriteJson(KEYS[name], value);
    }
  },

  applyImportedPrefs(prefs) {
    if (!prefs || typeof prefs !== 'object') return;
    if (prefs.theme === 'light' || prefs.theme === 'dark') {
      this.setPref('theme', prefs.theme);
    }
    if (prefs.distanceUnit === 'km' || prefs.distanceUnit === 'mi') {
      this.setPref('distanceUnit', prefs.distanceUnit);
    }
    if (typeof prefs.currency === 'string' && /^[A-Z]{3}$/.test(prefs.currency)) {
      this.setPref('currency', prefs.currency);
    }
    if (typeof prefs.dateFormat === 'string' && ['es-ES', 'en-US'].includes(prefs.dateFormat)) {
      this.setPref('dateFormat', prefs.dateFormat);
    }
  },

  resetPrefs() {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  }
};
