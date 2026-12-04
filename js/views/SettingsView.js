import { buildBackupPayload, restoreBackup, validateBackupStructure } from '../domain/backupService.js';
import { escapeHtml } from '../domain/formatters.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { Modal } from '../components/Modal.js';

export class SettingsView {
  constructor(container, context) {
    this.container = container;
    this.ctx = context;
    this.destroyed = false;
    this.render();
  }

  async render() {
    const vehicles = await this.ctx.db.getAll('vehicles');
    if (this.destroyed) return;

    const prefs = this.ctx.prefs;

    if (
      prefs.defaultVehicleId !== 'all' &&
      !vehicles.some((v) => Number(v.id) === Number(prefs.defaultVehicleId))
    ) {
      this.ctx.onUpdatePref('defaultVehicleId', 'all');
      prefs.defaultVehicleId = 'all';
    }

    let storageInfo = 'No disponible';
    if (navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const usedMb = ((est.usage || 0) / (1024 * 1024)).toFixed(2);
        const quotaMb = ((est.quota || 0) / (1024 * 1024)).toFixed(1);
        storageInfo = `${usedMb} MB usados de ${quotaMb} MB estimados`;
      } catch {
        storageInfo = 'Estimación no disponible';
      }
    }

    const vehOptions = [
      `<option value="all" ${prefs.defaultVehicleId === 'all' ? 'selected' : ''}>Todos los vehículos</option>`,
      ...vehicles.map((v) => `<option value="${v.id}" ${String(prefs.defaultVehicleId) === String(v.id) ? 'selected' : ''}>${escapeHtml(v.alias)}</option>`)
    ].join('');

    this.container.innerHTML = `
      <div class="view-header">
        <h1 class="view-title">Ajustes</h1>
      </div>

      <section class="card" style="margin-bottom:1.25rem;">
        <h2 style="margin-top:0;font-size:1.15rem;">Preferencias de interfaz</h2>
        <div class="filter-bar">
          <div class="field-group">
            <label for="set-theme">Tema</label>
            <select id="set-theme" data-pref="theme">
              <option value="light" ${prefs.theme === 'light' ? 'selected' : ''}>Claro</option>
              <option value="dark" ${prefs.theme === 'dark' ? 'selected' : ''}>Oscuro</option>
            </select>
          </div>
          <div class="field-group">
            <label for="set-unit">Unidad de distancia</label>
            <select id="set-unit" data-pref="distanceUnit">
              <option value="km" ${prefs.distanceUnit === 'km' ? 'selected' : ''}>Kilómetros (km)</option>
              <option value="mi" ${prefs.distanceUnit === 'mi' ? 'selected' : ''}>Millas (mi)</option>
            </select>
          </div>
          <div class="field-group">
            <label for="set-currency">Moneda (Símbolo de presentación)</label>
            <select id="set-currency" data-pref="currency">
              <option value="USD" ${prefs.currency === 'USD' ? 'selected' : ''}>Dólar (US$)</option>
              <option value="EUR" ${prefs.currency === 'EUR' ? 'selected' : ''}>Euro (€)</option>
              <option value="VES" ${prefs.currency === 'VES' ? 'selected' : ''}>Bolívar (Bs.)</option>
            </select>
          </div>
          <div class="field-group">
            <label for="set-datefmt">Formato regional / fecha</label>
            <select id="set-datefmt" data-pref="dateFormat">
              <option value="es-ES" ${prefs.dateFormat === 'es-ES' ? 'selected' : ''}>Español (DD/MM/AAAA)</option>
              <option value="en-US" ${prefs.dateFormat === 'en-US' ? 'selected' : ''}>Inglés US (MM/DD/YYYY)</option>
            </select>
          </div>
          <div class="field-group">
            <label for="set-defveh">Vehículo por defecto</label>
            <select id="set-defveh" data-pref="defaultVehicleId">${vehOptions}</select>
          </div>
        </div>
      </section>

      <section class="card" style="margin-bottom:1.25rem;">
        <h2 style="margin-top:0;font-size:1.15rem;">Respaldo y almacenamiento local</h2>
        <p style="color:var(--text-muted);">${escapeHtml(storageInfo)}</p>
        <div class="actions-row">
          <button type="button" class="btn btn-primary" data-export-json>Exportar respaldo JSON</button>
          <label class="btn" for="import-json-input">Importar respaldo JSON</label>
          <input id="import-json-input" type="file" accept="application/json,.json" style="display:none;" data-import-json />
          <button type="button" class="btn" data-request-persist>Solicitar almacenamiento persistente</button>
          <button type="button" class="btn btn-danger" data-wipe-all>Eliminar todos los datos</button>
        </div>
      </section>

      <section class="card">
        <h2 style="margin-top:0;font-size:1.15rem;">Aplicación (PWA)</h2>
        <p style="color:var(--text-muted);">Instala TranZitMotor en tu dispositivo para usarla como una aplicación nativa, incluso sin conexión.</p>
        <div class="actions-row">
          <button type="button" class="btn btn-primary" data-install-pwa-button>📲 Instalar aplicación</button>
          <span id="pwa-install-status" style="font-size:0.9rem;display:flex;align-items:center;color:var(--text-muted);"></span>
        </div>
      </section>
    `;

