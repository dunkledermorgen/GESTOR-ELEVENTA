import React, { useState, useMemo } from 'react';
import { 
  Search, 
  ShoppingCart, 
  RefreshCw, 
  Plus, 
  Minus, 
  Trash2, 
  Download, 
  Building2, 
  X, 
  Package, 
  CheckCircle2,
  DollarSign,
  Layers,
  ArrowRight,
  SlidersHorizontal,
  ChevronDown,
  Sparkles,
  Check
} from 'lucide-react';
import { RowData, UserAccount } from '../types';

interface BasicOrderViewProps {
  rows: RowData[];
  cart: Record<string, { qty: number; desc: string; originType: string }>;
  onUpdatePedido: (code: string, qty: number) => void;
  providersMap: Map<string, any[]>;
  selectedProviders: Map<string, string>;
  onSelectProvider: (code: string, providerId: string) => void;
  branch: string;
  onExportPedido: () => void;
  onToggleFullMode: () => void;
  currentUser: UserAccount | null;
  isSyncing: boolean;
  onManualSyncAll: () => void;
  onOpenNewProductModal?: () => void;
}

export const BasicOrderView: React.FC<BasicOrderViewProps> = ({
  rows,
  cart,
  onUpdatePedido,
  providersMap,
  selectedProviders,
  onSelectProvider,
  branch,
  onExportPedido,
  onToggleFullMode,
  currentUser,
  isSyncing,
  onManualSyncAll,
  onOpenNewProductModal
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('all');
  const [onlyInCartFilter, setOnlyInCartFilter] = useState(false);
  const [showCartDrawer, setShowCartDrawer] = useState(false);

  // Extract unique provider names from providersMap for the provider filter
  const availableProviders = useMemo(() => {
    const provSet = new Set<string>();
    providersMap.forEach((offerList) => {
      offerList.forEach(offer => {
        const name = offer.providerName || offer.provider || offer.name;
        if (name) provSet.add(String(name).trim());
      });
    });
    return Array.from(provSet).sort();
  }, [providersMap]);

  // Filter rows based on search, provider filter, and cart filter
  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    return rows.filter(row => {
      // 1. Cart filter
      if (onlyInCartFilter) {
        const inCartQty = cart[row.code]?.qty || 0;
        if (inCartQty <= 0 && row.pedido <= 0) return false;
      }

      // 2. Search query filter (Search glass / Buscador)
      if (q) {
        const matchCode = row.code.toLowerCase().includes(q);
        const matchDesc = (row.desc || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q);
        const matchDept = (row.dept || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q);
        const matchProv = (row.provText || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q);
        if (!matchCode && !matchDesc && !matchDept && !matchProv) return false;
      }

      // 3. Provider filter (Cambiar proveedores)
      if (providerFilter !== 'all') {
        const rowProvText = (row.provText || '').toLowerCase();
        const selectedProvId = selectedProviders.get(row.code)?.toLowerCase();
        const targetProv = providerFilter.toLowerCase();

        const offers = providersMap.get(row.code) || [];
        const hasMatchingOffer = offers.some(o => 
          (o.providerName || o.provider || o.name || '').toLowerCase().includes(targetProv)
        );

        if (!rowProvText.includes(targetProv) && selectedProvId !== targetProv && !hasMatchingOffer) {
          return false;
        }
      }

      return true;
    });
  }, [rows, searchQuery, providerFilter, onlyInCartFilter, cart, selectedProviders, providersMap]);

  // Calculate cart totals
  const cartItemsCount = useMemo(() => {
    return Object.values(cart).reduce((sum: number, item: { qty: number }) => sum + (item.qty > 0 ? 1 : 0), 0);
  }, [cart]);

  const totalPiecesCount = useMemo(() => {
    return Object.values(cart).reduce((sum: number, item: { qty: number }) => sum + (Number(item.qty) || 0), 0);
  }, [cart]);

  const totalCartMoney = useMemo(() => {
    return rows.reduce((sum, r) => {
      const qty = cart[r.code]?.qty || r.pedido || 0;
      if (qty <= 0) return sum;
      const unitCost = r.provPrice || r.cost || 0;
      return sum + (qty * unitCost);
    }, 0);
  }, [rows, cart]);

  // Items currently in order
  const cartRowsList = useMemo(() => {
    return rows.filter(r => (cart[r.code]?.qty || 0) > 0 || r.pedido > 0);
  }, [rows, cart]);

  return (
    <div className="min-h-screen eleventa-app-bg text-[#1C2836] flex flex-col font-sans">
      {/* HEADER MODO BÁSICO ELEVENTA */}
      <header className="eleventa-titlebar text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Logo & Mode switch */}
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-b from-[#FFFFFF] to-[#D5E4F7] p-1.5 rounded text-[#0D2D5E] border border-[#2B579A] shadow-sm flex items-center justify-center">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-sm tracking-wide text-white uppercase drop-shadow-xs">
                  ELEVENTA PDV <span className="text-amber-300">Modo Pedidos</span>
                </h1>
                <span className="bg-gradient-to-b from-[#FFFFFF] to-[#E1E8F4] text-[#002B99] text-[9.5px] px-2 py-0.5 rounded font-black uppercase tracking-wider border border-[#2B579A] shadow-xs">
                  BambuCode
                </span>
              </div>
              <p className="text-[10.5px] text-blue-100 font-semibold">
                Sucursal: <b className="text-white">{branch}</b> • Buscador & Registro de Pedidos
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Sync Providers button */}
            <button
              onClick={onManualSyncAll}
              disabled={isSyncing}
              className={`eleventa-btn-success text-xs px-3 py-1.5 flex items-center gap-1.5 cursor-pointer shadow-xs ${
                isSyncing ? 'opacity-70 cursor-wait' : ''
              }`}
              title="Sincronizar proveedores en vivo"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Sincronizando...' : 'Actualizar Ofertas'}</span>
            </button>

            {/* Shopping Cart Trigger */}
            <button
              onClick={() => setShowCartDrawer(true)}
              className="eleventa-btn-primary text-xs px-3.5 py-1.5 flex items-center gap-2 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4 text-[#002B99]" />
              <span>Mi Pedido ({cartItemsCount})</span>
              {totalPiecesCount > 0 && (
                <span className="bg-[#002B99] text-white font-black text-[10.5px] px-2 py-0.5 rounded-full">
                  {totalPiecesCount} pz
                </span>
              )}
            </button>

            {/* Toggle back to full advanced mode */}
            <button
              onClick={onToggleFullMode}
              className="eleventa-btn text-xs px-3 py-1.5 flex items-center gap-1 cursor-pointer"
              title="Ver todas las pestañas avanzadas (Historial, KPIs, Conciliaciones)"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 inline" />
              <span className="hidden md:inline">Modo Completo</span>
            </button>
          </div>
        </div>
      </header>

      {/* CONTROLES DE BÚSQUEDA Y PROVEEDOR */}
      <section className="bg-white border-b border-slate-200/80 sticky top-[57px] z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 py-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            
            {/* 1. BUSCADOR CON LUPA (Search Bar) */}
            <div className="md:col-span-7 relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Search className="w-5 h-5 text-indigo-600" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="🔍 Buscador: escribe código, nombre de medicamento o departamento..."
                className="w-full pl-11 pr-10 py-2.5 bg-slate-50 border-2 border-slate-200 focus:border-indigo-500 rounded-2xl text-sm font-semibold text-slate-900 placeholder-slate-400 focus:outline-none transition-colors shadow-2xs"
                autoFocus
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* 2. CAMBIAR PROVEEDORES (Provider Selector) */}
            <div className="md:col-span-5 flex items-center gap-2">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Building2 className="w-4 h-4 text-emerald-600" />
                </div>
                <select
                  value={providerFilter}
                  onChange={e => setProviderFilter(e.target.value)}
                  className="w-full pl-9 pr-8 py-2.5 bg-slate-50 border-2 border-slate-200 focus:border-indigo-500 rounded-2xl text-xs font-bold text-slate-800 focus:outline-none cursor-pointer appearance-none shadow-2xs"
                >
                  <option value="all">🏢 Todos los Proveedores ({availableProviders.length})</option>
                  {availableProviders.map(prov => (
                    <option key={prov} value={prov}>
                      📦 {prov}
                    </option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>

              {/* Cart filter pill toggle */}
              <button
                onClick={() => setOnlyInCartFilter(!onlyInCartFilter)}
                className={`px-3 py-2.5 rounded-2xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 shrink-0 border-2 ${
                  onlyInCartFilter
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">En Pedido</span>
                <span className="sm:hidden">Pedido</span>
                {onlyInCartFilter && <Check className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Quick Stats Row */}
          <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 font-semibold pt-1 border-t border-slate-100 gap-2">
            <div>
              Mostrando <b className="text-slate-900 font-extrabold">{filteredRows.length}</b> productos 
              {searchQuery && <span> para "{searchQuery}"</span>}
              {providerFilter !== 'all' && <span> de proveedor <b className="text-emerald-700">{providerFilter}</b></span>}
            </div>

            <div className="flex items-center gap-4 text-slate-700">
              <span>Total pz en pedido: <b className="text-indigo-700 font-black">{totalPiecesCount} pz</b></span>
              <span>Total costo est: <b className="text-emerald-700 font-black">${totalCartMoney.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN</b></span>
            </div>
          </div>
        </div>
      </section>

      {/* LISTA DE PRODUCTOS - MODO BÁSICO */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4">
        {filteredRows.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center my-8 shadow-2xs">
            <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-4">
              <Search className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-800 mb-1">
              No se encontraron productos
            </h3>
            <p className="text-slate-500 text-xs max-w-md mx-auto mb-6">
              Prueba buscar con otra palabra clave, cambiar el filtro de proveedor o limpiar el buscador.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => { setSearchQuery(''); setProviderFilter('all'); setOnlyInCartFilter(false); }}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Limpiar Filtros
              </button>
              {onOpenNewProductModal && (
                <button
                  onClick={onOpenNewProductModal}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Añadir Producto Nuevo</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredRows.map(row => {
              const currentOrderedQty = cart[row.code]?.qty || row.pedido || 0;
              const isSelectedInCart = currentOrderedQty > 0;
              const offerList = providersMap.get(row.code) || [];
              const activeProvName = selectedProviders.get(row.code) || (offerList[0]?.providerName || offerList[0]?.provider || row.provText || 'Sugerido');
              const costUnit = row.provPrice || row.cost || 0;

              return (
                <div
                  key={row.code}
                  className={`bg-white rounded-2xl p-4 border transition-all duration-200 flex flex-col justify-between ${
                    isSelectedInCart 
                      ? 'border-indigo-500 ring-2 ring-indigo-500/10 shadow-md bg-indigo-50/20' 
                      : 'border-slate-200/90 hover:border-slate-300 shadow-2xs hover:shadow-xs'
                  }`}
                >
                  {/* Top Header: Code, Dept & Badge */}
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="font-mono text-[11px] font-black text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
                        {row.code}
                      </span>

                      {isSelectedInCart ? (
                        <span className="bg-indigo-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md flex items-center gap-1 animate-fadeIn">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>EN PEDIDO: {currentOrderedQty} PZ</span>
                        </span>
                      ) : row.autoPedido > 0 ? (
                        <span className="bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold px-2 py-0.5 rounded-md">
                          Sugerido: {row.autoPedido} pz
                        </span>
                      ) : null}
                    </div>

                    {/* Description / Name */}
                    <h3 className="font-extrabold text-sm text-slate-900 leading-snug mb-2 line-clamp-2">
                      {row.desc || 'SIN DESCRIPCIÓN'}
                    </h3>

                    {/* Key Info Grid */}
                    <div className="grid grid-cols-3 gap-1.5 bg-slate-50 border border-slate-150 rounded-xl p-2 mb-3 text-center text-[11px]">
                      <div>
                        <span className="text-[9.5px] font-bold text-slate-400 block uppercase">Stock</span>
                        <b className={`font-black ${row.inv === 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                          {row.inv} pz
                        </b>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold text-slate-400 block uppercase">Máximo</span>
                        <b className="font-black text-slate-800">
                          {row.max || '—'}
                        </b>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold text-slate-400 block uppercase">Costo Est.</span>
                        <b className="font-black text-emerald-700">
                          ${costUnit > 0 ? costUnit.toFixed(2) : '—'}
                        </b>
                      </div>
                    </div>

                    {/* CAMBIAR PROVEEDOR (Per Item Provider Switcher) */}
                    <div className="mb-3.5 bg-slate-100/80 border border-slate-200/80 rounded-xl p-2">
                      <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-500 mb-1">
                        <span className="flex items-center gap-1 uppercase">
                          <Building2 className="w-3 h-3 text-emerald-600" />
                          Proveedor:
                        </span>
                        {offerList.length > 1 && (
                          <span className="text-emerald-700 font-bold bg-emerald-100/80 px-1.5 py-0.2 rounded">
                            {offerList.length} opciones
                          </span>
                        )}
                      </div>

                      {offerList.length > 1 ? (
                        <select
                          value={selectedProviders.get(row.code) || ''}
                          onChange={e => onSelectProvider(row.code, e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                        >
                          <option value="">Auto: {offerList[0]?.providerName || offerList[0]?.provider || 'Mejor Opción'}</option>
                          {offerList.map((offer, idx) => {
                            const name = offer.providerName || offer.provider || `Opción ${idx + 1}`;
                            const cost = offer.cost || offer.precio || row.cost;
                            const stock = offer.existence ?? offer.existencia ?? offer.stock ?? 0;
                            return (
                              <option key={idx} value={name}>
                                {name} - ${Number(cost).toFixed(2)} ({stock} en stock)
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <div className="text-xs font-bold text-slate-800 truncate flex items-center justify-between">
                          <span>{row.provText || 'Proveedor General'}</span>
                          {row.provStock > 0 && (
                            <span className="text-[10px] font-normal text-slate-500">
                              (Stock: {row.provStock})
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* HACER PEDIDO CONTROLS (Quantity Controls) */}
                  <div className="pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 p-1 rounded-xl">
                        {/* Minus button */}
                        <button
                          onClick={() => onUpdatePedido(row.code, Math.max(0, currentOrderedQty - 1))}
                          disabled={currentOrderedQty <= 0}
                          className="w-8 h-8 bg-white text-slate-800 rounded-lg font-black border border-slate-200 hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-white transition cursor-pointer flex items-center justify-center shadow-2xs"
                          title="Restar 1 pieza"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>

                        {/* Numeric input */}
                        <input
                          type="number"
                          min="0"
                          value={currentOrderedQty === 0 ? '' : currentOrderedQty}
                          placeholder="0"
                          onChange={e => {
                            const val = parseInt(e.target.value || '0', 10);
                            onUpdatePedido(row.code, isNaN(val) ? 0 : Math.max(0, val));
                          }}
                          className="w-14 text-center font-black text-sm text-slate-900 bg-transparent focus:outline-none"
                        />

                        {/* Plus button */}
                        <button
                          onClick={() => onUpdatePedido(row.code, currentOrderedQty + 1)}
                          className="w-8 h-8 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-black transition cursor-pointer flex items-center justify-center shadow-2xs"
                          title="Sumar 1 pieza"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Fast Adder Buttons (+5, Zero) */}
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => onUpdatePedido(row.code, currentOrderedQty + 5)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs rounded-xl transition cursor-pointer"
                          title="Agregar 5 piezas"
                        >
                          +5
                        </button>

                        {currentOrderedQty > 0 && (
                          <button
                            onClick={() => onUpdatePedido(row.code, 0)}
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl transition cursor-pointer"
                            title="Quitar del pedido"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* FIXED BOTTOM FLOATING CART SUMMARY BAR */}
      <div className="sticky bottom-0 z-20 bg-slate-900 text-white border-t border-slate-800 shadow-xl p-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-sm">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-slate-400 font-bold block uppercase tracking-wider">
                  Resumen de Pedido
                </span>
                <div className="flex items-center gap-2">
                  <b className="text-base text-white font-extrabold">{cartItemsCount} productos</b>
                  <span className="text-slate-500">•</span>
                  <b className="text-indigo-400 font-black">{totalPiecesCount} piezas totales</b>
                </div>
              </div>
            </div>

            <div className="hidden sm:block h-8 w-px bg-slate-800"></div>

            <div className="hidden sm:block">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                Monto Estimado Total
              </span>
              <b className="text-emerald-400 text-base font-black">
                ${totalCartMoney.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN
              </b>
            </div>
          </div>

          {/* Export / Finish Order Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCartDrawer(true)}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Ver Lista
            </button>

            <button
              onClick={onExportPedido}
              disabled={cartItemsCount === 0}
              className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 shadow-md cursor-pointer ${
                cartItemsCount > 0
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-950/20'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>EXPORTAR Y FINALIZAR PEDIDO</span>
            </button>
          </div>
        </div>
      </div>

      {/* DRAWER / MODAL DEL CARRITO DE PEDIDO (MI PEDIDO) */}
      {showCartDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-end animate-fadeIn">
          <div className="bg-white w-full max-w-xl h-full shadow-2xl flex flex-col justify-between overflow-hidden animate-slideIn">
            
            {/* Drawer Header */}
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-600 rounded-xl text-white">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-extrabold text-base text-white">Mi Pedido Confirmado</h2>
                  <p className="text-xs text-slate-400 font-medium">
                    {cartItemsCount} productos • {totalPiecesCount} piezas
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowCartDrawer(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Drawer Body - Items List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {cartRowsList.length === 0 ? (
                <div className="text-center py-16 text-slate-400">
                  <ShoppingCart className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p className="text-sm font-bold text-slate-600">El carrito está vacío</p>
                  <p className="text-xs text-slate-400 mt-1">Busca productos y suma piezas para crear tu pedido.</p>
                </div>
              ) : (
                cartRowsList.map(row => {
                  const qty = cart[row.code]?.qty || row.pedido || 0;
                  const unitCost = row.provPrice || row.cost || 0;
                  const itemTotal = qty * unitCost;

                  return (
                    <div
                      key={row.code}
                      className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-3xs"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-mono text-[10px] font-black text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                            {row.code}
                          </span>
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
                            {row.provText || 'Proveedor'}
                          </span>
                        </div>
                        <h4 className="font-extrabold text-xs text-slate-900 truncate">
                          {row.desc}
                        </h4>
                        <div className="text-[11px] text-slate-500 mt-0.5 font-medium">
                          ${unitCost.toFixed(2)} c/u • Subtotal: <b className="text-emerald-700 font-extrabold">${itemTotal.toFixed(2)}</b>
                        </div>
                      </div>

                      {/* Quantity Controls in Drawer */}
                      <div className="flex items-center gap-1 bg-white border border-slate-200 p-1 rounded-xl">
                        <button
                          onClick={() => onUpdatePedido(row.code, Math.max(0, qty - 1))}
                          className="w-7 h-7 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-black transition cursor-pointer flex items-center justify-center text-xs"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center font-black text-xs text-slate-900">
                          {qty}
                        </span>
                        <button
                          onClick={() => onUpdatePedido(row.code, qty + 1)}
                          className="w-7 h-7 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-black transition cursor-pointer flex items-center justify-center text-xs"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Drawer Footer */}
            <div className="bg-slate-50 border-t border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-slate-600">Monto Estimado:</span>
                <span className="font-black text-emerald-700 text-lg">
                  ${totalCartMoney.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setShowCartDrawer(false)}
                  className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Seguir Buscando
                </button>
                <button
                  onClick={() => {
                    setShowCartDrawer(false);
                    onExportPedido();
                  }}
                  disabled={cartItemsCount === 0}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold text-xs rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>Exportar Pedido</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
      {/* ELEVENTA BOTTOM BAR WITH GIANT PRICE COUNTER */}
      <footer className="sticky bottom-0 z-30 eleventa-statusbar border-t-2 border-[#9BA2B0] bg-[#EAECEF] p-3 shadow-lg">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-xs text-[#1C2836]">
              <b className="text-[#002B99] text-sm">{cartItemsCount}</b> Productos en el pedido actual ({totalPiecesCount} piezas).
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-[#5A6578] block">Total Estimado del Pedido:</span>
              <span className="eleventa-big-price text-2xl md:text-3xl text-[#002B99]">
                ${totalCartMoney.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <button
              onClick={onExportPedido}
              disabled={cartItemsCount === 0}
              className="eleventa-btn-success px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>Exportar Pedido</span>
            </button>
          </div>
        </div>
      </footer>

      {/* ELEVENTA FOOTER COPYRIGHT NOTICE */}
      <div className="bg-[#DFE3EA] border-t border-[#B0B6C2] px-4 py-1 text-center text-[10px] font-semibold text-[#5A6578]">
        GESTOR PEDIDOS ELEVENTA (2.4.5) • Extensión Oficial Bambu Code PDV • Farmacia Omega {branch}
      </div>
    </div>
  );
};

export default BasicOrderView;
