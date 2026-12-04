const CACHE_NAME = 'tranzitmotor-shell-v2.0.1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './vendor/chart.umd.min.js',
  './agency-fb/AGENCYR.ttf',
  './agency-fb/AGENCYB.TTF',
  './js/app.js',
  './js/router/Router.js',
  './js/data/vehicleCatalog.js',
  './js/storage/prefsStorage.js',
  './js/storage/dbService.js',
  './js/domain/formatters.js',
  './js/domain/validators.js',
  './js/domain/calculations.js',
  './js/domain/backupService.js',
  './js/components/Navbar.js',
  './js/components/Modal.js',
  './js/components/ConfirmDialog.js',
  './js/components/Toast.js',
  './js/components/LoadingState.js',
  './js/components/EmptyState.js',
  './js/components/ErrorState.js',
  './js/components/FilterBar.js',
  './js/components/VehicleCard.js',
  './js/components/ChartCard.js',
  './js/components/InstallPrompt.js',
  './js/components/OfflineBanner.js',
  './js/components/UpdateToast.js',
  './js/components/ServiceFormModal.js',
  './js/components/PartFormModal.js',
  './js/components/FuelFormModal.js',
  './js/views/DashboardView.js',
  './js/views/VehiclesView.js',
  './js/views/VehicleDetailView.js',
  './js/views/ServicesView.js',
  './js/views/ServiceDetailView.js',
  './js/views/PartsView.js',
  './js/views/PartDetailView.js',
  './js/views/FuelView.js',
  './js/views/HistoryView.js',
  './js/views/SettingsView.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/vehicles/sedan.svg',
  './assets/vehicles/hatchback.svg',
  './assets/vehicles/suv.svg',
  './assets/vehicles/pickup.svg',
  './assets/vehicles/van.svg',
  './assets/vehicles/motorcycle.svg',
  './assets/vehicles/sports.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        APP_SHELL.map((url) => cache.add(url).catch((err) => console.warn('[SW] No se pudo precachear:', url, err)))
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key.startsWith('tranzitmotor-shell-') && key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const isNavigate = event.request.mode === 'navigate';

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).catch(() => {
        if (isNavigate) return caches.match('./index.html');
        return new Response('', { status: 503, statusText: 'Offline' });
      });
    })
  );
});
