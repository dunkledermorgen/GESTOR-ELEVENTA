import React, { useState } from 'react';
import { read, utils } from 'xlsx';
import { 
  FileSpreadsheet, 
  UploadCloud, 
  CheckCircle, 
  BarChart3, 
  Trash2, 
  Database,
  Download,
  Copy,
  Code,
  Globe,
  Plus,
  RefreshCw,
  FileCode,
  Layers,
  ChevronDown,
  ChevronUp,
  Check,
  Link2,
  FolderArchive,
  ExternalLink,
  PlusCircle,
  Zap,
  Minimize2,
  Info
} from 'lucide-react';
import { 
  HistoricalSalesRecord, 
  getStoredHistoricalSales, 
  saveHistoricalSales,
  normCode,
  mergeHistoricalRecords,
  groupRecordsForJSONExport,
  groupRecordsByQuarter,
  groupRecordsByYear,
  weekToMonth,
  weekToQuarter,
  getMonthName,
  getQuarterName,
  getSavedGithubUrls,
  saveGithubUrls,
  SavedGithubUrl,
  normalizeGithubRawUrl,
  generateStandardGithubMapping2024to2030
} from '../data/historicalSalesData';

interface HistoricalSalesImporterProps {
  onAddToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  onAddLog: (action: string) => void;
}

