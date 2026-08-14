import React, { useState, useMemo, useRef } from 'react';
import { RowData, PendingItem } from '../types';
import { 
  ClipboardList, 
  Search, 
  Download, 
  Filter, 
  Building2, 
  Tag, 
  PackageCheck, 
  DollarSign, 
  ShoppingCart, 
  Layers, 
  Calendar,
  CheckCircle2,
  Copy,
  Printer,
  FileSpreadsheet,
  Upload,
  Trash2
} from 'lucide-react';
import * as XLSX from 'xlsx';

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

interface HistorialPedidoViewProps {
  allRows: RowData[];
  cart: Record<string, { qty: number; desc: string; originType?: string }>;
  closedOrderSnapshot: any[];
  cycleHistoryList?: CycleHistoryEntry[];
  pendingList?: PendingItem[];
  activeBranchName?: string;
  onAddToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onImportCycleEntry?: (entry: CycleHistoryEntry) => void;
  onDeleteCycleEntry?: (id: string) => void;
}

export const HistorialPedidoView: React.FC<HistorialPedidoViewProps> = ({
  allRows,
  cart,
  closedOrderSnapshot,
  cycleHistoryList = [],
  pendingList = [],
  activeBranchName = 'GENERAL',
  onAddToast,
  onImportCycleEntry,
  onDeleteCycleEntry
}) => {
  // Selected view source: 'active_cart' | 'closed_snapshot' | 'pending_list' | cycleId
  const [selectedSource, setSelectedSource] = useState<string>('active_cart');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedProvider, setSelectedProvider] = useState<string>('ALL');
  const [onlyWithPedido, setOnlyWithPedido] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Build items list for Active Cart (STRICTLY items actually inside the cart)
  const activeCartItems = useMemo<OrderHistoryItem[]>(() => {
    const itemsMap = new Map<string, OrderHistoryItem>();

    if (!cart || Object.keys(cart).length === 0) {
      return [];
    }

    Object.entries(cart).forEach(([code, item]: [string, any]) => {
      const cartQty = Number(item?.qty || 0);
      if (cartQty > 0) {
        const rowMatch = allRows.find(r => r.code === code);
        const hasProvCost = rowMatch?.provPrice && rowMatch.provPrice > 0;
        const finalCost = hasProvCost ? Number(rowMatch.provPrice) : Number(rowMatch?.cost || 0);

        itemsMap.set(code, {
          code,
          desc: item.desc || rowMatch?.desc || 'SIN DESCRIPCION',
          vend: Number(rowMatch?.vend || 0),
          pedido: cartQty,
          inv: Number(rowMatch?.inv || 0),
          cost: finalCost,
          costSource: hasProvCost ? 'PROVEEDOR' : 'INVENTARIO',
          catalogCost: Number(rowMatch?.cost || 0),
          dept: String(rowMatch?.dept || 'GENERAL').trim(),
          provider: String(rowMatch?.provText || rowMatch?.catalog || 'GENERAL').trim(),
          cycleName: 'Pedido Actual'
        });
      }
    });

    return Array.from(itemsMap.values());
  }, [allRows, cart]);

  // 2. Build items list for Closed Snapshot
  const closedSnapshotItems = useMemo<OrderHistoryItem[]>(() => {
    if (!Array.isArray(closedOrderSnapshot) || closedOrderSnapshot.length === 0) return [];

    return closedOrderSnapshot.map((snap: any) => {
      const code = String(snap.code || snap['Código'] || snap['Codigo'] || '');
      const rowMatch = allRows.find(r => r.code === code);

      const pQty = Number(snap.pedido ?? snap.displayPedido ?? snap.qty ?? snap['Pedido confirmado'] ?? snap['Pedido'] ?? 0);
      const catalogCost = Number(snap.catalogCost ?? snap.cost ?? rowMatch?.cost ?? 0);
      const providerCost = Number(snap.providerCost ?? snap.provPrice ?? snap['Costo estimado unitario'] ?? rowMatch?.provPrice ?? 0);
      const hasProvCost = providerCost > 0;
      const finalCost = hasProvCost ? providerCost : catalogCost;

      const provName = String(snap.provider ?? snap.provText ?? snap['Proveedores'] ?? snap['Proveedor'] ?? rowMatch?.provText ?? rowMatch?.catalog ?? 'GENERAL').trim();
      const deptName = String(snap.dept ?? snap['Departamento'] ?? rowMatch?.dept ?? 'GENERAL').trim();

      const snapVend = Number(snap.vend ?? snap['Vendidas'] ?? snap['Vendido'] ?? snap['Ventas'] ?? 0);
      const finalVend = snapVend > 0 ? snapVend : Number(rowMatch?.vend || 0);

      return {
        code,
        desc: String(snap.desc ?? snap['Descripción'] ?? rowMatch?.desc ?? 'SIN DESCRIPCION'),
        vend: finalVend,
        pedido: pQty,
        inv: Number(snap.inv ?? snap['Inventario actual'] ?? rowMatch?.inv ?? 0),
        cost: finalCost,
        costSource: hasProvCost ? 'PROVEEDOR' : 'INVENTARIO',
        catalogCost,
        dept: deptName,
        provider: provName,
        cycleName: 'Último Pedido Subido'
      };
    });
  }, [closedOrderSnapshot, allRows]);

  // 3. Build items list for Active Pending (Tránsitos)
  const pendingItems = useMemo<OrderHistoryItem[]>(() => {
    if (!Array.isArray(pendingList) || pendingList.length === 0) return [];

    return pendingList.map(p => {
      const code = String(p.code || '');
      const rowMatch = allRows.find(r => r.code === code);
      const costVal = Number(p.cost || rowMatch?.provPrice || rowMatch?.cost || 0);

      return {
        code,
        desc: String(p.desc || rowMatch?.desc || 'SIN DESCRIPCION'),
        vend: Number(rowMatch?.vend || 0),
        pedido: Number(p.qty || 0),
        inv: Number(rowMatch?.inv || 0),
        cost: costVal,
        costSource: 'PROVEEDOR' as const,
        catalogCost: Number(rowMatch?.cost || p.cost || 0),
        dept: String(p.dept || rowMatch?.dept || 'GENERAL').trim(),
        provider: String(p.previousProviderText || rowMatch?.provText || rowMatch?.catalog || 'GENERAL').trim(),
        cycleName: 'Pendientes por Recibir',
        date: p.origin
      };
    });
  }, [pendingList, allRows]);

  // 4. Combined items across ALL historical cycles for global Kárdex search
  const allHistoryItems = useMemo<OrderHistoryItem[]>(() => {
    const list: OrderHistoryItem[] = [];

    // Active Cart items
    activeCartItems.forEach(i => {
      list.push({ ...i, cycleName: i.cycleName || 'Pedido Actual', date: i.date || 'Carrito Activo' });
    });

    // Closed Snapshot items
    closedSnapshotItems.forEach(i => {
      list.push({ ...i, cycleName: i.cycleName || 'Último Pedido Subido', date: i.date || 'Último Pedido' });
    });

    // Pending Items
    pendingItems.forEach(i => {
      list.push({ ...i, cycleName: i.cycleName || 'Pendientes por Recibir', date: i.date || 'En Tránsito' });
    });

    // Archived Cycles
    cycleHistoryList.forEach(cycle => {
      if (Array.isArray(cycle.items)) {
        const cycleLabel = cycle.title || cycle.date;
        cycle.items.forEach(i => {
          list.push({
            ...i,
            cycleName: i.cycleName || cycleLabel,
            date: i.date || cycle.periodStart || cycle.periodEnd || cycle.date || cycleLabel
          });
        });
      }
    });

    return list;
  }, [activeCartItems, closedSnapshotItems, pendingItems, cycleHistoryList]);

  // 5. Selected Items based on Source
  const rawSourceItems = useMemo<OrderHistoryItem[]>(() => {
    if (selectedSource === 'active_cart') {
      return activeCartItems;
    }
    if (selectedSource === 'closed_snapshot') {
      return closedSnapshotItems;
    }
    if (selectedSource === 'pending_list') {
      return pendingItems;
    }

    // Check if it matches a cycleHistory entry
    const cycle = cycleHistoryList.find(c => c.id === selectedSource);
    if (cycle && Array.isArray(cycle.items) && cycle.items.length > 0) {
      return cycle.items.map(i => ({
        ...i,
        date: i.date || cycle.periodStart || cycle.periodEnd || cycle.date || cycle.title,
        cycleName: i.cycleName || cycle.title
      }));
    }

    return [];
  }, [selectedSource, activeCartItems, closedSnapshotItems, pendingItems, cycleHistoryList]);

  // Unique Departments and Providers for filter dropdowns
  const availableDepts = useMemo(() => {
    const pool = searchTerm.trim() ? allHistoryItems : rawSourceItems;
    const set = new Set<string>();
    pool.forEach(i => { if (i.dept) set.add(i.dept); });
    return Array.from(set).sort();
  }, [searchTerm, allHistoryItems, rawSourceItems]);

  const availableProviders = useMemo(() => {
    const pool = searchTerm.trim() ? allHistoryItems : rawSourceItems;
    const set = new Set<string>();
    pool.forEach(i => { if (i.provider) set.add(i.provider); });
    return Array.from(set).sort();
  }, [searchTerm, allHistoryItems, rawSourceItems]);

  // Filtered Items (Global Kárdex search across all cycles when search text is entered)
  const filteredItems = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    const pool = q ? allHistoryItems : rawSourceItems;

    return pool.filter(item => {
      if (onlyWithPedido && item.pedido <= 0) return false;

      if (selectedDept !== 'ALL' && item.dept !== selectedDept) return false;
      if (selectedProvider !== 'ALL' && item.provider !== selectedProvider) return false;

      if (q) {
        const codeMatch = item.code.toLowerCase().includes(q);
        const descMatch = item.desc.toLowerCase().includes(q);
        const deptMatch = item.dept.toLowerCase().includes(q);
        const provMatch = item.provider.toLowerCase().includes(q);
        const cycleMatch = (item.cycleName || '').toLowerCase().includes(q) || (item.date || '').toLowerCase().includes(q);
        return codeMatch || descMatch || deptMatch || provMatch || cycleMatch;
      }

      return true;
    });
  }, [searchTerm, allHistoryItems, rawSourceItems, onlyWithPedido, selectedDept, selectedProvider]);

  // Summary Metrics
  const metrics = useMemo(() => {
    const totalSkus = filteredItems.length;
    const totalPedidoPzs = filteredItems.reduce((acc, i) => acc + i.pedido, 0);
    const totalVendidPzs = filteredItems.reduce((acc, i) => acc + i.vend, 0);
    const totalEstimatedCost = filteredItems.reduce((acc, i) => acc + (i.pedido * i.cost), 0);

    return {
      totalSkus,
      totalPedidoPzs,
      totalVendidPzs,
      totalEstimatedCost
    };
  }, [filteredItems]);

  const moneyFormat = (val: number) => {
    return val.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    if (onAddToast) onAddToast(`Código ${code} copiado al portapapeles`, 'info');
  };

  const handleExportExcel = () => {
    try {
      const exportData = filteredItems.map((item, idx) => ({
        '#': idx + 1,
        'Fecha / Ciclo': item.date || item.cycleName || '—',
        'Código': item.code,
        'Descripción': item.desc,
        'Vendido (Pz)': item.vend,
        'Pedido (Pz)': item.pedido,
        'Inventario (Pz)': item.inv,
        'Costo Unitario ($)': item.cost,
        'Origen Costo': item.costSource,
        'Monto Total ($)': Number((item.pedido * item.cost).toFixed(2)),
        'Departamento': item.dept,
        'Proveedor': item.provider
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Historial_Pedido');

      const fileName = `Historial_Pedido_${activeBranchName}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(workbook, fileName);

      if (onAddToast) onAddToast(`Historial exportado correctamente: ${fileName}`, 'success');
    } catch (err: any) {
      console.error('Error al exportar Excel:', err);
      if (onAddToast) onAddToast(`Error al exportar a Excel: ${err.message}`, 'error');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const fileName = file.name;
      const isJson = fileName.toLowerCase().endsWith('.json');
      let parsedItems: OrderHistoryItem[] = [];

      if (isJson) {
        const text = await file.text();
        const json = JSON.parse(text);

        let sourceList: any[] = [];
        if (Array.isArray(json)) {
          sourceList = json;
        } else if (Array.isArray(json.orderSnapshot)) {
          sourceList = json.orderSnapshot;
        } else if (Array.isArray(json.items)) {
          sourceList = json.items;
        } else if (json.cart) {
          sourceList = Object.entries(json.cart).map(([code, item]: [string, any]) => ({
            code,
            desc: item.desc,
            pedido: item.qty,
            cost: item.cost
          }));
        }

        parsedItems = sourceList.map((snap: any) => ({
          code: String(snap.code || snap['Código'] || snap['Codigo'] || '').trim(),
          desc: String(snap.desc || snap['Descripción'] || snap['Descripcion'] || 'SIN DESCRIPCION'),
          vend: Number(snap.vend || snap['Vendidas'] || 0),
          pedido: Number(snap.pedido || snap.qty || snap.displayPedido || snap['Pedido confirmado'] || snap['Pedido'] || 0),
          inv: Number(snap.inv || snap['Inventario actual'] || snap['Inventario'] || 0),
          cost: Number(snap.cost || snap.providerCost || snap.provPrice || snap['Costo estimado unitario'] || snap['Costo'] || 0),
          costSource: 'PROVEEDOR' as const,
          catalogCost: Number(snap.catalogCost || snap.cost || 0),
          dept: String(snap.dept || snap['Departamento'] || 'GENERAL').trim(),
          provider: String(snap.provider || snap.provText || snap['Proveedores'] || snap['Proveedor'] || 'GENERAL').trim(),
          cycleName: fileName
        })).filter(i => i.code !== '');

      } else {
        // Excel file (.xlsx, .xls, .csv)
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });

        // Find best sheet name
        const sheetName = workbook.SheetNames.find(s => 
          s.toUpperCase().includes('PEDIDO') || s.toUpperCase().includes('CARRITO')
        ) || workbook.SheetNames[0];

        const worksheet = workbook.Sheets[sheetName];
        if (!worksheet) {
          if (onAddToast) onAddToast('El archivo Excel no contiene hojas de datos válidas', 'error');
          return;
        }

        const jsonRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: true });
        if (!jsonRows || jsonRows.length === 0) {
          if (onAddToast) onAddToast('El archivo Excel está vacío', 'error');
          return;
        }

        // Identify keys dynamically
        const sample = jsonRows[0];
        const keys = Object.keys(sample);

        const findKey = (candidates: string[]) => {
          return keys.find(k => {
            const clean = k.toLowerCase().trim();
            return candidates.some(c => clean.includes(c));
          });
        };

        const codeKey = findKey(['código', 'codigo', 'cod', 'code', 'barcode']) || keys[0];
        const descKey = findKey(['descripción', 'descripcion', 'desc', 'producto', 'name']);
        const qtyKey = findKey(['pedido confirmado', 'pedido', 'piezas pedidas', 'cant a pedir', 'qty', 'pzs']);
        const costKey = findKey(['costo estimado unitario', 'precio costo', 'p. costo', 'costo', 'cost', 'precio']);
        const provKey = findKey(['proveedores', 'proveedor', 'prov', 'provider', 'vendor']);
        const deptKey = findKey(['departamento', 'depto', 'dept']);
        const vendKey = findKey(['vendidas', 'vendido', 'ventas', 'vend']);
        const invKey = findKey(['inventario actual', 'inventario', 'inv', 'existencia']);

        parsedItems = jsonRows.map((r: any) => {
          const code = String(r[codeKey || ''] || '').trim();
          if (!code) return null;

          const pQty = qtyKey ? Number(r[qtyKey] || 0) : 1;
          const costVal = costKey ? Number(r[costKey] || 0) : 0;
          const descVal = descKey ? String(r[descKey] || 'SIN DESCRIPCION') : 'SIN DESCRIPCION';
          const provVal = provKey ? String(r[provKey] || 'GENERAL') : 'GENERAL';
          const deptVal = deptKey ? String(r[deptKey] || 'GENERAL') : 'GENERAL';
          const vendVal = vendKey ? Number(r[vendKey] || 0) : 0;
          const invVal = invKey ? Number(r[invKey] || 0) : 0;

          const item: OrderHistoryItem = {
            code,
            desc: descVal,
            vend: vendVal,
            pedido: pQty,
            inv: invVal,
            cost: costVal,
            costSource: 'PROVEEDOR',
            catalogCost: costVal,
            dept: deptVal,
            provider: provVal,
            cycleName: fileName
          };
          return item;
        }).filter((i): i is OrderHistoryItem => i !== null && i.code !== '');
      }

      if (parsedItems.length === 0) {
        if (onAddToast) onAddToast('No se encontraron productos válidos en el archivo cargado', 'warning');
        return;
      }

      const totalPieces = parsedItems.reduce((s, i) => s + i.pedido, 0);
      const totalSkus = parsedItems.length;

      const newCycle: CycleHistoryEntry = {
        id: `imported_${Date.now()}`,
        title: `📄 ${fileName.replace(/\.[^/.]+$/, '')} (${totalPieces} pz, ${totalSkus} SKUs)`,
        date: new Date().toISOString(),
        branch: activeBranchName,
        ordersCount: totalSkus,
        ordersPieces: totalPieces,
        items: parsedItems
      };

      if (onImportCycleEntry) {
        onImportCycleEntry(newCycle);
      }

      setSelectedSource(newCycle.id);
      if (onAddToast) onAddToast(`¡Pedido "${fileName}" cargado al historial con éxito! (${totalSkus} SKUs, ${totalPieces} pzs)`, 'success');

    } catch (err: any) {
      console.error('Error importing order file:', err);
      if (onAddToast) onAddToast(`Error al leer el archivo de pedido: ${err.message}`, 'error');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleDeleteSelectedCycle = () => {
    if (!selectedSource || selectedSource === 'active_cart' || selectedSource === 'closed_snapshot' || selectedSource === 'pending_list') {
      return;
    }
    if (onDeleteCycleEntry) {
      onDeleteCycleEntry(selectedSource);
      setSelectedSource('active_cart');
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Invisible file input for order file import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept=".xlsx,.xls,.csv,.json"
        className="hidden"
      />

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 border border-blue-800/60 rounded-2xl p-4 text-white shadow-xl flex flex-wrap gap-4 items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600/30 border border-blue-400/40 rounded-xl text-blue-300 shadow-inner">
            <ClipboardList className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-black uppercase tracking-wider flex items-center gap-2 text-sky-100">
              📋 Historial de Pedidos (Lo que se pidió)
              <span className="bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[10px] px-2 py-0.5 rounded-full font-bold">
                Empleado / Admin
              </span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 font-medium">
              Consulta exacta de productos solicitados, ventas, existencias, departamento y proveedor asignado
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-400/50 px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
            title="Importar archivo Excel o JSON de un pedido anterior para visualizar su contenido"
          >
            <Upload className="w-4 h-4" />
            <span>Importar Pedido Exportado</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/50 px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
            title="Exportar vista actual de pedido a Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Excel</span>
          </button>
        </div>
      </div>

      {/* Source Selector & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          {/* Source Dropdown / Tabs */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1">
              <Layers className="w-4 h-4 text-indigo-600" /> Origen del Pedido:
            </span>
            <select
              value={selectedSource}
              onChange={e => setSelectedSource(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 cursor-pointer max-w-md truncate"
            >
              <option value="active_cart">🛒 Pedido Actual en Carrito ({activeCartItems.length} SKUs)</option>
              <option value="closed_snapshot">🔒 Último Pedido Subido / Cerrado ({closedSnapshotItems.length} SKUs)</option>
              {pendingItems.length > 0 && (
                <option value="pending_list">🚚 Pendientes / Tránsitos Activos ({pendingItems.length} SKUs)</option>
              )}
              {cycleHistoryList.map(c => (
                <option key={c.id} value={c.id}>
                  📅 {c.title || c.date} ({c.ordersPieces || 0} pz)
                </option>
              ))}
            </select>

            {selectedSource !== 'active_cart' && selectedSource !== 'closed_snapshot' && selectedSource !== 'pending_list' && (
              <button
                onClick={handleDeleteSelectedCycle}
                className="bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 px-2 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                title="Eliminar este historial guardado"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar Registro</span>
              </button>
            )}
          </div>

          {/* Quick Checkbox Filter */}
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer hover:text-slate-900">
            <input
              type="checkbox"
              checked={onlyWithPedido}
              onChange={e => setOnlyWithPedido(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
            />
            <span>Mostrar solo productos con pedido (&gt; 0 pz)</span>
          </label>
        </div>

        {/* Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* Search Input */}
          <div className="relative col-span-1 sm:col-span-2">
            <Search className="w-4 h-4 text-indigo-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar en TODO EL HISTORIAL KÁRDEX (código, descripción, proveedor, fecha)..."
              className="w-full bg-slate-50 border border-indigo-200 rounded-xl pl-9 pr-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs placeholder:text-slate-400"
            />
            {searchTerm.trim() && (
              <span className="absolute right-2 top-2 text-[9.5px] font-black text-indigo-700 bg-indigo-100 border border-indigo-300 px-2 py-0.5 rounded-full">
                🔎 Kárdex Multiciclo ({filteredItems.length})
              </span>
            )}
          </div>

          {/* Dept Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-[10px] font-extrabold text-slate-500 uppercase">Dpto:</span>
            <select
              value={selectedDept}
              onChange={e => setSelectedDept(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 w-full focus:outline-none cursor-pointer"
            >
              <option value="ALL">TODOS LOS DEPARTAMENTOS ({availableDepts.length})</option>
              {availableDepts.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {/* Provider Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-[10px] font-extrabold text-slate-500 uppercase">Prov:</span>
            <select
              value={selectedProvider}
              onChange={e => setSelectedProvider(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 w-full focus:outline-none cursor-pointer"
            >
              <option value="ALL">TODOS LOS PROVEEDORES ({availableProviders.length})</option>
              {availableProviders.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Metrics Cards Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">SKUs en Pedido</span>
          <b className="text-slate-900 font-black text-lg block mt-0.5">{metrics.totalSkus}</b>
          <span className="text-[9.5px] text-slate-500 font-bold">Productos distintos</span>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-extrabold text-blue-700 uppercase tracking-wider block">Piezas Pedidas</span>
          <b className="text-blue-950 font-black text-lg block mt-0.5">{metrics.totalPedidoPzs} pz</b>
          <span className="text-[9.5px] text-blue-800 font-bold">Unidades solicitadas</span>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-extrabold text-amber-800 uppercase tracking-wider block">Ventas en Periodo</span>
          <b className="text-amber-950 font-black text-lg block mt-0.5">{metrics.totalVendidPzs} pz</b>
          <span className="text-[9.5px] text-amber-800 font-bold">Piezas registradas</span>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 shadow-2xs text-center">
          <span className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider block">Monto Estimado</span>
          <b className="text-emerald-950 font-black text-lg block mt-0.5">{moneyFormat(metrics.totalEstimatedCost)}</b>
          <span className="text-[9.5px] text-emerald-700 font-bold">Costo total de compra</span>
        </div>
      </div>

      {/* Main Order History Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-left text-xs border-collapse min-w-[1000px]">
            <thead className="sticky top-0 z-10 bg-slate-900 text-slate-100 font-extrabold uppercase text-[10.5px] tracking-wider shadow-sm">
              <tr>
                <th className="py-2.5 px-3 text-center w-12">#</th>
                <th className="py-2.5 px-3 w-36">Fecha / Ciclo</th>
                <th className="py-2.5 px-3 w-32">Código</th>
                <th className="py-2.5 px-3 min-w-[220px]">Descripción</th>
                <th className="py-2.5 px-2 text-center w-20">Vendido</th>
                <th className="py-2.5 px-2 text-center w-24 bg-blue-950 text-blue-200">Pedido</th>
                <th className="py-2.5 px-2 text-center w-20">Inventario</th>
                <th className="py-2.5 px-3 text-right w-28">Costo Unit.</th>
                <th className="py-2.5 px-3 text-right w-28">Monto Total</th>
                <th className="py-2.5 px-3 w-36">Departamento</th>
                <th className="py-2.5 px-3 w-36">Proveedor</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 font-semibold text-slate-800">
              {filteredItems.length > 0 ? (
                filteredItems.map((item, idx) => {
                  const itemTotalCost = item.pedido * item.cost;

                  return (
                    <tr key={`${item.code}-${idx}`} className="hover:bg-slate-50 transition odd:bg-slate-50/40">
                      {/* Index */}
                      <td className="py-2 px-3 text-center text-slate-400 font-mono text-[10px]">
                        {idx + 1}
                      </td>

                      {/* Fecha / Ciclo */}
                      <td className="py-2 px-3 text-slate-700 text-[10.5px] font-extrabold whitespace-nowrap">
                        <span className="bg-slate-100 border border-slate-300 text-slate-800 px-2 py-0.5 rounded-md inline-flex items-center gap-1 shadow-2xs truncate max-w-[150px]" title={item.date || item.cycleName}>
                          <Calendar className="w-3 h-3 text-indigo-600 shrink-0" />
                          <span className="truncate">{item.date || item.cycleName || '—'}</span>
                        </span>
                      </td>

                      {/* Code */}
                      <td className="py-2 px-3 font-mono font-bold text-indigo-700 text-[11px]">
                        <div className="flex items-center gap-1">
                          <span>{item.code}</span>
                          <button
                            onClick={() => handleCopyCode(item.code)}
                            className="text-slate-300 hover:text-indigo-600 transition p-0.5 rounded cursor-pointer"
                            title="Copiar código"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      {/* Description */}
                      <td className="py-2 px-3 font-bold text-slate-900">
                        {item.desc}
                      </td>

                      {/* Sold */}
                      <td className="py-2 px-2 text-center font-mono font-extrabold text-slate-700">
                        {item.vend > 0 ? (
                          <span className="bg-amber-100 text-amber-950 border border-amber-300 px-1.5 py-0.5 rounded text-[10.5px]">
                            {item.vend} pz
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Ordered (Pedido) */}
                      <td className="py-2 px-2 text-center font-mono font-black text-blue-950 bg-blue-50/80 border-x border-blue-100">
                        <span className="bg-blue-600 text-white px-2 py-0.5 rounded-md text-xs shadow-2xs font-extrabold inline-block">
                          {item.pedido} pz
                        </span>
                      </td>

                      {/* Inventory */}
                      <td className="py-2 px-2 text-center font-mono font-bold text-slate-700">
                        {item.inv} pz
                      </td>

                      {/* Unit Cost */}
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                        <div className="flex flex-col items-end">
                          <span>{moneyFormat(item.cost)}</span>
                          <span className={`text-[8.5px] font-black px-1 rounded border mt-0.5 ${
                            item.costSource === 'PROVEEDOR'
                              ? 'bg-purple-100 text-purple-900 border-purple-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}>
                            {item.costSource === 'PROVEEDOR' ? 'Prov' : 'Inv'}
                          </span>
                        </div>
                      </td>

                      {/* Total Amount */}
                      <td className="py-2 px-3 text-right font-mono font-black text-emerald-900">
                        {moneyFormat(itemTotalCost)}
                      </td>

                      {/* Department */}
                      <td className="py-2 px-3 text-slate-600 text-[10.5px] font-bold uppercase truncate max-w-[140px]">
                        {item.dept}
                      </td>

                      {/* Provider */}
                      <td className="py-2 px-3 font-bold text-indigo-950 text-[10.5px] uppercase truncate max-w-[140px]">
                        <span className="bg-slate-100 border border-slate-200 text-slate-800 px-1.5 py-0.5 rounded inline-block">
                          {item.provider}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400 font-medium">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <ShoppingCart className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-bold text-slate-600">No se encontraron productos en el historial de pedido seleccionado</p>
                      <p className="text-xs text-slate-400">Prueba cambiando los filtros o seleccionando otro origen de pedido.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
