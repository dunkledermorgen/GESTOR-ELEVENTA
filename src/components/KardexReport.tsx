import React, { useState } from 'react';
import { 
  TrendingUp, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  HelpCircle, 
  Search, 
  Download, 
  Calendar, 
  Filter, 
  RefreshCw,
  ShoppingBag
} from 'lucide-react';

export interface KardexEntry {
  id: string;
  date: string;
  code: string;
  desc: string;
  orderedQty: number;
  oldInv: number;
  newInv: number;
  diffInv: number;
  status: string;
  price: number;
  worker?: string;
  dept?: string;
}

interface KardexReportProps {
  kardexList: KardexEntry[];
  onClearKardex?: () => void;
}

export default function KardexReport({ kardexList, onClearKardex }: KardexReportProps) {
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Stats calculation
  const totalEntries = kardexList.length;
  const orderedItems = kardexList.filter(x => x.orderedQty > 0);
  const arrivedFull = orderedItems.filter(x => x.status === 'LLEGÓ').length;
  const arrivedPartial = orderedItems.filter(x => x.status === 'PARCIAL').length;
  const notArrived = orderedItems.filter(x => x.status === 'NO LLEGÓ').length;
  const enteredUnordered = kardexList.filter(x => x.status === 'ENTRÓ SIN PEDIR').length;

  const arrivedRate = orderedItems.length > 0 
    ? Math.round(((arrivedFull + arrivedPartial * 0.5) / orderedItems.length) * 100) 
    : 0;

  // Filtering
  const filteredList = kardexList.filter(x => {
    const statusMatch = filterStatus === 'all' || x.status === filterStatus;
    const haystack = `${x.code} ${x.desc} ${x.status}`.toLowerCase();
    const queryMatch = haystack.includes(searchQuery.toLowerCase().trim());
    return statusMatch && queryMatch;
  });

  // Export to CSV helper
  const exportKardexCSV = () => {
    if (kardexList.length === 0) return;
    const headers = ['ID', 'Fecha', 'Código', 'Descripción', 'Pedido', 'Inv. Anterior', 'Inv. Nuevo', 'Diferencia', 'Estado', 'Costo Unitario', 'Total Costo'];
    const rows = kardexList.map(x => [
      x.id,
      x.date,
      `"${x.code}"`,
      `"${x.desc.replace(/"/g, '""')}"`,
      x.orderedQty,
      x.oldInv,
      x.newInv,
      x.diffInv,
      x.status,
      x.price,
      (x.diffInv > 0 ? x.diffInv : x.orderedQty) * x.price
    ]);

    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `kardex_movimientos_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-5.5 h-5.5 text-indigo-600" />
            <span>Kárdex de Movimientos de Pedidos</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Historial de comparación de inventarios: control de mercancía pedida, recibida y no solicitada.
          </p>
        </div>
        
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={exportKardexCSV}
            disabled={kardexList.length === 0}
            className={`text-xs font-bold px-3.5 py-2 rounded-xl border flex items-center gap-1.5 transition ${
              kardexList.length > 0
                ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-sm cursor-pointer'
                : 'bg-slate-50 text-slate-400 border-slate-100 cursor-not-allowed'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>Exportar Reporte (CSV)</span>
          </button>
        </div>
      </div>

      {/* Stats Bento Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Acc Rate */}
        <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/50 border border-indigo-100 p-4 rounded-2xl shadow-2xs relative overflow-hidden">
          <span className="text-[10px] uppercase font-bold text-indigo-600 tracking-wider">Tasa de Surtido</span>
          <div className="text-2xl font-black text-indigo-950 mt-1">{arrivedRate}%</div>
          <p className="text-[10px] text-indigo-800/80 mt-1.5 font-medium">De productos pedidos que llegaron al inventario.</p>
          <div className="absolute right-4 bottom-4 text-indigo-200 pointer-events-none font-bold text-4xl">Ω</div>
        </div>

        {/* Llegados */}
        <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-[10px] uppercase font-bold tracking-wider">
            <span>Surtido Total</span>
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{arrivedFull} <span className="text-xs text-slate-400 font-bold">códigos</span></div>
          <p className="text-[10px] text-emerald-600/95 mt-1.5 font-bold flex items-center gap-1">
            <span>● Recibidos por completo</span>
          </p>
        </div>

        {/* No Llegados */}
        <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-[10px] uppercase font-bold tracking-wider">
            <span>Faltas (No Llegó)</span>
            <XCircle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{notArrived} <span className="text-xs text-slate-400 font-bold">códigos</span></div>
          <p className="text-[10px] text-rose-600/95 mt-1.5 font-bold flex items-center gap-1">
            <span>● Se quedan en el carrito activo</span>
          </p>
        </div>

        {/* Entró sin pedir */}
        <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-[10px] uppercase font-bold tracking-wider">
            <span>Entró sin pedir</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{enteredUnordered} <span className="text-xs text-slate-400 font-bold">códigos</span></div>
          <p className="text-[10px] text-amber-600 mt-1.5 font-bold flex items-center gap-1">
            <span>● Exceso o no solicitado</span>
          </p>
        </div>
      </div>

      {/* Filter and Table Card */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        {/* Controls Header */}
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row items-center gap-4 justify-between bg-slate-50/50">
          <div className="relative w-full md:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por código, descripción..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9.5 pr-4 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 bg-white placeholder-slate-400 font-medium text-slate-800"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs font-bold text-slate-500 mr-1">Filtrar:</span>
            <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                onClick={() => setFilterStatus('all')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                  filterStatus === 'all' ? 'bg-white text-slate-800 shadow-3xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Todos ({totalEntries})
              </button>
              <button
                onClick={() => setFilterStatus('LLEGÓ')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                  filterStatus === 'LLEGÓ' ? 'bg-emerald-500 text-white shadow-3xs' : 'text-slate-500 hover:text-emerald-600'
                }`}
              >
                Llegó ({arrivedFull})
              </button>
              <button
                onClick={() => setFilterStatus('NO LLEGÓ')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                  filterStatus === 'NO LLEGÓ' ? 'bg-rose-500 text-white shadow-3xs' : 'text-slate-500 hover:text-rose-600'
                }`}
              >
                No Llegó ({notArrived})
              </button>
              <button
                onClick={() => setFilterStatus('ENTRÓ SIN PEDIR')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                  filterStatus === 'ENTRÓ SIN PEDIR' ? 'bg-amber-500 text-white shadow-3xs' : 'text-slate-500 hover:text-amber-600'
                }`}
              >
                Sin Pedido ({enteredUnordered})
              </button>
            </div>
          </div>
        </div>

        {/* Table Container */}
        <div className="overflow-x-auto">
          {filteredList.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs font-medium space-y-2">
              <ShoppingBag className="w-10 h-10 mx-auto text-slate-300" />
              <p>No se encontraron movimientos registrados en el Kárdex.</p>
              <p className="text-[10px] text-slate-400">Los movimientos se generan al cargar un inventario nuevo después de exportar el pedido o al modificar piezas.</p>
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse min-w-[1000px]">
              <thead>
                <tr className="bg-[#581c87] text-white font-extrabold uppercase text-[10px] tracking-wider border-b border-[#4c1d95]">
                  <th className="py-2.5 px-3 w-36">Fecha / Hora</th>
                  <th className="py-2.5 px-3 w-28">Código</th>
                  <th className="py-2.5 px-3">Descripción del Producto</th>
                  <th className="py-2.5 px-3 w-48">Movimiento</th>
                  <th className="py-2.5 px-2 text-center w-20">Había</th>
                  <th className="py-2.5 px-2 text-center w-24">Tipo</th>
                  <th className="py-2.5 px-2 text-center w-20">Cantidad</th>
                  <th className="py-2.5 px-2 text-center w-20">Hay</th>
                  <th className="py-2.5 px-3 w-32">Cajero</th>
                  <th className="py-2.5 px-3 w-36">Departamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150 font-medium">
                {filteredList.map((x) => {
                  const isChangePositive = (x.diffInv || 0) > 0;
                  const isChangeZero = (x.diffInv || 0) === 0;
                  
                  // Clean movement labels for status
                  const statusLower = x.status.toLowerCase();
                  const typeLabel = (statusLower.includes("llegó") || statusLower.includes("parcial") || statusLower.includes("surtido") || statusLower.includes("sin pedir"))
                    ? "LLEGÓ 📦"
                    : statusLower.includes("pendiente")
                    ? "PENDIENTE 🔁"
                    : "CARRITO 🛒";

                  const typeBadgeClass = typeLabel.includes("LLEGÓ")
                    ? "bg-emerald-50 text-emerald-700 border-emerald-250 font-black"
                    : typeLabel.includes("PENDIENTE")
                    ? "bg-amber-50 text-amber-800 border-amber-250 font-black"
                    : "bg-indigo-50 text-indigo-700 border-indigo-250 font-black";

                  return (
                    <tr key={x.id} className="hover:bg-indigo-50/10 transition odd:bg-slate-50/35">
                      <td className="py-2 px-3 text-slate-500 font-mono text-[11px] truncate">
                        {x.date}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-800 font-bold truncate">
                        {x.code}
                      </td>
                      <td className="py-2 px-3 text-slate-800 font-bold truncate max-w-xs" title={`${x.code} - ${x.desc}`}>
                        {x.desc}
                      </td>
                      <td className="py-2 px-3 text-slate-600 font-semibold truncate" title={x.status}>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                          <span>{x.status}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2 text-center text-slate-500 font-mono font-bold">
                        {x.oldInv === 0 ? <span className="text-rose-600 font-black">0</span> : (x.oldInv ?? 0)}
                      </td>
                      <td className="py-2 px-2 text-center">
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] border ${typeBadgeClass}`}>
                          {typeLabel}
                        </span>
                      </td>
                      <td className={`py-2 px-2 text-center font-mono font-black ${isChangePositive ? 'text-emerald-600' : isChangeZero ? 'text-slate-400' : 'text-rose-600'}`}>
                        {isChangePositive ? `+${x.diffInv}` : x.diffInv}
                      </td>
                      <td className="py-2 px-2 text-center text-slate-900 font-mono font-black">
                        {x.newInv === 0 ? <span className="text-rose-600 font-black">0</span> : (x.newInv ?? 0)}
                      </td>
                      <td className="py-2 px-3 text-slate-700 font-bold truncate" title={x.worker || 'Sistema'}>
                        {x.worker || 'Sistema'}
                      </td>
                      <td className="py-2 px-3 text-slate-500 font-semibold truncate" title={x.worker || '—'}>
                        {x.worker ? 'FARMACIA' : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
