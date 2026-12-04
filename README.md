# TranZitMotor — Sistema de Control de Mantenimiento de Vehículos (Web)

**TranZitMotor** es una Single Page Application (SPA) progresiva (PWA) desarrollada en **JavaScript Vanilla (ES Modules)**, HTML5 y CSS3 sin frameworks frontend ni Web Components, diseñada para administrar el mantenimiento preventivo y correctivo, el inventario de repuestos, las cargas de combustible y el análisis financiero/operativo de uno o múltiples vehículos.

El nombre **TranZitMotor** y el estilo visual están inspirados en el mapa *TranZit* de **Call of Duty: Black Ops II** (paleta oscura/industrial, acentos naranja y tipografía *Agency FB*).

La aplicación opera **100% en el cliente (sin backend)** utilizando **IndexedDB** como motor de persistencia transaccional y **LocalStorage** exclusivamente para preferencias de interfaz.

---

## Tabla de Contenidos

1. [Descripción y funcionalidades](#1-descripción-y-funcionalidades)
2. [Instalación y ejecución local](#2-instalación-y-ejecución-local)
3. [Estructura del proyecto y pseudocomponentes](#3-estructura-del-proyecto-y-pseudocomponentes)
4. [Modelo de datos (stores, claves, índices)](#4-modelo-de-datos-stores-claves-índices)
5. [Decisiones de diseño](#5-decisiones-de-diseño)
6. [Tecnologías y versión de Chart.js](#6-tecnologías-y-versión-de-chartjs)
7. [Vistas del Proyecto](#7-vistas-del-proyecto)
8. [Despliegue](#8-despliegue)
9. [Plus PWA: manifest, Service Worker y modo offline](#9-plus-pwa-manifest-service-worker-y-modo-offline)

---

## 1. Descripción y funcionalidades

TranZitMotor permite registrar y analizar todo lo que ocurre alrededor de uno o varios vehículos:

| Módulo | Qué hace |
|---|---|
| **Vehículos** | CRUD, archivar/reactivar, eliminar en cascada, catálogo editable de marcas/modelos (8 marcas × 5 modelos), filtros por tipo/combustible/estado y búsqueda por alias, marca, modelo o placa. Ficha con historial y totales. |
| **Servicios** | Mantenimientos y reparaciones con tareas, repuestos, mano de obra y estado (completado/pendiente). Cálculo del costo total. Asociación/desasociación de repuestos. |
| **Repuestos** | Registro independiente o desde el detalle de un servicio. Estado asociado/pendiente, banner de pendientes con monto total (informativo, no suma al Resumen). |
| **Combustible** | Cargas con litros, precio, tanque lleno y estación. Rendimiento tanque-a-tanque. Totales del período. |
| **Historial** | Vista unificada de servicios + cargas, orden cronológico descendente, filtros por vehículo/tipo/fechas/texto y totales del período. |
| **Resumen (Dashboard)** | 8 KPIs (gasto total, mantenimiento, reparación, combustible, km recorridos, costo/km, repuestos pendientes, mayor gasto) y **5 gráficos** con Chart.js (G-01 a G-05). |
| **Ajustes** | Tema claro/oscuro, unidad km/mi, moneda, formato regional, vehículo por defecto. Export/import JSON, `storage.estimate()`, `storage.persist()`, borrado total con confirmación por texto e instalación PWA. |

---

## 2. Instalación y Ejecución Local

> **Nota importante:** Debido a que la aplicación utiliza módulos ES (`type="module"`) y registra un **Service Worker**, debe servirse mediante un servidor HTTP local (`localhost`) y **no** abriendo `index.html` directamente con el protocolo `file://`.

### Opción 1: Usando Python (sin instalar dependencias)
```bash
# Clonar el repositorio
git clone https://github.com/DanielAlej12/quintero-villasmil-vehiculos-2026c.git
cd quintero-villasmil-vehiculos-2026c

# Iniciar servidor HTTP local en el puerto 8080
python -m http.server 8080
```
Abrir en el navegador: `http://localhost:8080`

### Opción 2: Usando Node.js (`npx serve` o `http-server`)
```bash
cd quintero-villasmil-vehiculos-2026c
npx serve -l 8080
```
Abrir en el navegador: `http://localhost:8080`

### Opción 3: VS Code Live Server
1. Abrir la carpeta en Visual Studio Code.
2. Hacer clic derecho sobre `index.html` → **Open with Live Server**.

---

## 3. Estructura del proyecto y pseudocomponentes

### Árbol de Directorios
```
.
├── index.html
├── manifest.webmanifest
├── sw.js
├── agency-fb/                    # Tipografía Agency FB (usada por el tema)
│   ├── AGENCYR.ttf
│   └── AGENCYB.TTF
├── assets/
│   ├── icons/                    # icon-192.png · icon-512.png
│   └── vehicles/                 # sedan · hatchback · suv · pickup · van · motorcycle · sports (.svg)
├── css/
│   └── styles.css
├── vendor/
│   └── chart.umd.min.js          # Chart.js 4.6.2 (vendorizado)
└── js/
    ├── app.js                    # Bootstrap de la SPA
    ├── router/
    │   └── Router.js             # Hash router
    ├── data/
    │   └── vehicleCatalog.js     # Catálogo de tipos, combustibles, categorías y marcas/modelos
    ├── storage/
    │   ├── dbService.js          # IndexedDB: CRUD, cascadas, transacciones
    │   └── prefsStorage.js       # LocalStorage: preferencias
    ├── domain/
    │   ├── formatters.js         # escapeHtml, dinero, fechas, km/mi
    │   ├── validators.js         # Reglas de validación por entidad
    │   ├── calculations.js       # Métricas, costos, rendimiento, períodos
    │   └── backupService.js      # Export / validación / restore de respaldo
    ├── components/               # Pseudocomponentes de UI
    │   ├── Navbar.js
    │   ├── Modal.js
    │   ├── ConfirmDialog.js
    │   ├── Toast.js
    │   ├── LoadingState.js
    │   ├── EmptyState.js
    │   ├── ErrorState.js
    │   ├── FilterBar.js
    │   ├── VehicleCard.js
    │   ├── ChartCard.js
    │   ├── InstallPrompt.js
    │   ├── OfflineBanner.js
    │   ├── UpdateToast.js
    │   ├── ServiceFormModal.js
    │   ├── PartFormModal.js
    │   └── FuelFormModal.js
    └── views/                    # Una vista por ruta
        ├── DashboardView.js
        ├── VehiclesView.js
        ├── VehicleDetailView.js
        ├── ServicesView.js
        ├── ServiceDetailView.js
        ├── PartsView.js
        ├── PartDetailView.js
        ├── FuelView.js
        ├── HistoryView.js
        └── SettingsView.js
```

### Lista de Pseudocomponentes

Todos los componentes están implementados como **clases JavaScript puras** (sin `HTMLElement` ni `customElements.define`) con estado encapsulado, renderizado controlado con escape HTML (`escapeHtml`), eventos y método `destroy()` para limpieza de memoria y gráficos.

#### Vistas (`js/views/`)
| Pseudocomponente | Ruta Asociada | Responsabilidad |
| :--- | :--- | :--- |
| `DashboardView` | `#dashboard` | Renderiza filtros de período/vehículo, 8 KPIs, 5 instancias de `ChartCard` y últimos 5 registros. |
| `VehiclesView` | `#vehicles` | Listado en tarjetas (`VehicleCard`), filtros, modal de alta/edición con catálogo y borrado en cascada. |
| `VehicleDetailView` | `#vehicle/:id` | Ficha técnica del vehículo, totales acumulados e historial combinado de eventos. |
| `ServicesView` | `#services`, `#service/new` | Listado paginado y filtrado de mantenimientos/reparaciones y formulario de creación/edición. |
| `ServiceDetailView` | `#service/:id` | Detalle de servicio, cambio de estado (`pending`/`completed`), tareas y asociación de repuestos. |
| `PartsView` | `#parts`, `#part/new` | Listado de repuestos, subtotal de piezas pendientes, filtros y formulario de alta/edición. |
| `PartDetailView` | `#part/:id` | Ficha individual de repuesto con enlace al servicio asociado (si aplica). |
| `FuelView` | `#fuel` | Listado de cargas de combustible, KPIs del período y cálculo de rendimiento tanque a tanque. |
| `HistoryView` | `#history` | Línea de tiempo cronológica unificada de servicios y combustible con totales y paginación. |
| `SettingsView` | `#settings` | Gestión de preferencias (`localStorage`), respaldos JSON, cuota de almacenamiento e instalación PWA. |

#### Componentes Reutilizables (`js/components/`)
| Pseudocomponente | Responsabilidad |
| :--- | :--- |
| `Navbar` | Barra de navegación persistente con indicador de ruta activa y menú colapsable en móvil. |
| `Modal` | Diálogo accesible (`role="dialog"`, `aria-modal="true"`, cierre con `Esc`, atrapamiento de foco con `Tab`). |
| `ConfirmDialog` | Diálogo modal de confirmación para acciones destructivas con detalle exacto del impacto. |
| `FilterBar` | Barra de filtros configurable (`select`, `text`, `search`, `date`) con limpieza rápida. |
| `ChartCard` | Contenedor de lienzo `<canvas>` que gestiona la creación y `destroy()` seguro de gráficos Chart.js. |
| `VehicleCard` | Tarjeta visual de vehículo con SVG según tipo, estado (`Activo`/`Archivado`) y acciones rápidas. |
| `ServiceFormModal` | Formulario modal para crear/editar mantenimientos y reparaciones con lista dinámica de tareas. |
| `PartFormModal` | Formulario modal para crear/editar repuestos desde `PartsView` o desde `ServiceDetailView`. |
| `FuelFormModal` | Formulario modal para registrar/editar cargas de combustible con cálculo automático de importe. |
| `Toast` | Notificaciones emergentes no bloqueantes con control de duplicados y auto-cierre. |
| `LoadingState` | Indicador visual animado mientras se resuelven operaciones asíncronas de IndexedDB. |
| `EmptyState` | Estado vacío contextual con mensaje descriptivo y botón de acción primaria. |
| `ErrorState` | Estado de error (`role="alert"`) con botón de reintento y enlace de retorno al Resumen. |
| `OfflineBanner` | Banner superior informativo cuando el navegador pierde conexión (`navigator.onLine === false`). |
| `InstallPrompt` | Captura `beforeinstallprompt` para habilitar la instalación nativa desde Ajustes. |
| `UpdateToast` | Notificación flotante cuando el Service Worker detecta una actualización disponible. |

---

## 4. Modelo de datos (stores, claves, índices)

Base de datos: `TranZitMotorDB` — versión 1. Todas las entidades incluyen `id` (autoIncrement), `createdAt` y `updatedAt` en ISO 8601.

| Store | Clave | Índices | Campos Principales |
| :--- | :--- | :--- | :--- |
| **`vehicles`** | `id` (`autoIncrement`) | `alias`, `type`, `fuelType`, `active` | `alias`, `brand`, `model`, `year`, `plate`, `type`, `fuelType`, `odometer`, `notes`, `active`, `createdAt`, `updatedAt` |
| **`services`** | `id` (`autoIncrement`) | `vehicleId`, `date`, `type`, `category`, `status`, `partIds` (`multiEntry: true`) | `vehicleId`, `type` (`maintenance`\|`repair`), `category`, `date`, `odometer`, `workshop`, `description`, `tasks` (`[{name, cost, notes}]`), `partIds` (`number[]`), `laborCost`, `status` (`completed`\|`pending`), `completedAt`, `notes` |
| **`parts`** | `id` (`autoIncrement`) | `vehicleId`, `date`, `category` | `vehicleId` (`number\|null`), `date`, `name`, `category`, `brand`, `partNumber`, `quantity`, `unitCost`, `totalCost`, `supplier`, `notes` |
| **`fuelLogs`** | `id` (`autoIncrement`) | `vehicleId`, `date`, `fullTank` | `vehicleId`, `date`, `odometer`, `liters`, `pricePerLiter`, `totalCost`, `station`, `fullTank` (`boolean`), `notes` |

#### Convenciones
- **Idioma:** campos en inglés camelCase (`vehicleId`, `fuelType`, `partIds`); UI en español.

- **Odómetro:** siempre persistido en km (entero no negativo). La preferencia km/mi solo afecta captura y presentación.

- **Dinero:** números con dos decimales. Se redondea al final del cálculo, no en cada sumando. El repuesto aporta su `totalCost` (editable), no `cantidad × costoUnitario`.

- **Fechas:** ISO 8601 con zona horaria local (`YYYY-MM-DDTHH:mm`), nunca formateadas para mostrar dentro de IndexedDB.

- **Integridad:** un servicio, repuesto o carga nunca apunta a un vehículo inexistente; un servicio nunca referencia un repuesto inexistente. Las operaciones multi-store (`associatePartToService`, `deleteVehicleCascade`, `replaceAllFromBackup`) corren en una sola transacción.

### Preferencias (LocalStorage)

Todas las claves utilizan el prefijo `vm.` con validación y fallback automático a valores por defecto:

`theme` (light/dark) · `distanceUnit` (km/mi) · `currency` (USD/EUR/VES) · `dateFormat` (es-ES/en-US) · `defaultVehicleId` · `lastPeriod` · `dashboardFilters` · `lastRoute` · `dismissedNotices`.

---

## 5. Decisiones de diseño

En los aspectos donde la especificación (`REQ-2026C-VEH-01`) otorga libertad de diseño, se tomaron las siguientes decisiones:

1. **Router propio basado en `hash`** — sencillo, sin dependencias y compatible con apertura desde `file://` sin servidor. Se parsea con `Router.parseHash()`.

2. **Estados de interfaz encapsulados** — `LoadingState`, `EmptyState` y `ErrorState` son clases independientes y reutilizables en todas las vistas.

3. Modales como clases — `Modal` provee *focus trap*, `Escape` y devolución del foco; los formularios (`ServiceFormModal`, `PartFormModal`, `FuelFormModal`) extienden su uso y exponen una Promise que resuelve true cuando se guardó.

4. **Auto-cálculo de importes** — `totalCost` se recalcula al vuelo mientras el usuario escribe (litros × precio, cantidad × costo unitario). El usuario puede sobrescribirlo si la factura difiere.

5. **Repuestos desde el detalle del servicio** — se implementó un formulario modal embebido (`openCreateAndAssociatePartModal`) que crea el repuesto y lo asocia en una sola transacción para no dejar registros huérfanos.

6. **Catálogo de marcas/modelos editables** — `VEHICLE_CATALOG` en `js/data/vehicleCatalog.js` alimenta datalists HTML nativas; el usuario puede escribir valores fuera del catálogo.

7. **Cálculo de rendimiento** — implementado como método tanque-a-tanque: cada carga llena genera un punto con los km desde la anterior carga llena y los litros sumados desde la carga llena anterior (incluyendo parciales intermedias).

8. **Tema visual inspirado en Black Ops II / TranZit** — paleta oscura, acentos naranja (#e86a00), tipografía Agency FB y texturas industriales. El tema claro también está disponible.

9. **`LoadingState` con retardo artificial (`setTimeout`)** — se mantiene una pequeña espera en las vistas (~800 ms) para que el estado de carga sea perceptible y evaluable, coherente con lo que exige el enunciado del curso.

10. **Paginación en listados** — a partir de 100 elementos se activa paginación de 50 en 50.

---

## 6. Tecnologías y versión de Chart.js

| Tecnología | Uso |
| :--- | :--- |
| **HTML5 + CSS3** | Estructura y hoja de estilos con variables CSS para el cambio de tema. |
| **JavaScript (ES2020+)** | Módulos ES nativos (`<script type="module">`), clases, async/await, `Intl.NumberFormat`. |
| **IndexedDB** | Persistencia principal (`TranZitMotorDB` v1). |
| **LocalStorage** | Solo preferencias de interfaz. |
| **Service Worker** | Precacheo del app shell y estrategia *cache-first* con *fallback* offline. |
| **Web App Manifest** | PWA instalable con `display: standalone`. |
| **Chart.js** | **v4.6.2** — vendorizado en `vendor/chart.umd.min.js`, **no por CDN** (requisito de funcionamiento offline). |

Sin frameworks JS, sin Web Components, sin backend y sin llamadas de red más allá de la carga inicial de archivos estáticos.

---

## 7. Vistas del Proyecto

### 1. Vista de Resumen/Dashboard
![Vista de Resumen/Dashboard 1](docs/capturas/01-dashboard.png)
![Vista de Resumen/Dashboard 2](docs/capturas/02-dashboard.png)
![Vista de Resumen/Dashboard 3](docs/capturas/03-dashboard.png)
![Vista de Resumen/Dashboard 4](docs/capturas/04-dashboard.png)

### 2. Vista de Vehículos
![Vista de Vehiculo](docs/capturas/01-vehiculo.png)

### 3. Detalle de Vehículo
![Detalle de Vehiculo](docs/capturas/01-detalle-vehiculo.png)

### 4. Vista de Servicios
![Vista de Servicio](docs/capturas/01-servicio.png)

### 5. Detalle de Servicio y Repuestos
![Detalle de Servicio y Repuesto](docs/capturas/01-detalle-servicio-repuesto.png)

### 6. Vista de Repuestos
![Vista de Repuesto](docs/capturas/01-repuesto.png)

### 7. Vista de Combustible y Rendimiento
![Vista de Combustible](docs/capturas/01-combustible.png)

### 8. Vista de Historial Unificado
![Vista de Historial](docs/capturas/01-historial.png)

### 9. Vista de Ajustes y Respaldo
![Vista de Ajuste 1](docs/capturas/01-ajuste.png)
![Vista de Ajuste 2](docs/capturas/02-ajuste.png)

---

## 8. Despliegue

La aplicación es estática y puede desplegarse en cualquier hosting estático con HTTPS (necesario para el Service Worker y la instalación PWA):

- GitHub Pages — `Settings → Pages → Branch: main / root`. URL resultante: `https://DanielAlej12.github.io/tranzitmotor/`

- Netlify — arrastrar la carpeta del proyecto a app.netlify.com/drop.

- Vercel — `vercel --prod` sobre la carpeta raíz.

- Cloudflare Pages — conectar el repositorio y desplegar `./` sin build.

> **Enlace de despliegue:** - https://tranzitmotor-app.vercel.app

---

## 9. Plus PWA: manifest, Service Worker y modo offline

TranZitMotor implementa el plus PWA con:

### Manifest (`manifest.webmanifest`)
```
{
  "name": "TranZitMotor — Control Vehicular",
  "short_name": "TranZitMotor",
  "start_url": "./#dashboard",
  "scope": "./",
  "display": "standalone",
  "background_color": "#000000",
  "theme_color": "#e86a00",
  "lang": "es",
  "icons": [
    { "src": "./assets/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "./assets/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ]
}
```

### Service Worker (`sw.js`)

- **Estrategia:** *cache-first* con *fallback* a red y respaldo final a `./index.html` para peticiones de navegación.

- **Precaching:** todos los módulos JS, CSS, fuentes, iconos e imágenes de vehículos se precachean en la instalación. Los archivos que fallan individualmente no rompen la instalación (se registran en consola con `console.warn`).

- **Actualización:** `skipWaiting()` en `install` + `clients.claim()` en `activate`. La app escucha `updatefound` y muestra un UpdateToast con el botón *Actualizar ahora* (`UpdateToast.js`).

- **Limpieza de versiones:** en `activate` se borran todas las cachés antiguas cuyo nombre empiece por `tranzitmotor-shell-`.

- **Registro condicional:** solo se registra si `location.protocol === 'https:'` o si el host es `localhost` / `127.0.0.1`.

### Modo offline
Gracias al precacheo completo del app shell, la aplicación es usable sin conexión una vez visitada por primera vez. El `OfflineBanner` avisa al usuario con el texto *"Estás sin conexión. Trabajando en modo local con IndexedDB."*.

### Capturas del plus PWA

![Instalacion](docs/capturas/01-pwa.png)
![Actualizacion](docs/capturas/02-pwa.png)
![Modo Offline](docs/capturas/03-pwa.png)
