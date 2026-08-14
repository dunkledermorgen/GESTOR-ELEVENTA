import React, { useState, useEffect } from 'react';
import { 
  FileSpreadsheet, 
  Download, 
  ExternalLink, 
  RefreshCw, 
  Search, 
  Building2, 
  Calendar, 
  Copy, 
  Check, 
  ShieldCheck, 
  Clock, 
  FolderDown,
  Sparkles
} from 'lucide-react';
import { 
  DriveSpreadsheetFile, 
  getRegisteredSheets, 
  fetchDriveSpreadsheets, 
  signInWithGoogleSheets, 
  getSheetsAccessToken,
  initSheetsAuth 
} from '../services/googleSheets';

interface GoogleSheetsDownloadSectionProps {
  addToast: (msg: string, type: 'success' | 'info' | 'error') => void;
}

export const GoogleSheetsDownloadSection: React.FC<GoogleSheetsDownloadSectionProps> = ({ addToast }) => {
  const [files, setFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  // Load initial local registry & check auth
  useEffect(() => {
    const local = getRegisteredSheets();
    setFiles(local);

    const token = getSheetsAccessToken();
    if (token) {
      setIsAuthenticated(true);
      loadDriveFiles(token);
    } else {
      initSheetsAuth(
        (_user, tok) => {
          setIsAuthenticated(true);
          loadDriveFiles(tok);
        },
        () => {
          setIsAuthenticated(false);
        }
      );
    }
  }, []);

  const loadDriveFiles = async (token: string) => {
    setLoading(true);
    try {
      const fetched = await fetchDriveSpreadsheets(token);
      setFiles(fetched);
    } catch (err: any) {
      console.error('Error loading Drive spreadsheets:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleConnectAndRefresh = async () => {
    setLoading(true);
    try {
      const { accessToken } = await signInWithGoogleSheets();
      setIsAuthenticated(true);
      addToast('Conectado exitosamente con Google Drive.', 'success');
      await loadDriveFiles(accessToken);
    } catch (err: any) {
      addToast(`Error al conectar con Google: ${err.message || err}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    addToast('Enlace de Google Sheets copiado al portapapeles.', 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Unique branches for filter dropdown
  const availableBranches = Array.from(new Set(files.map(f => f.branch || 'GENERAL'))).filter(Boolean);

  // Filtered files
  const filteredFiles = files.filter(file => {
    const matchesSearch = 
      file.name.toLowerCase().includes(search.toLowerCase()) ||
      file.branch.toLowerCase().includes(search.toLowerCase());
    const matchesBranch = selectedBranch === 'all' || file.branch.toUpperCase() === selectedBranch.toUpperCase();
    return matchesSearch && matchesBranch;
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fadeIn">
      {/* HEADER BANNER */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-emerald-700/40 relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/10 via-transparent to-transparent pointer-events-none" />
        
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase tracking-wider border border-emerald-500/30">
              <FolderDown className="w-3 h-3" />
              <span>Centro de Descargas Centralizado</span>
            </div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              Archivos Guardados de Pedidos (Google Sheets)
            </h2>
            <p className="text-xs text-emerald-100/80 font-medium max-w-2xl leading-relaxed">
              Descarga directamente los archivos Excel (.xlsx) de pedidos y kárdex guardados previamente sin necesidad de abrir aplicaciones externas.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleConnectAndRefresh}
              disabled={loading}
              className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{isAuthenticated ? 'Sincronizar de Drive' : 'Conectar Google Drive'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* FILTER AND SEARCH TOOLBAR */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por fecha, sucursal..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 bg-slate-50 focus:bg-white text-slate-800 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={selectedBranch}
            onChange={e => setSelectedBranch(e.target.value)}
            className="text-xs border border-slate-200 rounded-xl px-3 py-2 bg-slate-50 text-slate-700 font-bold focus:ring-2 focus:ring-emerald-500 cursor-pointer"
          >
            <option value="all">Todas las Sucursales ({files.length})</option>
            {availableBranches.map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>
      </div>

      {/* FILES LIST */}
      {loading && files.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-600">Buscando libros de pedidos en Google Drive y registro local...</p>
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
          <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
          <h4 className="text-sm font-bold text-slate-700">No hay archivos de pedidos guardados</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {search || selectedBranch !== 'all' 
              ? 'No se encontraron resultados para la búsqueda o filtro seleccionado.' 
              : 'Los pedidos que guardes usando el botón "Guardar en Google Sheets" aparecerán automáticamente listados en esta sección para su descarga directa.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 px-1 font-bold">
            <span>Listado de Libros de Pedidos ({filteredFiles.length})</span>
            <span>Acciones directas</span>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {filteredFiles.map(file => {
              const formattedDate = new Date(file.createdTime).toLocaleString('es-MX', {
                dateStyle: 'medium',
                timeStyle: 'short'
              });

              return (
                <div 
                  key={file.id} 
                  className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-emerald-500/50 shadow-2xs hover:shadow-xs transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl shrink-0 border border-emerald-100">
                      <FileSpreadsheet className="w-6 h-6" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 bg-slate-900 text-emerald-400 font-black text-[10px] rounded-md tracking-wider uppercase">
                          {file.branch}
                        </span>
                        <h4 className="text-xs font-black text-slate-800 break-all">
                          {file.name}
                        </h4>
                      </div>

                      <div className="flex items-center gap-4 text-[11px] text-slate-500 font-medium">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {formattedDate}
                        </span>
                        <span className="flex items-center gap-1 text-emerald-700 font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Listo para descarga
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ACTIONS */}
                  <div className="flex items-center gap-2 w-full md:w-auto justify-end border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
                    <a
                      href={file.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl shadow-2xs transition flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar .xlsx</span>
                    </a>

                    <a
                      href={file.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition flex items-center gap-1 cursor-pointer shrink-0"
                      title="Abrir en Google Sheets"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Google Sheets</span>
                    </a>

                    <button
                      onClick={() => handleCopyLink(file.webViewLink, file.id)}
                      className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                      title="Copiar Enlace"
                    >
                      {copiedId === file.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default GoogleSheetsDownloadSection;
