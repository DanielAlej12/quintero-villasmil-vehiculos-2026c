import { Router } from './router/Router.js';
import { prefsStorage } from './storage/prefsStorage.js';
import { dbService, openDatabase, setOnVersionChange } from './storage/dbService.js';
import { Navbar } from './components/Navbar.js';
import { Toast } from './components/Toast.js';
import { OfflineBanner } from './components/OfflineBanner.js';
import { UpdateToast } from './components/UpdateToast.js';
import { InstallPrompt } from './components/InstallPrompt.js';
import { ErrorState } from './components/ErrorState.js';
import { DashboardView } from './views/DashboardView.js';
import { VehiclesView } from './views/VehiclesView.js';
import { VehicleDetailView } from './views/VehicleDetailView.js';
import { ServicesView } from './views/ServicesView.js';
import { ServiceDetailView } from './views/ServiceDetailView.js';
import { PartsView } from './views/PartsView.js';
import { PartDetailView } from './views/PartDetailView.js';
import { FuelView } from './views/FuelView.js';
import { HistoryView } from './views/HistoryView.js';
import { SettingsView } from './views/SettingsView.js';

const ROUTE_TITLES = {
  dashboard: 'Resumen — TranZitMotor',
  vehicles: 'Vehículos — TranZitMotor',
  vehicleDetail: 'Detalle de Vehículo — TranZitMotor',
  services: 'Servicios — TranZitMotor',
  serviceNew: 'Nuevo Servicio — TranZitMotor',
  serviceDetail: 'Detalle de Servicio — TranZitMotor',
  parts: 'Repuestos — TranZitMotor',
  partNew: 'Nuevo Repuesto — TranZitMotor',
  partDetail: 'Detalle de Repuesto — TranZitMotor',
  fuel: 'Combustible — TranZitMotor',
  history: 'Historial — TranZitMotor',
  settings: 'Ajustes — TranZitMotor',
  notFound: 'Ruta no encontrada — TranZitMotor'
};

class App {
  constructor() {
    this.prefs = prefsStorage.getAll();
    this.currentView = null;
    this.previousRoute = null;
    this.currentRoute = null;

    this.mainEl = document.getElementById('app-main');
    this.navbar = new Navbar(document.getElementById('navbar-slot'), { activeRoute: 'dashboard' });
    this.toast = new Toast(document.getElementById('toast-slot'));
    this.offlineBanner = new OfflineBanner(document.getElementById('offline-banner-slot'));
    this.updateToast = new UpdateToast(document.getElementById('update-toast-slot'));
    
    this.installPrompt = new InstallPrompt();

    this.router = new Router((route) => this.handleRoute(route));
  }

  applyTheme() {
    document.documentElement.setAttribute('data-theme', this.prefs.theme === 'dark' ? 'dark' : 'light');
  }

  getContext() {
    return {
      db: dbService,
      prefs: this.prefs,
      router: this.router,
      toast: this.toast,
      modalSlot: document.getElementById('modal-slot'),
      goBack: (fallbackHash = '#dashboard') => {
        if (this.previousRoute && this.previousRoute.valid && this.previousRoute.raw !== this.currentRoute?.raw) {
          this.router.navigate(this.previousRoute.raw);
        } else {
          this.router.navigate(fallbackHash);
        }
      },
      onUpdatePref: (key, value) => {
        prefsStorage.setPref(key, value);
        this.prefs = prefsStorage.getAll();
        this.applyTheme();
      },
      onUpdateDashboardFilters: (filters) => {
        prefsStorage.setPref('dashboardFilters', filters);
        prefsStorage.setPref('lastPeriod', filters.period);
        this.prefs = prefsStorage.getAll();
      },
      onReloadPrefs: () => {
        this.prefs = prefsStorage.getAll();
        this.applyTheme();
      }
    };
  }

  async handleRoute(route) {
    if (this.currentView && typeof this.currentView.destroy === 'function') {
      this.currentView.destroy();
      this.currentView = null;
    }

    if (this.currentRoute && this.currentRoute.valid) {
      this.previousRoute = this.currentRoute;
    }
    this.currentRoute = route;

    if (route.valid) {
      prefsStorage.setPref('lastRoute', route.raw);
    }

    document.title = ROUTE_TITLES[route.name] || 'TranZitMotor';
    const navKey = route.name.startsWith('vehicle')
      ? 'vehicles'
      : route.name.startsWith('service')
        ? 'services'
        : route.name.startsWith('part')
          ? 'parts'
          : route.name;
    this.navbar.setState({ activeRoute: navKey });

    window.scrollTo({ top: 0, behavior: 'instant' });
    this.mainEl.innerHTML = '';

    const ctx = this.getContext();

    switch (route.name) {
      case 'dashboard':
        this.currentView = new DashboardView(this.mainEl, ctx);
        break;
      case 'vehicles':
        this.currentView = new VehiclesView(this.mainEl, ctx);
        break;
      case 'vehicleDetail':
        this.currentView = new VehicleDetailView(this.mainEl, ctx, route.params);
        break;
      case 'services':
        this.currentView = new ServicesView(this.mainEl, ctx, { openNewModal: false });
        break;
      case 'serviceNew':
        this.currentView = new ServicesView(this.mainEl, ctx, { openNewModal: true });
        break;
      case 'serviceDetail':
        this.currentView = new ServiceDetailView(this.mainEl, ctx, route.params);
        break;
      case 'parts':
        this.currentView = new PartsView(this.mainEl, ctx, { openNewModal: false });
        break;
      case 'partNew':
        this.currentView = new PartsView(this.mainEl, ctx, { openNewModal: true });
        break;
      case 'partDetail':
        this.currentView = new PartDetailView(this.mainEl, ctx, route.params);
        break;
      case 'fuel':
        this.currentView = new FuelView(this.mainEl, ctx);
        break;
      case 'history':
        this.currentView = new HistoryView(this.mainEl, ctx);
        break;
      case 'settings':
        this.currentView = new SettingsView(this.mainEl, ctx);
        break;
      default:
        new ErrorState(this.mainEl, {
          title: 'Ruta no encontrada',
          message: `La ruta "${route.raw}" no existe en TranZitMotor.`,
          retryLabel: null,
          onRetry: null,
          homeLink: true
        });
        break;
    }
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              this.updateToast.show();
            }
          });
        });
      }).catch(() => {
        // Ignorar si no es posible registrar SW
      });
    }
  }

  async init() {
    this.applyTheme();

    setOnVersionChange(() => {
      this.toast.show('Otra pestaña actualizó la base de datos. Recarga la página si notas cambios.', 'info', 7000);
    });

    this.registerServiceWorker();

    try {
      await openDatabase();
    } catch (err) {
      this.toast.show(err.message || 'Error al inicializar IndexedDB.', 'error', 6000);
    }

    const startHash = window.location.hash || this.prefs.lastRoute || '#dashboard';
    this.router.start(startHash);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init();
});