export const HistoricalSalesImporter: React.FC<HistoricalSalesImporterProps> = ({
  onAddToast,
  onAddLog
}) => {
  const [records, setRecords] = useState<HistoricalSalesRecord[]>(() => getStoredHistoricalSales());
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [pastedText, setPastedText] = useState<string>('');
  const [githubUrl, setGithubUrl] = useState<string>('');
  const [isLoadingGithub, setIsLoadingGithub] = useState<boolean>(false);
  
  // JSON Exporter state
  const [exportGroupMode, setExportGroupMode] = useState<'QUARTER' | 'YEAR' | 'MONTH' | 'ALL'>('QUARTER');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>('ALL');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('ALL');
  const [showJsonPreview, setShowJsonPreview] = useState<boolean>(false);
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);
  const [mergeMode, setMergeMode] = useState<boolean>(true); // Merge by default
  const [isMinifiedJson, setIsMinifiedJson] = useState<boolean>(true); // Minified JSON by default for lightweight files

  // Multi-link GitHub Remote Sync Manager
  const [savedGithubUrls, setSavedGithubUrls] = useState<SavedGithubUrl[]>(() => {
    const loaded = getSavedGithubUrls();
    if (loaded.length > 0) return loaded;
    return [
      { id: '1', label: 'Año 2024 (Ejemplo)', url: '' },
      { id: '2', label: 'Año 2025 - Q1', url: '' }
    ];
  });
  const [newUrlLabel, setNewUrlLabel] = useState<string>('');
  const [newUrlValue, setNewUrlValue] = useState<string>('');
  const [isSyncingAllGithub, setIsSyncingAllGithub] = useState<boolean>(false);

  // Helper to parse tabular text (TSV / CSV / Tab-separated copied from Excel)
  const parseTabularText = (text: string): HistoricalSalesRecord[] => {
    const lines = text.trim().split('\n');
    if (lines.length < 2) return [];

    const headers = lines[0].split('\t').map(h => h.trim().toLowerCase());
    
    // Find index of standard columns
    const codeIdx = headers.findIndex(h => ['código', 'codigo', 'code', 'cod'].includes(h));
    const descIdx = headers.findIndex(h => ['descripción', 'descripcion', 'desc', 'producto'].includes(h));
    const qtyIdx = headers.findIndex(h => ['cantidad', 'cant', 'qty', 'vta'].includes(h));
    const priceIdx = headers.findIndex(h => h.includes('precio usado') || h.includes('precio'));
    const costIdx = headers.findIndex(h => h.includes('precio costo') || h.includes('costo'));
    
    // Find week idx: prefer 'n/s', 'ns', 'n_s', 'semana'
    let weekIdx = headers.findIndex(h => h === 'n/s' || h === 'ns' || h === 'n_s');
    if (weekIdx < 0) {
      weekIdx = headers.findIndex(h => h.includes('semana') || h.includes('sem'));
    }

    const yearIdx = headers.findIndex(h => h.includes('año') || h.includes('ano') || h.includes('year'));
    let farmaciaIdx = headers.findIndex(h => h.includes('sucursal') || h.includes('farmacia') || h.includes('ce.name'));

    const parsed: HistoricalSalesRecord[] = [];

    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split('\t').map(p => p.trim());
      if (parts.length < 2) continue;

      const rawCode = normCode(codeIdx >= 0 ? parts[codeIdx] : parts[0]);
      if (!rawCode) continue;

      const desc = (descIdx >= 0 ? parts[descIdx] : parts[1] || 'PRODUCTO').toUpperCase();
      const qty = Number(qtyIdx >= 0 ? parts[qtyIdx] : 1) || 1;
      const price = Number(priceIdx >= 0 ? parts[priceIdx] : 0) || 0;
      const cost = Number(costIdx >= 0 ? parts[costIdx] : 0) || 0;
      
      // Parse week accurately
      let semana = 1;
      if (weekIdx >= 0 && parts[weekIdx]) {
        const parsedSem = Number(parts[weekIdx]);
        if (!isNaN(parsedSem) && parsedSem >= 1 && parsedSem <= 53) {
          semana = parsedSem;
        }
      }
      if (semana === 1) {
        // Fallback search in parts for a week number
        for (let pIdx = 0; pIdx < parts.length; pIdx++) {
          if (pIdx === codeIdx || pIdx === descIdx || pIdx === qtyIdx) continue;
          const num = Number(parts[pIdx]);
          if (!isNaN(num) && num >= 1 && num <= 52 && headers[pIdx]?.includes('n/s')) {
            semana = num;
            break;
          }
        }
      }

      const year = Number(yearIdx >= 0 ? parts[yearIdx] : 2025) || 2025;
      
      let farmacia = 'MORELOS';
      if (farmaciaIdx >= 0 && parts[farmaciaIdx] && parts[farmaciaIdx].toUpperCase() !== 'SEMANA') {
        farmacia = parts[farmaciaIdx].toUpperCase();
      } else {
        // Fallback search for branch name in parts
        const foundBranch = parts.find(p => ['MORELOS', 'IMPULSORA', 'MUZQUIZ', 'PALOMAS', 'SAN MARTIN', 'VERGEL', 'NEZA'].includes(p.toUpperCase()));
        if (foundBranch) farmacia = foundBranch.toUpperCase();
      }

      parsed.push({
        code: rawCode,
        desc,
        qty,
        price,
        cost,
        semana,
        year: year === 2024 ? 2024 : (year === 2026 ? 2026 : 2025),
        farmacia
      });
    }

    return parsed;
  };

  const processIncomingRecords = (incoming: HistoricalSalesRecord[], sourceName: string) => {
    if (!incoming || incoming.length === 0) {
      onAddToast('No se encontraron registros válidos para procesar.', 'error');
      return;
    }

    if (mergeMode) {
      const { merged, addedCount, updatedCount } = mergeHistoricalRecords(records, incoming);
      saveHistoricalSales(merged);
      setRecords(merged);
      onAddLog(`Historial actualizado (${sourceName}): +${addedCount} nuevos, ${updatedCount} actualizados. Total: ${merged.length}`);
      onAddToast(`¡Historial actualizado! +${addedCount} registros nuevos, ${updatedCount} actualizados.`, 'success');
    } else {
      saveHistoricalSales(incoming);
      setRecords(incoming);
      onAddLog(`Historial reemplazado (${sourceName}): ${incoming.length} registros cargados.`);
      onAddToast(`¡Historial reemplazado con ${incoming.length} registros!`, 'success');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);

    if (file.name.endsWith('.json')) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const content = evt.target?.result as string;
          const json = JSON.parse(content);
          const list = Array.isArray(json) ? json : json.records || [];
          processIncomingRecords(list, file.name);
        } catch (err: any) {
          onAddToast(`Error al leer archivo JSON: ${err.message}`, 'error');
        } finally {
          setIsUploading(false);
          e.target.value = '';
        }
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = read(bstr, { type: 'binary' });
        
        if (!wb.SheetNames || wb.SheetNames.length === 0) {
          onAddToast('El archivo cargado no contiene hojas válidas.', 'error');
          setIsUploading(false);
          return;
        }

        const parsed: HistoricalSalesRecord[] = [];

        wb.SheetNames.forEach(sheetName => {
          const ws = wb.Sheets[sheetName];
          if (!ws) return;
          const data: any[] = utils.sheet_to_json(ws);
          if (!data || data.length === 0) return;

          // Infer year from sheet name if applicable (e.g. "7 farmacias 2024" -> 2024)
          let inferredYearFromSheet = 2025;
          if (sheetName.includes('2024')) inferredYearFromSheet = 2024;
          else if (sheetName.includes('2025')) inferredYearFromSheet = 2025;
          else if (sheetName.includes('2026')) inferredYearFromSheet = 2026;

          const sampleRow = data[0] || {};
          const keys = Object.keys(sampleRow);
          const codeKey = keys.find(k => ['codigo', 'código', 'code', 'cod', 'barcode'].includes(k.toLowerCase().trim())) || keys[0];
          const descKey = keys.find(k => ['descripcion', 'descripción', 'desc', 'producto', 'name'].includes(k.toLowerCase().trim()));
          const qtyKey = keys.find(k => ['cantidad', 'qty', 'vta', 'ventas', 'cant'].includes(k.toLowerCase().trim()));
          const priceKey = keys.find(k => k.toLowerCase().includes('precio') || k.toLowerCase().includes('price'));
          const costKey = keys.find(k => k.toLowerCase().includes('costo') || k.toLowerCase().includes('cost'));
          
          // Smart week key search
          const possibleWeekKeys = keys.filter(k => {
            const lk = k.toLowerCase().trim();
            return lk === 'n/s' || lk === 'ns' || lk === 'n_s' || lk.includes('semana') || lk.includes('sem');
          });

          const yearKey = keys.find(k => k.toLowerCase().includes('año') || k.toLowerCase().includes('year') || k.toLowerCase().includes('ano'));
          const farmaciaKey = keys.find(k => {
            const lk = k.toLowerCase().trim();
            return lk.includes('sucursal') || lk.includes('farmacia') || lk.includes('tienda') || lk.includes('branch');
          }) || keys.find(k => k.toLowerCase().trim().includes('ce.name'));

          for (let i = 0; i < data.length; i++) {
            const row = data[i];
            if (!row) continue;

            let semana = 1;
            for (const wk of possibleWeekKeys) {
              const val = Number(row[wk]);
              if (!isNaN(val) && val >= 1 && val <= 53) {
                semana = val;
                break;
              }
            }

            let rowYear = yearKey ? Number(row[yearKey]) : NaN;
            if (isNaN(rowYear) || rowYear < 2020 || rowYear > 2030) {
              rowYear = inferredYearFromSheet;
            }

            let farmacia = 'MORELOS';
            if (farmaciaKey && row[farmaciaKey] && String(row[farmaciaKey]).trim().toUpperCase() !== 'SEMANA') {
              farmacia = String(row[farmaciaKey]).trim().toUpperCase();
            }

            const rawCode = normCode(codeKey ? row[codeKey] : undefined);
            if (!rawCode) continue;

            const desc = String((descKey && row[descKey]) || 'PRODUCTO').trim().toUpperCase();
            const qty = qtyKey ? Number(row[qtyKey] || 0) : 0;
            const price = priceKey ? Number(row[priceKey] || 0) : 0;
            const cost = costKey ? Number(row[costKey] || 0) : 0;

            parsed.push({
              code: rawCode,
              desc,
              qty,
              price,
              cost,
              semana,
              year: rowYear === 2024 ? 2024 : (rowYear === 2026 ? 2026 : 2025),
              farmacia
            });
          }
        });

        if (parsed.length > 0) {
          processIncomingRecords(parsed, file.name);
        } else {
          onAddToast('No se pudieron encontrar filas válidas en las hojas del Excel.', 'error');
        }
      } catch (err: any) {
        console.error(err);
        onAddToast(`Error al leer archivo: ${err.message || err}`, 'error');
      } finally {
        setIsUploading(false);
        e.target.value = '';
      }
    };

    reader.readAsBinaryString(file);
  };

  const handleProcessPastedText = () => {
    if (!pastedText.trim()) {
      onAddToast('Pega las filas copiadas desde Excel.', 'info');
      return;
    }
    const parsed = parseTabularText(pastedText);
    if (parsed.length === 0) {
      onAddToast('No se detectaron filas tabulares válidas en el texto pegado.', 'error');
      return;
    }
    processIncomingRecords(parsed, 'Texto Pegado Excel');
    setPastedText('');
  };

  const handleFetchGithubJSON = async () => {
    if (!githubUrl.trim()) {
      onAddToast('Ingresa un enlace URL raw de GitHub o archivo JSON.', 'info');
      return;
    }

    const rawTargetUrl = normalizeGithubRawUrl(githubUrl.trim());
    setIsLoadingGithub(true);
    try {
      const res = await fetch(rawTargetUrl);
      if (!res.ok) {
        throw new Error(`HTTP Error ${res.status}: ${res.statusText}`);
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.records || [];
      if (list.length === 0) {
        onAddToast('El archivo JSON remoto no contiene un arreglo de registros.', 'error');
        return;
      }
      processIncomingRecords(list, `URL: ${rawTargetUrl}`);
      setGithubUrl('');
    } catch (err: any) {
      console.error(err);
      onAddToast(`Error al cargar JSON remoto: ${err.message || err}`, 'error');
    } finally {
      setIsLoadingGithub(false);
    }
  };

  const handleSaveGithubUrlItem = () => {
    if (!newUrlValue.trim()) {
      onAddToast('Ingresa la URL del archivo JSON de GitHub.', 'info');
      return;
    }
    const rawUrl = normalizeGithubRawUrl(newUrlValue.trim());
    const label = newUrlLabel.trim() || `Link ${savedGithubUrls.length + 1}`;
    const updated = [...savedGithubUrls, { id: String(Date.now()), label, url: rawUrl }];
    setSavedGithubUrls(updated);
    saveGithubUrls(updated);
    setNewUrlLabel('');
    setNewUrlValue('');
    onAddToast(`Guardado enlace: "${label}"`, 'success');
  };

  const handleLoadPreset2024to2030 = () => {
    const preset = generateStandardGithubMapping2024to2030();
    setSavedGithubUrls(preset);
    saveGithubUrls(preset);
    onAddToast('🚀 Cargado el mapeo de repositorio dunkledermorgen/omega-data (2024-2030) con 28 archivos trimestrales.', 'success');
  };

  const handleDeleteGithubUrlItem = (id: string) => {
    const updated = savedGithubUrls.filter(u => u.id !== id);
    setSavedGithubUrls(updated);
    saveGithubUrls(updated);
    onAddToast('Enlace de GitHub eliminado.', 'info');
  };

  const handleSyncAllSavedGithubUrls = async () => {
    const validUrls = savedGithubUrls.filter(u => u.url && u.url.trim().startsWith('http'));
    if (validUrls.length === 0) {
      onAddToast('No hay URLs de GitHub guardadas configuradas. Agrega al menos una URL.', 'info');
      return;
    }

    setIsSyncingAllGithub(true);
    let totalLoaded = 0;
    let successCount = 0;
    let skippedCount = 0;
    let allFetchedRecords: HistoricalSalesRecord[] = [];

    for (const item of validUrls) {
      try {
        const rawUrl = normalizeGithubRawUrl(item.url.trim());
        const res = await fetch(rawUrl);
        if (!res.ok) {
          skippedCount++;
          continue;
        }
        const data = await res.json();
        const list: HistoricalSalesRecord[] = Array.isArray(data) ? data : data.records || [];
        if (list.length > 0) {
          allFetchedRecords = [...allFetchedRecords, ...list];
          totalLoaded += list.length;
          successCount++;
        } else {
          skippedCount++;
        }
      } catch (err) {
        skippedCount++;
        console.error(`Error fetching ${item.label}:`, err);
      }
    }

    setIsSyncingAllGithub(false);

    if (allFetchedRecords.length > 0) {
      processIncomingRecords(allFetchedRecords, `Sincronización Total de ${successCount} Links GitHub`);
      onAddToast(`⚡ Sincronizados ${totalLoaded.toLocaleString()} registros de ${successCount} archivos JSON (${skippedCount} no creados/pendientes).`, 'success');
    } else {
      onAddToast('No se pudieron descargar registros de las URLs configuradas.', 'error');
    }
  };

  const handleClearRecords = () => {
    if (window.confirm('¿Estás seguro de vaciar todo el historial de ventas 2024/2025/2026?')) {
      saveHistoricalSales([]);
      setRecords([]);
      onAddLog('Se borró el historial de ventas guardado.');
      onAddToast('Historial de ventas eliminado.', 'info');
    }
  };

  // Groupings for JSON generator
  const quarterGroups = groupRecordsByQuarter(records);
  const yearGroups = groupRecordsByYear(records);
  const monthGroups = groupRecordsForJSONExport(records);

  const availableQuarters = Array.from(quarterGroups.keys()).sort();
  const availableYears = Array.from(yearGroups.keys()).sort();
  const availableMonths = Array.from(monthGroups.keys()).sort();
  const availableBranches = Array.from(new Set(records.map(r => r.farmacia.toUpperCase().trim()))).sort();

  // Filter records for JSON download/preview
  const filteredExportRecords = records.filter(r => {
    if (selectedPeriodKey !== 'ALL') {
      if (exportGroupMode === 'QUARTER') {
        const q = weekToQuarter(r.semana);
        const key = `${r.year}-Q${q}`;
        if (key !== selectedPeriodKey) return false;
      } else if (exportGroupMode === 'YEAR') {
        if (String(r.year) !== selectedPeriodKey) return false;
      } else if (exportGroupMode === 'MONTH') {
        const m = weekToMonth(r.semana);
        const mStr = String(m).padStart(2, '0');
        const key = `${r.year}-${mStr}`;
        if (key !== selectedPeriodKey) return false;
      }
    }

    if (selectedBranchFilter !== 'ALL') {
      if (r.farmacia.toUpperCase().trim() !== selectedBranchFilter) return false;
    }

    return true;
  });

  const generateJsonContent = (recordsToSerialize = filteredExportRecords) => {
    if (isMinifiedJson) {
      return JSON.stringify(recordsToSerialize);
    }
    return JSON.stringify(recordsToSerialize, null, 2);
  };

  const calculateSizeInMB = (recordsToEstimate = filteredExportRecords) => {
    const str = generateJsonContent(recordsToEstimate);
    const bytes = new Blob([str]).size;
    return (bytes / (1024 * 1024)).toFixed(2);
  };

  const handleDownloadJSON = () => {
    if (filteredExportRecords.length === 0) {
      onAddToast('No hay registros en el filtro seleccionado para descargar.', 'info');
      return;
    }
    const jsonStr = generateJsonContent();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    
    let suffix = exportGroupMode === 'ALL' ? 'completo' : selectedPeriodKey;
    let fileName = `ventas_historico_${exportGroupMode.toLowerCase()}_${suffix}_${selectedBranchFilter}.json`;
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);

    onAddToast(`Descargado "${fileName}" (${filteredExportRecords.length} registros, ~${calculateSizeInMB()} MB).`, 'success');
  };

  const handleDownloadAllPartitions = () => {
    let keysToExport: { key: string; label: string; records: HistoricalSalesRecord[] }[] = [];

    if (exportGroupMode === 'QUARTER') {
      availableQuarters.forEach(qKey => {
        const recs = quarterGroups.get(qKey) || [];
        keysToExport.push({ key: qKey, label: `ventas_historico_${qKey}.json`, records: recs });
      });
    } else if (exportGroupMode === 'YEAR') {
      availableYears.forEach(yKey => {
        const recs = yearGroups.get(yKey) || [];
        keysToExport.push({ key: yKey, label: `ventas_historico_${yKey}.json`, records: recs });
      });
    } else if (exportGroupMode === 'MONTH') {
      availableMonths.forEach(mKey => {
        const recs = monthGroups.get(mKey) || [];
        keysToExport.push({ key: mKey, label: `ventas_historico_${mKey}.json`, records: recs });
      });
    } else {
      keysToExport.push({ key: 'COMPLETO', label: `ventas_historico_completo.json`, records: records });
    }

    if (keysToExport.length === 0) {
      onAddToast('No hay datos disponibles para exportar.', 'info');
      return;
    }

    keysToExport.forEach((item, index) => {
      setTimeout(() => {
        const jsonStr = isMinifiedJson ? JSON.stringify(item.records) : JSON.stringify(item.records, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = item.label;
        link.click();
        URL.revokeObjectURL(url);
      }, index * 400);
    });

    onAddToast(`Descargando ${keysToExport.length} archivos fragmentados para GitHub en segundo plano...`, 'success');
  };

  const handleCopyJSON = () => {
    const jsonStr = generateJsonContent();
    navigator.clipboard.writeText(jsonStr);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 2000);
    onAddToast('JSON copiado al portapapeles. Listo para subir a GitHub.', 'success');
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-6 shadow-3xs animate-fadeIn">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-indigo-600" />
          <div>
            <h3 className="font-extrabold text-slate-800 text-xs uppercase tracking-wider">
              Generador JSON y Gestor de Historial de Ventas (2024 / 2025 / 2026)
            </h3>
            <p className="text-[10px] text-slate-500 font-medium">
              Exporta archivos JSON fragmentados por Trimestre o Año para GitHub (&lt; 25MB) y administra múltiples links remotos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Merge vs Overwrite Toggle */}
          <button
            type="button"
            onClick={() => setMergeMode(!mergeMode)}
            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase transition border cursor-pointer ${
              mergeMode
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : 'bg-amber-100 text-amber-800 border-amber-300'
            }`}
            title="Combinar nuevas semanas/sucursales con lo existente o Reemplazar todo"
          >
            {mergeMode ? '✨ Modo: Combinar / Actualizar' : '⚠️ Modo: Reemplazar Todo'}
          </button>

          <span className="bg-indigo-100 text-indigo-800 font-black text-xs px-3 py-1 rounded-full border border-indigo-200">
            {records.length.toLocaleString('es-MX')} Registros Activos
          </span>
        </div>
      </div>

      {/* Main Grid Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Box 1: Excel / JSON File Upload */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
          <h4 className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
            <UploadCloud className="w-4 h-4 text-indigo-600" />
            1. Cargar Excel (.xlsx) o JSON
          </h4>
          <p className="text-[10px] text-slate-500 font-medium">
            Sube el archivo Excel <b className="text-slate-700">7 SUCURSALES Y AÑOS.xlsx</b> o un archivo JSON previo.
          </p>

          <label className={`w-full py-2.5 px-4 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer shadow-sm ${
            isUploading
              ? 'bg-indigo-900 text-indigo-200 animate-pulse'
              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
          }`}>
            <FileSpreadsheet className="w-4 h-4" />
            <span>{isUploading ? 'Procesando...' : 'Subir Excel (.xlsx) o JSON'}</span>
            <input type="file" accept=".xlsx,.xls,.json" onChange={handleFileUpload} disabled={isUploading} className="hidden" />
          </label>
        </div>

        {/* Box 2: Quick Copy-Paste Excel Text */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
          <h4 className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
            <FileCode className="w-4 h-4 text-indigo-600" />
            2. Pegar Filas Copiadas de Excel
          </h4>
          <p className="text-[10px] text-slate-500 font-medium">
            Copia las filas directas desde Excel con sus encabezados y pégalas aquí.
          </p>

          <textarea
            rows={2}
            value={pastedText}
            onChange={e => setPastedText(e.target.value)}
            placeholder="Código	Descripción	Cantidad	Precio	Costo	SEMANA	AÑO	FARMACIA..."
            className="w-full text-[10px] font-mono p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-slate-50"
          />

          <button
            type="button"
            onClick={handleProcessPastedText}
            disabled={!pastedText.trim()}
            className="w-full bg-slate-800 hover:bg-slate-900 text-white font-black py-1.5 px-3 rounded-lg text-xs transition cursor-pointer disabled:opacity-50"
          >
            ⚡ Procesar y Guardar Texto Pegado
          </button>
        </div>

        {/* Box 3: Sync from Single Raw GitHub URL */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
          <h4 className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-emerald-600" />
            3. Sincronizar desde URL Directa
          </h4>
          <p className="text-[10px] text-slate-500 font-medium">
            Ingresa un enlace raw de GitHub para descargar y actualizar JSON directamente.
          </p>

          <input
            type="text"
            value={githubUrl}
            onChange={e => setGithubUrl(e.target.value)}
            placeholder="https://raw.githubusercontent.com/.../ventas_2025_Q1.json"
            className="w-full text-[10px] font-mono p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-slate-50"
          />

          <button
            type="button"
            onClick={handleFetchGithubJSON}
            disabled={isLoadingGithub || !githubUrl.trim()}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-1.5 px-3 rounded-lg text-xs transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingGithub ? 'animate-spin' : ''}`} />
            <span>{isLoadingGithub ? 'Descargando...' : 'Obtener desde GitHub'}</span>
          </button>
        </div>
      </div>

      {/* MULTI-LINK GITHUB REMOTE MANAGER */}
      <div className="bg-slate-900 text-white rounded-xl p-5 space-y-4 border border-slate-800 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-emerald-400" />
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <span>Gestor de Links Guardados de GitHub (Por Año / Trimestre)</span>
                <span className="bg-emerald-950 text-emerald-300 border border-emerald-800 text-[9px] px-2 py-0.5 rounded-full">
                  Multi-URL Sync
                </span>
              </h4>
              <p className="text-[10px] text-slate-400 font-medium">
                Guarda los enlaces raw de GitHub de cada año/trimestre (ej. 2024.json, 2025_Q1.json) y sincroniza todo en 1 clic.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadPreset2024to2030}
              className="bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs py-2 px-3 rounded-xl transition flex items-center gap-1.5 border border-slate-700 cursor-pointer"
              title="Restablece la lista con todos los enlaces trimestrales 2024-2030 del repositorio dunkledermorgen/omega-data"
            >
              <Database className="w-3.5 h-3.5 text-amber-400" />
              <span>🚀 Mapeo 2024-2030</span>
            </button>

            <button
              type="button"
              onClick={handleSyncAllSavedGithubUrls}
              disabled={isSyncingAllGithub || savedGithubUrls.filter(u => u.url).length === 0}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs py-2 px-4 rounded-xl transition flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
            >
              <Zap className={`w-4 h-4 ${isSyncingAllGithub ? 'animate-bounce text-amber-300' : 'text-amber-300'}`} />
              <span>{isSyncingAllGithub ? 'Sincronizando...' : '⚡ Sincronizar Todos'}</span>
            </button>
          </div>
        </div>

        {/* Add new Link Input row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-slate-950/80 p-3 rounded-xl border border-slate-800">
          <div className="sm:col-span-4">
            <input
              type="text"
              value={newUrlLabel}
              onChange={e => setNewUrlLabel(e.target.value)}
              placeholder="Nombre/Etiqueta (ej. Ventas 2024 Q1)"
              className="w-full bg-slate-900 border border-slate-700 text-white text-xs p-2 rounded-lg focus:outline-none"
            />
          </div>
          <div className="sm:col-span-6">
            <input
              type="text"
              value={newUrlValue}
              onChange={e => setNewUrlValue(e.target.value)}
              placeholder="https://raw.githubusercontent.com/.../ventas_2024_Q1.json"
              className="w-full bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-xs p-2 rounded-lg focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              onClick={handleSaveGithubUrlItem}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs p-2 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Guardar Link</span>
            </button>
          </div>
        </div>

        {/* List of saved Links */}
        <div className="space-y-2">
          {savedGithubUrls.map((item, idx) => (
            <div key={item.id || idx} className="flex items-center justify-between gap-3 bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-xs">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="bg-slate-800 text-slate-300 font-mono text-[9px] px-2 py-0.5 rounded font-bold">
                  #{idx + 1}
                </span>
                <span className="font-bold text-white text-xs shrink-0">{item.label}</span>
                <span className="font-mono text-[10px] text-slate-400 truncate">
                  {item.url || '(Sin URL asignada)'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-1.5 rounded transition"
                    title="Abrir enlace directo"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteGithubUrlItem(item.id)}
                  className="bg-rose-950/80 hover:bg-rose-900 text-rose-300 p-1.5 rounded transition cursor-pointer"
                  title="Eliminar link"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* JSON Generator & Exporter Tool for GitHub */}
      <div className="bg-indigo-950 text-white rounded-xl p-5 space-y-4 shadow-md border border-indigo-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-800 pb-3">
          <div className="flex items-center gap-2">
            <Code className="w-5 h-5 text-indigo-400" />
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-indigo-200">
                🛠️ Exportador de JSON por Trimestre / Año (Optimizado para GitHub &lt; 25MB)
              </h4>
              <p className="text-[10px] text-indigo-300 font-medium">
                Sugerencia para GitHub: Separa en <b className="text-emerald-300">Trimestres (~1MB cada uno)</b> o <b className="text-emerald-300">Años completos</b> para subir sin restricciones de tamaño.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Minified JSON Toggle */}
            <button
              type="button"
              onClick={() => setIsMinifiedJson(!isMinifiedJson)}
              className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase transition border cursor-pointer flex items-center gap-1 ${
                isMinifiedJson
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                  : 'bg-indigo-900 text-indigo-300 border-indigo-700'
              }`}
              title="El JSON compacto (minificado) reduce el tamaño a la mitad para GitHub"
            >
              <Minimize2 className="w-3 h-3" />
              <span>{isMinifiedJson ? '⚡ Formato: Compacto (Ultra Liviano)' : '📄 Formato: Con Formato (Legible)'}</span>
            </button>

            {records.length > 0 && (
              <button
                type="button"
                onClick={handleClearRecords}
                className="bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-bold px-3 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Vaciar Base</span>
              </button>
            )}
          </div>
        </div>

        {records.length > 0 ? (
          <div className="space-y-4">
            {/* Grouping Mode Selection Row */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-indigo-900/60 p-3 rounded-xl border border-indigo-800">
              <div>
                <label className="text-[10px] font-bold text-indigo-300 uppercase block mb-1">
                  1. Modo de Fragmentación:
                </label>
                <select
                  value={exportGroupMode}
                  onChange={e => {
                    const mode = e.target.value as any;
                    setExportGroupMode(mode);
                    setSelectedPeriodKey('ALL');
                  }}
                  className="w-full bg-indigo-950 border border-indigo-700 text-emerald-300 text-xs font-black p-2 rounded-lg focus:outline-none"
                >
                  <option value="QUARTER">⭐ Por Trimestre (Q1, Q2, Q3, Q4) [Recomendado]</option>
                  <option value="YEAR">📅 Por Año Completo (2024, 2025...)</option>
                  <option value="MONTH">🗓️ Por Mes (Ene, Feb, Mar...)</option>
                  <option value="ALL">📦 Archivo Único Completo</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-indigo-300 uppercase block mb-1">
                  2. Seleccionar Periodo Específico:
                </label>
                <select
                  value={selectedPeriodKey}
                  onChange={e => setSelectedPeriodKey(e.target.value)}
                  className="w-full bg-indigo-950 border border-indigo-700 text-white text-xs font-bold p-2 rounded-lg focus:outline-none"
                >
                  <option value="ALL">🌐 Todos los Periodos Activos</option>
                  {exportGroupMode === 'QUARTER' && availableQuarters.map(qKey => {
                    const [y, qStr] = qKey.split('-Q');
                    const qNum = parseInt(qStr, 10);
                    const name = getQuarterName(qNum);
                    const count = quarterGroups.get(qKey)?.length || 0;
                    return (
                      <option key={qKey} value={qKey}>
                        {y} - {name} ({count} reg)
                      </option>
                    );
                  })}
                  {exportGroupMode === 'YEAR' && availableYears.map(yKey => {
                    const count = yearGroups.get(yKey)?.length || 0;
                    return (
                      <option key={yKey} value={yKey}>
                        Año {yKey} ({count} reg)
                      </option>
                    );
                  })}
                  {exportGroupMode === 'MONTH' && availableMonths.map(mKey => {
                    const [y, mStr] = mKey.split('-');
                    const mNum = parseInt(mStr, 10);
                    const name = getMonthName(mNum);
                    const count = monthGroups.get(mKey)?.length || 0;
                    return (
                      <option key={mKey} value={mKey}>
                        {y} - {name} ({count} reg)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-indigo-300 uppercase block mb-1">
                  3. Filtrar Sucursal / Farmacia:
                </label>
                <select
                  value={selectedBranchFilter}
                  onChange={e => setSelectedBranchFilter(e.target.value)}
                  className="w-full bg-indigo-950 border border-indigo-700 text-white text-xs font-bold p-2 rounded-lg focus:outline-none"
                >
                  <option value="ALL">🏪 Todas las Sucursales</option>
                  {availableBranches.map(b => (
                    <option key={b} value={b}>
                      FARMACIA {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <div className="bg-indigo-950/80 p-2 rounded-lg border border-indigo-800 text-[10px] text-indigo-200">
                  <div className="font-bold flex items-center justify-between">
                    <span>Registros a Exportar:</span>
                    <span className="text-emerald-300 font-mono">{filteredExportRecords.length.toLocaleString()}</span>
                  </div>
                  <div className="font-bold flex items-center justify-between">
                    <span>Tamaño Estimado:</span>
                    <span className="text-emerald-300 font-mono">~{calculateSizeInMB()} MB</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadJSON}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs py-2 px-4 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar Selección ({filteredExportRecords.length} reg)</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadAllPartitions}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs py-2 px-4 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-sm border border-indigo-400"
                  title="Descarga automáticamente todos los archivos por trimestre o año por separado"
                >
                  <FolderArchive className="w-4 h-4 text-amber-300" />
                  <span>📦 Descargar Todos los Archivos Separados</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyJSON}
                  className="bg-indigo-900 hover:bg-indigo-800 text-indigo-100 font-bold text-xs py-2 px-3 rounded-xl transition flex items-center gap-1.5 cursor-pointer border border-indigo-700"
                >
                  {copiedSuccess ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedSuccess ? '¡Copiado!' : 'Copiar al Portapapeles'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowJsonPreview(!showJsonPreview)}
                  className="bg-indigo-900 hover:bg-indigo-800 text-indigo-200 font-bold text-xs py-2 px-3 rounded-xl transition flex items-center gap-1.5 cursor-pointer border border-indigo-700"
                >
                  <span>{showJsonPreview ? 'Ocultar Previsualización' : 'Ver Estructura JSON'}</span>
                  {showJsonPreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Live JSON Code Viewer */}
            {showJsonPreview && (
              <div className="bg-black/80 border border-indigo-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono text-indigo-300">
                  <span>Previsualización JSON ({filteredExportRecords.length} elementos)</span>
                  <span>Estructura optimizada para GitHub y Cloud</span>
                </div>
                <pre className="text-[10px] font-mono text-emerald-400 max-h-60 overflow-auto bg-black p-3 rounded-lg border border-slate-800 selection:bg-indigo-800 selection:text-white">
                  {generateJsonContent().slice(0, 3000)}
                  {generateJsonContent().length > 3000 ? '\n... [Mostrando primeros 3,000 caracteres. Descarga el archivo para el contenido completo]' : ''}
                </pre>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-indigo-900/50 p-3 rounded-lg text-xs text-indigo-300 italic text-center">
            Carga un archivo Excel o pega filas de ventas para activar el exportador de JSON fragmentado por Trimestre / Año.
          </div>
        )}
      </div>
    </div>
  );
};
