export interface ProductNote {
  code: string;
  note: string;
  date: string; // YYYY-MM-DD or ISO string
  isSpecialOrder?: boolean; // Flagged as customer special request
  worker?: string;
  updatedAt?: string;
  patientName?: string;
}

export interface CatalogItem {
  code: string;
  desc: string;
  cost: number;
  price: number;
  dept: string;
  inv: number;
  max: number;
  fecha: string;
  catalog: string;
}

export interface VentasItem {
  code: string;
  vend: number;
  desc: string;
  cost: number;
  price: number;
  dept: string;
  catalog: string;
}

export interface PendingItem {
  code: string;
  desc: string;
  qty: number;
  origin: string;
  cycle: number;
  manual: boolean;
  cost: number;
  price: number;
  dept: string;
  max: number;
  catalog: string;
  originType: string;
  previousProviderId?: string;
  previousProviderStock?: number;
  previousProviderDate?: string;
  previousProviderText?: string;
  requestedAt?: string;
  isEqualInvSales?: boolean;
}

export interface KardexItem {
  id: string;
  date: string;
  code: string;
  desc: string;
  orderedQty?: number;
  oldInv?: number;
  newInv?: number;
  diffInv?: number;
  status: string;
  worker?: string;
  details?: string;
}

export interface ProviderRaw {
  code?: string;
  codigo?: string;
  barcode?: string;
  existence?: number;
  existencia?: number;
  providerName?: string;
  provider?: string;
}

export interface RowData {
  code: string;
  currentCycle: boolean;
  isPending: boolean;
  manualExtra: boolean;
  searchOnly: boolean;
  vend: number;
  prov: number;
  provStock: number;
  provText: string;
  provDate?: string;
  provDateOutdated?: boolean;
  provColorState?: 'verde' | 'amarillo' | 'naranja' | 'cobre' | 'rojo' | 'rojo_negrita' | 'gris';
  pedido: number;
  displayPedido: number;
  autoPedido: number;
  manual: boolean;
  cartConfirmed: boolean;
  goodInventory: boolean;
  excelente: boolean;
  excelenteSinMax: boolean;
  bugambilia: boolean;
  zeroNoProvider: boolean;
  coverage: string | number;
  coveragePct: number;
  inv: number;
  invAnt: number;
  teorico: number;
  dif: string | number;
  salidaExtra: boolean;
  desc: string;
  cost: number;
  pendingQty: number;
  pendingCost: number;
  pendingTotal: number;
  price: number;
  dept: string;
  fecha: string;
  age: string;
  noVenta: boolean;
  llego: boolean;
  sinmax: boolean;
  block: boolean;
  edited: boolean;
  origin: string;
  days: string;
  cycle: string | number;
  max: number;
  catalog: string;
  devProv?: boolean;
  provPrice?: number;
  normalizedSearchStr?: string;
  isExplicitZero?: boolean;
  previousProviderId?: string;
  previousProviderStock?: number;
  previousProviderDate?: string;
  previousProviderText?: string;
  cycleNum?: number;
  isEqualInvSales?: boolean;
  isRepeatedSale?: boolean;
  bajaVisible?: number;
  ventaSospechosa?: number;
  prevVend?: number;
}

export interface UserAccount {
  id: string;
  username: string;
  role: 'admin' | 'supervisor' | 'pharmacist';
  fullName: string;
  email?: string;
  lastLogin: string;
  createdAt: string;
  isCentralized: boolean; // Part of the centralized user database
  password?: string;      // User password for improved security
  branch?: string;        // Assigned branch (e.g., 'SAN MARTIN', 'NEZA', 'ALL')
  hidden?: boolean;       // Hidden/soft-deleted state
}

export interface ColumnVisibilityConfig {
  teorico: boolean;
  invAnt: boolean;
  dif: boolean;
  coverage: boolean;
  days: boolean;
  cycle: boolean;
  price: boolean;
  dept: boolean;
  fecha: boolean;
  status: boolean;
  max: boolean;
  subtotal: boolean;
  prov: boolean;
  sugerido: boolean;
  sugerido2: boolean;
  vend: boolean;
  inv: boolean;
  vtaMensual?: boolean;
  rank?: boolean;
  discrepancyTeorico: boolean;
}

export const DEFAULT_COLUMN_VISIBILITY: ColumnVisibilityConfig = {
  teorico: false, // Hidden by default as requested
  rank: true,
  invAnt: true,
  dif: true,
  coverage: true,
  days: true,
  cycle: true,
  price: true,
  dept: true,
  fecha: true,
  status: true,
  max: true,
  subtotal: true,
  prov: true,
  sugerido: true,
  sugerido2: false,
  vend: true,
  inv: true,
  vtaMensual: true,
  discrepancyTeorico: false // Hidden in discrepancies view by default
};

export interface PopupColumnVisibilityConfig {
  status: boolean;     // Estado / Cubito origen (Azul / Naranja)
  code: boolean;       // Código de Barras
  desc: boolean;       // Descripción / Producto
  stock: boolean;      // Stock / Inventario
  vend: boolean;       // Ventas
  prov: boolean;       // Proveedor / Oferta / Precio
  sugerido: boolean;   // Sugerido / AutoPedido
  pedido: boolean;     // Pedido Manual
  action: boolean;     // Botón de Acción
}

export const DEFAULT_POPUP_COLUMN_VISIBILITY: PopupColumnVisibilityConfig = {
  status: true,
  code: true,
  desc: true,
  stock: true,
  vend: true,
  prov: true,
  sugerido: true,
  pedido: true,
  action: true,
};

export interface AppFiles {
  catBase: string | null;
  ventas: string | null;
  catActual: string | null;
}

export interface DiscrepancyItem {
  code: string;
  desc: string;
  expectedQty: number;
  arrivedQty: number;
  excessQty: number;
  oldInv: number;
  newInv: number;
  sales: number;
  cost: number;
  date: string;
  fileSource?: string;
  isEqualInvSales?: boolean;
}

export interface OrderHistoryItem {
  code: string;
  desc: string;
  vend: number;
  pedido: number;
  inv: number;
  cost: number; // Provider cost if available, otherwise catalog cost
  costSource: 'PROVEEDOR' | 'INVENTARIO';
  catalogCost: number;
  dept: string;
  provider: string;
  cycleName?: string;
  date?: string;
}

export interface CycleHistoryEntry {
  id: string;
  title: string;
  date: string;
  branch?: string;
  periodStart?: string;
  periodEnd?: string;
  ordersCount?: number;
  ordersPieces?: number;
  items?: OrderHistoryItem[];
}

