export class Router {
  constructor(onRouteChange) {
    this.onRouteChange = onRouteChange;
    this._handleHashChange = () => this.resolve();
  }

  start(defaultHash = '#dashboard') {
    if (!window.location.hash) {
      window.location.hash = defaultHash;
    }
    window.addEventListener('hashchange', this._handleHashChange);
    this.resolve();
  }

  destroy() {
    window.removeEventListener('hashchange', this._handleHashChange);
  }

  navigate(hash) {
    const normalized = hash.startsWith('#') ? hash : `#${hash}`;
    if (window.location.hash === normalized) {
      this.resolve();
    } else {
      window.location.hash = normalized;
    }
  }

  parseHash(hashStr = window.location.hash) {
    const clean = (hashStr || '#dashboard').replace(/^#/, '') || 'dashboard';
    const parts = clean.split('/').filter(Boolean);

    if (parts[0] === 'dashboard') {
      return { name: 'dashboard', params: {}, raw: '#dashboard', valid: true };
    }
    if (parts[0] === 'vehicles' && parts.length === 1) {
      return { name: 'vehicles', params: {}, raw: '#vehicles', valid: true };
    }
    if (parts[0] === 'vehicle' && parts.length === 2 && /^\d+$/.test(parts[1])) {
      return { name: 'vehicleDetail', params: { id: Number(parts[1]) }, raw: `#vehicle/${parts[1]}`, valid: true };
    }
    if (parts[0] === 'services' && parts.length === 1) {
      return { name: 'services', params: {}, raw: '#services', valid: true };
    }
    if (parts[0] === 'service' && parts[1] === 'new' && parts.length === 2) {
      return { name: 'serviceNew', params: {}, raw: '#service/new', valid: true };
    }
    if (parts[0] === 'service' && parts.length === 2 && /^\d+$/.test(parts[1])) {
      return { name: 'serviceDetail', params: { id: Number(parts[1]) }, raw: `#service/${parts[1]}`, valid: true };
    }
    if (parts[0] === 'parts' && parts.length === 1) {
      return { name: 'parts', params: {}, raw: '#parts', valid: true };
    }
    if (parts[0] === 'part' && parts[1] === 'new' && parts.length === 2) {
      return { name: 'partNew', params: {}, raw: '#part/new', valid: true };
    }
    if (parts[0] === 'part' && parts.length === 2 && /^\d+$/.test(parts[1])) {
      return { name: 'partDetail', params: { id: Number(parts[1]) }, raw: `#part/${parts[1]}`, valid: true };
    }
    if (parts[0] === 'fuel' && parts.length === 1) {
      return { name: 'fuel', params: {}, raw: '#fuel', valid: true };
    }
    if (parts[0] === 'history' && parts.length === 1) {
      return { name: 'history', params: {}, raw: '#history', valid: true };
    }
    if (parts[0] === 'settings' && parts.length === 1) {
      return { name: 'settings', params: {}, raw: '#settings', valid: true };
    }

    return { name: 'notFound', params: {}, raw: `#${clean}`, valid: false };
  }

  resolve() {
    const route = this.parseHash(window.location.hash);
    if (typeof this.onRouteChange === 'function') {
      this.onRouteChange(route);
    }
  }
}