    this._onChange = async (e) => {
      const prefEl = e.target.closest('[data-pref]');
      if (prefEl) {
        const key = prefEl.getAttribute('data-pref');
        this.ctx.onUpdatePref(key, prefEl.value);
        this.ctx.toast.show('Preferencia guardada.', 'success');
        return;
      }

      const fileInput = e.target.closest('[data-import-json]');
      if (fileInput && fileInput.files?.[0]) {
        await this.handleImportFile(fileInput.files[0], fileInput);
        fileInput.value = '';
      }
    };

    this._onClick = async (e) => {
      if (e.target.closest('[data-export-json]')) {
        await this.handleExport();
      } else if (e.target.closest('[data-request-persist]')) {
        if (navigator.storage?.persist) {
          const granted = await navigator.storage.persist();
          this.ctx.toast.show(
            granted ? 'Almacenamiento persistente concedido.' : 'El navegador no concedió persistencia automática.',
            granted ? 'success' : 'info'
          );
        }
      } else if (e.target.closest('[data-wipe-all]')) {
        this.openWipeModal(e.target);
      } else if (e.target.closest('[data-install-pwa-button]')) {
        this.installPwa(e.target);
      }
    };

    this.container.addEventListener('change', this._onChange);
    this.container.addEventListener('click', this._onClick);

