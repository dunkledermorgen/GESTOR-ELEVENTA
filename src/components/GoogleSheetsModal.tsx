import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, AlertCircle, FileSpreadsheet, ExternalLink, RefreshCw, Copy, Check, Download, Layers, FolderDown, Search, ShieldCheck } from 'lucide-react';
import { User } from 'firebase/auth';
import { 
  initSheetsAuth, 
  signInWithGoogleSheets, 
  uploadToGoogleSheets, 
  fetchDriveSpreadsheets,
  getRegisteredSheets,
  DriveSpreadsheetFile,
  SheetsExportResult 
} from '../services/googleSheets';
import { PendingItem, KardexItem, RowData, UserAccount } from '../types';

interface GoogleSheetsModalProps {
  sucursal: string;
  cart: RowData[];
  pendingList: PendingItem[];
  kardexList: KardexItem[];
  fullCatalog: RowData[];
  notesMap?: Map<string, any>;
  currentUser?: UserAccount | null;
  onClose: () => void;
}

export default function GoogleSheetsModal({
  sucursal,
  cart,
  pendingList,
  kardexList,
  fullCatalog,
  notesMap,
  currentUser,
  onClose,
}: GoogleSheetsModalProps) {
  const isAdmin = currentUser?.role === 'admin';
  const [activeTab, setActiveTab] = useState<'upload' | 'drive_hub'>('upload');

  // Enforce upload tab for non-admin users (e.g. auxiliar)
  useEffect(() => {
    if (!isAdmin && activeTab !== 'upload') {
      setActiveTab('upload');
    }
  }, [isAdmin, activeTab]);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [exportResult, setExportResult] = useState<SheetsExportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Drive Admin Hub States
  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [isLoadingDriveFiles, setIsLoadingDriveFiles] = useState(false);
  const [driveSearchQuery, setDriveSearchQuery] = useState('');

  useEffect(() => {
    const unsubscribe = initSheetsAuth(
      (u, token) => {
        setUser(u);
        setAccessToken(token);
        setIsAuthLoading(false);
        loadDriveHubFiles(token);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setIsAuthLoading(false);
        // Load fallback from local registry if no token
        setDriveFiles(getRegisteredSheets());
      }
    );
    return () => unsubscribe();
  }, []);

  const loadDriveHubFiles = async (token?: string | null) => {
    setIsLoadingDriveFiles(true);
    try {
      const activeToken = token || accessToken;
      if (activeToken) {
        const files = await fetchDriveSpreadsheets(activeToken);
        setDriveFiles(files);
      } else {
        setDriveFiles(getRegisteredSheets());
      }
    } catch (e) {
      console.error(e);
      setDriveFiles(getRegisteredSheets());
    } finally {
      setIsLoadingDriveFiles(false);
    }
  };

  const handleSignIn = async () => {
    setErrorMsg(null);
    setIsAuthLoading(true);
    try {
      const { user: u, accessToken: token } = await signInWithGoogleSheets();
      setUser(u);
      setAccessToken(token);
      loadDriveHubFiles(token);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error de autenticación con Google');
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleUpload = async () => {
    if (!accessToken) {
      setErrorMsg('Debes iniciar sesión con Google para subir el archivo.');
      return;
    }

    setIsUploading(true);
    setErrorMsg(null);

    try {
      const res = await uploadToGoogleSheets(accessToken, {
        sucursal,
        cart,
        pendingList,
        kardexList,
        fullCatalog,
        notesMap
      });
      setExportResult(res);
      // Refresh drive files list after upload
      loadDriveHubFiles(accessToken);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ocurrió un error al subir el libro a Google Sheets.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleCopyLink = () => {
    if (exportResult?.spreadsheetUrl) {
      navigator.clipboard.writeText(exportResult.spreadsheetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const pendingCartCount = cart.filter(x => (x.pedido || 0) > 0).length;

  const filteredDriveFiles = driveFiles.filter(f => {
    if (!driveSearchQuery.trim()) return true;
    const q = driveSearchQuery.toLowerCase();
    return f.name.toLowerCase().includes(q) || f.branch.toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 bg-slate-900/75 backdrop-blur-md flex items-center justify-center p-4 z-[99999] animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 animate-scaleUp relative overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-150 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-950 text-base leading-tight">
                Centro de Pedidos en Nube (Google Drive)
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Sincronización, consulta y descarga de libros diarios de sucursales
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation Buttons - Admin Only */}
        {isAdmin ? (
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-2xl mb-4">
            <button
              onClick={() => setActiveTab('upload')}
              className={`flex-1 py-2 px-3 text-xs font-black rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-white text-emerald-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Subir Pedido de {sucursal.toUpperCase()}</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('drive_hub');
                loadDriveHubFiles();
              }}
              className={`flex-1 py-2 px-3 text-xs font-black rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'drive_hub'
                  ? 'bg-white text-indigo-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderDown className="w-4 h-4 text-indigo-600" />
              <span>Descargas Administrador ({driveFiles.length})</span>
            </button>
          </div>
        ) : (
          <div className="bg-emerald-50 border border-emerald-200/80 rounded-2xl p-2.5 mb-4 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-emerald-950 font-extrabold">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Guardar y Subir Libro a Google Drive ({sucursal.toUpperCase()})</span>
            </div>
            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-black px-2 py-0.5 rounded-md uppercase tracking-wider">
              Auxiliar / Operador
            </span>
          </div>
        )}

        {/* Content body */}
        <div className="overflow-y-auto pr-1 flex-1">
          {activeTab === 'drive_hub' ? (
            /* ADMIN DRIVE HUB VIEW */
            <div className="space-y-3">
              <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-3 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-950 font-bold">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Modo Administrador: Descarga pedidos subidos por cualquier sucursal (Palomas, San Martin, MOR, etc.)</span>
                </div>
                <button
                  onClick={() => loadDriveHubFiles()}
                  disabled={isLoadingDriveFiles}
                  className="p-1.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-800 rounded-lg transition cursor-pointer shrink-0"
                  title="Actualizar lista de Google Drive"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDriveFiles ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* Search input */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Buscar por sucursal (ej: PALOMAS) o fecha..."
                  value={driveSearchQuery}
                  onChange={e => setDriveSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {isLoadingDriveFiles ? (
                <div className="py-12 text-center text-slate-500 text-xs font-bold flex flex-col items-center gap-2">
                  <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
                  <span>Consultando archivos en Google Drive...</span>
                </div>
              ) : filteredDriveFiles.length === 0 ? (
                <div className="py-10 text-center border-2 border-dashed border-slate-200 rounded-2xl p-6 space-y-2">
                  <FolderDown className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-600">No se encontraron libros subidos todavía</p>
                  <p className="text-[11px] text-slate-400">
                    Sube un pedido desde la pestaña "Subir Pedido" o inicia sesión con Google si tus archivos están en Drive.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {filteredDriveFiles.map((file) => (
                    <div
                      key={file.id}
                      className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase rounded-md">
                            {file.branch}
                          </span>
                          <span className="text-[11px] text-slate-400 font-semibold">
                            {new Date(file.createdTime).toLocaleDateString('es-MX', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                        <h5 className="font-extrabold text-slate-900 text-xs line-clamp-1">
                          {file.name}
                        </h5>
                      </div>

                      {/* Download & View Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] rounded-xl transition flex items-center gap-1 cursor-pointer"
                          title="Abrir en Google Sheets"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Ver</span>
                        </a>

                        <a
                          href={file.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] rounded-xl shadow-xs transition flex items-center gap-1 cursor-pointer"
                          title="Descargar libro en formato Excel (.xlsx)"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Descargar Excel</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : exportResult ? (
            /* SUCCESS STATE */
            <div className="space-y-4 py-2 text-center animate-fadeIn">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <h4 className="text-lg font-black text-slate-900">¡Libro creado con éxito!</h4>
                <p className="text-xs text-slate-600 font-medium mt-1">
                  Se ha generado el libro en Google Sheets para <b>{sucursal.toUpperCase()}</b> con 4 pestañas organizadas.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-left space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-slate-700">{exportResult.title}</span>
                  <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    4 Pestañas
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">
                  Pestañas incluidas: <b>1. Pedidos del Día</b>, <b>2. Historial de Pendientes</b>, <b>3. Kárdex</b>, y <b>4. Resumen Inventario</b>.
                </p>
              </div>

              {isAdmin ? (
                <div className="flex flex-col gap-2 pt-2">
                  <a
                    href={exportResult.spreadsheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Abrir Libro en Google Sheets</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>

                  <button
                    onClick={handleCopyLink}
                    className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? '¡Enlace copiado al portapapeles!' : 'Copiar enlace directo'}</span>
                  </button>
                </div>
              ) : (
                <div className="pt-2 space-y-3">
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-950 font-bold leading-relaxed">
                    ✓ El pedido de <b>{sucursal.toUpperCase()}</b> ha sido generado y subido a Google Drive exitosamente.
                  </div>
                  <button
                    onClick={onClose}
                    className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl shadow-md transition cursor-pointer"
                  >
                    Cerrar y Volver al Sistema
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* PRE-UPLOAD & AUTH STATE */
            <div className="space-y-4">
              {/* Info Summary Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">Sucursal Actual:</span>
                  <b className="text-indigo-950 font-black uppercase">{sucursal}</b>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">Items en Pedido:</span>
                  <b className="text-slate-900 font-extrabold">{pendingCartCount} medicamentos</b>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">Pendientes en Historial:</span>
                  <b className="text-amber-800 font-extrabold">{pendingList.length} registros</b>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">Movimientos Kárdex:</span>
                  <b className="text-indigo-700 font-extrabold">{kardexList.length} movimientos</b>
                </div>
              </div>

              {/* Structure Preview Callout */}
              <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 text-xs space-y-1">
                <div className="flex items-center gap-1.5 text-amber-950 font-black">
                  <Layers className="w-4 h-4 text-amber-600" />
                  <span>Estructura Multi-Pestaña tipo Excel</span>
                </div>
                <p className="text-[11px] text-amber-900 font-medium leading-relaxed">
                  El archivo se guardará directamente en tu Google Drive. Podrás abrirlo desde tu correo o celular, filtrar por fechas o descargarlo en formato <b>.XLSX</b> cuando lo requieras.
                </p>
              </div>

              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Google Authentication / Action button */}
              {!user || !accessToken ? (
                <div className="pt-2 text-center space-y-3">
                  <p className="text-xs text-slate-600 font-medium">
                    Inicia sesión con tu cuenta de Google para autorizar la creación del libro en tu Google Drive:
                  </p>
                  <button
                    onClick={handleSignIn}
                    disabled={isAuthLoading}
                    className="w-full py-3 px-4 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 shadow-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 48 48">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                    </svg>
                    <span>{isAuthLoading ? 'Conectando con Google...' : 'Iniciar Sesión con Google'}</span>
                  </button>
                </div>
              ) : (
                <div className="pt-2 space-y-3">
                  <div className="flex items-center justify-between text-xs bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                    <span className="text-emerald-900 font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Conectado como: <b>{user.email || 'Usuario de Google'}</b>
                    </span>
                  </div>

                  <button
                    onClick={handleUpload}
                    disabled={isUploading}
                    className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isUploading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Creando y Subiendo a Google Sheets...</span>
                      </>
                    ) : (
                      <>
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Subir Pedido de {sucursal}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
