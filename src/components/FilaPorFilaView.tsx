import React, { useState, useEffect, useMemo } from 'react';
import { RowData, UserAccount } from '../types';
import { 
  ChevronLeft, 
  ChevronRight, 
  ShoppingBag, 
  RotateCcw, 
  CheckCircle, 
  Sparkles, 
  BarChart3, 
  Package, 
  TrendingUp, 
  Search, 
  Layers, 
  ArrowRight,
  Shield,
  Clock,
  List
} from 'lucide-react';
import { getProductHistoricalBenchmark, calculateSmartDemandPrediction, HistoricalSalesRecord } from '../data/historicalSalesData';

interface FilaPorFilaViewProps {
  rows: RowData[];
  cart: { [code: string]: { qty: number; desc: string; originType?: string } };
  pending: { [code: string]: any };
  onUpdateCartItem?: (code: string, qty: number, desc: string, originType?: string) => void;
  onUpdatePendingItem?: (code: string, qty: number, desc: string) => void;
  onUpdateCart?: (newCart: { [code: string]: { qty: number; desc: string; originType?: string } }) => void;
  onUpdatePending?: (newPending: { [code: string]: any }) => void;
  branch: string;
  historicalRecords: HistoricalSalesRecord[];
  currentUser?: UserAccount | null;
  onSwitchToTableView: () => void;
  onAddToast?: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
  onAddLog?: (log: string) => void;
}

