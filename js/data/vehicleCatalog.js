export const VEHICLE_TYPES = [
  { value: 'Sedán', label: 'Sedán', icon: './assets/vehicles/sedan.svg' },
  { value: 'Hatchback', label: 'Hatchback', icon: './assets/vehicles/hatchback.svg' },
  { value: 'SUV', label: 'SUV', icon: './assets/vehicles/suv.svg' },
  { value: 'Camioneta', label: 'Camioneta', icon: './assets/vehicles/pickup.svg' },
  { value: 'Van', label: 'Van', icon: './assets/vehicles/van.svg' },
  { value: 'Motocicleta', label: 'Motocicleta', icon: './assets/vehicles/motorcycle.svg' },
  { value: 'Deportivo', label: 'Deportivo', icon: './assets/vehicles/sports.svg' }
];

export const FUEL_TYPES = ['Gasolina', 'Diésel', 'Híbrido', 'Eléctrico', 'GLP'];

export const SERVICE_CATEGORIES = [
  'Motor',
  'Frenos',
  'Neumáticos',
  'Fluidos',
  'Eléctrico',
  'Suspensión',
  'Transmisión',
  'General'
];

export const PART_CATEGORIES = ['Repuesto', 'Accesorio', 'Consumible', 'Herramienta'];

export const VEHICLE_CATALOG = {
  Toyota: ['Corolla', 'Yaris', 'Hilux', 'RAV4', 'Fortuner'],
  Chevrolet: ['Aveo', 'Cruze', 'Tahoe', 'Silverado', 'Captiva'],
  Ford: ['Fiesta', 'Focus', 'Escape', 'Ranger', 'Explorer'],
  Hyundai: ['Accent', 'Elantra', 'Tucson', 'Santa Fe', 'i10'],
  Kia: ['Rio', 'Cerato', 'Sportage', 'Sorento', 'Picanto'],
  Honda: ['Civic', 'Accord', 'CR-V', 'Fit', 'HR-V'],
  Nissan: ['Sentra', 'Versa', 'X-Trail', 'Frontier', 'Kicks'],
  Volkswagen: ['Gol', 'Jetta', 'Tiguan', 'Amarok', 'Polo']
};

export function getVehicleImageByType(type) {
  const found = VEHICLE_TYPES.find((item) => item.value === type);
  return found ? found.icon : './assets/vehicles/sedan.svg';
}
