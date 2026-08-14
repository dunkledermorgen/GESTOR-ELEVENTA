import React, { useRef, useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { RowData, UserAccount, ColumnVisibilityConfig, DEFAULT_COLUMN_VISIBILITY, ProductNote } from '../types';
import { getNormalizedTimestamp, getFullDate, parseDateSafely, isDateVieja, isFutureDateObj, getShortDateFromFilename } from '../App';
import { getCycleBadgeConfig } from '../lib/cycleUtils';
import { calculateSmartDemandPrediction, HistoricalSalesRecord, normCode, weekToMonth, getRecordsForCode } from '../data/historicalSalesData';
import { 
  Search, 
  HelpCircle, 
  Lock, 
  ArrowRight, 
  Check, 
  Database, 
  ChevronRight, 
  FileSpreadsheet, 
  AlertTriangle,
  Activity,
  Sparkles,
  ArrowLeftRight,
  MoveLeft,
  MoveRight,
  Eye,
  SlidersHorizontal,
  Settings
} from 'lucide-react';

interface ExcelTableProps {
  files?: { base?: string; ventas?: string; actual?: string; maximos?: string };
  rows: RowData[];
  filteredRows: RowData[];
  tab: string;
  isCycleCalculated: boolean;
  isWaitingForActual: boolean;
  orderClosed: boolean;
  currentUser: UserAccount | null;
  onUpdatePedido: (code: string, qty: number) => void;
  onRowSelect?: (row: RowData) => void;
  adminMode: boolean;
  providersMap?: Map<string, any[]>;
  selectedProviders?: Map<string, string>;
  onSelectProvider?: (code: string, providerId: string) => void;
  accessibilityMode?: boolean;
  columnVisibility?: ColumnVisibilityConfig;
  onUpdateColumnVisibility?: (config: ColumnVisibilityConfig) => void;
  productNotesMap?: Map<string, ProductNote>;
  branch?: string;
  historicalRecords?: HistoricalSalesRecord[];
}

const getProvBadgeClass = (state?: string) => {
  switch (state) {
    case 'verde':
      return 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 font-extrabold';
    case 'amarillo':
      return 'bg-amber-500/10 text-amber-700 border-amber-500/20 font-extrabold';
    case 'naranja':
      return 'bg-orange-500/10 text-orange-700 border-orange-500/20 font-extrabold';
    case 'cobre':
      return 'bg-amber-600/10 text-amber-800 border-amber-600/25 font-extrabold';
    case 'rojo':
      return 'bg-rose-500/10 text-rose-600 border-rose-500/20 font-black';
    case 'rojo_negrita':
      return 'bg-rose-500 text-white border-rose-600 font-black animate-pulse ring-2 ring-rose-500/50';
    case 'gris':
    default:
      return 'bg-slate-100 text-slate-500 border-slate-200 font-semibold';
  }
};

const getProvCountBadgeClass = (count: number) => {
  if (count <= 1) {
    return 'bg-slate-100 text-slate-600 border-slate-200 font-bold';
  }
  if (count <= 3) {
    return 'bg-indigo-50 text-indigo-600 border-indigo-150 font-extrabold';
  }
  return 'bg-violet-500/15 text-violet-700 border-violet-500/25 font-black';
};

export default function ExcelTable({
  files,
  rows,
  filteredRows,
  tab,
  isCycleCalculated,
  isWaitingForActual,
  orderClosed,
  currentUser,
  onUpdatePedido,
  onRowSelect,
  adminMode,
  providersMap,
  selectedProviders,
  onSelectProvider,
  accessibilityMode = false,
  columnVisibility,
  onUpdateColumnVisibility,
  productNotesMap,
  branch = 'TODOS',
  historicalRecords = []
}: ExcelTableProps) {
  const inputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const baseDateShort = getShortDateFromFilename(files?.base);
  const actualDateShort = getShortDateFromFilename(files?.actual);
  const [providerSelector, setProviderSelector] = useState<{ 
    code: string; 
    desc: string; 
    currentProviderId?: string;
    previousProviderId?: string;
    previousProviderText?: string;
  } | null>(null);

  const [displayLimit, setDisplayLimit] = useState(120);

  // Reset displayLimit whenever filteredRows length or active tab changes
  useEffect(() => {
    setDisplayLimit(120);
  }, [filteredRows.length, tab]);

  const renderedRows = useMemo(() => {
    return filteredRows.slice(0, displayLimit);
  }, [filteredRows, displayLimit]);

  const handleTableScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 350) {
      if (displayLimit < filteredRows.length) {
        setDisplayLimit(prev => Math.min(prev + 150, filteredRows.length));
      }
    }
  };

  const effectiveColVis = columnVisibility || DEFAULT_COLUMN_VISIBILITY;

  const maxTimestampByProvider = useMemo(() => {
    const map = new Map<string, number>();
    if (!providersMap) return map;
    providersMap.forEach((offerings) => {
      offerings.forEach((x) => {
        const providerId = String(x.provider ?? x.proveedor ?? '').trim();
        if (!providerId) return;

        const dateStr = String(x.date ?? '').trim();
        const parsed = parseDateSafely(dateStr);
        if (parsed && !parsed.isFuture) {
          const ts = parsed.date.getTime();
          const currentMax = map.get(providerId) || 0;
          if (ts > currentMax) {
            map.set(providerId, ts);
          }
        }
      });
    });
    return map;
  }, [providersMap]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && providerSelector) {
        setProviderSelector(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [providerSelector]);

  // Column order state with persistence
  const [columnOrder, setColumnOrder] = useState<string[]>(() => {
    const saved = localStorage.getItem('omega_column_order');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          let updated = false;
          if (!parsed.includes('mover')) {
            parsed.unshift('mover');
            updated = true;
          }
          if (!parsed.includes('subtotal')) {
            const idx = parsed.indexOf('inv');
            if (idx !== -1) {
              parsed.splice(idx + 1, 0, 'subtotal');
            } else {
              parsed.push('subtotal');
            }
            updated = true;
          }
          if (!parsed.includes('sugerido')) {
            const idx = parsed.indexOf('pedido');
            if (idx !== -1) {
              parsed.splice(idx, 0, 'sugerido');
            } else {
              parsed.push('sugerido');
            }
            updated = true;
          }
          if (!parsed.includes('rank')) {
            const descIdx = parsed.indexOf('desc');
            if (descIdx !== -1) {
              parsed.splice(descIdx, 0, 'rank');
            } else {
              parsed.push('rank');
            }
            updated = true;
          }
          if (!parsed.includes('analisis')) {
            const idx = parsed.indexOf('code');
            if (idx !== -1) {
              parsed.splice(idx + 1, 0, 'analisis');
            } else {
              parsed.unshift('analisis');
            }
            updated = true;
          }
          // Ensure 'desc' is placed right after code/analisis if it was late in saved order
          if (parsed.includes('desc')) {
            const descIdx = parsed.indexOf('desc');
            const provIdx = parsed.indexOf('prov');
            if (provIdx !== -1 && descIdx > provIdx) {
              parsed.splice(descIdx, 1);
              const codeIdx = parsed.indexOf('code');
              const targetPos = codeIdx !== -1 ? (parsed.includes('analisis') && parsed.indexOf('analisis') > codeIdx ? codeIdx + 2 : codeIdx + 1) : 1;
              parsed.splice(targetPos, 0, 'desc');
              updated = true;
            }
          }
          if (updated) {
            localStorage.setItem('omega_column_order', JSON.stringify(parsed));
          }
          return parsed;
        }
      } catch (e) {}
    }
    return [
      'mover',
      'code',
      'rank',
      'analisis',
      'desc',
      'prov',
      'vend',
      'sugerido',
      'sugerido2',
      'pedido',
      'inv',
      'vtaMensual',
      'subtotal',
      'invAnt',
      'teorico',
      'dif',
      'coverage',
      'days',
      'cycle',
      'price',
      'dept',
      'fecha',
      'status',
      'max'
    ];
  });

  // Column widths state with persistence
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('omega_column_widths');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {
      mover: 80,
      code: 110,
      rank: 85,
      analisis: 110,
      vend: 60,
      prov: 100,
      sugerido: 75,
      sugerido2: 85,
      pedido: 90,
      inv: 80,
      vtaMensual: 75,
      subtotal: 120,
      invAnt: 75,
      teorico: 75,
      dif: 65,
      coverage: 60,
      desc: 280,
      days: 60,
      cycle: 60,
      price: 100,
      dept: 100,
      fecha: 85,
      status: 110,
      max: 60
    };
  });

  // Base configurations for columns
  const COLUMNS_DEF: Record<string, { label: string; defaultWidth: number }> = {
    mover: { label: adminMode ? 'Comprar 🛒' : 'COMPRAR 🛒', defaultWidth: 80 },
    code: { label: adminMode ? 'Código' : 'CODIGO', defaultWidth: 90 },
    rank: { label: adminMode ? 'Rank #' : 'RANK', defaultWidth: 85 },
    analisis: { label: adminMode ? 'Análisis' : 'ANALISIS', defaultWidth: 110 },
    vend: { label: adminMode ? 'Vend' : 'VENDIDO', defaultWidth: 50 },
    prov: { label: adminMode ? 'Prov/pz' : 'PROVEEDOR', defaultWidth: 145 },
    sugerido: { label: adminMode ? 'Sugerido 1' : 'SUG 1', defaultWidth: 75 },
    sugerido2: { label: adminMode ? 'Sugerido 2 (10d JSON)' : 'SUG 2 (10D)', defaultWidth: 85 },
    pedido: { label: adminMode ? 'Pedido' : 'PEDIDO', defaultWidth: 70 },
    inv: { label: actualDateShort ? actualDateShort : (baseDateShort ? baseDateShort : (adminMode ? 'INV' : 'INVENTARIO')), defaultWidth: 55 },
    vtaMensual: { label: adminMode ? 'Venta Mensual' : 'VTA/MES', defaultWidth: 70 },
    subtotal: { label: adminMode ? 'Total (Pzs × Costo)' : 'TOTAL (PZS × COSTO)', defaultWidth: 120 },
    invAnt: { label: baseDateShort ? baseDateShort : 'INV ANT', defaultWidth: 60 },
    teorico: { label: 'TEÓRICO', defaultWidth: 60 },
    dif: { label: 'DIF', defaultWidth: 50 },
    coverage: { label: 'Cob.', defaultWidth: 50 },
    desc: { label: adminMode ? 'Descripción' : 'DESCRIPCION', defaultWidth: 360 },
    days: { label: 'Días', defaultWidth: 45 },
    cycle: { label: 'Ciclos', defaultWidth: 45 },
    price: { label: 'Precio Venta', defaultWidth: 80 },
    dept: { label: 'Depto', defaultWidth: 90 },
    fecha: { label: 'Fecha', defaultWidth: 80 },
    status: { label: 'Estado', defaultWidth: 90 },
    max: { label: 'Máx', defaultWidth: 50 }
  };

  // Restrict columns for employees (downgrade visual)
  const EMPLOYEE_COLUMNS = useMemo(() => ['mover', 'code', 'rank', 'analisis', 'desc', 'prov', 'vend', 'sugerido', 'sugerido2', 'pedido', 'inv', 'vtaMensual', 'subtotal', 'days', 'cycle'], []);

  const visibleCols = useMemo(() => {
    return columnOrder.filter(id => {
      if (id === 'mover' && tab !== 'pend') return false;
      if (id === 'max' && !adminMode) return false;
      if (id === 'analisis' && tab !== 'analizar') return false;

      // Check custom Column Visibility Config
      if (id in effectiveColVis) {
        if (!effectiveColVis[id as keyof ColumnVisibilityConfig]) {
          return false;
        }
      }

      if (!adminMode) {
        return EMPLOYEE_COLUMNS.includes(id);
      }
      return true;
    });
  }, [columnOrder, tab, adminMode, effectiveColVis, EMPLOYEE_COLUMNS]);

  const moveColumn = (colId: string, direction: 'left' | 'right') => {
    const idx = visibleCols.indexOf(colId);
    if (idx === -1) return;
    const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= visibleCols.length) return;

    // Find their indices in the actual columnOrder array
    const fullIdx1 = columnOrder.indexOf(colId);
    const fullIdx2 = columnOrder.indexOf(visibleCols[targetIdx]);
    if (fullIdx1 === -1 || fullIdx2 === -1) return;

    const newOrder = [...columnOrder];
    const temp = newOrder[fullIdx1];
    newOrder[fullIdx1] = newOrder[fullIdx2];
    newOrder[fullIdx2] = temp;

    setColumnOrder(newOrder);
    localStorage.setItem('omega_column_order', JSON.stringify(newOrder));
  };

  const handleResizeStart = (e: React.MouseEvent, colId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.pageX;
    const startWidth = columnWidths[colId] || COLUMNS_DEF[colId]?.defaultWidth || 100;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.pageX - startX;
      const newWidth = Math.max(15, startWidth + deltaX);
      setColumnWidths(prev => ({
        ...prev,
        [colId]: newWidth
      }));
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      setColumnWidths(current => {
        localStorage.setItem('omega_column_widths', JSON.stringify(current));
        return current;
      });
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const getShortDate = (dateStr?: string) => {
    if (!dateStr) return '';
    const parts = dateStr.split(/[./-]/);
    if (parts.length >= 2) {
      if (parts[0].length === 4) {
        return `${parts[2]}-${parts[1]}`;
      }
      return `${parts[0]}-${parts[1]}`;
    }
    return dateStr;
  };

  const formatMoney = (val: number) => {
    return val.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
  };

  const getRowClass = (r: RowData) => {
    if (r.devProv) return 'bg-amber-50/10 hover:bg-amber-50/25 border-l-2 border-amber-500';
    if (r.isPending) {
      if (r.llego) return 'bg-emerald-50/40 text-emerald-950 border-emerald-500 border-l-4 font-medium';
      const cycleCfg = getCycleBadgeConfig(r.cycleNum || Number(r.cycle) || 1);
      return `bg-sky-50/80 text-sky-800 ${cycleCfg.border} border-l-4`;
    }
    if (r.cartConfirmed) return 'bg-indigo-50/20 hover:bg-indigo-50/40 border-l-2 border-indigo-500';
    if (r.searchOnly) return 'bg-sky-50/15 border-l-2 border-sky-400';
    if (r.llego) return 'bg-blue-50/15 border-l-2 border-blue-400';
    if (r.bugambilia) return 'bg-purple-50/15 border-l-2 border-purple-400';
    if (r.goodInventory) return 'bg-emerald-50/15 border-l-2 border-emerald-400';
    if (r.noVenta) return 'bg-rose-50/15 border-l-2 border-rose-400';
    if (r.block) return 'bg-amber-50/5 border-l-2 border-amber-300';
    if (r.sinmax || r.zeroNoProvider) return 'bg-amber-50/15 border-l-2 border-amber-500';
    return 'hover:bg-slate-50/50';
  };

  const getBadgeClass = (r: RowData) => {
    if (r.devProv) return 'bg-amber-100 text-amber-800 border-amber-300';
    if (r.isPending) {
      if (r.llego) return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold';
      const cycleCfg = getCycleBadgeConfig(r.cycleNum || Number(r.cycle) || 1);
      return cycleCfg.bg;
    }
    if (r.cartConfirmed) return 'bg-indigo-50 text-indigo-700 border-indigo-100';
    if (r.searchOnly) return 'bg-sky-50 text-sky-700 border-sky-100';
    if (r.llego) return 'bg-blue-50 text-blue-700 border-blue-100';
    if (r.bugambilia) return 'bg-purple-50 text-purple-700 border-purple-100';
    if (r.goodInventory) return 'bg-emerald-50 text-emerald-700 border-emerald-100';
    if (r.noVenta) return 'bg-rose-50 text-rose-700 border-rose-100';
    if (r.block) return 'bg-slate-100 text-slate-700 border-slate-200';
    if (r.sinmax || r.zeroNoProvider) return 'bg-amber-50 text-amber-700 border-amber-100';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const getStatusText = (r: RowData) => {
    if (r.devProv) return 'DEV PROV / EXCESO';
    if (r.isPending) {
      if (r.llego) return 'LLEGÓ / ENTREGADO';
      return `CICLO ${r.cycleNum || Number(r.cycle) || 1} 🔁`;
    }
    if (r.cartConfirmed && r.goodInventory) return 'MANUAL RESP';
    if (r.cartConfirmed && (r.sinmax || r.zeroNoProvider)) return 'AGREGADO CHECAR';
    if (r.cartConfirmed) return 'AGREGADO';
    if (r.searchOnly) return 'BUSCAR/MANUAL';
    if (r.noVenta) return 'NO VENTA';
    if (r.llego) return 'LLEGÓ';
    if (r.bugambilia) return 'BUGAMBILIA';
    if (r.block) {
      if (r.inv > 10 && r.vend < r.inv * 0.20) return 'BLOQUEADO (>10pz, <20%)';
      return 'NO PEDIR';
    }
    if (r.goodInventory) return 'MANUAL RESP';
    if (r.zeroNoProvider) return '0 SIN PROV';
    if (r.sinmax) return 'SIN MÁXIMO';
    if (r.autoPedido > 0) return 'SUGERIDO';
    return 'NO PEDIR';
  };

  const isEditable = (r: RowData) => {
    if (orderClosed) return false;
    if (r.block) return false;
    if (r.isPending || r.manualExtra || r.searchOnly || r.cartConfirmed || r.catalog === 'PROVEEDOR_EXT' || r.dept === 'PROVEEDOR EXT' || r.prov > 0) return true;
    return isCycleCalculated;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, code: string, index: number) => {
    if ((e.key === 'Enter' && e.shiftKey) || e.key === 'ArrowUp') {
      e.preventDefault();
      const val = parseInt(e.currentTarget.value) || 0;
      onUpdatePedido(code, val);

      // Focus previous row input
      const prevRow = filteredRows[index - 1];
      if (prevRow) {
        const prevInput = inputsRef.current[prevRow.code];
        if (prevInput) {
          prevInput.focus();
          prevInput.select();
        }
      }
    } else if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const val = parseInt(e.currentTarget.value) || 0;
      onUpdatePedido(code, val);

      // Focus next row input
      const nextRow = filteredRows[index + 1];
      if (nextRow) {
        const nextInput = inputsRef.current[nextRow.code];
        if (nextInput) {
          nextInput.focus();
          nextInput.select();
        }
      }
    }
  };

  if (filteredRows.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 py-16 text-center shadow-2xs animate-fadeIn">
        <div className="w-10 h-10 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-3">
          <Search className="w-4 h-4 text-slate-400" />
        </div>
        <h4 className="text-slate-700 font-bold text-sm">No se encontraron registros</h4>
        <p className="text-slate-400 text-xs max-w-xs mx-auto mt-1">
          Intente cambiando el filtro, escribiendo otro término de búsqueda o asegúrese de haber cargado el Catálogo base.
        </p>
      </div>
    );
  }

  // Dynamic variables for Sight Comfort Mode (designed for 40+ staff, high visibility)
  const cellPadding = accessibilityMode ? 'py-4 px-2.5 md:py-5 md:px-3.5' : 'py-1 px-1.5';
  const headPadding = accessibilityMode ? 'py-4 px-2.5 md:py-4.5 md:px-3' : 'py-1.5 px-1.5';
  const textClass = accessibilityMode ? 'text-[13px] md:text-[14px] font-extrabold tracking-normal text-slate-900' : 'text-xs';
  const codeTextClass = accessibilityMode ? 'font-mono text-[13px] md:text-[13.5px] font-black text-slate-900' : 'font-mono text-xs font-bold text-slate-800';
  const fontMonoClass = codeTextClass;
  const badgeTextClass = accessibilityMode ? 'text-[10px] md:text-[11px] font-black px-2.5 py-1 shadow-xs' : 'text-[9px] font-extrabold px-2 py-0.5';
  const statusBadgeClass = accessibilityMode ? 'text-[10.5px] font-black px-2.5 py-1 rounded-xl' : 'text-[9px] font-extrabold px-2 py-0.5 rounded-full';
  const inputHeightClass = accessibilityMode ? 'h-10 text-[14px] font-black rounded-lg' : 'h-7 text-xs font-extrabold rounded';
  const checkboxSizeClass = accessibilityMode ? 'w-5.5 h-5.5 rounded-md' : 'w-4 h-4 rounded';
  const labelTextClass = accessibilityMode ? 'text-[11.5px] md:text-[12px] font-black text-slate-850' : 'text-[9px] font-extrabold';

  return (
    <div className="bg-white rounded-2xl border border-sky-200/80 shadow-md overflow-hidden animate-fadeIn">
      <div 
        onScroll={handleTableScroll}
        className="overflow-x-auto max-h-[calc(100vh-185px)] md:max-h-[calc(100vh-175px)] min-h-[350px] overflow-y-auto scrollbar-thin"
      >
        <table className="w-full text-left border-collapse table-fixed text-slate-800">
          <thead className="sticky top-0 bg-[#081226] text-white z-10 border-b-2 border-sky-400 select-none shadow-md">
            <tr className={`uppercase font-black tracking-wider text-sky-100 ${accessibilityMode ? 'text-[11px] md:text-[12px]' : 'text-[9.5px]'}`}>
              {visibleCols.map((colId, idx) => {
                const colDef = COLUMNS_DEF[colId];
                const width = columnWidths[colId] || colDef?.defaultWidth || 100;
                
                return (
                  <th 
                    key={colId} 
                    style={{ width, minWidth: width, maxWidth: width }}
                    className={`relative border-r border-sky-800/50 bg-[#0c1f3d] hover:bg-[#122b54] transition-colors group overflow-hidden whitespace-nowrap ${headPadding} ${labelTextClass}`}
                  >
                    <div className="flex items-center justify-between gap-0.5 h-full min-w-0 overflow-hidden">
                      <span className="truncate text-ellipsis overflow-hidden whitespace-nowrap block w-full min-w-0">{colDef?.label || colId}</span>
                      
                      {/* Column Reordering Controls */}
                      <div className="hidden group-hover:flex items-center bg-white/95 border border-slate-200 rounded px-1 py-0.5 shadow-sm absolute left-2 top-1/2 -translate-y-1/2 z-20 gap-1 animate-fadeIn">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveColumn(colId, 'left');
                          }}
                          disabled={idx === 0}
                          className="p-0.5 text-slate-500 hover:text-indigo-600 disabled:opacity-30 disabled:pointer-events-none transition"
                          title="Mover a la izquierda"
                        >
                          <MoveLeft className="w-2.5 h-2.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveColumn(colId, 'right');
                          }}
                          disabled={idx === visibleCols.length - 1}
                          className="p-0.5 text-slate-500 hover:text-indigo-600 disabled:opacity-30 disabled:pointer-events-none transition"
                          title="Mover a la derecha"
                        >
                          <MoveRight className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>
                    
                    {/* Resize Handle */}
                    <div 
                      onMouseDown={(e) => handleResizeStart(e, colId)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                      title="Arrastra para redimensionar"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {renderedRows.map((r, index) => {
              const displayPedido = r.displayPedido ?? r.pedido ?? 0;
              const editable = isEditable(r);

              return (
                <tr 
                  key={`${r.code}-${index}`} 
                  className={`transition-colors duration-150 ${getRowClass(r)} cursor-pointer`}
                  onClick={() => onRowSelect?.(r)}
                >
                  {visibleCols.map((colId) => {
                    const width = columnWidths[colId] || COLUMNS_DEF[colId]?.defaultWidth || 100;
                    const style = { width, minWidth: width, maxWidth: width };

                    if (colId === 'mover') {
                      const isChecked = !!r.cartConfirmed;
                      return (
                        <td 
                          key={colId} 
                          style={style} 
                          className={`${cellPadding} text-center border-r border-slate-100`}
                          onClick={(e) => e.stopPropagation()} // Prevent row click select modal
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={!editable}
                            onChange={(e) => {
                              if (e.target.checked) {
                                // Add to cart with pendingQty (or 1)
                                onUpdatePedido(r.code, r.pendingQty || 1);
                              } else {
                                // Remove from cart
                                onUpdatePedido(r.code, 0);
                              }
                            }}
                            className={`${checkboxSizeClass} text-indigo-600 border-zinc-400 focus:ring-indigo-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
                            title={isChecked ? "Quitar del pedido del ciclo actual (dejar en pendientes)" : "Comprar en ciclo actual (mover al carrito)"}
                          />
                        </td>
                      );
                    }
                    if (colId === 'code') {
                      return (
                        <td 
                          key={colId} 
                          style={style} 
                          className={`${cellPadding} ${codeTextClass} truncate border-r border-slate-100 cursor-pointer select-none hover:bg-indigo-50/70 hover:text-indigo-900 transition-colors`}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (r.code) {
                              window.open(`https://www.google.com/search?q=${encodeURIComponent(r.code.trim())}`, '_blank', 'noopener,noreferrer');
                            }
                          }}
                          title={`Doble clic para buscar código de barras ${r.code} en Google 🔍`}
                        >
                          {r.code}
                        </td>
                      );
                    }
                    if (colId === 'rank') {
                      const smartPred = calculateSmartDemandPrediction(r.code, r.inv, branch, historicalRecords);
                      const numRank = typeof smartPred.rankSucursal === 'number' ? smartPred.rankSucursal : parseInt(String(smartPred.rankSucursal), 10);
                      
                      let rankBadgeClass = 'text-rose-950 bg-rose-100/90 border-rose-300';
                      if (!isNaN(numRank) && numRank > 0) {
                        if (numRank <= 25) {
                          // Top Sellers (#1 - #25): GREEN
                          rankBadgeClass = 'text-emerald-950 bg-emerald-100 border-emerald-400 font-black';
                        } else if (numRank <= 60) {
                          // Medium High (#26 - #60): TEAL / SKY
                          rankBadgeClass = 'text-sky-950 bg-sky-100 border-sky-400 font-black';
                        } else if (numRank <= 100) {
                          // Medium Low (#61 - #100): AMBER
                          rankBadgeClass = 'text-amber-950 bg-amber-100 border-amber-400 font-black';
                        } else {
                          // Low Sellers (#101+): ROSE / RED
                          rankBadgeClass = 'text-rose-950 bg-rose-100 border-rose-300 font-black';
                        }
                      }

                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} border-r border-slate-100 py-1 px-1.5`}>
                          {smartPred.hasData ? (
                            <div className="flex flex-col items-center justify-center gap-0.5 min-w-0">
                              <span className={`text-[10px] border rounded-md px-1.5 py-0.2 shadow-3xs ${rankBadgeClass}`} title={`Rank #${smartPred.rankSucursal} en ventas en la sucursal ${branch || 'TODOS'}`}>
                                Rank #{smartPred.rankSucursal}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 font-medium text-[10px]">—</span>
                          )}
                        </td>
                      );
                    }
                    if (colId === 'analisis') {
                      const isManual = r.goodInventory;
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} border-r border-slate-100`}>
                          {isManual ? (
                            <span className={`inline-flex items-center bg-amber-50 border border-amber-200 text-amber-800 rounded-md tracking-wide uppercase shadow-3xs ${badgeTextClass}`}>
                              MANUAL
                            </span>
                          ) : (
                            <span className={`inline-flex items-center bg-purple-50 border border-purple-200 text-purple-800 rounded-md tracking-wide uppercase shadow-3xs ${badgeTextClass}`}>
                              CHECAR PIEZAS
                            </span>
                          )}
                        </td>
                      );
                    }
                    if (colId === 'vend') {
                      const isRepeatedSale = !!(r.isRepeatedSale || r.isEqualInvSales);
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} font-black text-slate-700 truncate border-r border-slate-100`}>
                          {r.vend > 0 ? (
                            <div className="flex items-center justify-center gap-1">
                              <span>{r.vend}</span>
                              {isRepeatedSale && (
                                <span className="bg-amber-100 text-amber-950 border border-amber-300 text-[8.5px] px-1 py-0.2 rounded font-black inline-block shadow-3xs" title={`Venta declarada: ${r.vend} pz. Detectada duplicidad entre ciclos. Se deduplica para no pedir de más.`}>
                                  ⚠️ Duplicada
                                </span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    }
                    if (colId === 'sugerido') {
                      const isRepeatedSale = !!(r.isRepeatedSale || r.isEqualInvSales);
                      const isSinMax = !r.max || r.max <= 0;
                      const isCovered60 = r.max > 0 && (r.inv / r.max) >= 0.60;

                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} font-black text-indigo-800 bg-indigo-50/20 border-r border-slate-100`}>
                          {r.pendingQty > 0 ? (
                            <span className="bg-amber-100 border border-amber-300 text-amber-950 text-[9.5px] px-1.5 py-0.5 rounded-full font-black inline-block shadow-3xs" title={`Ya existe pedido pendiente de llegada: ${r.pendingQty} pz. Sugerido pausado.`}>
                              ⚠️ {r.pendingQty} pz pend.
                            </span>
                          ) : isRepeatedSale && r.autoPedido === 0 ? (
                            <span className="bg-amber-100 border border-amber-300 text-amber-950 text-[9.5px] px-1.5 py-0.5 rounded-full font-black inline-block shadow-3xs" title="Venta duplicada entre ciclos detectada. Pedido sugerido suspendido para evitar comprar de más.">
                              ⚠️ Venta duplicada
                            </span>
                          ) : r.autoPedido > 0 ? (
                            <span className="font-black text-indigo-950">{r.autoPedido}</span>
                          ) : isSinMax ? (
                            <span className="bg-slate-100 border border-slate-300 text-slate-700 text-[9px] px-1.5 py-0.5 rounded-full font-bold inline-block shadow-3xs cursor-help" title="Sin Máximo: Este producto no tiene Inventario Máximo configurado.">
                              ⚠️ Sin Máximo
                            </span>
                          ) : isCovered60 ? (
                            <span className="font-black text-slate-800" title={`Cubierto / No sugerir: El inventario actual (${r.inv} pz) cubre el ${Math.round((r.inv / r.max) * 100)}% del máximo (${r.max} pz) (>= 60%).`}>
                              0
                            </span>
                          ) : (
                            <span className="font-black text-slate-800">0</span>
                          )}
                        </td>
                      );
                    }
                    if (colId === 'sugerido2') {
                      const smartPred = calculateSmartDemandPrediction(r.code, r.inv, branch, historicalRecords);
                      const pzs10 = smartPred.pzs10Days || 0;
                      const sug2 = smartPred.sugerido2;

                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} font-black text-emerald-900 bg-emerald-50/20 border-r border-slate-100`}>
                          {smartPred.hasData ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdatePedido(r.code, sug2);
                              }}
                              className="group inline-flex items-center gap-1 hover:scale-105 transition-transform"
                              title={`Sugerido 2 (JSON 10 días): Requiere max ${pzs10} pz para 10 días (${smartPred.avgAnnual} pz/año). Clic para copiar ${sug2} pz al Pedido.`}
                            >
                              {sug2 > 0 ? (
                                <span className="bg-emerald-100 text-emerald-950 border border-emerald-300 text-[10.5px] px-2 py-0.5 rounded-full font-black shadow-3xs group-hover:bg-emerald-200">
                                  {sug2} pz
                                </span>
                              ) : (
                                <span className="bg-slate-100 text-slate-600 border border-slate-200 text-[9.5px] px-1.5 py-0.5 rounded-full font-bold shadow-3xs" title={`Inventario (${r.inv} pz) cubre los ${pzs10} pz requeridos para 10 días`}>
                                  0 pz (Cubierto)
                                </span>
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-400 font-normal text-[10px]">—</span>
                          )}
                        </td>
                      );
                    }
                    if (colId === 'prov') {
                      return (
                        <td 
                          key={colId} 
                          style={style} 
                          className={`${cellPadding} text-center cursor-pointer hover:bg-slate-100/50 transition-colors truncate border-r border-slate-100`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (r.prov > 0) {
                              setProviderSelector({
                                code: r.code,
                                desc: r.desc,
                                currentProviderId: selectedProviders?.get(r.code),
                                previousProviderId: r.previousProviderId,
                                previousProviderText: r.previousProviderText
                              });
                            }
                          }}
                          title={r.prov > 0 ? `${r.prov} proveedores disponibles. Ver todos y elegir uno` : "Sin proveedores"}
                        >
                          {r.previousProviderText && (
                            <div className="mb-0.5 text-[9px] font-black text-amber-950 bg-amber-100 border border-amber-300 rounded px-1.5 py-0.2 inline-block shadow-3xs" title={`Anteriormente pedido a: ${r.previousProviderText}`}>
                              📌 Anterior: {r.previousProviderText}
                            </div>
                          )}
                          {r.prov > 0 ? (
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <span 
                                className={`inline-flex items-center border rounded shadow-2xs ${badgeTextClass} ${getProvCountBadgeClass(r.prov)}`}
                              >
                                [{r.prov}]
                              </span>
                              <span 
                                className={`inline-flex items-center border rounded transition-all shadow-2xs ${textClass} ${getProvBadgeClass(r.provColorState)}`}
                              >
                                {r.provText.split('(')[0].trim()}
                              </span>
                              {r.provDate && (
                                <span 
                                  className={`inline-flex items-center border rounded font-mono shadow-2xs transition-all ${badgeTextClass} ${
                                    r.provDateOutdated 
                                      ? 'bg-rose-50 text-rose-700 border-rose-250 font-extrabold ring-1 ring-rose-500' 
                                      : 'bg-blue-50 text-blue-700 border-blue-250 font-extrabold ring-1 ring-blue-500'
                                  }`}
                                  title={r.provDateOutdated ? "¡Oferta desactualizada! No está en el catálogo más reciente del proveedor" : "Catálogo actualizado"}
                                >
                                  {r.provDate}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span 
                              className={`inline-flex items-center bg-slate-50 text-slate-400 border border-slate-100 rounded ${badgeTextClass}`}
                            >
                              Sin Prov
                            </span>
                          )}
                        </td>
                      );
                    }
                    if (colId === 'pedido') {
                      const isExplicitZero = !!r.isExplicitZero;
                      const isPendingFill = editable && displayPedido === 0 && !isExplicitZero;
                      const hasTenDaysStock = r.currentCycle && r.vend > 0 && r.inv >= r.vend * 2;
                      const isManualOverTenDays = displayPedido > 0 && hasTenDaysStock;

                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center bg-slate-50/20 border-r border-slate-100`} onClick={e => e.stopPropagation()}>
                          <div className={`relative inline-block w-full ${accessibilityMode ? 'max-w-[95px]' : 'max-w-[70px]'}`}>
                            <input
                              key={`${r.code}-${displayPedido}-${isExplicitZero}`}
                              ref={el => { inputsRef.current[r.code] = el; }}
                              type="text"
                              defaultValue={isExplicitZero ? '0' : (displayPedido > 0 ? displayPedido : '')}
                              placeholder={isPendingFill ? '0' : ''}
                              disabled={!editable}
                              onKeyDown={e => handleKeyDown(e, r.code, index)}
                              onBlur={e => {
                                const raw = e.target.value.trim();
                                const val = parseInt(raw) || 0;
                                if (raw !== '' || val !== displayPedido || isExplicitZero) {
                                  onUpdatePedido(r.code, val);
                                }
                              }}
                              className={`w-full text-center transition-all ${inputHeightClass} ${
                                !editable 
                                  ? 'border-slate-150 bg-slate-100 text-slate-400 cursor-not-allowed' 
                                  : isExplicitZero
                                  ? 'border-2 border-slate-900 bg-slate-900 text-white font-black font-mono shadow-md focus:bg-slate-950 focus:border-black focus:ring-2 focus:ring-slate-800'
                                  : isManualOverTenDays
                                  ? 'border-2 border-amber-400 bg-amber-50 text-amber-950 font-black shadow-3xs focus:bg-white focus:border-amber-600 focus:ring-2 focus:ring-amber-500'
                                  : isPendingFill
                                  ? 'border-2 border-indigo-400 bg-indigo-100/90 text-indigo-950 font-black shadow-[0_0_10px_rgba(99,102,241,0.5)] animate-pulse placeholder-indigo-400 focus:bg-white focus:animate-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500'
                                  : 'border-2 border-indigo-300 bg-indigo-50/80 text-indigo-950 font-black shadow-3xs focus:bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500'
                              }`}
                              title={
                                !editable 
                                  ? "Inicia sesión y asegúrate que el ciclo esté cargado sin exportar" 
                                  : isManualOverTenDays
                                  ? `⚠️ Pedido manual (${displayPedido} pz) en producto con stock suficiente para 10+ días (${r.inv} pz en inv vs ${r.vend} vendidas).`
                                  : hasTenDaysStock
                                  ? `🛡️ Regla Eleventa: Este producto ya tiene stock para 10+ días (${r.inv} pz vs ${r.vend} vendidas). Si anotas pedido, se registrará por criterio manual.`
                                  : isExplicitZero 
                                  ? "Capturado en 0 pz (Fondo negro)" 
                                  : "Presiona ENTER o flechas ARRIBA/ABAJO para guardar y navegar"
                              }
                            />
                            {isManualOverTenDays && (
                              <div className="mt-0.5 text-[8px] font-black text-amber-900 bg-amber-100 border border-amber-300 rounded px-1 leading-tight truncate" title={`Anotaste pedido manual en producto con 10+ días de stock (${r.inv} pz en inv).`}>
                                ⚠️ 10d stock
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    }
                    if (colId === 'inv') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} font-bold truncate border-r border-slate-100`}>
                          {r.inv === 0 ? (
                            <span className={`inline-flex items-center justify-center bg-rose-50 border border-rose-150 text-rose-700 rounded font-black ${badgeTextClass}`}>0</span>
                          ) : r.inv}
                        </td>
                      );
                    }
                    if (colId === 'subtotal') {
                      const qty = Number(r.pedido || 0);
                      const unitPrice = r.provPrice || r.cost || 0;
                      const subtotalVal = qty * (unitPrice * 1.06);
                      return (
                        <td 
                          key={colId} 
                          style={style} 
                          className={`${cellPadding} text-right ${fontMonoClass} font-extrabold text-slate-800 truncate border-r border-slate-100 bg-slate-50/50`}
                          title={`Precio Base Prov: ${formatMoney(unitPrice)}\nCon +6% recargo: ${formatMoney(unitPrice * 1.06)}\nCantidad: ${qty} pz`}
                        >
                          {qty > 0 ? formatMoney(subtotalVal) : '—'}
                        </td>
                      );
                    }
                    if (colId === 'invAnt') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} font-bold text-slate-500 truncate border-r border-slate-100`}>
                          {r.invAnt === 0 ? (
                            <span className={`inline-flex items-center justify-center bg-rose-50 border border-rose-150 text-rose-700 rounded font-black ${badgeTextClass}`}>0</span>
                          ) : (
                            r.invAnt
                          )}
                        </td>
                      );
                    }
                    if (colId === 'teorico') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${fontMonoClass} text-slate-500 truncate border-r border-slate-100`}>
                          {r.teorico}
                        </td>
                      );
                    }
                    if (colId === 'dif') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} font-extrabold truncate border-r border-slate-100 ${Number(r.dif) < 0 ? 'text-rose-600 font-black' : Number(r.dif) > 0 ? 'text-blue-600 font-black' : 'text-slate-400'}`}>
                          {r.dif !== '' && r.dif !== 0 ? (Number(r.dif) > 0 ? `+${r.dif}` : r.dif) : '—'}
                        </td>
                      );
                    }
                    if (colId === 'coverage') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} font-bold text-slate-600 truncate border-r border-slate-100`}>
                          {r.coverage !== '' ? Number(r.coverage).toFixed(1) : '—'}
                        </td>
                      );
                    }
                    if (colId === 'desc') {
                      const note = productNotesMap?.get(r.code);
                      const isRepeatedSale = !!(r.isRepeatedSale || r.isEqualInvSales);
                      const smartPred = calculateSmartDemandPrediction(r.code, r.inv, branch, historicalRecords);

                      return (
                        <td key={colId} style={style} className={`${cellPadding} ${textClass} font-bold text-slate-800 border-r border-slate-200/80 align-middle py-1 px-2.5 overflow-hidden whitespace-nowrap`} title={r.desc}>
                          <div className="w-full min-w-0 flex flex-col justify-center gap-0.5 min-w-0 overflow-hidden">
                            <div className="flex items-center justify-between gap-1.5 w-full min-w-0 overflow-hidden">
                              <span className="font-bold text-slate-900 text-[11.5px] truncate whitespace-nowrap block w-full text-left">{r.desc || 'Sin descripción'}</span>
                              {note && (
                              <span 
                                className={`shrink-0 text-[9.5px] font-black px-1.5 py-0.5 rounded flex items-center gap-1 shadow-2xs ${
                                  note.isSpecialOrder 
                                    ? 'bg-amber-100 text-amber-950 border border-amber-300 ring-1 ring-amber-400/50' 
                                    : 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                                }`}
                                title={`Anotación (${note.date}): ${note.note}`}
                              >
                                📌 {note.isSpecialOrder ? 'P. ESP' : 'NOTA'}
                              </span>
                            )}
                          </div>

                          {/* Smart Demand Prediction Badge (Admin vs Auxiliar) */}
                          {smartPred.hasData && (
                            <div className="flex items-center gap-1 flex-wrap mt-0.5">
                              {/* 1. ROTATION DIAGNOSTIC BADGE (GREEN / PURPLE / AMBER) */}
                              {adminMode ? (
                                /* ADMIN BADGE */
                                smartPred.isSporadic ? (
                                  <span 
                                    className="text-[8.5px] font-black text-purple-950 bg-purple-100/90 border border-purple-300 rounded px-1.5 py-0.2 inline-block shadow-3xs cursor-help"
                                    title={`ADMIN: ${smartPred.adminDiagnostic.title}\n${smartPred.adminDiagnostic.detail}\nSugerido: ${smartPred.suggestedQty} pz max.`}
                                  >
                                    ⚠️ Esporádica ({smartPred.avgAnnual} pz/año)
                                  </span>
                                ) : smartPred.isFastMover ? (
                                  <span 
                                    className="text-[8.5px] font-black text-emerald-950 bg-emerald-100/90 border border-emerald-300 rounded px-1.5 py-0.2 inline-block shadow-3xs cursor-help"
                                    title={`ADMIN: ${smartPred.adminDiagnostic.title}\n${smartPred.adminDiagnostic.detail}\n${smartPred.adminDiagnostic.seasonalNotes}`}
                                  >
                                    🔥 Alta Rotación ({smartPred.avgAnnual} pz/año)
                                  </span>
                                ) : null
                              ) : (
                                /* AUXILIAR BADGE */
                                smartPred.isSporadic ? (
                                  <span 
                                    className="text-[8.5px] font-extrabold text-amber-900 bg-amber-100 border border-amber-300 rounded px-1.5 py-0.2 inline-block shadow-3xs cursor-help"
                                    title={`AUXILIAR: ${smartPred.auxiliarGuidance.tooltip}`}
                                  >
                                    ⚠️ Venta Esporádica: Máx 1
                                  </span>
                                ) : smartPred.isFastMover ? (
                                  <span 
                                    className="text-[8.5px] font-extrabold text-emerald-900 bg-emerald-100 border border-emerald-300 rounded px-1.5 py-0.2 inline-block shadow-3xs cursor-help"
                                    title={`AUXILIAR: ${smartPred.auxiliarGuidance.tooltip}`}
                                  >
                                    🔥 Alta Rotación
                                  </span>
                                ) : null
                              )}

                              {/* 2. EGG-YELLOW BADGE FOR 7-DAY PIECES (AMARILLO HUEVO - NUMEROS CERRADOS) */}
                              <span 
                                className="text-[8.5px] font-black text-amber-950 bg-yellow-300 border border-yellow-400 rounded-full px-1.5 py-0.2 inline-flex items-center gap-0.5 shadow-3xs cursor-help"
                                title={`Cobertura de inventario actual (${r.inv} pz): alcanza para ${smartPred.diasStock} días de venta (${smartPred.pzs7Days} pz / 7 días)`}
                              >
                                🥚 {smartPred.eggYellowBadgeText}
                              </span>

                              {/* 3. ABC BADGE */}
                              <span className={`text-[8.5px] font-black rounded px-1 py-0.2 border ${
                                smartPred.abcSucursal.startsWith('A') ? 'bg-emerald-100 text-emerald-950 border-emerald-300' :
                                smartPred.abcSucursal.startsWith('B') ? 'bg-blue-100 text-blue-950 border-blue-300' :
                                smartPred.abcSucursal.startsWith('C') ? 'bg-slate-100 text-slate-900 border-slate-300' :
                                'bg-amber-100 text-amber-950 border-amber-300'
                              }`} title={`Clasificación ABC de rotación: ${smartPred.abcSucursal}`}>
                                ABC: {smartPred.abcSucursal.split(' ')[0]}
                              </span>
                            </div>
                          )}

                          {isRepeatedSale && (
                            <div className="text-[9px] font-black text-rose-950 bg-rose-100 border border-rose-300 rounded px-1.5 py-0.2 inline-block w-fit shadow-3xs" title="Venta repetida detectada: el inventario se mantuvo igual en la comparación de periodos pese a registrar ventas. No se debe duplicar pedido automáticamente.">
                              ⚠️ Venta repetida detectada
                            </div>
                          )}
                          {r.pendingQty > 0 && (
                            <div className="text-[9px] font-black text-amber-950 bg-amber-100 border border-amber-300 rounded px-1.5 py-0.2 inline-flex items-center gap-1 w-fit shadow-3xs" title={`Ya existe pedido pendiente de llegada: ${r.pendingQty} pz (${r.cycleNum || r.cycle || 1} ciclo(s))`}>
                              <span>⚠️ Ya existe pedido pendiente de llegada: {r.pendingQty} pz</span>
                              <span className="bg-amber-200/90 text-amber-950 px-1.5 py-0.1 rounded font-black text-[8.5px]">({r.cycleNum || r.cycle || 1} {Number(r.cycleNum || r.cycle || 1) === 1 ? 'ciclo' : 'ciclos'})</span>
                            </div>
                          )}
                          {r.currentCycle && r.vend > 0 && r.autoPedido === 0 && !isRepeatedSale && r.pendingQty === 0 && r.inv >= r.vend * 2 && (
                            <div className="text-[9px] font-black text-emerald-950 bg-emerald-100 border border-emerald-300 rounded px-1.5 py-0.2 inline-block w-fit shadow-3xs" title={`Sugerido 0: El inventario actual (${r.inv} pz) cubre 10+ días de venta (${r.vend} pz vendidas en el ciclo). Regla Eleventa.`}>
                              🛡️ Cobertura suficiente para 10+ días ({r.inv} pz en stock)
                            </div>
                          )}
                          {r.currentCycle && r.inv > 10 && r.vend < r.inv * 0.20 && (
                            <div className="text-[9px] font-black text-slate-900 bg-slate-200 border border-slate-400 rounded px-1.5 py-0.2 inline-block w-fit shadow-3xs" title={`Celda Bloqueada: Existencia de ${r.inv} pz (>10 pz) y ventas de ${r.vend} pz (<20% de stock). Sugerido 0 pz.`}>
                              🚫 Bloqueado: Existencia &gt; 10 pz y ventas &lt; 20% ({r.inv} pz stock / {r.vend} pz ventas)
                            </div>
                          )}
                          {r.currentCycle && r.max > 0 && r.inv >= r.max && r.autoPedido === 0 && !isRepeatedSale && r.pendingQty === 0 && (
                            <div className="text-[9px] font-black text-blue-950 bg-blue-100 border border-blue-300 rounded px-1.5 py-0.2 inline-block w-fit shadow-3xs" title={`Sugerido 0: El inventario (${r.inv} pz) iguala o supera el máximo asignado (${r.max} pz).`}>
                              📦 Stock en Máximo ({r.inv} pz en stock / Máx: {r.max})
                            </div>
                          )}
                          </div>
                        </td>
                      );
                    }
                    if (colId === 'days') {
                      const numDays = Number(r.days || 0);
                      let daysBadge: React.ReactNode = '—';
                      if (numDays > 0) {
                        let colorClasses = 'text-slate-700 font-semibold bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-md';
                        if (numDays >= 7 && numDays < 14) {
                          colorClasses = 'text-amber-950 font-extrabold bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded-md';
                        } else if (numDays >= 14) {
                          colorClasses = 'text-rose-950 font-black animate-pulse bg-rose-100 border border-rose-350 px-1.5 py-0.5 rounded-md';
                        }
                        daysBadge = (
                          <span className={colorClasses}>
                            {numDays} {numDays === 1 ? 'día' : 'días'} 📅
                          </span>
                        );
                      }
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} truncate border-r border-slate-100`}>
                          {numDays > 0 ? daysBadge : <span className="text-slate-400 font-normal text-[10px]">—</span>}
                        </td>
                      );
                    }
                    if (colId === 'cycle') {
                      const numCycles = Number(r.cycle || (r.isPending ? (r.cycleNum || 1) : 0));
                      let cycleBadge: React.ReactNode = '—';
                      if (numCycles > 0) {
                        let colorClasses = 'bg-emerald-100 text-emerald-950 border-emerald-300 font-extrabold';
                        if (numCycles === 2) {
                          colorClasses = 'bg-amber-100 text-amber-950 border-amber-300 font-black';
                        } else if (numCycles >= 3) {
                          colorClasses = 'bg-rose-100 text-rose-950 border-rose-400 font-black animate-pulse ring-1 ring-rose-500';
                        }
                        cycleBadge = (
                          <span className={`inline-flex items-center gap-1 border rounded-lg px-2 py-0.5 shadow-2xs ${badgeTextClass} ${colorClasses}`} title={`Producto en tránsito / pendiente desde hace ${numCycles} ciclo(s)`}>
                            <span>🔁 {numCycles} {numCycles === 1 ? 'Ciclo' : 'Ciclos'}</span>
                          </span>
                        );
                      }
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${textClass} truncate border-r border-slate-100`}>
                          {numCycles > 0 ? cycleBadge : <span className="text-slate-400 font-normal text-[10px]">—</span>}
                        </td>
                      );
                    }
                    if (colId === 'price') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-right ${fontMonoClass} font-bold text-slate-700 truncate border-r border-slate-100`}>
                          {formatMoney(r.price)}
                        </td>
                      );
                    }
                    if (colId === 'dept') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} ${textClass} text-slate-500 truncate border-r border-slate-100`} title={r.dept}>
                          {r.dept || '—'}
                        </td>
                      );
                    }
                    if (colId === 'fecha') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${fontMonoClass} text-slate-400 truncate border-r border-slate-100`}>
                          {r.fecha || '—'}
                        </td>
                      );
                    }
                    if (colId === 'vtaMensual') {
                      const activeBranch = (branch || 'TODOS').toUpperCase().trim();
                      const codeRecords = getRecordsForCode(r.code, historicalRecords);
                      const matched = codeRecords.filter(h => {
                        if (activeBranch === 'TODOS' || activeBranch === 'TODAS' || !activeBranch) return true;
                        return h.farmacia.toUpperCase().trim().includes(activeBranch) || activeBranch.includes(h.farmacia.toUpperCase().trim());
                      });

                      let totalQty = 0;
                      const monthSet = new Set<string>();
                      matched.forEach(h => {
                        totalQty += Number(h.qty || 0);
                        const m = weekToMonth(h.semana);
                        monthSet.add(`${h.year}-${m}`);
                      });

                      const numMonths = monthSet.size || 1;
                      const avgMonthly = matched.length > 0 ? (totalQty / numMonths) : 0;

                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${fontMonoClass} font-bold text-slate-800 truncate border-r border-slate-100`} title={matched.length > 0 ? `Histórico: ${totalQty} pz vendidas en ${monthSet.size} mes(es)` : 'Sin ventas registradas en JSONs'}>
                          {matched.length > 0 ? (
                            <span className="text-slate-900 font-extrabold bg-slate-100 border border-slate-200/80 px-1.5 py-0.5 rounded text-[11px] whitespace-nowrap">
                              {avgMonthly >= 1 ? `${Math.round(avgMonthly)} pz/mes` : `${avgMonthly.toFixed(1)} pz/mes`}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-medium">—</span>
                          )}
                        </td>
                      );
                    }
                    if (colId === 'status') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center truncate border-r border-slate-100`}>
                          <span className={`inline-flex border font-black uppercase tracking-wider ${statusBadgeClass} ${getBadgeClass(r)}`}>
                            {getStatusText(r)}
                          </span>
                        </td>
                      );
                    }
                    if (colId === 'max') {
                      return (
                        <td key={colId} style={style} className={`${cellPadding} text-center ${fontMonoClass} text-slate-600 font-bold truncate border-r border-slate-100`}>
                          {r.max || 0}
                        </td>
                      );
                    }
                    return null;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 text-xs flex flex-wrap justify-between items-center text-slate-500 font-semibold gap-2">
        <div className="flex items-center gap-3">
          <span>
            Mostrando <b className="text-slate-900">{renderedRows.length}</b> de <b className="text-slate-900">{filteredRows.length}</b> SKUs
            {rows.length !== filteredRows.length && <span className="text-slate-400"> (filtrados de {rows.length})</span>}
          </span>
          {filteredRows.length > renderedRows.length && (
            <div className="flex items-center gap-1.5 ml-2">
              <button
                type="button"
                onClick={() => setDisplayLimit(prev => Math.min(prev + 200, filteredRows.length))}
                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded font-bold text-[11px] transition cursor-pointer"
              >
                +200 más
              </button>
              <button
                type="button"
                onClick={() => setDisplayLimit(filteredRows.length)}
                className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-bold text-[11px] transition cursor-pointer"
              >
                Cargar Todos ({filteredRows.length})
              </button>
              <span className="text-[11px] text-indigo-600 font-medium hidden sm:inline">
                ⚡ Desplaza para cargar automáticamente
              </span>
            </div>
          )}
        </div>
        <div className="flex gap-2 items-center text-slate-400 text-[11px]">
          <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
          <span>Atajos: ENTER confirma el pedido y avanza a la siguiente fila.</span>
        </div>
      </div>

      {providerSelector && (() => {
        const rawItems = (providersMap?.get(providerSelector.code) || []).map(x => ({
          id: String(x.provider ?? '').trim(),
          name: String(x.providerName ?? '').trim(),
          stock: Number(x.existence ?? x.existencia ?? x.stock ?? 0),
          price: Number(x.cost ?? x.price ?? x.costo ?? x.precio ?? 0),
          date: String(x.date ?? '').trim()
        })).filter(x => {
          if (x.stock <= 0) return false;
          const parsed = parseDateSafely(x.date);
          return !!parsed;
        });

        // Group by Provider ID to satisfy "UNO POR PROVEEDOR"
        const grouped = new Map<string, typeof rawItems[0]>();
        rawItems.forEach(item => {
          const existing = grouped.get(item.id);
          if (!existing) {
            grouped.set(item.id, item);
          } else if (item.stock > existing.stock) {
            grouped.set(item.id, item);
          }
        });

        const uniqueProviders = Array.from(grouped.values()).sort((a, b) => {
          const aProvMaxTs = maxTimestampByProvider.get(a.id) || 0;
          const bProvMaxTs = maxTimestampByProvider.get(b.id) || 0;
          const aBad = isDateVieja(a.date, aProvMaxTs) || isFutureDateObj(a.date);
          const bBad = isDateVieja(b.date, bProvMaxTs) || isFutureDateObj(b.date);
          
          if (aBad !== bBad) {
            return aBad ? 1 : -1; // recent first, old/future to bottom
          }
          
          if (a.price > 0 && b.price > 0) return a.price - b.price;
          return b.stock - a.stock;
        });

        return createPortal(
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[999999]" onClick={() => setProviderSelector(null)}>
            <div 
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
              onClick={e => e.stopPropagation()}
            >
              <div className="bg-slate-950 px-6 py-4 border-b border-zinc-800 text-white flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-extrabold text-xs uppercase tracking-wider text-indigo-400">Seleccionar Proveedor</h3>
                  <p className="text-sm text-zinc-200 font-bold mt-0.5 truncate max-w-[380px]" title={providerSelector.desc}>
                    {providerSelector.desc}
                  </p>
                </div>
                <button 
                  onClick={() => setProviderSelector(null)}
                  className="text-zinc-400 hover:text-white font-black text-base cursor-pointer p-1"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 overflow-y-auto flex-1 space-y-4">
                {providerSelector.previousProviderText && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-950 font-bold shadow-2xs">
                    <div className="flex items-center gap-2">
                      <span className="text-base">📌</span>
                      <div>
                        <div className="font-extrabold text-amber-900">Pedido anteriormente a: {providerSelector.previousProviderText}</div>
                        <div className="text-[10px] text-amber-800/80 font-medium">Si no llegó con este proveedor, puedes cambiar a cualquier otro canal disponible abajo.</div>
                      </div>
                    </div>
                    <span className="bg-amber-200 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full uppercase shrink-0">
                      En Ciclo
                    </span>
                  </div>
                )}

                <p className="text-xs text-slate-500 font-black uppercase tracking-wider">Canales disponibles ({uniqueProviders.length})</p>
                
                {uniqueProviders.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-sm font-semibold">
                    No hay proveedores disponibles para este código dentro del límite de historial activo.
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {uniqueProviders.map(item => {
                      const isSelected = selectedProviders?.get(providerSelector.code) === item.id || (!selectedProviders?.get(providerSelector.code) && providerSelector.currentProviderId?.startsWith(item.id));
                      const isPrevious = !!(
                        (providerSelector.previousProviderId && item.id.toLowerCase() === providerSelector.previousProviderId.toLowerCase()) ||
                        (providerSelector.previousProviderText && providerSelector.previousProviderText.toLowerCase().includes(item.id.toLowerCase()))
                      );
                      const fullDate = getFullDate(item.date);
                      
                      // Apply 6% markup only for internal calculation / visual display
                      const originalPrice = item.price;
                      const markedUpPrice = originalPrice * 1.06;

                      const provMaxTs = maxTimestampByProvider.get(item.id) || 0;
                      const isVieja = isDateVieja(item.date, provMaxTs);
                      const isFutura = isFutureDateObj(item.date);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onSelectProvider?.(providerSelector.code, item.id);
                            setProviderSelector(null);
                          }}
                          className={`w-full text-left py-1.5 px-3 rounded-xl border transition-all flex items-center justify-between gap-2 group cursor-pointer ${
                            isSelected 
                              ? 'bg-indigo-50/90 border-indigo-300 text-indigo-950 ring-1 ring-indigo-500/30' 
                              : isPrevious
                              ? 'bg-amber-50/80 border-amber-300 text-amber-950 shadow-3xs'
                              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300 shadow-3xs'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                            <span className="font-mono text-[11px] font-black uppercase text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5 shrink-0">
                              {item.id}
                            </span>
                            {isPrevious && (
                              <span className="bg-amber-500 text-white text-[8.5px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0">
                                ★ Anterior
                              </span>
                            )}
                            <div className="flex items-center gap-2 text-[11px] font-extrabold text-slate-600 truncate">
                              <span>Precio: <b className="text-slate-900">${markedUpPrice.toFixed(2)}</b></span>
                              {fullDate && (
                                <span className="text-slate-500">
                                  Fecha: <b className="text-slate-800 font-bold">{fullDate}</b>
                                  {isFutura && (
                                    <span className="text-rose-600 font-black ml-1" title="Fecha desfasada (en el futuro)">
                                      ⚠️(FUTURA)
                                    </span>
                                  )}
                                  {!isFutura && isVieja && (
                                    <span className="text-rose-600 font-black ml-1" title="Fecha desfasada o lista vieja">
                                      ⚠️(VIEJA)
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-black ${
                              item.stock >= 100 
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                : item.stock >= 50
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : item.stock >= 20 
                                ? 'bg-orange-50 text-orange-700 border border-orange-200' 
                                : item.stock >= 10
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}>
                              {item.stock} pz
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedProviders?.has(providerSelector.code) && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProvider?.(providerSelector.code, ''); // Clear override
                        setProviderSelector(null);
                      }}
                      className="w-full text-center py-2.5 text-xs font-extrabold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition cursor-pointer"
                    >
                      Restaurar Proveedor Automático (Cheapest)
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        );
      })()}
    </div>
  );
}