export const FilaPorFilaView: React.FC<FilaPorFilaViewProps> = ({
  rows,
  cart,
  pending,
  onUpdateCartItem,
  onUpdatePendingItem,
  onUpdateCart,
  onUpdatePending,
  branch,
  historicalRecords,
  currentUser,
  onSwitchToTableView,
  onAddToast,
  onAddLog
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [filterQuery, setFilterQuery] = useState<string>('');
  const [inputQty, setInputQty] = useState<number>(0);

  // Filter rows if user types search query in single-row mode
  const filteredRows = useMemo(() => {
    if (!filterQuery.trim()) return rows;
    const q = filterQuery.toLowerCase().trim();
    return rows.filter(r => 
      r.code.toLowerCase().includes(q) || 
      r.desc.toLowerCase().includes(q) ||
      (r.dept && r.dept.toLowerCase().includes(q))
    );
  }, [rows, filterQuery]);

  // Keep index within range
  useEffect(() => {
    if (currentIndex >= filteredRows.length) {
      setCurrentIndex(Math.max(0, filteredRows.length - 1));
    }
  }, [filteredRows.length]);

  const currentRow = filteredRows[currentIndex] || null;

  // Sync input quantity when switching row
  useEffect(() => {
    if (currentRow) {
      const inCart = cart[currentRow.code]?.qty || 0;
      const defaultSuggest = currentRow.pedir > 0 ? currentRow.pedir : currentRow.vta > 0 ? currentRow.vta : 0;
      setInputQty(inCart > 0 ? inCart : defaultSuggest);
    } else {
      setInputQty(0);
    }
  }, [currentIndex, currentRow?.code]);

  // Historical benchmark comparison for current product
  const benchmark = useMemo(() => {
    if (!currentRow) return null;
    return getProductHistoricalBenchmark(currentRow.code, branch, historicalRecords);
  }, [currentRow?.code, branch, historicalRecords]);

  // Smart demand prediction engine (2024, 2025, 2026 sales velocity & seasonal trends)
  const smartPrediction = useMemo(() => {
    if (!currentRow) return null;
    return calculateSmartDemandPrediction(currentRow.code, currentRow.inv, branch, historicalRecords);
  }, [currentRow?.code, currentRow?.inv, branch, historicalRecords]);

  // Navigation Handlers
  const handleNext = () => {
    if (currentIndex < filteredRows.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  const handleAddToCartAndNext = () => {
    if (!currentRow) return;
    if (inputQty > 0) {
      if (onUpdateCartItem) {
        onUpdateCartItem(currentRow.code, inputQty, currentRow.desc, 'VENTA_PERIODO_FILA');
      } else if (onUpdateCart) {
        const newCart = { ...cart, [currentRow.code]: { qty: inputQty, desc: currentRow.desc, originType: 'VENTA_PERIODO_FILA' } };
        onUpdateCart(newCart);
      }
      if (onAddToast) onAddToast(`Añadido a Carrito: ${currentRow.desc} (${inputQty} pz)`, 'success');
      if (onAddLog) onAddLog(`[Fila por Fila] Carrito +${inputQty}: ${currentRow.code} - ${currentRow.desc}`);
    }
    handleNext();
  };

  const handleMarkPending = () => {
    if (!currentRow) return;
    const qtyToPending = inputQty > 0 ? inputQty : (currentRow.pedir || currentRow.vta || 1);
    if (onUpdatePendingItem) {
      onUpdatePendingItem(currentRow.code, qtyToPending, currentRow.desc);
    } else if (onUpdatePending) {
      const newPending = { ...pending, [currentRow.code]: { code: currentRow.code, desc: currentRow.desc, qty: qtyToPending, date: new Date().toISOString() } };
      onUpdatePending(newPending);
    }
    if (onAddToast) onAddToast(`Marcado como Pendiente: ${currentRow.desc} (${qtyToPending} pz)`, 'info');
    if (onAddLog) onAddLog(`[Fila por Fila] Pendiente +${qtyToPending}: ${currentRow.code} - ${currentRow.desc}`);
    handleNext();
  };

  // Keyboard navigation shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSwitchToTableView();
        return;
      }

      // Don't capture keyboard shortcuts if target is an input/textarea
      const targetTag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select') {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleAddToCartAndNext();
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleAddToCartAndNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, filteredRows, inputQty, currentRow]);

  if (!currentRow || filteredRows.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/90 shadow-sm max-w-xl mx-auto my-8 space-y-4 animate-fadeIn">
        <Package className="w-16 h-16 text-indigo-400 mx-auto animate-bounce" />
        <h3 className="text-lg font-black text-slate-800">No hay productos en esta lista</h3>
        <p className="text-xs text-slate-500 font-medium">
          Carga el archivo de ventas del período o inventario base para comenzar el proceso Fila por Fila.
        </p>
        <button
          onClick={onSwitchToTableView}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider transition shadow-sm cursor-pointer"
        >
          Volver a Modo Tabla Completa
        </button>
      </div>
    );
  }

  const inCartQty = cart[currentRow.code]?.qty || 0;
  const isPending = !!pending[currentRow.code];
  const progressPct = Math.round(((currentIndex + 1) / filteredRows.length) * 100);

  return (
    <div className="max-w-5xl mx-auto space-y-4 animate-fadeIn">
      {/* Top Banner Control Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center font-black text-lg shadow-sm">
            ⚡
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black tracking-tight text-slate-100 uppercase">
                Procesamiento Venta Período — Fila por Fila
              </h2>
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[9px] px-2 py-0.5 rounded-full font-extrabold uppercase">
                {branch}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium mt-0.5">
              Procesa un producto a la vez de forma limpia y enfócate en las ventas del ciclo.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Filter Search */}
          <div className="relative w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar en esta lista..."
              value={filterQuery}
              onChange={e => {
                setFilterQuery(e.target.value);
                setCurrentIndex(0);
              }}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold"
            />
          </div>

          <button
            type="button"
            onClick={onSwitchToTableView}
            className="bg-indigo-600 hover:bg-indigo-500 border border-indigo-400 text-white text-xs font-black px-4 py-2 rounded-xl transition-all duration-150 flex items-center gap-2 cursor-pointer shadow-md hover:scale-[1.02] active:scale-95 select-none"
            title="Regresar o cambiar a la tabla completa (Tecla Escape)"
          >
            <List className="w-4 h-4 text-white" />
            <span>Regresar a Tabla Completa</span>
            <span className="bg-indigo-900/60 text-indigo-200 text-[9px] px-1.5 py-0.5 rounded font-mono font-bold">ESC</span>
          </button>
        </div>
      </div>

      {/* Progress Bar & Counter */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-2xs space-y-2">
        <div className="flex justify-between items-center text-xs font-black text-slate-700">
          <span className="flex items-center gap-2">
            <span>Producto <b>{currentIndex + 1}</b> de <b>{filteredRows.length}</b></span>
            <span className="text-[10px] text-slate-400 font-semibold">({progressPct}% procesado)</span>
          </span>
          <div className="flex items-center gap-2 text-[10px]">
            <span className="bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-lg font-bold">
              ← Flecha Izq: Anterior
            </span>
            <span className="bg-indigo-50 text-indigo-900 border border-indigo-200 px-2 py-0.5 rounded-lg font-bold">
              ↵ Enter: Pedir y Siguiente
            </span>
            <span className="bg-emerald-50 text-emerald-900 border border-emerald-200 px-2 py-0.5 rounded-lg font-bold">
              Flecha Der →: Saltar
            </span>
          </div>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200/80">
          <div
            className="bg-indigo-600 h-full transition-all duration-300 rounded-full"
            style={{ width: `${((currentIndex + 1) / filteredRows.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Main Clean Row Card */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-md p-6 lg:p-8 space-y-6">
        {/* Header Product Card Info */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-slate-900 text-white font-mono font-black text-xs px-2.5 py-1 rounded-lg">
                {currentRow.code}
              </span>
              <span className="bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-black uppercase px-2.5 py-1 rounded-lg">
                {currentRow.dept || 'PRODUCTO'}
              </span>
              {currentRow.vta > 0 && (
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase px-2.5 py-1 rounded-lg flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 text-emerald-600" />
                  Ventas Período: {currentRow.vta} pz
                </span>
              )}
              {inCartQty > 0 && (
                <span className="bg-amber-500 text-white font-black text-[10px] uppercase px-2.5 py-1 rounded-lg shadow-2xs">
                  🛒 En Carrito: {inCartQty} pz
                </span>
              )}
              {isPending && (
                <span className="bg-sky-500 text-white font-black text-[10px] uppercase px-2.5 py-1 rounded-lg shadow-2xs">
                  🔁 En Pendientes
                </span>
              )}
            </div>

            <h1 className="text-xl lg:text-2xl font-black text-slate-900 tracking-tight leading-snug">
              {currentRow.desc}
            </h1>
          </div>

          <div className="flex items-center gap-4 bg-slate-50 border border-slate-200/80 p-3 rounded-2xl shrink-0">
            <div className="text-right">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Precio Público</span>
              <span className="text-lg font-black text-slate-900 font-mono">
                {Number(currentRow.price || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
              </span>
            </div>
            <div className="h-8 w-px bg-slate-200"></div>
            <div className="text-right">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Costo Neto</span>
              <span className="text-lg font-black text-slate-700 font-mono">
                {Number(currentRow.cost || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
              </span>
            </div>
          </div>
        </div>

        {/* 3 Key Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl space-y-1">
            <span className="text-[10px] font-extrabold text-slate-500 uppercase">Inventario Actual</span>
            <div className="text-xl font-black text-slate-900 font-mono">
              {currentRow.inv} <span className="text-xs font-normal text-slate-500">pz</span>
            </div>
          </div>

          <div className="bg-indigo-50/80 border border-indigo-200/80 p-3.5 rounded-xl space-y-1">
            <span className="text-[10px] font-extrabold text-indigo-800 uppercase">Venta Período</span>
            <div className="text-xl font-black text-indigo-950 font-mono">
              {currentRow.vta} <span className="text-xs font-normal text-indigo-700">pz</span>
            </div>
          </div>

          <div className="bg-amber-50/80 border border-amber-200/80 p-3.5 rounded-xl space-y-1">
            <span className="text-[10px] font-extrabold text-amber-900 uppercase">Sugerido / Pedir</span>
            <div className="text-xl font-black text-amber-950 font-mono">
              {currentRow.pedir} <span className="text-xs font-normal text-amber-800">pz</span>
            </div>
          </div>

          <div className="bg-emerald-50/80 border border-emerald-200/80 p-3.5 rounded-xl space-y-1">
            <span className="text-[10px] font-extrabold text-emerald-900 uppercase">Proveedor Sugerido</span>
            <div className="text-sm font-black text-emerald-950 truncate" title={currentRow.bestProviderName || 'P. NORMAL'}>
              {currentRow.bestProviderName || 'P. NORMAL'}
            </div>
          </div>
        </div>

        {/* Intelligent Demand Prediction Engine Card (Role Differentiated) */}
        {smartPrediction && (
          <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            {/* ADMINISTRADOR OR SUPERVISOR VIEW */}
            {(currentUser?.role === 'admin' || currentUser?.role === 'supervisor') ? (
              <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-800/60 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
                    <h4 className="text-xs font-black uppercase tracking-wider text-indigo-200">
                      PREDICCIÓN INTELIGENTE ELEVENTA 🤖 <span className="text-[10px] text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-500/30 font-bold ml-1">ADMINISTRADOR</span>
                    </h4>
                  </div>
                  <span className={`text-[10px] px-2.5 py-1 rounded-lg border ${smartPrediction.adminDiagnostic.badgeColor}`}>
                    {smartPrediction.adminDiagnostic.badgeText}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="bg-slate-800/80 border border-slate-700/80 p-3 rounded-xl space-y-1">
                    <span className="text-[9.5px] font-bold text-slate-400 block uppercase">Desplazamiento Anual</span>
                    <span className="font-mono font-black text-sm text-amber-300 block">
                      {smartPrediction.adminDiagnostic.annualSummary}
                    </span>
                    <span className="text-[10px] text-slate-300 font-semibold block">
                      Promedio: <b>{smartPrediction.avgAnnual} pz/año</b> ({smartPrediction.weeklyRunRate} pz/sem)
                    </span>
                  </div>

                  <div className="bg-slate-800/80 border border-slate-700/80 p-3 rounded-xl space-y-1">
                    <span className="text-[9.5px] font-bold text-slate-400 block uppercase">Análisis Trimestral (Q{smartPrediction.currentQuarterNum})</span>
                    <span className="font-mono font-black text-sm text-emerald-300 block">
                      Ventas Q{smartPrediction.currentQuarterNum}: {smartPrediction.currentQuarterSales} pz
                    </span>
                    <span className="text-[10px] text-indigo-200 font-semibold block">
                      {smartPrediction.adminDiagnostic.seasonalNotes}
                    </span>
                  </div>

                  <div className="bg-indigo-900/80 border border-indigo-700/80 p-3 rounded-xl space-y-1 flex flex-col justify-between">
                    <div>
                      <span className="text-[9.5px] font-bold text-indigo-300 block uppercase">Sugerido Inteligente</span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-black font-mono text-white">
                          {smartPrediction.suggestedQty} <span className="text-xs font-normal text-indigo-300">pz</span>
                        </span>
                        {smartPrediction.isSporadic && (
                          <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-400/30 px-1.5 py-0.5 rounded font-bold">
                            Max 1 pz (Esporádica)
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInputQty(smartPrediction.suggestedQty)}
                      className="mt-2 text-[10px] font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-2.5 py-1.5 rounded-lg transition-all text-center cursor-pointer shadow-xs active:scale-95"
                    >
                      Aplicar Sugerido ({smartPrediction.suggestedQty} pz) 🎯
                    </button>
                  </div>
                </div>

                <div className="bg-slate-950/70 border border-slate-800 p-2.5 rounded-xl text-[11px] text-slate-300 flex items-start gap-2">
                  <Shield className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-amber-300 font-bold block mb-0.5">Diagnóstico y Recomendación Operativa:</strong>
                    <span>{smartPrediction.adminDiagnostic.actionRecommendation}</span>
                  </div>
                </div>
              </div>
            ) : (
              /* AUXILIAR VIEW */
              <div className="bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      GUÍA RÁPIDA DE REPOSICIÓN ELEVENTA <span className="text-[10px] text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded font-bold ml-1">AUXILIAR</span>
                    </h4>
                  </div>
                  <span className={`text-[11px] px-3 py-1 rounded-xl border shadow-3xs ${smartPrediction.auxiliarGuidance.badgeClass}`}>
                    {smartPrediction.auxiliarGuidance.badgeLabel}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="space-y-1">
                    <div className="text-xs font-black text-slate-900">
                      Instrucción sugerida para Auxiliar:
                    </div>
                    <div className="text-xs font-bold text-indigo-900">
                      👉 {smartPrediction.auxiliarGuidance.simpleInstruction}
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      {smartPrediction.auxiliarGuidance.tooltip}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInputQty(smartPrediction.suggestedQty)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs px-4 py-2 rounded-xl transition cursor-pointer shrink-0 shadow-sm active:scale-95 flex items-center gap-1.5"
                  >
                    <span>Cargar {smartPrediction.suggestedQty} pz</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quantity Input and Action Buttons */}
        <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-800 uppercase tracking-wider block">
                Cantidad a Pedir en Carrito:
              </label>
              <p className="text-[10px] text-slate-500 font-medium">
                Ingresa la cantidad directamente o usa las sugerencias rápidas.
              </p>
            </div>

            {/* Stepper Input */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInputQty(prev => Math.max(0, prev - 1))}
                className="w-10 h-10 rounded-xl bg-white border border-slate-300 text-slate-800 font-black text-lg hover:bg-slate-100 transition shadow-2xs cursor-pointer flex items-center justify-center"
              >
                -
              </button>
              <input
                type="number"
                min="0"
                value={inputQty}
                onChange={e => setInputQty(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-24 h-10 border-2 border-indigo-500 rounded-xl font-mono font-black text-lg text-center bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 shadow-inner"
              />
              <button
                type="button"
                onClick={() => setInputQty(prev => prev + 1)}
                className="w-10 h-10 rounded-xl bg-white border border-slate-300 text-slate-800 font-black text-lg hover:bg-slate-100 transition shadow-2xs cursor-pointer flex items-center justify-center"
              >
                +
              </button>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-2 border-t border-indigo-100 pt-3">
            <span className="text-[10px] font-black text-slate-500 uppercase">Ajustes Rápidos:</span>
            {[
              { label: 'Sugerido (' + (currentRow.pedir || currentRow.vta || 1) + ')', val: currentRow.pedir || currentRow.vta || 1 },
              { label: '+1', val: inputQty + 1 },
              { label: '+2', val: inputQty + 2 },
              { label: '+5', val: inputQty + 5 },
              { label: '+10', val: inputQty + 10 },
              { label: '0 (Vaciar)', val: 0 }
            ].map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setInputQty(p.val)}
                className="bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-extrabold px-3 py-1.5 rounded-xl transition cursor-pointer shadow-3xs"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <button
              type="button"
              onClick={handleAddToCartAndNext}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-black py-3 px-4 rounded-xl shadow-md hover:shadow-lg transition-all duration-150 flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Agregar a Carrito y Siguiente ↵</span>
            </button>

            <button
              type="button"
              onClick={handleMarkPending}
              className="bg-sky-600 hover:bg-sky-700 text-white font-black py-3 px-4 rounded-xl shadow-sm transition flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Marcar Pendiente</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="bg-slate-200 hover:bg-slate-300 text-slate-800 font-extrabold py-3 px-4 rounded-xl transition flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
            >
              <span>Saltar Producto →</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Footer Navigation bar */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
              currentIndex === 0
                ? 'text-slate-300 border border-slate-200 cursor-not-allowed'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>← Producto Anterior</span>
          </button>

          <span className="text-xs font-extrabold text-slate-500 font-mono">
            Fila {currentIndex + 1} de {filteredRows.length}
          </span>

          <button
            type="button"
            onClick={handleNext}
            disabled={currentIndex === filteredRows.length - 1}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
              currentIndex === filteredRows.length - 1
                ? 'text-slate-300 border border-slate-200 cursor-not-allowed'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
            }`}
          >
            <span>Siguiente Producto →</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
