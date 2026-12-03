export class InstallPrompt {
  constructor() {
    this._onBeforeInstall = (e) => {
      e.preventDefault();
      // Se guarda el evento globalmente para que Ajustes pueda usarlo
      window.deferredInstallPrompt = e;
      console.log('[PWA] Evento beforeinstallprompt capturado y guardado.');
    };

    this._onInstalled = () => {
      window.deferredInstallPrompt = null;
      console.log('[PWA] Aplicación instalada.');
    };

    window.addEventListener('beforeinstallprompt', this._onBeforeInstall);
    window.addEventListener('appinstalled', this._onInstalled);
  }

  destroy() {
    window.removeEventListener('beforeinstallprompt', this._onBeforeInstall);
    window.removeEventListener('appinstalled', this._onInstalled);
  }
}
