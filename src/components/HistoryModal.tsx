import React from 'react';
import { PendingItem } from '../types';
import { X, Clock, Trash2, Calendar, ShoppingCart, Store } from 'lucide-react';
import { getCycleBadgeConfig } from '../lib/cycleUtils';

interface HistoryModalProps {
  pending: Record<string, PendingItem>;
  onClose?: () => void;
  onRemovePending: (code: string) => void;
  onUpdatePendingQty?: (code: string, qty: number) => void;
  onUpdatePedido?: (code: string, qty: number) => void;
  cart?: Record<string, any>;
  isInline?: boolean;
}

export default function HistoryModal({ 
  pending, 
  onClose, 
  onRemovePending,
  onUpdatePendingQty,
  onUpdatePedido,
  cart,
  isInline = false
}: HistoryModalProps) {
  const list = Object.values(pending);
  
  const estimatedUnitCost = (cost: number) => Number(cost || 0) * 1.007;
  const moneyFormat = (val: number) => {
    return val.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
  };

  const totalCost = list.reduce((sum, item) => sum + (Number(item.qty || 0) * estimatedUnitCost(item.cost)), 0);
  const totalQty = list.reduce((sum, item) => sum + Number(item.qty || 0), 0);

  const content = (
    <div className={`bg-white rounded-xl w-full flex flex-col border border-slate-200 overflow-hidden ${isInline ? 'shadow-sm my-2' : 'max-w-6xl max-h-[88vh] shadow-2xl animate-scaleUp'}`}>
      {/* Header */}
      <div className="bg-slate-50 p-4 flex items-center justify-between border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-indigo-50 border border-indigo-100 rounded-lg">
            <Clock className="w-4 h-4 text-indigo-600" />
          </div>
          <div>
            <h3 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider leading-none">Pendientes Activos por Recibir / Historial de Ciclos</h3>
            <p className="text-slate-400 text-[10px] mt-1.5 uppercase tracking-wide font-medium">Registro de proveedor solicitado anteriormente, días transcurridos y degradación de ciclo</p>
          </div>
        </div>
        {onClose && !isInline && (
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

        {/* Overview banner */}
        <div className="bg-indigo-50/50 px-6 py-3 border-b border-indigo-100/50 flex flex-wrap gap-6 text-xs text-indigo-900 font-bold justify-between items-center">
          <div className="flex items-center gap-4">
            <span>Códigos: <b className="text-indigo-600 font-extrabold text-sm">{list.length}</b></span>
            <span>Piezas Totales: <b className="text-indigo-600 font-extrabold text-sm">{totalQty}</b></span>
          </div>
          <div>
            <span>Monto Comprometido Estimado: <b className="text-indigo-600 font-extrabold text-sm">{moneyFormat(totalCost)}</b></span>
          </div>
        </div>

        {/* Content Table */}
        <div className="flex-1 overflow-y-auto p-4">
          {list.length > 0 ? (
            <div className="overflow-x-auto border border-slate-150 rounded-lg">
              <table className="w-full text-left text-xs border-collapse table-fixed min-w-[1000px]">
                <thead>
                  <tr className="bg-[#4a148c] text-white font-extrabold uppercase text-[10px] tracking-wider border-b border-[#3b0f70]">
                    <th className="py-2 px-3 w-28">Código</th>
                    <th className="py-2 px-3">Descripción</th>
                    <th className="py-2 px-2 text-center w-24">Degradación Ciclo</th>
                    <th className="py-2 px-3 w-44">Proveedor Anterior Solicitado</th>
                    <th className="py-2 px-3 w-28">Origen/Fecha</th>
                    <th className="py-2 px-3 text-right w-28">Costo Unit. (+6%)</th>
                    <th className="py-2 px-3 text-right w-28">Monto Total</th>
                    <th className="py-2 px-3 text-center w-28">Cant. Pedida</th>
                    <th className="py-2 px-3 text-center w-36">Estado en Ciclo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                  {list.map((item, idx) => {
                    const itemTotal = Number(item.qty || 0) * estimatedUnitCost(item.cost);
                    const isMovedToCart = cart && !!cart[item.code];
                    const cycleConfig = getCycleBadgeConfig(item.cycle || 1);

                    return (
                      <tr key={`${item.code}-${idx}`} className="hover:bg-slate-50/50 transition odd:bg-slate-50/30">
                        {/* Código */}
                        <td className="py-2 px-3 font-mono text-xs font-bold text-indigo-600 truncate">
                          {item.code}
                        </td>
                        
                        {/* Descripción */}
                        <td className="py-2 px-3 font-bold text-slate-800 truncate" title={item.desc}>
                          {item.desc || 'Sin descripción'}
                        </td>
                        
                        {/* Ciclo Degradación Badge */}
                        <td className="py-2 px-2 text-center">
                          <span className={`inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full font-black border shadow-3xs ${cycleConfig.bg}`}>
                            <span>{cycleConfig.icon}</span>
                            <span>{cycleConfig.text}</span>
                          </span>
                        </td>
                        
                        {/* Proveedor Anterior Solicitado */}
                        <td className="py-2 px-3">
                          {item.previousProviderText || item.previousProviderId ? (
                            <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-950 border border-amber-300 px-2 py-0.5 rounded font-mono text-[10.5px] font-extrabold truncate max-w-full shadow-3xs" title={item.previousProviderText}>
                              <Store className="w-3 h-3 text-amber-700 shrink-0" />
                              <span className="truncate">{item.previousProviderText || item.previousProviderId}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[10px] font-medium italic">Sin registro previo</span>
                          )}
                        </td>

                        {/* Origen/Fecha */}
                        <td className="py-2 px-3 text-slate-500 text-[11px] font-mono truncate" title={item.origin}>
                          {item.origin}
                        </td>
                        
                        {/* Costo Unit. */}
                        <td className="py-2 px-3 text-right font-mono text-slate-600">
                          {moneyFormat(estimatedUnitCost(item.cost))}
                        </td>
                        
                        {/* Monto Total */}
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          {moneyFormat(itemTotal)}
                        </td>
                        
                        {/* Cant. Pendiente */}
                        <td className="py-2 px-3 text-center">
                          <span className="font-extrabold text-xs text-slate-800 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md inline-block min-w-[40px]">
                            {item.qty}
                          </span>
                        </td>
                        
                        {/* Estado en Ciclo */}
                        <td className="py-2 px-3 text-center">
                          <div className="flex items-center justify-center">
                            {isMovedToCart ? (
                              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full text-[10px] font-extrabold shadow-2xs">
                                <ShoppingCart className="w-3 h-3" />
                                <span>En Carrito 🛒</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded-full text-[10px] font-extrabold shadow-2xs">
                                <Clock className="w-3 h-3" />
                                <span>No Llegó 🔁</span>
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-16">
              <div className="w-10 h-10 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-3">
                <Clock className="w-5 h-5 text-slate-400" />
              </div>
              <h4 className="text-slate-700 font-bold text-sm">No hay pendientes acumulados</h4>
              <p className="text-slate-400 text-xs max-w-xs mx-auto mt-1">
                Los códigos pedidos que se exporten con éxito pasarán a esta lista como tránsitos por recibir.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        {onClose && !isInline && (
          <div className="bg-slate-50 p-4 flex justify-end border-t border-slate-200">
            <button
              onClick={onClose}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-5 py-2 rounded-lg shadow-sm shadow-indigo-100 transition cursor-pointer"
            >
              Cerrar Historial
            </button>
          </div>
        )}
      </div>
  );

  if (isInline) {
    return content;
  }

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[99999] animate-fadeIn">
      {content}
    </div>
  );
}
