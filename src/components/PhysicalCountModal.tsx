import React, { useState, useMemo } from 'react';
import { RowData } from '../types';
import { X, Printer, Search, FileText, Check, ShieldAlert } from 'lucide-react';

interface PhysicalCountModalProps {
  rows: RowData[];
  onClose: () => void;
  branch: string;
  workerName: string;
}

export default function PhysicalCountModal({ rows, onClose, branch, workerName }: PhysicalCountModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [groupFilter, setGroupFilter] = useState<'all' | 'venta' | 'sinmax' | 'pendientes'>('all');

  // Get unique departments
  const uniqueDepts = useMemo(() => {
    const depts = new Set<string>();
    rows.forEach(r => {
      if (r.dept) depts.add(r.dept);
    });
    return Array.from(depts).sort();
  }, [rows]);

  // Filter rows for the count sheet
  const filteredRows = useMemo(() => {
    return rows.filter(r => {
      // 1. Group filter
      if (groupFilter === 'venta' && !r.currentCycle) return false;
      if (groupFilter === 'sinmax' && !r.sinmax) return false;
      if (groupFilter === 'pendientes' && !r.isPending) return false;

      // 2. Department filter
      if (deptFilter !== 'all' && r.dept !== deptFilter) return false;

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const codeMatch = r.code.toLowerCase().includes(q);
        const descMatch = (r.desc || '').toLowerCase().includes(q);
        const deptMatch = (r.dept || '').toLowerCase().includes(q);
        if (!codeMatch && !descMatch && !deptMatch) return false;
      }

      return true;
    });
  }, [rows, searchQuery, deptFilter, groupFilter]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[99999] animate-fadeIn">
      {/* CSS Injection for beautiful printing */}
      <style>{`
        @media print {
          /* Hide everything else */
          body * {
            visibility: hidden !important;
          }
          /* Show print sheet container only */
          #print-sheet-content, #print-sheet-content * {
            visibility: visible !important;
          }
          #print-sheet-content {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            color: #000 !important;
            background: #fff !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-white rounded-2xl max-w-5xl w-full p-6 shadow-2xl border border-zinc-200 flex flex-col max-h-[90vh] animate-scaleUp">
        {/* Header (No print) */}
        <div className="flex items-center justify-between border-b border-zinc-100 pb-4 mb-4 shrink-0 no-print">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-600">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-zinc-950 text-base">
                Generador de Guía de Conteo Físico
              </h3>
              <p className="text-zinc-500 text-[11px] font-medium">
                Imprime una hoja de trabajo optimizada para verificar físicamente existencias en los estantes.
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-800 p-1.5 rounded-lg hover:bg-zinc-50 transition cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Toolbar Controls (No print) */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4 shrink-0 no-print bg-zinc-50 p-3 rounded-xl border border-zinc-200/60">
          {/* Search bar */}
          <div className="relative col-span-1 md:col-span-2">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por código o descripción..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-zinc-300 rounded-lg text-xs bg-white text-zinc-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          {/* Group Filter */}
          <div>
            <select
              value={groupFilter}
              onChange={e => setGroupFilter(e.target.value as any)}
              className="w-full px-3 py-2 border border-zinc-300 rounded-lg text-xs bg-white text-zinc-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">Ver todos los productos</option>
              <option value="venta">Solo con ventas periodo</option>
              <option value="sinmax">Solo sin máximo definido</option>
              <option value="pendientes">Solo pendientes comprometidos</option>
            </select>
          </div>

          {/* Department Filter */}
          <div>
            <select
              value={deptFilter}
              onChange={e => setDeptFilter(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-300 rounded-lg text-xs bg-white text-zinc-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">Todos los departamentos</option>
              {uniqueDepts.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Print Content Area (This wraps what gets sent to the printer) */}
        <div className="flex-1 overflow-y-auto pr-1 select-text" id="print-sheet-content">
          {/* Professional Header for printing */}
          <div className="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between items-end">
            <div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">ELEVENTA PDV - GUÍA DE CONTEO FÍSICO (FARMACIA OMEGA)</h1>
              <p className="text-[11px] text-slate-600 font-bold mt-1 uppercase tracking-wider">
                Sucursal: {branch} &middot; Operador: {workerName || 'No asignado'} &middot; Fecha de Conteo: {new Date().toLocaleDateString('es-MX')}
              </p>
            </div>
            <div className="text-right">
              <span className="text-[9px] font-mono text-slate-500 border border-slate-300 px-2 py-0.5 rounded-md">
                ELEVENTA v2.4.5
              </span>
              <p className="text-[10px] text-slate-700 font-bold mt-1">Registros: {filteredRows.length}</p>
            </div>
          </div>

          {/* Instructions Block for Conteo */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-700 leading-relaxed mb-4 no-print">
            <span className="font-extrabold text-slate-900 uppercase">Instrucciones:</span> Utilice esta guía impresa para dirigirse a los estantes correspondientes. Escriba el conteo en la columna <b>FÍSICO</b> y verifique si hay diferencias con respecto a la <b>TEÓRICA</b> del sistema. Una vez completado, suba el Catálogo Actualizado en el Generador para realizar la conciliación automatizada.
          </div>

          {filteredRows.length === 0 ? (
            <div className="text-center py-12 text-slate-400 font-medium text-xs">
              ⚠️ No se encontraron productos que coincidan con los filtros seleccionados.
            </div>
          ) : (
            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-[10px] uppercase font-black text-slate-700 border-b border-slate-300">
                  <tr>
                    <th className="px-3 py-2 border-r border-slate-200 w-32">Código</th>
                    <th className="px-3 py-2 border-r border-slate-200">Descripción del Producto</th>
                    <th className="px-3 py-2 border-r border-slate-200 w-36">Departamento</th>
                    <th className="px-3 py-2 border-r border-slate-200 text-center w-24">Teórica (Había)</th>
                    <th className="px-3 py-2 border-r border-slate-200 text-center w-24">Vendido</th>
                    <th className="px-3 py-2 border-r border-slate-200 text-center w-28 bg-slate-200/50">Físico Real</th>
                    <th className="px-3 py-2 text-center w-36">Anotación / Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                  {filteredRows.map((r, i) => (
                    <tr key={`${r.code}-${i}`} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                      <td className="px-3 py-2.5 border-r border-slate-200 font-mono text-[11px] font-bold">
                        {r.code}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-200 text-slate-900">
                        {r.desc}
                        {r.sinmax && (
                          <span className="no-print ml-1.5 bg-amber-50 text-amber-700 text-[9px] px-1.5 py-0.2 rounded border border-amber-200 font-black">
                            SIN MÁXIMO
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-200 text-slate-600 truncate max-w-[120px]">
                        {r.dept || '—'}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-200 text-center font-mono text-slate-700 font-bold">
                        {r.invAnt === 0 ? <span className="text-rose-600 font-black">0</span> : r.invAnt}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-200 text-center font-mono text-rose-600">
                        {r.vend || 0}
                      </td>
                      {/* Empty cell with border lines for hand-writing during physical audit */}
                      <td className="px-3 py-2.5 border-r border-slate-300 text-center bg-white border-l-2 border-l-slate-400 font-mono text-xs">
                        <span className="no-print text-slate-300 text-[10px]">________</span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 text-[11px]">
                        {r.sinmax ? 'Verificar Máx' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Signatures block at bottom of printed page */}
          <div className="mt-12 pt-8 border-t border-dashed border-slate-300 grid grid-cols-2 gap-12 text-center text-xs font-bold text-slate-700">
            <div className="space-y-1">
              <div className="border-b border-slate-400 w-48 mx-auto h-8"></div>
              <p className="text-slate-900">Firma del Auxiliar</p>
              <p className="text-[10px] text-slate-400 font-medium">Responsable de Conteo Físico</p>
            </div>
            <div className="space-y-1">
              <div className="border-b border-slate-400 w-48 mx-auto h-8"></div>
              <p className="text-slate-900">Firma del Supervisor</p>
              <p className="text-[10px] text-slate-400 font-medium">Validación de Conciliación</p>
            </div>
          </div>
        </div>

        {/* Footer actions (No print) */}
        <div className="flex gap-3 justify-end border-t border-zinc-100 pt-4 mt-4 shrink-0 no-print">
          <button
            type="button"
            onClick={onClose}
            className="border border-zinc-300 text-zinc-600 hover:bg-zinc-100 text-xs px-4 py-2 rounded-xl transition font-bold cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-5 py-2 rounded-xl font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Hoja de Conteo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
