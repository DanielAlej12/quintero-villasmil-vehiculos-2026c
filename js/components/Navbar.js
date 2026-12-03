import { escapeHtml } from '../domain/formatters.js';

const NAV_ITEMS = [
  { route: '#dashboard', key: 'dashboard', label: 'Resumen' },
  { route: '#vehicles', key: 'vehicles', label: 'Vehículos' },
  { route: '#services', key: 'services', label: 'Servicios' },
  { route: '#parts', key: 'parts', label: 'Repuestos' },
  { route: '#fuel', key: 'fuel', label: 'Combustible' },
  { route: '#history', key: 'history', label: 'Historial' },
  { route: '#settings', key: 'settings', label: 'Ajustes' }
];

export class Navbar {
  constructor(container, props = {}) {
    this.container = container;
    this.props = props;
    this.state = {
      activeRoute: props.activeRoute || 'dashboard',
      menuOpen: false
    };
    this._onClick = (e) => this.handleClick(e);
    this.render();
    this.container.addEventListener('click', this._onClick);
  }

  setState(next) {
    this.state = { ...this.state, ...next };
    this.render();
  }

  handleClick(e) {
    const brandBtn = e.target.closest('[data-brand-home]');
    if (brandBtn) {
      e.preventDefault();
      this.setState({ menuOpen: false });
      this.container.dispatchEvent(
        new CustomEvent('navigate', { detail: { route: '#dashboard' }, bubbles: true })
      );
      return;
    }

    const toggleBtn = e.target.closest('[data-nav-toggle]');
    if (toggleBtn) {
      this.setState({ menuOpen: !this.state.menuOpen });
      return;
    }

    const link = e.target.closest('[data-nav-route]');
    if (link) {
      this.setState({ menuOpen: false });
    }
  }

  render() {
    const linksHtml = NAV_ITEMS.map((item) => {
      const active = this.state.activeRoute === item.key ? 'is-active' : '';
      return `<li><a class="nav-link ${active}" href="${item.route}" data-nav-route>${escapeHtml(item.label)}</a></li>`;
    }).join('');

    this.container.innerHTML = `
      <nav class="navbar" aria-label="Navegación principal">
        <button type="button" class="brand-btn" data-brand-home aria-label="Ir a Resumen">
          <span>TranZitMotor</span>
        </button>
        <button
          type="button"
          class="nav-toggle"
          data-nav-toggle
          aria-expanded="${this.state.menuOpen ? 'true' : 'false'}"
          aria-label="Abrir o cerrar menú de navegación"
        >☰ Menú</button>
        <ul class="nav-links ${this.state.menuOpen ? 'is-open' : ''}">
          ${linksHtml}
        </ul>
      </nav>
    `;
  }

  destroy() {
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}