    // Actualizar el estado del botón PWA si ya está instalado
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
      const statusEl = this.container.querySelector('#pwa-install-status');
      if (statusEl) {
        statusEl.innerHTML = '✅ Ya está instalada en modo Standalone';
        const btn = this.container.querySelector('[data-install-pwa-button]');
        if (btn) btn.style.display = 'none';
      }
    }
  }

  async installPwa(triggerEl) {
    const promptEvent = window.deferredInstallPrompt;
    if (promptEvent) {
      promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        this.ctx.toast.show('Instalación aceptada.', 'success');
        const statusEl = this.container.querySelector('#pwa-install-status');
        if (statusEl) statusEl.textContent = '✅ Instalada correctamente.';
      }
      window.deferredInstallPrompt = null;
    } else {
      // Si el navegador aún no ha disparado el evento, mostramos instrucciones
      this.ctx.toast.show(
        'Usa el menú de tu navegador y selecciona "Instalar aplicación" o "Agregar a la pantalla de inicio".',
        'info',
        8000
      );
    }
  }

  async handleExport() {
    const [vehicles, services, parts, fuelLogs] = await Promise.all([
      this.ctx.db.getAll('vehicles'),
      this.ctx.db.getAll('services'),
      this.ctx.db.getAll('parts'),
      this.ctx.db.getAll('fuelLogs')
    ]);

    const payload = buildBackupPayload({
      preferences: this.ctx.prefs,
      vehicles,
      services,
      parts,
      fuelLogs
    });

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'respaldo.json';
    a.click();
    URL.revokeObjectURL(url);
    this.ctx.toast.show('Respaldo JSON exportado.', 'success');
  }

  async handleImportFile(file, triggerEl) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateBackupStructure(parsed);
      if (!check.ok) {
        this.ctx.toast.show(check.error, 'error', 6000);
        return;
      }

      const s = check.summary;
      const bodyHtml = `
        <p style="margin-top:0;">Se reemplazarán los datos actuales con el siguiente contenido:</p>
        <ul>
          <li>Vehículos: <strong>${s.vehiclesCount}</strong></li>
          <li>Servicios: <strong>${s.servicesCount}</strong></li>
          <li>Repuestos: <strong>${s.partsCount}</strong></li>
          <li>Cargas de combustible: <strong>${s.fuelLogsCount}</strong></li>
        </ul>
        <div class="field-group">
          <label style="flex-direction:row;align-items:center;gap:0.5rem;">
            <input type="checkbox" data-apply-prefs />
            <span>Aplicar también las preferencias incluidas en el respaldo</span>
          </label>
        </div>
        <div class="actions-row" style="justify-content:flex-end;">
          <button type="button" class="btn" data-modal-close>Cancelar</button>
          <button type="button" class="btn btn-primary" data-confirm-restore>Confirmar importación</button>
        </div>
      `;

      const modal = new Modal(this.ctx.modalSlot, {
        title: 'Confirmar importación de respaldo',
        bodyHtml,
        triggerEl
      });

      const bodyEl = modal.getBodyElement();
      bodyEl.querySelector('[data-confirm-restore]').addEventListener('click', async () => {
        const applyPrefs = Boolean(bodyEl.querySelector('[data-apply-prefs]')?.checked);
        try {
          await restoreBackup(parsed, { applyPreferences: applyPrefs });
          modal.close();
          this.ctx.onReloadPrefs();
          this.ctx.toast.show('Respaldo restaurado correctamente.', 'success');
          await this.render();
        } catch (err) {
          this.ctx.toast.show(err.message, 'error');
        }
      });
    } catch {
      this.ctx.toast.show('No se pudo leer el archivo JSON. Verifica que su formato sea válido.', 'error');
    }
  }

  openWipeModal(triggerEl) {
    const bodyHtml = `
      <p style="margin-top:0;color:var(--danger);">
        <strong>Advertencia:</strong> Esta acción eliminará permanentemente todos los vehículos, servicios, repuestos y cargas de combustible.
      </p>
      <div class="field-group">
        <label for="wipe-confirm-input">Escribe <strong>ELIMINAR</strong> para confirmar:</label>
        <input id="wipe-confirm-input" type="text" data-wipe-text />
        <span class="field-error" data-err="wipe"></span>
      </div>
      <div class="actions-row" style="justify-content:flex-end;">
        <button type="button" class="btn" data-modal-close>Cancelar</button>
        <button type="button" class="btn btn-danger" data-wipe-submit>Borrar todo</button>
      </div>
    `;

    const modal = new Modal(this.ctx.modalSlot, {
      title: 'Eliminar todos los datos',
      bodyHtml,
      triggerEl
    });

    const bodyEl = modal.getBodyElement();
    bodyEl.querySelector('[data-wipe-submit]').addEventListener('click', async () => {
      const txt = (bodyEl.querySelector('[data-wipe-text]')?.value || '').trim();
      if (txt !== 'ELIMINAR') {
        bodyEl.querySelector('[data-err="wipe"]').textContent = 'Debes escribir exactamente ELIMINAR.';
        return;
      }
      await this.ctx.db.clearAllData();
      modal.close();
      this.ctx.toast.show('Todos los datos locales fueron eliminados.', 'success');
      await this.render();
    });
  }

  destroy() {
    this.destroyed = true;
    this.container.removeEventListener('change', this._onChange);
    this.container.removeEventListener('click', this._onClick);
    this.container.innerHTML = '';
  }
}