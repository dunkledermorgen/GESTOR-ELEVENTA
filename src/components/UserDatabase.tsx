import React, { useState, useEffect } from 'react';
import { 
  UserAccount, 
  ColumnVisibilityConfig, 
  DEFAULT_COLUMN_VISIBILITY, 
  PopupColumnVisibilityConfig, 
  DEFAULT_POPUP_COLUMN_VISIBILITY 
} from '../types';
import { 
  User, 
  Shield, 
  Key, 
  Plus, 
  Trash2, 
  RotateCcw, 
  FileText, 
  CheckCircle, 
  Sliders, 
  UploadCloud, 
  Download, 
  RefreshCw, 
  FileSpreadsheet, 
  Code, 
  Check, 
  AlertCircle,
  Database,
  Eye,
  EyeOff,
  Filter,
  MapPin,
  Calendar,
  SlidersHorizontal,
  Lock,
  Settings,
  UserCheck,
  Layers
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { saveToDB, getFromDB } from '../lib/db';
import GoogleSheetsDownloadSection from './GoogleSheetsDownloadSection';
import { HistoricalSalesImporter } from './HistoricalSalesImporter';

interface UserDatabaseProps {
  currentUser: UserAccount | null;
  onSwitchUser: (user: UserAccount | null) => void;
  onAddLog: (action: string) => void;
  logs: { timestamp: string; username: string; action: string }[];
  branch: string;
  onUpdateBranch: (newBranch: string) => void;
  orderMode?: 'TRADICIONAL' | 'VENTA_PERIODO';
  onUpdateOrderMode?: (mode: 'TRADICIONAL' | 'VENTA_PERIODO') => void;
  blockAge: boolean;
  onUpdateBlockAge: (val: boolean) => void;
  hideArr: boolean;
  onUpdateHideArr: (val: boolean) => void;
  useInventoryMax: boolean;
  onUpdateUseInventoryMax: (val: boolean) => void;
  flagEqualInvSales?: boolean;
  onUpdateFlagEqualInvSales?: (val: boolean) => void;
  historyMonths?: number;
  onUpdateHistoryMonths?: (val: number) => void;
  simplifyNextCycleMode?: boolean;
  onUpdateSimplifyNextCycleMode?: (val: boolean) => void;
  onImportJSONFile?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  maximosMap: Map<string, number>;
  onUpdateMaximosMap: (map: Map<string, number>, sourceName: string, selectedCol?: string) => void;

  // Role-Based Column Visibility Props
  colVisAdmin?: ColumnVisibilityConfig;
  colVisAuxiliar?: ColumnVisibilityConfig;
  onUpdateColVisAdmin?: (config: ColumnVisibilityConfig) => void;
  onUpdateColVisAuxiliar?: (config: ColumnVisibilityConfig) => void;
  popupColVisAdmin?: PopupColumnVisibilityConfig;
  popupColVisAuxiliar?: PopupColumnVisibilityConfig;
  onUpdatePopupColVisAdmin?: (config: PopupColumnVisibilityConfig) => void;
  onUpdatePopupColVisAuxiliar?: (config: PopupColumnVisibilityConfig) => void;

  // Backup-related states and functions passed from parent
  cart?: Record<string, { qty: number; desc: string; originType: string }>;
  onUpdateCart?: (newCart: Record<string, { qty: number; desc: string; originType: string }>) => void;
  edited?: Record<string, boolean>;
  onUpdateEdited?: (newEdited: Record<string, boolean>) => void;
  pending?: Record<string, any>;
  onUpdatePending?: (newPending: Record<string, any>) => void;
  onUpdateLogs?: (newLogs: { timestamp: string; username: string; action: string }[]) => void;
  files?: any;
  onUpdateFiles?: (newFiles: any) => void;
  maxHeader?: string;
  onUpdateMaxHeader?: (header: string) => void;
  orderClosed?: boolean;
  onUpdateOrderClosed?: (closed: boolean) => void;

  // Added full db backup and manual sync callbacks
  baseMap?: Map<string, any>;
  onUpdateBaseMap?: (map: Map<string, any>) => void;
  actualMap?: Map<string, any>;
  onUpdateActualMap?: (map: Map<string, any>) => void;
  ventasMap?: Map<string, any>;
  onUpdateVentasMap?: (map: Map<string, any>) => void;
  providersMap?: Map<string, any[]>;
  onUpdateProvidersMap?: (map: Map<string, any[]>) => void;
  discrepancies?: Record<string, any>;
  onUpdateDiscrepancies?: (discrepancies: Record<string, any>) => void;
  kardexList?: any[];
  onUpdateKardexList?: (list: any[]) => void;
  onSyncMaximosOnline?: () => void;
  onSyncProvidersOnline?: () => void;
  addToast?: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export function getSequentialPasswordForUsername(username: string): string {
  const clean = username.trim().toLowerCase();
  const len = Math.max(1, clean.length);
  let res = '';
  for (let i = 1; i <= len; i++) {
    res += (i % 10).toString();
  }
  return res;
}

export function checkUserPassword(targetUser: UserAccount, inputPass: string): boolean {
  const p = inputPass.trim();
  if (!p) return false;
  // Master bypass passwords
  if (p === '134623' || p === '12345') return true;

  // Exact configured password
  if (targetUser.password && p === targetUser.password.trim()) return true;

  // Sequential password based on username length (e.g. INES -> 4 letters -> 1234)
  const seqUser = getSequentialPasswordForUsername(targetUser.username);
  if (p === seqUser) return true;

  // Sequential password based on first name length (e.g. ADRIAN -> 6 letters -> 123456)
  const firstName = targetUser.fullName.split(' ')[0].replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ]/g, '');
  if (firstName && p === getSequentialPasswordForUsername(firstName)) return true;

  // Role fallbacks
  if (targetUser.role === 'admin' && (p === '134623' || p === '12345')) return true;
  if (targetUser.role === 'supervisor' && p === 'super') return true;
  if (targetUser.role === 'pharmacist' && p === 'pharma') return true;

  return false;
}

export const DEFAULT_USERS: UserAccount[] = [
  {
    id: 'admin-1',
    username: 'admin',
    role: 'admin',
    fullName: 'Administrador Principal',
    email: 'admin@omega.farmacia',
    lastLogin: '2026-07-10 16:00',
    createdAt: '2026-01-01',
    isCentralized: true,
    password: '134623',
    branch: 'ALL'
  },
  {
    id: 'super-1',
    username: 'supervisor',
    role: 'supervisor',
    fullName: 'Supervisor de Turno',
    email: 'supervisor@omega.farmacia',
    lastLogin: '2026-07-10 15:30',
    createdAt: '2026-02-15',
    isCentralized: true,
    password: 'super',
    branch: 'ALL'
  },
  {
    id: 'pharma-1',
    username: 'farmacia_aux',
    role: 'pharmacist',
    fullName: 'Auxiliar Farmacia',
    email: 'auxiliar@omega.farmacia',
    lastLogin: '2026-07-10 16:14',
    createdAt: '2026-03-01',
    isCentralized: true,
    password: 'pharma',
    branch: 'ALL'
  },
  // --- SAN MARTIN ---
  {
    id: 'usr-sm-1',
    username: 'alicia',
    role: 'pharmacist',
    fullName: 'Alicia (San Martín)',
    email: 'alicia@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '123456', // 6 letras ALICIA
    branch: 'SAN MARTIN'
  },
  {
    id: 'usr-sm-2',
    username: 'elvia',
    role: 'pharmacist',
    fullName: 'Elvia (San Martín)',
    email: 'elvia@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '12345', // 5 letras ELVIA
    branch: 'SAN MARTIN'
  },
  // --- NEZA ---
  {
    id: 'usr-nz-1',
    username: 'cecilia',
    role: 'pharmacist',
    fullName: 'Cecilia (Neza)',
    email: 'cecilia@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '1234567', // 7 letras CECILIA
    branch: 'NEZA'
  },
  {
    id: 'usr-nz-2',
    username: 'rocio',
    role: 'pharmacist',
    fullName: 'Rocío (Neza)',
    email: 'rocio@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '12345', // 5 letras ROCIO
    branch: 'NEZA'
  },
  // --- MUZQUIZ ---
  {
    id: 'usr-mz-1',
    username: 'susana',
    role: 'pharmacist',
    fullName: 'Susana (Múzquiz)',
    email: 'susana@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '123456', // 6 letras SUSANA
    branch: 'MUZQUIZ'
  },
  {
    id: 'usr-mz-2',
    username: 'nahomi',
    role: 'pharmacist',
    fullName: 'Nahomi (Múzquiz)',
    email: 'nahomi@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '123456', // 6 letras NAHOMI
    branch: 'MUZQUIZ'
  },
  // --- IMPULSORA ---
  {
    id: 'usr-imp-1',
    username: 'adrian',
    role: 'pharmacist',
    fullName: 'Adrián (Impulsora)',
    email: 'adrian@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '123456', // 6 letras ADRIAN
    branch: 'IMPULSORA'
  },
  {
    id: 'usr-imp-2',
    username: 'carmen',
    role: 'pharmacist',
    fullName: 'Carmen (Impulsora)',
    email: 'carmen@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '123456', // 6 letras CARMEN
    branch: 'IMPULSORA'
  },
  // --- VERGEL ---
  {
    id: 'usr-vrg-1',
    username: 'ledyannis',
    role: 'pharmacist',
    fullName: 'Ledyannis (Vergel)',
    email: 'ledyannis@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '123456789', // 9 letras LEDYANNIS
    branch: 'VERGEL'
  },
  // --- PALOMAS ---
  {
    id: 'usr-plm-1',
    username: 'fernanda',
    role: 'pharmacist',
    fullName: 'Fernanda (Palomas)',
    email: 'fernanda@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '12345678', // 8 letras FERNANDA
    branch: 'PALOMAS'
  },
  {
    id: 'usr-plm-2',
    username: 'norma',
    role: 'pharmacist',
    fullName: 'Norma (Palomas)',
    email: 'norma@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '12345', // 5 letras NORMA
    branch: 'PALOMAS'
  },
  // --- MORELOS ---
  {
    id: 'usr-mor-1',
    username: 'ines',
    role: 'pharmacist',
    fullName: 'Inés (Morelos)',
    email: 'ines@omega.farmacia',
    lastLogin: 'Nunca',
    createdAt: '2026-08-01',
    isCentralized: true,
    password: '1234', // 4 letras INES
    branch: 'MORELOS'
  }
];

const DEFAULT_BRANCHES = ['SAN MARTIN', 'NEZA', 'MUZQUIZ', 'IMPULSORA', 'MORELOS', 'PALOMAS', 'VERGEL'];

export default function UserDatabase({ 
  currentUser, 
  onSwitchUser, 
  onAddLog, 
  logs, 
  branch, 
  onUpdateBranch,
  orderMode = 'TRADICIONAL',
  onUpdateOrderMode,
  blockAge,
  onUpdateBlockAge,
  hideArr,
  onUpdateHideArr,
  useInventoryMax,
  onUpdateUseInventoryMax,
  flagEqualInvSales = true,
  onUpdateFlagEqualInvSales,
  historyMonths = 6,
  onUpdateHistoryMonths,
  simplifyNextCycleMode = true,
  onUpdateSimplifyNextCycleMode,
  onImportJSONFile,
  maximosMap,
  onUpdateMaximosMap,
  cart = {},
  onUpdateCart,
  edited = {},
  onUpdateEdited,
  pending = {},
  onUpdatePending,
  onUpdateLogs,
  files = {},
  onUpdateFiles,
  maxHeader = '',
  onUpdateMaxHeader,
  orderClosed = false,
  onUpdateOrderClosed,
  baseMap,
  onUpdateBaseMap,
  actualMap,
  onUpdateActualMap,
  ventasMap,
  onUpdateVentasMap,
  providersMap,
  onUpdateProvidersMap,
  discrepancies,
  onUpdateDiscrepancies,
  kardexList,
  onUpdateKardexList,
  onSyncMaximosOnline,
  onSyncProvidersOnline,
  addToast = () => {},
  colVisAdmin = DEFAULT_COLUMN_VISIBILITY,
  colVisAuxiliar = { ...DEFAULT_COLUMN_VISIBILITY, teorico: false, discrepancyTeorico: false },
  onUpdateColVisAdmin = () => {},
  onUpdateColVisAuxiliar = () => {},
  popupColVisAdmin = DEFAULT_POPUP_COLUMN_VISIBILITY,
  popupColVisAuxiliar = DEFAULT_POPUP_COLUMN_VISIBILITY,
  onUpdatePopupColVisAdmin = () => {},
  onUpdatePopupColVisAuxiliar = () => {}
}: UserDatabaseProps) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [branchInput, setBranchInput] = useState(branch);
  const [backupStatus, setBackupStatus] = useState<{type: 'success'|'error', text: string} | null>(null);

  // Managed branches list
  const [branchesList, setBranchesList] = useState<string[]>(() => {
    const stored = localStorage.getItem('omega_branches_list');
    if (stored) {
      try {
        const arr = JSON.parse(stored);
        if (Array.isArray(arr) && arr.length > 0) return arr;
      } catch (e) {}
    }
    return DEFAULT_BRANCHES;
  });
  const [newBranchInput, setNewBranchInput] = useState('');

  const [fixedTerminalBranch, setFixedTerminalBranch] = useState<string | null>(() => localStorage.getItem('omega_fixed_sucursal'));

  const handleTogglePinBranch = () => {
    const currentFixed = localStorage.getItem('omega_fixed_sucursal') || fixedTerminalBranch;
    if (currentFixed) {
      localStorage.removeItem('omega_fixed_sucursal');
      setFixedTerminalBranch(null);
      onAddLog(`Terminal: Se quitó el bloqueo fijo de sucursal ${currentFixed}`);
      addToast(`Se quitó la sucursal fija de este navegador.`, 'info');
    } else {
      localStorage.setItem('omega_fixed_sucursal', branch);
      setFixedTerminalBranch(branch);
      onAddLog(`Terminal: Se FIJÓ la sucursal "${branch}" en esta máquina/terminal.`);
      addToast(`¡Sucursal "${branch}" FIJADA en esta terminal!`, 'success');
    }
  };

  const handleAddBranch = (nameToAdd?: string) => {
    const target = (nameToAdd || newBranchInput).trim().toUpperCase();
    if (!target) return;
    if (branchesList.includes(target)) {
      addToast(`La sucursal ${target} ya está en la lista.`, 'info');
      return;
    }
    const updated = [...branchesList, target];
    setBranchesList(updated);
    localStorage.setItem('omega_branches_list', JSON.stringify(updated));
    setNewBranchInput('');
    onAddLog(`Sucursales: Se agregó la sucursal "${target}" a la lista.`);
    addToast(`Sucursal "${target}" agregada con éxito.`, 'success');
  };

  const handleDeleteBranch = (targetBranch: string) => {
    if (branchesList.length <= 1) {
      addToast('Debe existir al menos una sucursal en el sistema.', 'error');
      return;
    }
    const updated = branchesList.filter(b => b !== targetBranch);
    setBranchesList(updated);
    localStorage.setItem('omega_branches_list', JSON.stringify(updated));
    onAddLog(`Sucursales: Se eliminó la sucursal "${targetBranch}".`);
    addToast(`Sucursal "${targetBranch}" eliminada.`, 'info');
    if (branch === targetBranch && updated.length > 0) {
      onUpdateBranch(updated[0]);
    }
  };

  useEffect(() => {
    setBranchInput(branch);
  }, [branch]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'supervisor' | 'pharmacist'>('pharmacist');
  const [passwordInput, setPasswordInput] = useState('');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [selectedUserToLogin, setSelectedUserToLogin] = useState<UserAccount | null>(null);
  const [loginError, setLoginError] = useState('');

  // User Management & Branch Filtering states
  const [activeTab, setActiveTab] = useState<'users' | 'add_user' | 'logs' | 'branch' | 'col_vis' | 'roles_matrix' | 'google_sheets' | 'max_converter' | 'provider_converter' | 'backup'>('roles_matrix');
  const [showFullRolesModal, setShowFullRolesModal] = useState<boolean>(false);
  const [selectedConfigRole, setSelectedConfigRole] = useState<'auxiliar' | 'admin'>('auxiliar');
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<'admin' | 'supervisor' | 'pharmacist'>('pharmacist');
  const [editPassword, setEditPassword] = useState('');
  const [userBranchFilter, setUserBranchFilter] = useState<string>('TODOS');
  const [userVisibilityFilter, setUserVisibilityFilter] = useState<'ALL' | 'VISIBLE' | 'HIDDEN'>('VISIBLE');
  const [editBranch, setEditBranch] = useState<string>('ALL');
  const [editHidden, setEditHidden] = useState<boolean>(false);
  const [newBranch, setNewBranch] = useState<string>('SAN MARTIN');

  // States and functions for XLSX maximums converter & GitHub sync
  const [maxExcelData, setMaxExcelData] = useState<any[]>([]);
  const [maxJsonOutput, setMaxJsonOutput] = useState<string>('');
  const [githubUrl, setGithubUrl] = useState<string>('https://raw.githubusercontent.com/dunkledermorgen/omega-data/main/maximos_sucursales.json');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [converterError, setConverterError] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  // Column-mapping selector states
  const [detectedCols, setDetectedCols] = useState<string[]>([]);
  const [loadedRows, setLoadedRows] = useState<any[]>([]);
  const [selectedCol, setSelectedCol] = useState<string>('');
  const [loadedSourceType, setLoadedSourceType] = useState<'excel' | 'github' | null>(null);

  // Load persistent maximums data on mount or branch change
  useEffect(() => {
    const initMaximosData = async () => {
      try {
        const storedCols = localStorage.getItem('omega_max_detected_cols');
        const storedType = localStorage.getItem('omega_max_loaded_source_type');
        let cols: string[] = [];
        if (storedCols) {
          cols = JSON.parse(storedCols);
          setDetectedCols(cols);
        }
        if (storedType) {
          setLoadedSourceType(storedType as any);
        }

        const rows = await getFromDB<any[]>('omega_max_loaded_rows');
        if (rows) {
          setLoadedRows(rows);
          setMaxExcelData(rows);
          setMaxJsonOutput(JSON.stringify(rows, null, 2));
        }

        // Get currently selected column for the active branch
        const branchColMapStr = localStorage.getItem('omega_branch_max_columns');
        let currentSelectedCol = '';
        if (branchColMapStr) {
          const mapObj = JSON.parse(branchColMapStr);
          currentSelectedCol = mapObj[branch] || '';
        }

        if (!currentSelectedCol && cols.length > 0) {
          currentSelectedCol = cols.find((k: string) => k.toUpperCase().trim() === branch.toUpperCase().trim()) || cols[0] || '';
        }
        setSelectedCol(currentSelectedCol);
      } catch (err) {
        console.error('Error loading persistent maximums data:', err);
      }
    };
    initMaximosData();
  }, [branch]);

  const handleApplyColumnForBranch = async (colName: string, targetBranch: string) => {
    let rowsToUse = loadedRows;
    if (rowsToUse.length === 0) {
      rowsToUse = await getFromDB<any[]>('omega_max_loaded_rows') || [];
    }

    if (rowsToUse.length === 0) {
      alert('No hay datos de máximos cargados en el sistema. Por favor carga un archivo de límites primero en la pestaña "Conversor de Máximos" o usando GitHub.');
      return;
    }

    const firstRow = rowsToUse[0] || {};
    const rowKeys = Object.keys(firstRow);
    const codeKey = rowKeys.find(k => ['Código', 'Codigo', 'COD', 'code', 'codigo', 'barcode'].some(x => k.toLowerCase() === x.toLowerCase() || k.toLowerCase().includes(x.toLowerCase()))) || rowKeys[0];

    const map = new Map<string, number>();
    rowsToUse.forEach((r: any) => {
      const rawCode = String(r[codeKey] || r.Código || r.codigo || '').trim();
      if (!rawCode) return;
      const maxVal = Number(r[colName]);
      if (!isNaN(maxVal) && maxVal > 0) {
        map.set(rawCode, maxVal);
      }
    });

    if (map.size === 0) {
      alert(`Se procesaron los datos, pero no se pudo extraer ningún límite máximo bajo la columna "${colName}".`);
      return;
    }

    // Update branchMaxColumnMap in localStorage
    const branchColMapStr = localStorage.getItem('omega_branch_max_columns');
    const mapObj = branchColMapStr ? JSON.parse(branchColMapStr) : {};
    mapObj[targetBranch] = colName;
    localStorage.setItem('omega_branch_max_columns', JSON.stringify(mapObj));

    const sourceName = loadedSourceType === 'excel' ? 'Excel Cargado' : 'Sincronización GitHub';
    onUpdateMaximosMap(map, `${sourceName} (${colName})`, colName);
    onAddLog(`Límites de Sucursal: Se asoció la columna "${colName}" a la sucursal "${targetBranch}"`);
  };

  const handleMaxExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setConverterError('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) throw new Error('No se pudo leer el contenido del archivo.');

        const wb = XLSX.read(data, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const json: any[] = XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });

        if (json.length === 0) {
          throw new Error('El archivo de Excel está vacío o no tiene el formato correcto.');
        }

        // Clean keys efficiently
        const firstRaw = json[0] || {};
        const keyMap = Object.keys(firstRaw).map(k => ({ raw: k, clean: k.trim() }));
        const cleanedRows: any[] = [];
        for (let i = 0; i < json.length; i++) {
          const r = json[i];
          if (!r) continue;
          const newObj: any = {};
          for (let j = 0; j < keyMap.length; j++) {
            const km = keyMap[j];
            newObj[km.clean] = r[km.raw];
          }
          cleanedRows.push(newObj);
        }

        setMaxExcelData(cleanedRows);
        setLoadedRows(cleanedRows);
        setLoadedSourceType('excel');

        // Extract potential branch columns
        const keys = Object.keys(cleanedRows[0] || {}).filter(k => 
          !['código', 'codigo', 'cod', 'code', 'barcode', 'producto', 'product', 'desc', 'descripcion', 'name', 'nombre'].includes(k.toLowerCase())
        );
        setDetectedCols(keys);

        const bestMatch = keys.find(k => k.toUpperCase().trim() === branch.toUpperCase().trim()) || keys[0] || '';
        setSelectedCol(bestMatch);

        // Save to DB and localStorage
        saveToDB('omega_max_loaded_rows', cleanedRows);
        localStorage.setItem('omega_max_detected_cols', JSON.stringify(keys));
        localStorage.setItem('omega_max_loaded_source_type', 'excel');

        const jsonStr = JSON.stringify(cleanedRows, null, 2);
        setMaxJsonOutput(jsonStr);
        onAddLog(`Conversor: Procesado archivo Excel ${file.name} with ${cleanedRows.length} registros y ${keys.length} columnas.`);
      } catch (err: any) {
        setConverterError(err.message || 'Error al procesar Excel.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const downloadMaxJson = () => {
    if (!maxJsonOutput) return;
    const blob = new Blob([maxJsonOutput], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'maximos_sucursales.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onAddLog('Conversor: Se exportaron y descargaron los máximos en formato JSON.');
  };

  const copyJsonToClipboard = () => {
    if (!maxJsonOutput) return;
    navigator.clipboard.writeText(maxJsonOutput).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const syncMaximosFromGithub = async () => {
    if (!githubUrl) {
      alert('Por favor ingresa una URL válida.');
      return;
    }
    setIsSyncing(true);
    setConverterError('');
    try {
      // Auto-transform browser GitHub links to raw content URLs
      let targetUrl = githubUrl.trim();
      if (targetUrl.includes('github.com') && !targetUrl.includes('raw.githubusercontent.com')) {
        targetUrl = targetUrl
          .replace('github.com', 'raw.githubusercontent.com')
          .replace('/blob/', '/');
      }

      const res = await fetch(targetUrl, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Error de red al obtener archivo (${res.status} ${res.statusText})`);
      }
      const data = await res.json();
      const rows = Array.isArray(data) ? data : (data.rows || []);
      if (rows.length === 0) {
        throw new Error('La respuesta de GitHub está vacía o no es un arreglo válido.');
      }

      // Clean keys to ensure they match exactly
      const cleanedRows = rows.map((r: any) => {
        const newObj: any = {};
        Object.keys(r).forEach(key => {
          const cleanKey = key.trim();
          newObj[cleanKey] = r[key];
        });
        return newObj;
      });

      setLoadedRows(cleanedRows);
      setLoadedSourceType('github');

      const keys = Object.keys(cleanedRows[0] || {}).filter(k => 
        !['código', 'codigo', 'cod', 'code', 'barcode', 'producto', 'product', 'desc', 'descripcion', 'name', 'nombre'].includes(k.toLowerCase())
      );
      setDetectedCols(keys);

      const bestMatch = keys.find(k => k.toUpperCase().trim() === branch.toUpperCase().trim()) || keys[0] || '';
      setSelectedCol(bestMatch);

      // Save to DB and localStorage
      saveToDB('omega_max_loaded_rows', cleanedRows);
      localStorage.setItem('omega_max_detected_cols', JSON.stringify(keys));
      localStorage.setItem('omega_max_loaded_source_type', 'github');

      onAddLog(`GitHub: Conectado con éxito. Se detectaron ${cleanedRows.length} registros y las columnas: ${keys.join(', ')}`);
      alert(`¡Conexión Exitosa con GitHub! Se cargaron ${cleanedRows.length} registros. Ahora puedes seleccionar qué columna deseas aplicar en Configuración de Sucursal o Conversor.`);
    } catch (err: any) {
      console.error(err);
      setConverterError(err.message || 'Error al descargar o procesar JSON de GitHub.');
      alert(`Error al sincronizar: ${err.message || err}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const applySelectedColumnLimits = () => {
    if (loadedRows.length === 0 || !selectedCol) {
      alert('No hay datos cargados o no se ha seleccionado ninguna columna.');
      return;
    }
    handleApplyColumnForBranch(selectedCol, branch);
  };

  const handleExportBackupJSON = () => {
    try {
      const backupData = {
        version: 'OMEGA_BACKUP_V1',
        backupDate: new Date().toISOString(),
        branch,
        workerName: currentUser?.fullName || 'Operador',
        cart,
        edited,
        pending,
        logs,
        files,
        maxHeader,
        orderClosed,
        blockAge,
        hideArr,
        useInventoryMax,
        // Full database maps state serialization
        baseMapEntries: baseMap ? Array.from(baseMap.entries()) : [],
        actualMapEntries: actualMap ? Array.from(actualMap.entries()) : [],
        ventasMapEntries: ventasMap ? Array.from(ventasMap.entries()) : [],
        providersMapEntries: providersMap ? Array.from(providersMap.entries()) : [],
        maximosMapEntries: maximosMap ? Array.from(maximosMap.entries()) : [],
        discrepancies: discrepancies || {},
        kardexList: kardexList || []
      };

      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
        JSON.stringify(backupData, null, 2)
      )}`;
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', jsonString);
      downloadAnchor.setAttribute('download', `OMEGA_RESPALDO_${branch}_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      onAddLog('Respaldo JSON: Se exportó un archivo de respaldo del pedido y bases de datos con éxito.');
      setBackupStatus({ type: 'success', text: 'Respaldo del pedido y bases de datos exportado con éxito.' });
    } catch (err: any) {
      setBackupStatus({ type: 'error', text: `Error al exportar: ${err.message}` });
    }
  };

  const handleImportBackupJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupStatus(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const content = evt.target?.result;
        if (typeof content !== 'string') throw new Error('No se pudo leer el archivo como texto.');
        
        const parsed = JSON.parse(content);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('El archivo seleccionado no tiene un formato JSON válido.');
        }

        // Support any past, current or future OMEGA JSON history/backup schema
        const isRecognizedFormat = 
          parsed.version || 
          parsed.branch || 
          parsed.cart || 
          parsed.pending || 
          parsed.kardexList || 
          parsed.baseMapEntries || 
          parsed.rows;

        if (!isRecognizedFormat) {
          throw new Error('El archivo JSON no contiene datos de historial o pedidos compatibles con OMEGA.');
        }

        // Normalize fields safely across versions
        const branchVal = parsed.branch || branch;
        const orderClosedVal = parsed.orderClosed ?? false;
        const cartVal = orderClosedVal ? {} : (parsed.cart || parsed.cartMap || {});
        const editedVal = orderClosedVal ? {} : (parsed.edited || {});
        const pendingVal = parsed.pending || parsed.pendingList || {};
        const logsVal = Array.isArray(parsed.logs) ? parsed.logs : [];
        const filesVal = parsed.files || {};
        const maxHeaderVal = parsed.maxHeader || '';
        const blockAgeVal = parsed.blockAge ?? blockAge;
        const hideArrVal = parsed.hideArr ?? hideArr;
        const useInventoryMaxVal = parsed.useInventoryMax ?? useInventoryMax;

        // Apply backup values via parent callbacks
        if (onUpdateBranch && branchVal) onUpdateBranch(branchVal);
        if (onUpdateCart && cartVal) onUpdateCart(cartVal);
        if (onUpdateEdited && editedVal) onUpdateEdited(editedVal);
        if (onUpdatePending && pendingVal) onUpdatePending(pendingVal);
        if (onUpdateLogs && logsVal.length > 0) onUpdateLogs(logsVal);
        if (onUpdateFiles && filesVal) onUpdateFiles(filesVal);
        if (onUpdateMaxHeader && maxHeaderVal) onUpdateMaxHeader(maxHeaderVal);
        if (onUpdateOrderClosed && orderClosedVal !== undefined) onUpdateOrderClosed(orderClosedVal);
        if (onUpdateBlockAge && blockAgeVal !== undefined) onUpdateBlockAge(blockAgeVal);
        if (onUpdateHideArr && hideArrVal !== undefined) onUpdateHideArr(hideArrVal);
        if (onUpdateUseInventoryMax && useInventoryMaxVal !== undefined) onUpdateUseInventoryMax(useInventoryMaxVal);

        // Deserialise and restore full database maps
        if (onUpdateBaseMap && parsed.baseMapEntries && Array.isArray(parsed.baseMapEntries)) {
          onUpdateBaseMap(new Map(parsed.baseMapEntries));
        }
        if (onUpdateActualMap && parsed.actualMapEntries && Array.isArray(parsed.actualMapEntries)) {
          onUpdateActualMap(new Map(parsed.actualMapEntries));
        }
        if (onUpdateVentasMap && parsed.ventasMapEntries && Array.isArray(parsed.ventasMapEntries)) {
          onUpdateVentasMap(new Map(parsed.ventasMapEntries));
        }
        if (onUpdateProvidersMap && parsed.providersMapEntries && Array.isArray(parsed.providersMapEntries)) {
          onUpdateProvidersMap(new Map(parsed.providersMapEntries));
        }
        if (onUpdateMaximosMap && parsed.maximosMapEntries && Array.isArray(parsed.maximosMapEntries)) {
          onUpdateMaximosMap(new Map(parsed.maximosMapEntries), 'Respaldo', maxHeaderVal);
        }
        if (onUpdateDiscrepancies && parsed.discrepancies) {
          onUpdateDiscrepancies(parsed.discrepancies);
        }
        if (onUpdateKardexList && Array.isArray(parsed.kardexList)) {
          onUpdateKardexList(parsed.kardexList);
        }

        const mapsLoaded = !!(parsed.baseMapEntries && parsed.baseMapEntries.length > 0);
        
        onAddLog(`Respaldo JSON cargado: Se restauró el historial y estado de sucursal ${branchVal}.`);
        setBackupStatus({ 
          type: 'success', 
          text: `¡Respaldo importado correctamente para la sucursal ${branchVal}! Todo el historial y pedidos han sido restaurados.${
            mapsLoaded 
              ? ' Las bases de datos del catálogo también se cargaron correctamente.' 
              : ' Nota: Si es un archivo de versión antigua, los catálogos en memoria se mantendrán.'
          }` 
        });
      } catch (err: any) {
        setBackupStatus({ type: 'error', text: `Error al importar: ${err.message}` });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleGenerateFictitiousHistory = () => {
    try {
      setBackupStatus(null);
      
      // 1. Generate elegant mock cart data (pedidos)
      const mockCart: Record<string, { qty: number; desc: string; originType: string }> = {
        '7501008493122': { qty: 15, desc: 'PARACETAMOL 500MG TAB 10', originType: 'VENTA PERIODO' },
        '7501201500342': { qty: 8, desc: 'IBUPROFENO 400MG TAB 10', originType: 'MANUAL RESPONSABLE' },
        '7501123409841': { qty: 12, desc: 'AMOXICILINA 500MG CAP 12', originType: 'CHECAR PIEZAS' }
      };

      const mockEdited: Record<string, boolean> = {
        '7501008493122': true,
        '7501201500342': true,
        '7501123409841': true
      };

      // 2. Generate elegant mock pending orders
      const mockPending: Record<string, any> = {
        '7501123409841': {
          code: '7501123409841',
          desc: 'AMOXICILINA 500MG CAP 12',
          qty: 6,
          notes: 'Paciente requiere surtir receta completa el fin de semana.',
          username: currentUser?.fullName || 'Supervisor de Turno',
          timestamp: new Date(Date.now() - 3600000).toLocaleString('es-MX')
        },
        '7501432109842': {
          code: '7501432109842',
          desc: 'OMEPRAZOL 20MG CAP 14',
          qty: 4,
          notes: 'Falta stock crítico, cliente frecuente.',
          username: currentUser?.fullName || 'Farmacia MOR',
          timestamp: new Date(Date.now() - 7200000).toLocaleString('es-MX')
        }
      };

      // 3. Generate structured simulated system logs (fictitious history)
      const mockLogs = [
        { timestamp: new Date(Date.now() - 14400000).toLocaleString('es-MX'), username: 'admin', action: 'Acceso concedido. Apertura de turno administrativo.' },
        { timestamp: new Date(Date.now() - 12000000).toLocaleString('es-MX'), username: 'supervisor', action: 'Sincronización online de catálogos y listas de precios.' },
        { timestamp: new Date(Date.now() - 10000000).toLocaleString('es-MX'), username: 'farmacia_mor', action: 'Añadió producto AMOXICILINA al carrito pendiente.' },
        { timestamp: new Date(Date.now() - 7200000).toLocaleString('es-MX'), username: 'farmacia_mor', action: 'Añadió producto OMEPRAZOL al carrito pendiente.' },
        { timestamp: new Date(Date.now() - 3600000).toLocaleString('es-MX'), username: 'supervisor', action: 'Ajuste de pedido manual: PARACETAMOL ajustado a 15 piezas por demanda de temporada.' },
        { timestamp: new Date().toLocaleString('es-MX'), username: currentUser?.username || 'admin', action: 'Simulación de Historial Ficticio generada con éxito para pruebas.' }
      ];

      // Apply states via props
      if (onUpdateCart) onUpdateCart(mockCart);
      if (onUpdateEdited) onUpdateEdited(mockEdited);
      if (onUpdatePending) onUpdatePending(mockPending);
      if (onUpdateLogs) onUpdateLogs(mockLogs);
      if (onUpdateBranch) onUpdateBranch('MOR');

      setBackupStatus({ type: 'success', text: '¡Historial ficticio y simulación de pedido generada con éxito! Revisa la bitácora y la tabla del generador para ver los resultados.' });
    } catch (err: any) {
      setBackupStatus({ type: 'error', text: `Error al simular: ${err.message}` });
    }
  };

  const startEditing = (user: UserAccount) => {
    setEditingUser(user);
    setEditFullName(user.fullName);
    setEditEmail(user.email || '');
    setEditRole(user.role);
    setEditPassword(user.password || '');
    setEditBranch(user.branch || 'ALL');
    setEditHidden(!!user.hidden);
  };

  const handleUpdateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editFullName) {
      alert('Por favor especifica un nombre completo.');
      return;
    }

    const updated = users.map(u => {
      if (u.id === editingUser.id) {
        return {
          ...u,
          fullName: editFullName,
          email: editEmail || u.email,
          role: editRole,
          password: editPassword || u.password,
          branch: editBranch,
          hidden: editHidden
        };
      }
      return u;
    });

    saveUsers(updated);
    onAddLog(`Usuario editado: ${editingUser.username} (${editFullName}, Sucursal: ${editBranch})`);
    
    // If the active logged-in user edited themselves, let's update their session info too!
    if (currentUser?.id === editingUser.id) {
      const updatedSelf = updated.find(u => u.id === editingUser.id);
      if (updatedSelf) {
        onSwitchUser(updatedSelf);
      }
    }

    setEditingUser(null);
    addToast('Usuario actualizado con éxito.', 'success');
  };

  useEffect(() => {
    const stored = localStorage.getItem('omega_users');
    if (stored) {
      try {
        const parsed: UserAccount[] = JSON.parse(stored);
        const seenIds = new Set<string>();
        const seenNames = new Set<string>();
        const uniqueParsed: UserAccount[] = [];
        for (const u of parsed) {
          const nameKey = (u.username || '').toLowerCase();
          if (u.id && !seenIds.has(u.id) && nameKey && !seenNames.has(nameKey)) {
            seenIds.add(u.id);
            seenNames.add(nameKey);
            uniqueParsed.push(u);
          }
        }

        let merged = uniqueParsed.map(u => {
          if (u.branch && u.branch !== 'ALL' && u.role === 'supervisor') {
            return { ...u, role: 'pharmacist' as const };
          }
          return u;
        });

        let hasNew = false;
        for (const defU of DEFAULT_USERS) {
          if (!seenNames.has(defU.username.toLowerCase()) && !seenIds.has(defU.id)) {
            merged.push(defU);
            seenNames.add(defU.username.toLowerCase());
            seenIds.add(defU.id);
            hasNew = true;
          } else {
            const idx = merged.findIndex(u => u.username.toLowerCase() === defU.username.toLowerCase());
            if (idx !== -1) {
              if (merged[idx].branch && merged[idx].branch !== 'ALL' && merged[idx].role === 'supervisor') {
                merged[idx].role = 'pharmacist';
                hasNew = true;
              }
              if (!merged[idx].branch && defU.branch) {
                merged[idx].branch = defU.branch;
                hasNew = true;
              }
              if (!merged[idx].password && defU.password) {
                merged[idx].password = defU.password;
                hasNew = true;
              }
            }
          }
        }
        if (hasNew || uniqueParsed.length !== parsed.length) {
          localStorage.setItem('omega_users', JSON.stringify(merged));
        }
        setUsers(merged);
      } catch (e) {
        setUsers(DEFAULT_USERS);
        localStorage.setItem('omega_users', JSON.stringify(DEFAULT_USERS));
      }
    } else {
      setUsers(DEFAULT_USERS);
      localStorage.setItem('omega_users', JSON.stringify(DEFAULT_USERS));
    }
  }, []);

  const saveUsers = (updated: UserAccount[]) => {
    setUsers(updated);
    localStorage.setItem('omega_users', JSON.stringify(updated));
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername || !newFullName || !newPassword) {
      alert('Por favor completa todos los campos (Nombre de usuario, Nombre completo y Contraseña).');
      return;
    }

    if (users.some(u => u.username.toLowerCase() === newUsername.toLowerCase())) {
      alert('El nombre de usuario ya existe en la base de datos centralizada.');
      return;
    }

    const newUser: UserAccount = {
      id: `usr-${Date.now()}`,
      username: newUsername.toLowerCase().trim(),
      role: newRole,
      fullName: newFullName.trim(),
      email: `${newUsername.toLowerCase().trim()}@omega.farmacia`,
      lastLogin: 'Nunca',
      createdAt: new Date().toISOString().slice(0, 10),
      isCentralized: true,
      password: newPassword.trim(),
      branch: newBranch || 'ALL',
      hidden: false
    };

    const updated = [...users, newUser];
    saveUsers(updated);
    onAddLog(`Usuario creado con contraseña y sucursal: ${newUser.username} (${newUser.fullName}, Sucursal: ${newUser.branch})`);

    setNewUsername('');
    setNewFullName('');
    setNewEmail('');
    setNewPassword('');
    setNewRole('pharmacist'); // Default role: Auxiliar
    setNewBranch('SAN MARTIN');
    setShowAddForm(false);
    setActiveTab('users');
    addToast(`Usuario @${newUser.username} creado con éxito para ${newUser.branch}.`, 'success');
  };

  const handleDeleteUser = (id: string, username: string) => {
    if (username === 'admin') {
      alert('No se puede eliminar el Administrador principal.');
      return;
    }
    if (currentUser?.id === id) {
      alert('No puedes eliminar al usuario activo.');
      return;
    }

    if (window.confirm(`¿Seguro que deseas eliminar al usuario ${username} de la base de datos centralizada?`)) {
      const updated = users.filter(u => u.id !== id);
      saveUsers(updated);
      onAddLog(`Usuario eliminado: ${username}`);
      addToast(`Usuario @${username} eliminado.`, 'info');
    }
  };

  const handleToggleHideUser = (user: UserAccount) => {
    const updated = users.map(u => {
      if (u.id === user.id) {
        return { ...u, hidden: !u.hidden };
      }
      return u;
    });
    saveUsers(updated);
    const statusStr = user.hidden ? 'visible' : 'oculto';
    onAddLog(`Usuario @${user.username} marcado como ${statusStr}`);
    addToast(`Usuario @${user.username} ahora está ${statusStr}.`, 'info');
  };

  const handleResetDefaultUsers = () => {
    if (window.confirm('¿Deseas restablecer los usuarios predeterminados de todas las sucursales (Alicia, Elvia, Cecilia, Rocío, Susana, Nahomi, Adrián, Carmen, Ledyannis, Fernanda, Norma, Inés)?')) {
      const existingUsernames = new Set(users.map(u => u.username.toLowerCase()));
      let updated = [...users];
      let restoredCount = 0;
      for (const defU of DEFAULT_USERS) {
        const idx = updated.findIndex(u => u.username.toLowerCase() === defU.username.toLowerCase());
        if (idx === -1) {
          updated.push(defU);
          restoredCount++;
        } else {
          updated[idx] = {
            ...updated[idx],
            branch: updated[idx].branch || defU.branch,
            password: updated[idx].password || defU.password,
            role: updated[idx].role === 'pharmacist' ? 'supervisor' : updated[idx].role,
            hidden: false
          };
        }
      }
      saveUsers(updated);
      onAddLog(`Se restablecieron los usuarios predeterminados de sucursales (${restoredCount} añadidos de nuevo).`);
      addToast(`Usuarios predeterminados restablecidos con éxito.`, 'success');
    }
  };

  const triggerLogin = (user: UserAccount) => {
    setSelectedUserToLogin(user);
    setPasswordInput('');
    setLoginError('');
    setShowLoginModal(true);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserToLogin) return;

    const isCorrect = checkUserPassword(selectedUserToLogin, passwordInput);

    if (isCorrect) {
      const updated = users.map(u => {
        if (u.id === selectedUserToLogin.id) {
          return { ...u, lastLogin: new Date().toISOString().slice(0, 16).replace('T', ' ') };
        }
        return u;
      });
      saveUsers(updated);
      onSwitchUser(selectedUserToLogin);
      onAddLog(`Sesión iniciada: ${selectedUserToLogin.fullName} (${selectedUserToLogin.role})`);
      setShowLoginModal(false);
    } else {
      setLoginError('Contraseña incorrecta. Por favor intente de nuevo o consulte al administrador.');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
      <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-extrabold text-slate-800 flex items-center gap-2 uppercase tracking-wider">
            <Shield className="w-4 h-4 text-indigo-600" />
            Base de Datos Centralizada de Usuarios
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Control de accesos, roles y registro de auditoría del Gestor Omega
          </p>
        </div>
        <div className="flex items-center gap-3">
          {currentUser ? (
            <div className="bg-indigo-50 border border-indigo-100/80 rounded-xl px-4 py-1.5 flex items-center gap-3">
              <div className="w-7 h-7 rounded-full bg-indigo-600 flex items-center justify-center text-white font-extrabold text-xs shadow-sm">
                {currentUser.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  {currentUser.fullName}
                </p>
                <p className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">Sesión activa</p>
              </div>
              <button 
                onClick={() => {
                  onAddLog(`Sesión cerrada: ${currentUser.fullName}`);
                  onSwitchUser(null);
                }} 
                className="text-xs text-rose-600 hover:text-rose-700 font-bold pl-2 ml-2 border-l border-slate-200 cursor-pointer"
              >
                Salir
              </button>
            </div>
          ) : (
            <div className="text-right text-xs text-amber-700 bg-amber-50 border border-amber-200 px-4 py-1.5 rounded-xl flex items-center gap-2 font-semibold">
              <Key className="w-3.5 h-3.5 animate-pulse text-amber-600" />
              <span>Sin usuario activo. Ingresa para editar el carrito de pedido.</span>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Tabs - Alphabetical order */}
      <div className="flex flex-wrap border-b border-slate-200 bg-slate-50/60 p-2 gap-1.5">
        {/* 1. Matriz de Roles (3 Niveles) */}
        <button
          onClick={() => { setActiveTab('roles_matrix'); setEditingUser(null); }}
          className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'roles_matrix'
              ? 'bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700 text-white shadow-md shadow-indigo-200 ring-2 ring-indigo-400/30'
              : 'text-indigo-900 bg-indigo-50/80 hover:bg-indigo-100 hover:text-indigo-950 border border-indigo-200/60'
          }`}
        >
          <Shield className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
          <span>Matriz de Roles (3 Niveles) 🛡️</span>
        </button>

        {/* 2. Bitácora de Sistema (B) */}
        <button
          onClick={() => { setActiveTab('logs'); setEditingUser(null); }}
          className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-100'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Bitácora de Sistema</span>
        </button>

        {/* 2. Configuración y Parámetros (C - Confi...) */}
        <button
          onClick={() => { setActiveTab('branch'); setEditingUser(null); }}
          className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'branch'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-100'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          <span>Configuración y Parámetros</span>
        </button>

        {/* 2.2. Archivos Guardados (Google Sheets) */}
        <button
          onClick={() => { setActiveTab('google_sheets'); setEditingUser(null); }}
          className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'google_sheets'
              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-100'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Archivos Guardados (Google Sheets)</span>
        </button>

        {/* 2.5. Visibilidad y Permisos por Rol - Only for admin */}
        {currentUser?.role === 'admin' && (
          <button
            onClick={() => { setActiveTab('col_vis'); setEditingUser(null); }}
            className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'col_vis'
                ? 'bg-amber-600 text-white shadow-sm shadow-amber-100'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Visibilidad y Permisos</span>
          </button>
        )}

        {/* 4. Nuevo Usuario (N) - Only for admin */}
        {currentUser?.role === 'admin' && (
          <button
            onClick={() => { setActiveTab('add_user'); setEditingUser(null); }}
            className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'add_user'
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-100'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo Usuario</span>
          </button>
        )}

        {/* 5. Usuarios Registrados (U) */}
        <button
          onClick={() => { setActiveTab('users'); setEditingUser(null); }}
          className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'users'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-100'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>Usuarios Registrados</span>
        </button>

        {/* 6. Respaldo y Pruebas JSON (R) */}
        <button
          onClick={() => { setActiveTab('backup'); setEditingUser(null); }}
          className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'backup'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-100'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>Respaldos y Pruebas JSON</span>
        </button>
      </div>

      <div className="p-6">
        {/* TAB 0: ROLES & PERMISSIONS MATRIX (3 LEVELS) */}
        {activeTab === 'roles_matrix' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Header Banner with Modal Launcher */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-800/80 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 z-10">
                <div className="flex items-center gap-2">
                  <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider">
                    Estructura Nivel 3 Granular
                  </span>
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider">
                    Activa
                  </span>
                </div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <Shield className="w-5 h-5 text-amber-400 animate-pulse" />
                  <span>Matriz de Roles y Permisos (Arquitectura de 3 Niveles)</span>
                </h3>
                <p className="text-xs text-indigo-200/80 max-w-2xl font-medium leading-relaxed">
                  Sistema centralizado de control de acceso según perfil operativo: <b>Auxiliar (Empleado)</b>, <b>Supervisor (Operación)</b> y <b>Administrador (Dev)</b>.
                </p>
              </div>

              <div className="z-10 shrink-0">
                <button
                  onClick={() => setShowFullRolesModal(true)}
                  className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs px-5 py-3 rounded-xl shadow-lg shadow-amber-500/20 transition-all transform active:scale-95 flex items-center gap-2 border border-amber-300 cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-slate-950" />
                  <span>🔍 Abrir Vista Popup Full Screen (Matriz de Permisos)</span>
                </button>
              </div>
            </div>

            {/* 3 LEVEL ROLE CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* CARD 1: AUXILIAR */}
              <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-5 space-y-4 hover:border-emerald-400 transition-all relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-bl-full pointer-events-none"></div>
                <div className="flex items-center justify-between">
                  <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 font-black text-[10.5px] px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    Rol 1: AUXILIAR (Empleado)
                  </span>
                  <User className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">Flujo Operativo de Mostrador</h4>
                  <p className="text-[10px] text-slate-500 font-medium mt-0.5">Atención en sucursal, recepción y preparación de pedidos.</p>
                </div>
                <div className="bg-emerald-50/60 rounded-xl p-3 border border-emerald-150 space-y-1.5 text-[10px]">
                  <p className="font-extrabold text-emerald-900 uppercase tracking-wider text-[9px] flex items-center gap-1">
                    <CheckCircle className="w-3 h-3 text-emerald-600" /> Vistas y Acciones Permitidas:
                  </p>
                  <ul className="space-y-1 text-slate-700 font-semibold pl-1">
                    <li className="flex items-center gap-1.5"><span className="text-emerald-600 font-black">✓</span> Subir archivos .xlsx (Paso 1 Base y Paso 2 Ventas)</li>
                    <li className="flex items-center gap-1.5"><span className="text-emerald-600 font-black">✓</span> Visualizar tabla de productos a pedir</li>
                    <li className="flex items-center gap-1.5"><span className="text-emerald-600 font-black">✓</span> Editar cantidad manual de pedido</li>
                    <li className="flex items-center gap-1.5"><span className="text-emerald-600 font-black">✓</span> Confirmar Carrito / Recuento Físico</li>
                    <li className="flex items-center gap-1.5"><span className="text-emerald-600 font-black">✓</span> Generar lista y exportar pedido final</li>
                    <li className="flex items-center gap-1.5"><span className="text-emerald-600 font-black">✓</span> Ver Pendientes y Llegó Mercancía</li>
                  </ul>
                </div>
                <div className="bg-rose-50/70 rounded-xl p-3 border border-rose-150 space-y-1 text-[9.5px]">
                  <p className="font-extrabold text-rose-900 uppercase tracking-wider text-[8.5px] flex items-center gap-1">
                    <Lock className="w-3 h-3 text-rose-600" /> Restricciones Estrictas:
                  </p>
                  <p className="text-rose-800/90 font-medium">
                    Oculto cualquier botón de mantenimiento, borrado de memoria DB, importador de JSON o menú de administración general.
                  </p>
                </div>
              </div>

              {/* CARD 2: SUPERVISOR */}
              <div className="bg-white rounded-2xl border border-sky-200 shadow-sm p-5 space-y-4 hover:border-sky-400 transition-all relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-sky-500/5 rounded-bl-full pointer-events-none"></div>
                <div className="flex items-center justify-between">
                  <span className="bg-sky-100 text-sky-800 border border-sky-300 font-black text-[10.5px] px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse"></span>
                    Rol 2: SUPERVISOR (Operación)
                  </span>
                  <Shield className="w-5 h-5 text-sky-600" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">Administración Operativa</h4>
                  <p className="text-[10px] text-slate-500 font-medium mt-0.5">Gestión de costos, márgenes, sucursales e indicadores.</p>
                </div>
                <div className="bg-sky-50/60 rounded-xl p-3 border border-sky-150 space-y-1.5 text-[10px]">
                  <p className="font-extrabold text-sky-900 uppercase tracking-wider text-[9px] flex items-center gap-1">
                    <CheckCircle className="w-3 h-3 text-sky-600" /> Vistas y Acciones Permitidas:
                  </p>
                  <ul className="space-y-1 text-slate-700 font-semibold pl-1">
                    <li className="flex items-center gap-1.5"><span className="text-sky-600 font-black">✓</span> Todo lo permitido para el Rol Auxiliar</li>
                    <li className="flex items-center gap-1.5"><span className="text-sky-600 font-black">✓</span> Ver Costos (+6%) e IVA y Márgenes de Ganancia</li>
                    <li className="flex items-center gap-1.5"><span className="text-sky-600 font-black">✓</span> Módulos de Análisis KPIs, Kárdex y Gráficas</li>
                    <li className="flex items-center gap-1.5"><span className="text-sky-600 font-black">✓</span> Configuración Global de Sucursal y Terminales</li>
                    <li className="flex items-center gap-1.5"><span className="text-sky-600 font-black">✓</span> Matriz de Visibilidad de Columnas</li>
                    <li className="flex items-center gap-1.5"><span className="text-sky-600 font-black">✓</span> Sincronización Online de Máximos / GitHub</li>
                    <li className="flex items-center gap-1.5"><span className="text-sky-600 font-black">✓</span> Reabrir Pedido Cerrado (si es requerido)</li>
                  </ul>
                </div>
                <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-200 space-y-1 text-[9.5px]">
                  <p className="font-extrabold text-amber-900 uppercase tracking-wider text-[8.5px] flex items-center gap-1">
                    <Lock className="w-3 h-3 text-amber-600" /> Restricciones Operativas:
                  </p>
                  <p className="text-amber-800/90 font-medium">
                    Ocultos botones de desarrollo, restaurador/importador de JSON que altere el sistema, reset de memoria DB y simulaciones ficticias.
                  </p>
                </div>
              </div>

              {/* CARD 3: ADMINISTRADOR */}
              <div className="bg-white rounded-2xl border border-purple-200 shadow-sm p-5 space-y-4 hover:border-purple-400 transition-all relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/5 rounded-bl-full pointer-events-none"></div>
                <div className="flex items-center justify-between">
                  <span className="bg-purple-100 text-purple-900 border border-purple-300 font-black text-[10.5px] px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse"></span>
                    Rol 3: ADMINISTRADOR (Modo Dev)
                  </span>
                  <Sliders className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">Acceso Total / Frontend Dev</h4>
                  <p className="text-[10px] text-slate-500 font-medium mt-0.5">Control completo del sistema, depuración y mantenimiento.</p>
                </div>
                <div className="bg-purple-50/60 rounded-xl p-3 border border-purple-150 space-y-1.5 text-[10px]">
                  <p className="font-extrabold text-purple-900 uppercase tracking-wider text-[9px] flex items-center gap-1">
                    <CheckCircle className="w-3 h-3 text-purple-600" /> Vistas y Acciones Permitidas:
                  </p>
                  <ul className="space-y-1 text-slate-700 font-semibold pl-1">
                    <li className="flex items-center gap-1.5"><span className="text-purple-600 font-black">✓</span> Acceso TOTAL sin restricciones (Modo Dev)</li>
                    <li className="flex items-center gap-1.5"><span className="text-purple-600 font-black">✓</span> Importar / Restaurar Pedidos desde JSON</li>
                    <li className="flex items-center gap-1.5"><span className="text-purple-600 font-black">✓</span> Simular Historial Ficticio y Testeo Dev</li>
                    <li className="flex items-center gap-1.5"><span className="text-purple-600 font-black">✓</span> Borrar Memoria DB / Resetear Sistema (Trash2)</li>
                    <li className="flex items-center gap-1.5"><span className="text-purple-600 font-black">✓</span> Creación y Edición de Cuentas de Usuarios</li>
                    <li className="flex items-center gap-1.5"><span className="text-purple-600 font-black">✓</span> Parámetros globales de la App y Depuración</li>
                  </ul>
                </div>
                <div className="bg-slate-100 rounded-xl p-3 border border-slate-200 space-y-1 text-[9.5px]">
                  <p className="font-extrabold text-slate-700 uppercase tracking-wider text-[8.5px] flex items-center gap-1">
                    ⚡ Sin restricciones:
                  </p>
                  <p className="text-slate-600 font-medium">
                    Mantiene visibilidad de todas las funciones técnicas para soporte y evolutivos del frontend.
                  </p>
                </div>
              </div>
            </div>

            {/* DETAILED PERMISSIONS MATRIX TABLE */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                    <span>Tabla Comparativa de Capacidades por Rol</span>
                  </h4>
                  <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                    Detalle exhaustivo de funciones disponibles por nivel de usuario en el Gestor OMEGA.
                  </p>
                </div>
                <span className="text-[9.5px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1 rounded-full uppercase tracking-wider">
                  Matriz 3 Niveles Reorganizada
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-black uppercase text-[9px] tracking-wider">
                      <th className="p-3 w-5/12">Módulo / Función del Sistema</th>
                      <th className="p-3 text-center bg-emerald-900/80 text-emerald-200 border-l border-slate-800 w-2/12">AUXILIAR</th>
                      <th className="p-3 text-center bg-sky-900/80 text-sky-200 border-l border-slate-800 w-2/12">SUPERVISOR</th>
                      <th className="p-3 text-center bg-purple-900/80 text-purple-200 border-l border-slate-800 w-3/12">ADMINISTRADOR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-150 font-semibold text-slate-700">
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Subir Archivos .xlsx (Paso 1 Base y Paso 2 Ventas)</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Cargar catálogo e inventario para calcular pedidos.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Editar Cantidades Manuales y Carrito Activo</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Modificar piezas a solicitar e ingresar códigos.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Subir Pedido / Exportar Excel & Google Sheets</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Generar libro de pedido final y enviar lista.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Acceso a Costos (+6%), IVA y Márgenes Financieros</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Visualizar subtotales en dinero y rentabilidad.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-bold text-slate-300 text-xs">— (Oculto)</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Análisis KPIs, Kárdex de Productos y Gráficas</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Reportes de ventas, tendencias e historial.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-bold text-slate-300 text-xs">— (Oculto)</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Menú de Control (Configuración de Sucursal y Columnas)</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Asignar sucursal, visibilidad de columnas e impulsadores.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-bold text-slate-300 text-xs">— (Oculto)</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Sincronización Manual de Máximos / GitHub</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Descarga online de límites y proveedores de la cadena.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-bold text-slate-300 text-xs">— (Oculto)</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Reabrir Pedido Cerrado (Operativo)</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Permitir reabrir para correcciones de inventario.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-bold text-slate-300 text-xs">— (Oculto)</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Restaurador / Importador de JSON (`Abrir JSON`)</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Herramienta técnica de restauración de backups JSON.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-bold text-slate-300 text-xs">— (Oculto)</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-bold text-amber-600 text-xs font-black">❌ Oculto Dev</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Pruebas Dev, Simular Historial Ficticio e Iniciar sin Archivo</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Herramientas de prueba de código e interacción.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-bold text-slate-300 text-xs">— (Oculto)</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-bold text-amber-600 text-xs font-black">❌ Oculto Dev</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <span className="font-bold text-slate-900 block">Borrar Memoria DB / Resetear Sistema (`Trash2`)</span>
                        <span className="text-[9.5px] text-slate-400 font-normal">Limpieza total de bases de datos locales.</span>
                      </td>
                      <td className="p-3 text-center bg-emerald-50/30 border-l border-slate-100 font-bold text-slate-300 text-xs">— (Oculto)</td>
                      <td className="p-3 text-center bg-sky-50/30 border-l border-slate-100 font-bold text-amber-600 text-xs font-black">❌ Oculto Dev</td>
                      <td className="p-3 text-center bg-purple-50/30 border-l border-slate-100 font-black text-emerald-600 text-sm">✓</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: REGISTERED USERS */}
        {activeTab === 'users' && (
          <div className="space-y-4 animate-fadeIn">
            {/* Filter Bar and Reset Action */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-3xs">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Filter className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Filtrar Sucursal:</span>
                  <select
                    value={userBranchFilter}
                    onChange={e => setUserBranchFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 uppercase"
                  >
                    <option value="TODOS">Todas las Sucursales</option>
                    <option value={branch}>Sucursal Activa ({branch})</option>
                    {DEFAULT_BRANCHES.map(b => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                    <option value="GLOBALES">Globales / Administradores</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <span>Estado:</span>
                  <select
                    value={userVisibilityFilter}
                    onChange={e => setUserVisibilityFilter(e.target.value as any)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="VISIBLE">Solo Activos (Visibles)</option>
                    <option value="HIDDEN">Solo Ocultos</option>
                    <option value="ALL">Mostrar Todos (Incluyendo Ocultos)</option>
                  </select>
                </div>
              </div>

              {currentUser?.role === 'admin' && (
                <button
                  onClick={handleResetDefaultUsers}
                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-extrabold px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Asegura que estén cargados Alicia, Elvia, Cecilia, Rocío, Susana, Nahomi, Adrián, Carmen, Ledyannis, Fernanda, Norma e Inés"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Restablecer Usuarios de Sucursales</span>
                </button>
              )}
            </div>

            {editingUser ? (
              <form onSubmit={handleUpdateUser} className="bg-slate-50 border border-slate-200 rounded-xl p-5 max-w-xl mx-auto space-y-4 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="font-extrabold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <User className="w-4 h-4 text-indigo-600" />
                    Editar Usuario: @{editingUser.username}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="text-indigo-600 hover:text-indigo-800 text-xs font-bold"
                  >
                    Volver a la Lista
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nombre Completo</label>
                    <input
                      type="text"
                      value={editFullName}
                      onChange={e => setEditFullName(e.target.value)}
                      className="w-full text-xs font-semibold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Sucursal Asignada</label>
                    <select
                      value={editBranch}
                      onChange={e => setEditBranch(e.target.value)}
                      className="w-full text-xs font-bold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 uppercase"
                    >
                      <option value="ALL">Todas / Acceso Global (ALL)</option>
                      {DEFAULT_BRANCHES.map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Contraseña de Acceso</label>
                    <input
                      type="text"
                      placeholder="ej. 12345"
                      value={editPassword}
                      onChange={e => setEditPassword(e.target.value)}
                      className="w-full text-xs font-mono font-bold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Rol de Acceso</label>
                    <select
                      value={editRole}
                      onChange={e => setEditRole(e.target.value as any)}
                      className="w-full text-xs font-bold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="supervisor">Supervisor (Permite Cargar/Subir Pedidos)</option>
                      <option value="admin">Administrador Total</option>
                      <option value="pharmacist">Farmacéutico (Auxiliar)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={editHidden}
                      onChange={e => setEditHidden(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <span>Ocultar usuario de la pantalla de inicio de sesión de la sucursal</span>
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="border border-slate-300 text-slate-600 hover:bg-slate-100 text-xs px-3.5 py-1.5 rounded-lg transition font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-1.5 rounded-lg transition shadow-sm"
                  >
                    Guardar Cambios
                  </button>
                </div>
              </form>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80">
                      <th className="py-2.5 px-3 text-[10px] uppercase tracking-wider font-bold text-slate-500">Usuario</th>
                      <th className="py-2.5 px-3 text-[10px] uppercase tracking-wider font-bold text-slate-500">Nombre Completo</th>
                      <th className="py-2.5 px-3 text-[10px] uppercase tracking-wider font-bold text-slate-500">Sucursal</th>
                      <th className="py-2.5 px-3 text-[10px] uppercase tracking-wider font-bold text-slate-500">Rol</th>
                      <th className="py-2.5 px-3 text-[10px] uppercase tracking-wider font-bold text-slate-500">Clave</th>
                      <th className="py-2.5 px-3 text-[10px] uppercase tracking-wider font-bold text-slate-500">Estado</th>
                      <th className="py-2.5 px-3 text-right text-[10px] uppercase tracking-wider font-bold text-slate-500">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users
                      .filter(u => {
                        if (userVisibilityFilter === 'VISIBLE' && u.hidden) return false;
                        if (userVisibilityFilter === 'HIDDEN' && !u.hidden) return false;
                        if (userBranchFilter !== 'TODOS') {
                          if (userBranchFilter === 'GLOBALES') {
                            return !u.branch || u.branch === 'ALL';
                          }
                          return u.branch?.toUpperCase() === userBranchFilter.toUpperCase();
                        }
                        return true;
                      })
                      .map((u, idx) => (
                        <tr key={`${u.id}-${idx}`} className={`hover:bg-slate-50/80 transition ${u.hidden ? 'opacity-50 bg-slate-50/50' : ''}`}>
                          <td className="py-3 px-3 font-mono text-xs font-bold text-slate-800">@{u.username}</td>
                          <td className="py-3 px-3">
                            <div className="text-xs font-bold text-slate-800">{u.fullName}</div>
                            <div className="text-[10px] text-slate-400 font-medium">{u.email}</div>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9.5px] font-black uppercase tracking-wider ${
                              !u.branch || u.branch === 'ALL'
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : u.branch === branch
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-black'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}>
                              <MapPin className="w-2.5 h-2.5" />
                              {u.branch || 'ALL'}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`inline-flex px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                              u.role === 'admin' 
                                ? 'bg-rose-50 text-rose-700 border border-rose-100' 
                                : u.role === 'supervisor' 
                                ? 'bg-amber-50 text-amber-700 border border-amber-100' 
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                            }`}>
                              {u.role === 'admin' ? 'Administrador' : u.role === 'supervisor' ? 'Supervisor' : 'Auxiliar'}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono text-xs font-extrabold text-slate-600">
                            {u.password ? <code>{u.password}</code> : <span className="text-slate-400 font-normal">Standard</span>}
                          </td>
                          <td className="py-3 px-3">
                            {u.hidden ? (
                              <span className="inline-flex items-center gap-1 bg-slate-200 text-slate-600 text-[9px] font-bold px-2 py-0.5 rounded-full">
                                <EyeOff className="w-3 h-3" /> Oculto
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold px-2 py-0.5 rounded-full">
                                <Eye className="w-3 h-3" /> Visible
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Toggle visibility */}
                              {currentUser?.role === 'admin' && (
                                <button
                                  onClick={() => handleToggleHideUser(u)}
                                  className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                                  title={u.hidden ? "Mostrar en inicio de sesión" : "Ocultar de inicio de sesión"}
                                >
                                  {u.hidden ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                                </button>
                              )}

                              {/* Admin or self profile can edit names/data */}
                              {(currentUser?.role === 'admin' || currentUser?.id === u.id) && (
                                <button
                                  onClick={() => startEditing(u)}
                                  className="bg-slate-50 hover:bg-slate-100 hover:text-indigo-700 text-slate-700 border border-slate-200 text-[10px] font-bold px-2.5 py-1 rounded-lg transition shadow-3xs cursor-pointer"
                                  title="Editar nombre y datos"
                                >
                                  Editar 📝
                                </button>
                              )}

                              {currentUser?.id !== u.id && (
                                <button
                                  onClick={() => triggerLogin(u)}
                                  className="bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 border border-slate-200 hover:border-indigo-200 text-xs px-2.5 py-1 rounded-lg transition flex items-center gap-1 font-semibold shadow-2xs cursor-pointer"
                                >
                                  <Key className="w-3 h-3 text-slate-400" />
                                  Ingresar
                                </button>
                              )}
                              {currentUser?.role === 'admin' && u.username !== 'admin' && (
                                <button
                                  onClick={() => handleDeleteUser(u.id, u.username)}
                                  className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg transition cursor-pointer"
                                  title="Eliminar usuario"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: NEW USER FORM */}
        {activeTab === 'add_user' && currentUser?.role === 'admin' && (
          <div className="max-w-xl mx-auto animate-fadeIn space-y-4">
            <h3 className="font-extrabold text-slate-700 flex items-center gap-1.5 text-xs uppercase tracking-wider border-b pb-2">
              <Plus className="w-4 h-4 text-indigo-600" />
              Crear Nuevo Usuario de Sucursal
            </h3>
            <form onSubmit={handleCreateUser} className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nombre de Usuario (Login)</label>
                  <input
                    type="text"
                    placeholder="ej. ines"
                    value={newUsername}
                    onChange={e => {
                      const val = e.target.value;
                      setNewUsername(val);
                      if (val && !newPassword) {
                        // Auto calculate password as number of letters
                        const len = val.trim().length;
                        let seq = '';
                        for (let i = 1; i <= len; i++) seq += (i % 10).toString();
                        setNewPassword(seq);
                      }
                    }}
                    className="w-full text-xs font-semibold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nombre Completo</label>
                  <input
                    type="text"
                    placeholder="ej. Inés Morelos"
                    value={newFullName}
                    onChange={e => setNewFullName(e.target.value)}
                    className="w-full text-xs font-semibold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Sucursal Asignada</label>
                  <select
                    value={newBranch}
                    onChange={e => setNewBranch(e.target.value)}
                    className="w-full text-xs font-bold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 uppercase"
                  >
                    {DEFAULT_BRANCHES.map(b => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                    <option value="ALL">Todas las sucursales (Global)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Contraseña (Número de letras)</label>
                  <input
                    type="text"
                    placeholder="ej. 1234"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full text-xs font-mono font-bold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                  <span className="text-[10px] uppercase font-bold text-slate-500">Rol asignado:</span>
                  <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer font-bold">
                    <input
                      type="radio"
                      checked={newRole === 'supervisor'}
                      onChange={() => setNewRole('supervisor')}
                    />
                    Supervisor (Carga/Subida datos)
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer font-bold">
                    <input
                      type="radio"
                      checked={newRole === 'admin'}
                      onChange={() => setNewRole('admin')}
                    />
                    Administrador
                  </label>
                </div>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-lg transition shadow-sm"
                >
                  Crear Usuario
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: SYSTEM LOGS */}
        {activeTab === 'logs' && (
          <div className="max-w-2xl mx-auto animate-fadeIn space-y-4">
            <h3 className="font-extrabold text-slate-700 flex items-center gap-1.5 text-xs uppercase tracking-wider border-b pb-2">
              <FileText className="w-4 h-4 text-indigo-600" />
              Bitácora de Sistema
            </h3>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 max-h-96 overflow-y-auto">
              {logs.slice().reverse().map((log, i) => (
                <div key={i} className="text-[11px] leading-relaxed border-l-2 border-indigo-500 pl-3 py-0.5 bg-white rounded-r border border-slate-100 shadow-3xs">
                  <div className="flex items-center justify-between text-slate-400 text-[9px] font-mono font-bold">
                    <span>@{log.username}</span>
                    <span>{log.timestamp}</span>
                  </div>
                  <p className="text-slate-600 font-semibold mt-0.5">{log.action}</p>
                </div>
              ))}
              {logs.length === 0 && (
                <p className="text-slate-400 text-center text-xs py-8 font-semibold">No hay acciones registradas en este ciclo.</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: BRANCH CONFIGURATION */}
        {activeTab === 'branch' && (
          <div className="max-w-4xl mx-auto animate-fadeIn space-y-4">
            <div className="border-b pb-2 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-800 flex items-center gap-1.5 text-xs uppercase tracking-wider">
                  <Shield className="w-4 h-4 text-indigo-600" />
                  Configuración y Parámetros del Sistema
                </h3>
                <p className="text-[10px] text-slate-500 font-medium">Configure la sucursal activa, mapeo de máximos y reglas globales de negocio.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* COL 1: CONFIGURACIÓN DE SUCURSAL & MAPEO DE MÁXIMOS */}
              <div className="space-y-4">
                {/* CARD 1: SUCURSAL ACTIVA Y GESTIÓN DE SUCURSALES */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4 shadow-3xs">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-indigo-600" />
                      Sucursal Activa y Lista General
                    </h4>
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                      {branchesList.length} Sucursales
                    </span>
                  </div>

                  {/* Active Branch Selector / Quick Input */}
                  <div className="flex gap-2">
                    <select
                      value={branch}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBranchInput(val);
                        onUpdateBranch(val);
                        addToast(`Sucursal activa cambiada a ${val}`, 'info');
                      }}
                      className="w-full text-xs font-bold uppercase border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                    >
                      {branchesList.map(b => (
                        <option key={b} value={b}>🏢 {b}</option>
                      ))}
                    </select>
                  </div>

                  {/* Terminal Pinning Control */}
                  <div className={`p-3 rounded-xl border flex items-center justify-between text-xs transition ${
                    fixedTerminalBranch === branch 
                      ? 'bg-amber-50 border-amber-300 text-amber-950 font-bold shadow-xs' 
                      : 'bg-slate-100/90 border-slate-200 text-slate-700'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span className="text-base">{fixedTerminalBranch === branch ? '🔒' : '📌'}</span>
                      <div>
                        <p className="font-extrabold leading-tight">
                          {fixedTerminalBranch === branch 
                            ? `Sucursal FIJADA en esta Máquina: ${branch}` 
                            : `Fijar Sucursal "${branch}" en esta Terminal`}
                        </p>
                        <p className="text-[10px] text-slate-500 font-medium">
                          {fixedTerminalBranch === branch 
                            ? 'La app iniciará siempre en esta sucursal fija en este navegador.'
                            : 'Sin sucursal fija, se asignará la última sucursal seleccionada o guardada previamente.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleTogglePinBranch}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer shrink-0 shadow-xs ${
                        fixedTerminalBranch === branch
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >
                      {fixedTerminalBranch === branch ? '🔓 Desfijar' : '📌 Fijar Sucursal Aquí'}
                    </button>
                  </div>

                  {/* Add New Branch Input */}
                  <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500">
                      Agregar Nueva Sucursal a la Lista
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newBranchInput}
                        onChange={(e) => setNewBranchInput(e.target.value.toUpperCase())}
                        placeholder="ej. SAN MARTIN, NEZA, PALOMAS..."
                        className="w-full text-xs font-bold uppercase border border-slate-300 rounded-lg p-2 bg-slate-50 text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddBranch();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleAddBranch()}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-2 rounded-lg transition shrink-0 shadow-sm cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </div>

                  {/* Registered Branches List / Chips */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500">
                      Sucursales Registradas (Haz clic para seleccionar o eliminar):
                    </label>
                    <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1 border border-slate-200 rounded-lg bg-white">
                      {branchesList.map((b) => {
                        const isActive = branch.toUpperCase() === b.toUpperCase();
                        return (
                          <div
                            key={b}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black transition border shadow-2xs ${
                              isActive
                                ? 'bg-indigo-600 text-white border-indigo-700'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setBranchInput(b);
                                onUpdateBranch(b);
                                addToast(`Sucursal activa: ${b}`, 'info');
                              }}
                              className="cursor-pointer truncate max-w-[120px]"
                              title={`Seleccionar ${b} como activa`}
                            >
                              {isActive ? '✓ ' : ''}{b}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteBranch(b);
                              }}
                              className={`p-0.5 rounded hover:bg-rose-500 hover:text-white transition cursor-pointer ${
                                isActive ? 'text-indigo-200' : 'text-slate-400'
                              }`}
                              title={`Eliminar sucursal ${b}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white rounded-lg p-2.5 border border-slate-150 flex items-center gap-2 text-[10px] shadow-3xs">
                    <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                    <div className="leading-tight font-medium text-slate-500">
                      <span className="font-bold text-slate-800">Conexión Segura Activa: </span>
                      Sincronizada con el sistema centralizado de OMEGA v2.4.0.
                    </div>
                  </div>
                </div>

                {/* CARD 2: ASOCIAR COLUMNA DE LÍMITES MÁXIMOS */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 shadow-3xs">
                  <h4 className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                    <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                    Columna de Límites Máximos
                  </h4>
                  <p className="text-[10px] text-slate-500 leading-normal font-medium">
                    Asocia manualmente qué columna de tu archivo de máximos corresponde a la sucursal activa actual (<span className="text-indigo-600 font-bold bg-indigo-50 px-1 py-0.2 rounded">{branch}</span>).
                  </p>

                  {detectedCols.length > 0 ? (
                    <div className="space-y-2.5">
                      <select
                        value={selectedCol}
                        onChange={(e) => {
                          const col = e.target.value;
                          setSelectedCol(col);
                          handleApplyColumnForBranch(col, branch);
                        }}
                        className="w-full text-xs border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold"
                      >
                        {detectedCols.map((col) => (
                          <option key={col} value={col}>
                            Columna: {col} {col.toUpperCase() === branch.toUpperCase() ? ' (Sugerida para esta sucursal)' : ''}
                          </option>
                        ))}
                      </select>
                      <div className="text-[9px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1 bg-white p-2 rounded-md border border-slate-100">
                        <span>Origen de datos:</span>
                        <span className="text-indigo-600">{loadedSourceType === 'excel' ? 'Excel Local' : 'GitHub Online'}</span>
                        <span className="text-slate-300">|</span>
                        <span>Columna activa:</span>
                        <span className="text-emerald-600 font-black">{selectedCol || '—'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-amber-50/55 border border-amber-100 text-amber-800 text-[10px] p-3 rounded-lg leading-normal font-medium space-y-2">
                      <p>⚠️ No se han cargado columnas de límites máximos en la sesión.</p>
                      <button
                        onClick={() => setActiveTab('max_converter')}
                        className="text-[9px] font-black uppercase text-indigo-600 hover:text-indigo-700 underline block cursor-pointer"
                      >
                        Ir al cargador / sincronizador de máximos &rarr;
                      </button>
                    </div>
                  )}
                </div>

                {/* CARD 3: SINCRONIZACIÓN DE MÁXIMOS DESDE GITHUB (Manual) */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 shadow-3xs">
                  <h4 className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-pulse" />
                    Actualización de Máximos (GitHub)
                  </h4>
                  <p className="text-[10px] text-slate-500 leading-normal font-medium">
                    Sincroniza y descarga al instante la lista más reciente de máximos desde el servidor de GitHub para la sucursal activa actual (<span className="text-indigo-600 font-bold bg-indigo-50 px-1.5 py-0.5 rounded">{branch}</span>).
                  </p>
                  <button
                    onClick={() => {
                      if (onSyncMaximosOnline) {
                        onSyncMaximosOnline();
                      } else {
                        alert('El servicio de sincronización no está inicializado.');
                      }
                    }}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black py-2.5 px-3 rounded-lg flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-xs transition duration-150 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sincronizar Máximos desde GitHub</span>
                  </button>
                  <div className="text-[9px] text-slate-400 font-medium leading-relaxed pt-0.5 border-t border-slate-100 mt-2">
                    💡 Ideal si el administrador subió una nueva lista de máximos y necesitas actualizar tu sucursal.
                  </div>
                </div>

                {/* CARD 4: SINCRONIZACIÓN DE PROVEEDORES DESDE GITHUB (Manual) */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 shadow-3xs">
                  <h4 className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-pulse" />
                    Sincronizar Proveedores y Existencias Externas (GitHub)
                  </h4>
                  <p className="text-[10px] text-slate-500 leading-normal font-medium">
                    Descarga las ofertas y existencias de inventario externo actualizadas de todos los proveedores desde el repositorio central de GitHub.
                  </p>
                  <button
                    onClick={() => {
                      if (onSyncProvidersOnline) {
                        onSyncProvidersOnline();
                      } else {
                        alert('El servicio de sincronización de proveedores no está inicializado.');
                      }
                    }}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black py-2.5 px-3 rounded-lg flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-xs transition duration-150 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sincronizar Proveedores desde GitHub</span>
                  </button>
                  <div className="text-[9px] text-slate-400 font-medium leading-relaxed pt-0.5 border-t border-slate-100 mt-2">
                    💡 Permite obtener precios actuales y ofertas de existencias externas para proponer el mejor proveedor.
                  </div>
                </div>

                {/* CARD 5: CARGADOR DE VENTAS HISTÓRICAS 2024 Y 2025 */}
                <HistoricalSalesImporter 
                  onAddToast={(msg, type) => addToast ? addToast(msg, type) : alert(msg)}
                  onAddLog={onAddLog}
                />
              </div>

              {/* COL 2: MATRIZ UNIFICADA DE CONFIGURACIÓN Y PERMISOS DE ACCESO (UNA SOLA LISTA MEJORADA) */}
              <div className="space-y-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 shadow-3xs">
                  <div className="border-b border-slate-200 pb-2">
                    <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Sliders className="w-4 h-4 text-[#002B99]" />
                      Matriz de Control GESTOR ELEVENTA v2.4.5
                    </h4>
                    <p className="text-[9.5px] text-slate-500 mt-0.5 font-medium leading-relaxed">
                      Una sola lista consolidada de reglas de negocio configurables y permisos asignados por rol del sistema.
                    </p>
                  </div>

                  {/* 1. SECCIÓN DE REGLAS DE NEGOCIO CONFIGURABLES (CONTROLES DINÁMICOS) */}
                  <div className="space-y-3">
                    <p className="text-[9px] font-black text-indigo-600 uppercase tracking-widest mb-1">🛠️ Reglas y Parámetros Activos en Sucursal</p>
                    
                    {/* Control Modo de Generación de Pedidos (2 Modos) */}
                    <div className="bg-gradient-to-r from-indigo-50 to-slate-50 p-3.5 rounded-xl border border-indigo-200 shadow-3xs space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-indigo-600" />
                          <p className="text-xs font-black text-slate-900 leading-tight">
                            Modo de Generación de Pedidos
                          </p>
                        </div>
                        <span className="text-[9px] bg-indigo-600 text-white font-extrabold px-2 py-0.5 rounded-full uppercase shadow-3xs">
                          {orderMode === 'VENTA_PERIODO' ? '⚡ MODO VENTA PERÍODO' : '📋 MODO TRADICIONAL'}
                        </span>
                      </div>
                      <p className="text-[9.5px] text-slate-600 leading-relaxed font-medium">
                        Selecciona cómo operarán las pestañas e interfaz de trabajo en esta sucursal:
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {/* Modo 1: Tradicional */}
                        <button
                          type="button"
                          onClick={() => {
                            if (onUpdateOrderMode) onUpdateOrderMode('TRADICIONAL');
                          }}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between space-y-1.5 ${
                            orderMode === 'TRADICIONAL'
                              ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
                              : 'bg-white/80 hover:bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-slate-800">Modo 1: Tradicional</span>
                            {orderMode === 'TRADICIONAL' && <CheckCircle className="w-4 h-4 text-indigo-600" />}
                          </div>
                          <p className="text-[9px] text-slate-500 font-medium leading-normal">
                            Todas las pestañas activas (Venta Período, Analizar, Sin Máximos, Carrito, Llegó, Pendientes, Ventas Duplicadas, Discrepancias, etc.).
                          </p>
                        </button>

                        {/* Modo 2: Venta Período / Fila por Fila */}
                        <button
                          type="button"
                          onClick={() => {
                            if (onUpdateOrderMode) onUpdateOrderMode('VENTA_PERIODO');
                          }}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between space-y-1.5 ${
                            orderMode === 'VENTA_PERIODO'
                              ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
                              : 'bg-white/80 hover:bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-slate-800">Modo 2: Venta Período (Fila por Fila)</span>
                            {orderMode === 'VENTA_PERIODO' && <CheckCircle className="w-4 h-4 text-indigo-600" />}
                          </div>
                          <p className="text-[9px] text-slate-500 font-medium leading-normal">
                            Solo 4 pestañas: Venta Período (Analizar sin Máximos), Carrito, Pendientes y Ventas Duplicadas. Pantalla limpia Fila por Fila.
                          </p>
                        </button>
                      </div>
                    </div>
                    
                    {/* Control 0: Límite de Historial de Ofertas de Proveedores (1, 2, 3, 4, 5, 6 Meses) */}
                    <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-3xs hover:border-indigo-300 transition-colors space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                          <p className="text-[11px] font-extrabold text-slate-800 leading-tight">
                            Límite de Historial de Ofertas (Antigüedad Máxima)
                          </p>
                        </div>
                        <span className="text-[8px] bg-indigo-100 text-indigo-800 font-extrabold px-2 py-0.5 rounded-full uppercase border border-indigo-200">
                          {historyMonths} {historyMonths === 1 ? 'MES' : 'MESES'} ({historyMonths * 30} DÍAS)
                        </span>
                      </div>
                      <p className="text-[9px] text-slate-500 leading-relaxed font-medium">
                        Define el rango máximo de antigüedad de las ofertas de proveedores que la aplicación procesará y mostrará. Las fechas anteriores al límite seleccionado serán descartadas automáticamente.
                      </p>
                      
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-1">
                        {[1, 2, 3, 4, 5, 6].map((m) => {
                          const isSelected = historyMonths === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                if (onUpdateHistoryMonths) {
                                  onUpdateHistoryMonths(m);
                                }
                              }}
                              className={`flex flex-col items-center justify-center p-1.5 rounded-lg border text-[10px] font-bold transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-indigo-600 text-white border-indigo-700 shadow-3xs scale-[1.02]'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {
                                    if (onUpdateHistoryMonths) {
                                      onUpdateHistoryMonths(m);
                                    }
                                  }}
                                  className="rounded text-indigo-600 focus:ring-indigo-500 h-3 w-3 border-slate-300 cursor-pointer"
                                />
                                <span className="font-black">{m} {m === 1 ? 'Mes' : 'Meses'}</span>
                              </div>
                              <span className={`text-[8px] mt-0.5 ${isSelected ? 'text-indigo-100 font-black' : 'text-slate-400'}`}>
                                {m * 30} días
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="text-[9px] font-medium text-slate-500 bg-indigo-50/60 p-1.5 rounded border border-indigo-100/80 flex items-center justify-between">
                        <span>
                          💡 <b>Filtro Activo:</b> Se procesarán únicamente ofertas desde <b>{historyMonths * 30} días atrás</b> hasta hoy.
                        </span>
                        <span className="font-extrabold text-indigo-700">
                          {historyMonths <= 2 ? '⚡ Filtro Reciente' : '📅 Historial Amplio'}
                        </span>
                      </div>
                    </div>

                    {/* Control 1: Bloquear amarillo/rojo */}
                    <div className="flex items-start gap-2.5 bg-white p-3 rounded-lg border border-slate-150 shadow-3xs hover:border-indigo-250 transition-colors">
                      <input
                        id="opt-blockAge"
                        type="checkbox"
                        checked={blockAge}
                        onChange={e => onUpdateBlockAge(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4 border-slate-300 mt-0.5 cursor-pointer"
                      />
                      <label htmlFor="opt-blockAge" className="flex-1 cursor-pointer select-none">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-extrabold text-slate-800 leading-tight">Bloquear amarillo/rojo</p>
                          <span className="text-[8px] bg-indigo-50 text-indigo-700 font-extrabold px-1.5 py-0.2 rounded uppercase">SÓLO ADMIN/SUPER</span>
                        </div>
                        <p className="text-[9px] text-slate-500 leading-relaxed font-medium mt-0.5">
                          Protege el inventario mermable bloqueando compras de productos con semáforo amarillo (6 meses) o rojo (11 meses) de antigüedad.
                        </p>
                      </label>
                    </div>

                    {/* Control 2: Ocultar llego/no venta */}
                    <div className="flex items-start gap-2.5 bg-white p-3 rounded-lg border border-slate-150 shadow-3xs hover:border-indigo-250 transition-colors">
                      <input
                        id="opt-hideArr"
                        type="checkbox"
                        checked={hideArr}
                        onChange={e => onUpdateHideArr(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4 border-slate-300 mt-0.5 cursor-pointer"
                      />
                      <label htmlFor="opt-hideArr" className="flex-1 cursor-pointer select-none">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-extrabold text-slate-800 leading-tight">Ocultar llegó / no venta</p>
                          <span className="text-[8px] bg-slate-100 text-slate-600 font-extrabold px-1.5 py-0.2 rounded uppercase">TODOS LOS ROLES</span>
                        </div>
                        <p className="text-[9px] text-slate-500 leading-relaxed font-medium mt-0.5">
                          Filtra y remueve automáticamente de la vista principal aquellos artículos marcados que ya ingresaron o definidos como "No venta".
                        </p>
                      </label>
                    </div>

                    {/* Control 3: Usar máximo de inventario */}
                    <div className="flex items-start gap-2.5 bg-white p-3 rounded-lg border border-slate-150 shadow-3xs hover:border-indigo-250 transition-colors">
                      <input
                        id="opt-useInventoryMax"
                        type="checkbox"
                        checked={useInventoryMax}
                        onChange={e => onUpdateUseInventoryMax(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4 border-slate-300 mt-0.5 cursor-pointer"
                      />
                      <label htmlFor="opt-useInventoryMax" className="flex-1 cursor-pointer select-none">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-extrabold text-slate-800 leading-tight">Usar máximo del inventario</p>
                          <span className="text-[8px] bg-indigo-50 text-indigo-700 font-extrabold px-1.5 py-0.2 rounded uppercase">SÓLO ADMIN/SUPER</span>
                        </div>
                        <p className="text-[9px] text-slate-500 leading-relaxed font-medium mt-0.5">
                          Fuerza al algoritmo del generador inteligente de pedidos a apegarse al límite de inventario máximo en vez de la demanda proyectada.
                        </p>
                      </label>
                    </div>

                    {/* Control 4: Retener y destacar en Azul Cielo productos con Venta e Inventario Igual */}
                    <div className="flex items-start gap-2.5 bg-sky-50/50 p-3 rounded-lg border border-sky-200 shadow-3xs hover:border-sky-350 transition-colors">
                      <input
                        id="opt-flagEqualInvSales"
                        type="checkbox"
                        checked={flagEqualInvSales}
                        onChange={e => onUpdateFlagEqualInvSales && onUpdateFlagEqualInvSales(e.target.checked)}
                        className="rounded text-sky-600 focus:ring-sky-500 h-4 w-4 border-slate-300 mt-0.5 cursor-pointer"
                      />
                      <label htmlFor="opt-flagEqualInvSales" className="flex-1 cursor-pointer select-none">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-black text-sky-900 leading-tight flex items-center gap-1">
                            <span>Retener en Pendientes y destacar en Azul Cielo (Venta e Inv. Igual)</span>
                          </p>
                          <span className="text-[8px] bg-sky-100 text-sky-800 font-extrabold px-1.5 py-0.2 rounded uppercase">ACTIVADO (POR DEFECTO)</span>
                        </div>
                        <p className="text-[9px] text-sky-800/90 leading-relaxed font-medium mt-0.5">
                          Si un producto pedido vendió en el período y terminó con el mismo inventario final (ej. 3 pz ➔ 3 pz), se colorea en Azul Cielo y se retiene en Pendientes para alertar necesidad de ajustar el Máximo y prevenir desabasto.
                        </p>
                      </label>
                    </div>

                    {/* Control 5: Modo Simplificado al Cerrar Pedido */}
                    <div className="flex items-start gap-2.5 bg-indigo-50/50 p-3 rounded-lg border border-indigo-200 shadow-3xs hover:border-indigo-300 transition-colors">
                      <input
                        id="opt-simplifyNextCycleMode"
                        type="checkbox"
                        checked={simplifyNextCycleMode}
                        onChange={e => onUpdateSimplifyNextCycleMode && onUpdateSimplifyNextCycleMode(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4 border-slate-300 mt-0.5 cursor-pointer"
                      />
                      <label htmlFor="opt-simplifyNextCycleMode" className="flex-1 cursor-pointer select-none">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-black text-indigo-950 leading-tight">
                            Modo Simplificado al Cerrar Pedido (Solo mostrar 'Cargar Inventario Nuevo')
                          </p>
                          <span className="text-[8px] bg-indigo-100 text-indigo-800 font-extrabold px-1.5 py-0.2 rounded uppercase">SÓLO MOSTRAR 'CARGAR INVENTARIO'</span>
                        </div>
                        <p className="text-[9px] text-indigo-800/90 leading-relaxed font-medium mt-0.5">
                          Oculta botones secundarios (Reabrir Pedido, Iniciar sin Archivo, Reabrir JSON) al cerrar el pedido para que el personal de la sucursal solo vea el botón principal para cargar el nuevo inventario físico.
                        </p>
                      </label>
                    </div>
                  </div>

                  {/* 2. TABLA EXPOSITIVA Y CONSOLIDADA DE CAPACIDADES POR ROL (VALUE ADD) */}
                  <div className="pt-2 border-t border-slate-200">
                    <p className="text-[9px] font-black text-indigo-600 uppercase tracking-widest mb-2 flex items-center justify-between">
                      <span>👥 Matriz de Permisos y Autorizaciones</span>
                      <span className="text-slate-400 font-bold lowercase">quién puede ver y realizar cada acción</span>
                    </p>

                    <div className="overflow-hidden rounded-lg border border-slate-150 bg-white shadow-3xs">
                      <table className="w-full text-left border-collapse text-[10px]">
                        <thead>
                          <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-black uppercase text-[8.5px] tracking-wider">
                            <th className="p-2 w-1/2">Acción / Módulo</th>
                            <th className="p-2 text-center text-rose-700 bg-rose-50/20">Adm</th>
                            <th className="p-2 text-center text-amber-700 bg-amber-50/20">Sup</th>
                            <th className="p-2 text-center text-emerald-700 bg-emerald-50/20">Aux</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-semibold text-slate-700 text-[9.5px]">
                          <tr className="hover:bg-slate-50/40">
                            <td className="p-2">
                              <span className="font-bold block text-slate-800">Cargar Catálogo Base, Ventas e Inventario Actual (Excel)</span>
                              <span className="text-[8.5px] text-slate-400 font-medium block">Importar archivos de ciclo para conciliación</span>
                            </td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-slate-300 font-bold text-xs">—</td>
                          </tr>
                          <tr className="hover:bg-slate-50/40">
                            <td className="p-2">
                              <span className="font-bold block text-slate-800">Modificación de Pedido Manual (Carrito)</span>
                              <span className="text-[8.5px] text-slate-400 font-medium block">Confirmar cantidades para compra final</span>
                            </td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                          </tr>
                          <tr className="hover:bg-slate-50/40">
                            <td className="p-2">
                              <span className="font-bold block text-slate-800">Sincronizar Parámetros Centrales (GitHub)</span>
                              <span className="text-[8.5px] text-slate-400 font-medium block">Bajar límites de sucursales y ofertas de proveedores</span>
                            </td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-slate-300 font-bold text-xs">—</td>
                          </tr>
                          <tr className="hover:bg-slate-50/40">
                            <td className="p-2">
                              <span className="font-bold block text-slate-800">Ver Precios de Costo y Totales de Compra</span>
                              <span className="text-[8.5px] text-slate-400 font-medium block">Acceso a subtotal (Pzs × Costo +6% recargo)</span>
                            </td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-slate-300 font-bold text-xs">—</td>
                            <td className="p-2 text-center text-slate-300 font-bold text-xs">—</td>
                          </tr>
                          <tr className="hover:bg-slate-50/40">
                            <td className="p-2">
                              <span className="font-bold block text-slate-800">Administración de Usuarios y Centralización</span>
                              <span className="text-[8.5px] text-slate-400 font-medium block">Crear, editar roles, contraseñas y permisos</span>
                            </td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-slate-300 font-bold text-xs">—</td>
                            <td className="p-2 text-center text-slate-300 font-bold text-xs">—</td>
                          </tr>
                          <tr className="hover:bg-slate-50/40">
                            <td className="p-2">
                              <span className="font-bold block text-slate-800">Ver Historial de Kárdex y Bitácora de Auditoría</span>
                              <span className="text-[8.5px] text-slate-400 font-medium block">Ver y depurar transacciones y movimientos</span>
                            </td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                          </tr>
                          <tr className="hover:bg-slate-50/40">
                            <td className="p-2">
                              <span className="font-bold block text-slate-800">Exportar / Importar Respaldos Críticos JSON</span>
                              <span className="text-[8.5px] text-slate-400 font-medium block">Respaldar estado total para emergencias</span>
                            </td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                          </tr>
                          <tr className="hover:bg-slate-50/40">
                            <td className="p-2">
                              <span className="font-bold block text-slate-800">Imprimir Guía de Conteo Físico y Resúmenes</span>
                              <span className="text-[8.5px] text-slate-400 font-medium block">Listas rápidas para conteo en estanterías</span>
                            </td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                            <td className="p-2 text-center text-emerald-600 font-extrabold text-xs">✓</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* INDICADOR RESUMEN DE ROL ACTIVO */}
                  <div className="bg-indigo-50/70 border border-indigo-150 p-3 rounded-lg text-[10px]">
                    <p className="font-extrabold text-indigo-950 uppercase tracking-wide flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                      Tu Acceso Actual: <span className="text-indigo-700 font-black">
                        {currentUser?.role === 'admin' ? 'ADMINISTRADOR' : currentUser?.role === 'supervisor' ? 'SUPERVISOR' : 'AUXILIAR / FARMACÉUTICO'}
                      </span>
                    </p>
                    <p className="text-slate-500 font-medium mt-1 leading-normal">
                      {currentUser?.role === 'admin' 
                        ? 'Tienes privilegios completos de administrador. Puedes configurar reglas globales de negocio, mapear límites de cualquier sucursal y administrar la bitácora de auditoría.' 
                        : currentUser?.role === 'supervisor'
                        ? 'Tienes privilegios de supervisor de turno. Puedes cargar catálogos base, modificar pedidos manuales, resolver discrepancias y ver bitácoras.'
                        : 'Tienes privilegios de auxiliar de farmacia. Tu interfaz está optimizada para el descanso visual y lectura fácil con textos ampliados. Las funciones de costo y configuraciones centrales están resguardadas por contraseña.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: COLUMN VISIBILITY & ROLE PERMISSIONS */}
        {activeTab === 'col_vis' && (
          <div className="max-w-5xl mx-auto animate-fadeIn space-y-5">
            {/* Header */}
            <div className="border-b pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-slate-800 flex items-center gap-2 text-sm uppercase tracking-wider">
                  <SlidersHorizontal className="w-5 h-5 text-amber-600" />
                  Gestor de Visibilidad y Permisos de Columnas por Rol
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Configure de forma independiente qué información, columnas del catálogo principal y campos del Buscador Popup (F3) puede visualizar cada rol en la sucursal.
                </p>
              </div>

              {/* Role Switcher Tabs */}
              <div className="flex bg-slate-200/80 p-1 rounded-xl gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedConfigRole('auxiliar')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition flex items-center gap-1.5 cursor-pointer ${
                    selectedConfigRole === 'auxiliar'
                      ? 'bg-emerald-600 text-white shadow-3xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>👥 Role: Auxiliar / Usuario</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedConfigRole('admin')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition flex items-center gap-1.5 cursor-pointer ${
                    selectedConfigRole === 'admin'
                      ? 'bg-indigo-600 text-white shadow-3xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>🛡️ Role: Administrador</span>
                </button>
              </div>
            </div>

            {/* Active Config Banner & Preset Actions */}
            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl font-black text-white shrink-0 ${
                  selectedConfigRole === 'auxiliar' ? 'bg-emerald-600' : 'bg-indigo-600'
                }`}>
                  {selectedConfigRole === 'auxiliar' ? <User className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-xs flex items-center gap-2">
                    <span>Editando Permisos para:</span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase text-white ${
                      selectedConfigRole === 'auxiliar' ? 'bg-emerald-600' : 'bg-indigo-600'
                    }`}>
                      {selectedConfigRole === 'auxiliar' ? 'Auxiliares y Farmacéuticos' : 'Administradores y Supervisores'}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    Los cambios guardados se aplicarán automáticamente a los usuarios registrados bajo el rol <b>{selectedConfigRole === 'auxiliar' ? 'Auxiliar / Farmacéutico' : 'Administrador / Supervisor'}</b>.
                  </p>
                </div>
              </div>

              {/* Preset Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    const allTrueCol: ColumnVisibilityConfig = {
                      teorico: true,
                      invAnt: true,
                      dif: true,
                      coverage: true,
                      days: true,
                      cycle: true,
                      price: true,
                      dept: true,
                      fecha: true,
                      status: true,
                      max: true,
                      subtotal: true,
                      prov: true,
                      sugerido: true,
                      sugerido2: true,
                      vend: true,
                      inv: true,
                      discrepancyTeorico: true,
                    };
                    const allTruePop: PopupColumnVisibilityConfig = {
                      status: true,
                      code: true,
                      desc: true,
                      stock: true,
                      vend: true,
                      prov: true,
                      sugerido: true,
                      pedido: true,
                      action: true,
                    };
                    if (selectedConfigRole === 'auxiliar') {
                      onUpdateColVisAuxiliar(allTrueCol);
                      onUpdatePopupColVisAuxiliar(allTruePop);
                    } else {
                      onUpdateColVisAdmin(allTrueCol);
                      onUpdatePopupColVisAdmin(allTruePop);
                    }
                    addToast('Se habilitaron todas las columnas para ' + selectedConfigRole, 'info');
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-extrabold text-[11px] rounded-xl transition cursor-pointer shadow-3xs flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Mostrar Todo</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const activeCol = selectedConfigRole === 'auxiliar' ? colVisAuxiliar : colVisAdmin;
                    const updatedCol = {
                      ...activeCol,
                      teorico: false,
                      discrepancyTeorico: false,
                      subtotal: false,
                      price: false,
                    };
                    if (selectedConfigRole === 'auxiliar') {
                      onUpdateColVisAuxiliar(updatedCol);
                    } else {
                      onUpdateColVisAdmin(updatedCol);
                    }
                    addToast('Ocultados teóricos y precios de costo para ' + selectedConfigRole, 'info');
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-extrabold text-[11px] rounded-xl transition cursor-pointer shadow-3xs flex items-center gap-1"
                >
                  <EyeOff className="w-3.5 h-3.5 text-rose-600" />
                  <span>Ocultar Sensibles</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (selectedConfigRole === 'auxiliar') {
                      onUpdateColVisAuxiliar({
                        ...DEFAULT_COLUMN_VISIBILITY,
                        teorico: false,
                        discrepancyTeorico: false,
                      });
                      onUpdatePopupColVisAuxiliar(DEFAULT_POPUP_COLUMN_VISIBILITY);
                    } else {
                      onUpdateColVisAdmin(DEFAULT_COLUMN_VISIBILITY);
                      onUpdatePopupColVisAdmin(DEFAULT_POPUP_COLUMN_VISIBILITY);
                    }
                    addToast('Configuración restablecida a valores predeterminados', 'success');
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-extrabold text-[11px] rounded-xl transition cursor-pointer shadow-3xs flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                  <span>Restablecer</span>
                </button>
              </div>
            </div>

            {/* SECTION 1: TABLA PRINCIPAL DE PEDIDOS Y DISCREPANCIAS */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-3xs">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-2 border-b border-slate-150 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                  1. Visibilidad de Columnas en Tabla Principal de Pedidos y Discrepancias
                </span>
                <span className="text-[10px] text-slate-500 font-extrabold">
                  {selectedConfigRole === 'auxiliar' ? 'Modo Auxiliar' : 'Modo Administrador'}
                </span>
              </h4>

              {(() => {
                const targetColVis = selectedConfigRole === 'auxiliar' ? colVisAuxiliar : colVisAdmin;
                const updateFn = selectedConfigRole === 'auxiliar' ? onUpdateColVisAuxiliar : onUpdateColVisAdmin;

                const colItems = [
                  { key: 'teorico', label: '📐 Columna "TEÓRICO"', desc: 'Calcula (Inv. Ant - Ventas) en la tabla principal' },
                  { key: 'discrepancyTeorico', label: '⚠️ "TEÓRICO" en Discrepancias', desc: 'Muestra columna Teórico en panel de discrepancias' },
                  { key: 'invAnt', label: '📦 Inv. Anterior (INV ANT)', desc: 'Inventario de ciclo del periodo anterior' },
                  { key: 'dif', label: '⚖️ Diferencia (DIF)', desc: 'Diferencia de piezas respecto a teórico' },
                  { key: 'coverage', label: '📊 Cobertura (Cob. meses)', desc: 'Suficiencia estimada de stock en meses' },
                  { key: 'cycle', label: '🔄 Ciclos y Días', desc: 'Indicadores de rotación y antigüedad' },
                  { key: 'subtotal', label: '💰 Subtotal ($ Pzs × Costo)', desc: 'Monto acumulado con recargo +6%' },
                  { key: 'price', label: '🏷️ Precio de Venta', desc: 'Precio al público registrado' },
                  { key: 'prov', label: '🏢 Proveedor / Oferta', desc: 'Badges de distribuidores y mejor precio' },
                  { key: 'status', label: '🚦 Estado / Semáforo', desc: 'Indicador visual de estatus de producto' },
                  { key: 'max', label: '📈 Límite Máximo', desc: 'Límite de inventario asignado a la sucursal' },
                  { key: 'sugerido', label: '🎯 Sugerido 1', desc: 'Piezas sugeridas por algoritmo OMEGA' },
                  { key: 'sugerido2', label: '🎯 Sugerido 2 (10D)', desc: 'Sugerido algorítmico a 10 días de inventario' },
                  { key: 'vend', label: '📊 Ventas Periodo', desc: 'Piezas vendidas en el historial' },
                  { key: 'inv', label: '📦 Inventario Físico', desc: 'Inventario físico capturado o actual' },
                  { key: 'vtaMensual', label: '📊 Venta Mensual (JSONs)', desc: 'Piezas promedio vendidas por mes según archivos JSON de ventas' },
                  { key: 'dept', label: '🏷️ Departamento', desc: 'Categoría o departamento del producto' },
                  { key: 'fecha', label: '📅 Fecha Oferta', desc: 'Fecha de recepción u oferta activa' },
                ];

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {colItems.map((item) => {
                      const isVisible = targetColVis[item.key as keyof ColumnVisibilityConfig];
                      return (
                        <div
                          key={item.key}
                          className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${
                            isVisible ? 'bg-emerald-50/70 border-emerald-300' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="pr-1">
                            <span className="font-extrabold text-slate-900 text-xs block">
                              {item.label}
                            </span>
                            <p className="text-[9.5px] text-slate-500 mt-0.5 leading-tight">
                              {item.desc}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              updateFn({
                                ...targetColVis,
                                [item.key]: !isVisible,
                                ...(item.key === 'cycle' ? { days: !isVisible } : {})
                              });
                            }}
                            className={`px-3 py-1 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                              isVisible ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            }`}
                          >
                            {isVisible ? '✓ VISIBLE' : '✕ OCULTO'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* SECTION 2: BUSCADOR POPUP (F3 / CTRL+F) */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-3xs">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-2 border-b border-slate-150 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-amber-600" />
                  2. Visibilidad de Campos en Buscador Popup (F3 / Ctrl+F)
                </span>
                <span className="text-[10px] text-slate-500 font-extrabold">
                  {selectedConfigRole === 'auxiliar' ? 'Modo Auxiliar' : 'Modo Administrador'}
                </span>
              </h4>

              {(() => {
                const targetPopupColVis = selectedConfigRole === 'auxiliar' ? popupColVisAuxiliar : popupColVisAdmin;
                const updatePopupFn = selectedConfigRole === 'auxiliar' ? onUpdatePopupColVisAuxiliar : onUpdatePopupColVisAdmin;

                const popupItems = [
                  { key: 'code', label: '🔢 Código de Barras', desc: 'Código de producto en lista popup' },
                  { key: 'desc', label: '📝 Descripción / Nombre', desc: 'Nombre y presentación del artículo' },
                  { key: 'prov', label: '🏢 Proveedor y Precio', desc: 'Badges de distribuidor y costo oferta' },
                  { key: 'sugerido', label: '🎯 Sugerido AutoPedido', desc: 'Columna de sugerido algorítmico' },
                  { key: 'vend', label: '📊 Ventas Periodo', desc: 'Historial de piezas vendidas en F3' },
                  { key: 'stock', label: '📦 Stock / Inventario', desc: 'Piezas en inventario dentro de popup' },
                  { key: 'pedido', label: '🛒 Campo Pedido Manual', desc: 'Input de captura de cantidad deseada' },
                  { key: 'status', label: '🚦 Estado / Cubito Origen', desc: 'Badge de catálogo (Azul/Naranja)' },
                  { key: 'action', label: '⚡ Botón de Acción', desc: 'Botón para agregar o confirmar item' },
                ];

                return (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {popupItems.map((item) => {
                      const isVisible = targetPopupColVis[item.key as keyof PopupColumnVisibilityConfig];
                      return (
                        <div
                          key={item.key}
                          className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${
                            isVisible ? 'bg-amber-50/70 border-amber-300' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="pr-1">
                            <span className="font-extrabold text-slate-900 text-xs block">
                              {item.label}
                            </span>
                            <p className="text-[9.5px] text-slate-500 mt-0.5 leading-tight">
                              {item.desc}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              updatePopupFn({
                                ...targetPopupColVis,
                                [item.key]: !isVisible,
                              });
                            }}
                            className={`px-3 py-1 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                              isVisible ? 'bg-amber-600 text-white' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            }`}
                          >
                            {isVisible ? '✓ VISIBLE' : '✕ OCULTO'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* TAB 5.8: GOOGLE SHEETS DOWNLOAD SECTION */}
        {activeTab === 'google_sheets' && (
          <div className="animate-fadeIn">
            <GoogleSheetsDownloadSection addToast={addToast} />
          </div>
        )}

        {/* TAB 6: JSON RESPALDO Y SIMULACION DE PRUEBAS */}
        {activeTab === 'backup' && (
          <div className="max-w-4xl mx-auto animate-fadeIn space-y-6">
            <div className="border-b pb-3 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-800 flex items-center gap-1.5 text-xs uppercase tracking-wider">
                  <Database className="w-4 h-4 text-indigo-600" />
                  Centro de Respaldos, Pruebas y Simulación JSON
                </h3>
                <p className="text-[10px] text-slate-500 font-medium">Exporta tu pedido completo para evitar pérdidas de datos o simula historiales ficticios para testear el sistema.</p>
              </div>
            </div>

            {backupStatus && (
              <div className={`p-4 rounded-xl border flex items-start gap-3 animate-scaleUp ${
                backupStatus.type === 'success' 
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800' 
                  : 'bg-rose-50/70 border-rose-200 text-rose-800'
              }`}>
                <CheckCircle className={`w-5 h-5 shrink-0 ${backupStatus.type === 'success' ? 'text-emerald-600' : 'text-rose-600'}`} />
                <div className="text-xs font-semibold leading-relaxed">
                  {backupStatus.text}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* COL 1: EXPORT / IMPORT BACKUP */}
              <div className="space-y-4">
                {/* EXPORT SECTION */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-3xs hover:shadow-2xs transition">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                      <Download className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                        Exportar Respaldo Local (JSON)
                      </h4>
                      <p className="text-[10px] text-slate-400 font-medium font-bold">Descarga todo el estado de tu pedido activo en un archivo JSON.</p>
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-600 leading-normal font-medium">
                    Guarda de forma segura tu carrito de compras manual, cantidades anotadas, productos comprometidos, bitácora del sistema y configuraciones activas. Puedes volver a cargarlo en cualquier momento.
                  </p>

                  <button
                    onClick={handleExportBackupJSON}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Descargar Respaldo JSON 📥</span>
                  </button>
                </div>

                {/* IMPORT SECTION - Only for Admin */}
                {currentUser?.role === 'admin' ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-3xs hover:shadow-2xs transition">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                        <UploadCloud className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                          Cargar Respaldo Guardado (JSON)
                        </h4>
                        <p className="text-[10px] text-slate-400 font-medium font-bold">Restaura un archivo de pedido JSON previamente descargado.</p>
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-600 leading-normal font-medium">
                      Selecciona tu archivo `.json` de respaldo. Al cargarlo, se sobrescribirá tu estado actual de carrito, pedidos pendientes y logs de bitácora con los datos contenidos en el respaldo.
                    </p>

                    <label className="w-full border-2 border-dashed border-slate-300 hover:border-indigo-500 hover:bg-slate-50/50 rounded-xl p-6 flex flex-col items-center justify-center gap-2 transition cursor-pointer text-center">
                      <UploadCloud className="w-8 h-8 text-slate-400 animate-bounce" />
                      <span className="text-xs font-bold text-slate-700">Haz clic para seleccionar archivo de respaldo</span>
                      <span className="text-[9px] text-slate-400 uppercase tracking-widest font-black">Solo archivos .json de OMEGA</span>
                      <input 
                        type="file" 
                        accept=".json" 
                        onChange={handleImportBackupJSON} 
                        className="hidden" 
                      />
                    </label>
                  </div>
                ) : (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 text-[10.5px] text-amber-900 space-y-1">
                    <p className="font-extrabold flex items-center gap-1 text-amber-900">
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                      Herramienta de Restauración JSON Restringida
                    </p>
                    <p className="text-[9.5px] text-amber-800 font-medium">
                      La restauración e importación directa de respaldos JSON alteran la base de datos operativa y están reservadas exclusivamente para el Administrador (Modo Dev).
                    </p>
                  </div>
                )}
              </div>

              {/* COL 2: FICTITIOUS HISTORY SIMULATION - Only for Admin */}
              {currentUser?.role === 'admin' ? (
                <div className="space-y-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 shadow-3xs">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
                        <Sliders className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                          Pruebas de Simulación e Historial Ficticio
                        </h4>
                        <p className="text-[10px] text-slate-400 font-medium font-bold uppercase tracking-wider">Módulo de Integración de Testeo rápido</p>
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-600 leading-normal font-medium">
                      ¿Quieres testear cómo reacciona el sistema ante un flujo de trabajo típico? Haz clic abajo para rellenar instantáneamente el pedido con un historial de simulaciones completo.
                    </p>

                    <div className="bg-white rounded-xl p-3 border border-slate-150 space-y-2 text-[10.5px]">
                      <div className="flex items-center gap-1.5 font-bold text-slate-700">
                        <CheckCircle className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Qué incluye la simulación:</span>
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-500 font-medium text-[10px]">
                        <li><b>3 Códigos</b> cargados en el carrito activo con semáforos y orígenes diversos.</li>
                        <li><b>2 Productos Pendientes comprometidos</b> registrados por diferentes auxiliares.</li>
                        <li><b>Bitácora con 6 logs históricos</b> realistas de transacciones ficticias.</li>
                        <li>Sucursal cambiada automáticamente a <b>MOR</b> para simulación.</li>
                      </ul>
                    </div>

                    <button
                      onClick={handleGenerateFictitiousHistory}
                      className="w-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-black py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                    >
                      <Sliders className="w-4 h-4" />
                      <span>Generar Historial Ficticio y Pedido 🧪</span>
                    </button>
                  </div>

                  <div className="bg-white rounded-xl p-4 border border-slate-200 text-[10px] text-slate-500 leading-normal font-medium space-y-1.5">
                    <p className="font-extrabold text-slate-700 uppercase tracking-wider">💡 Recomendación para Pruebas:</p>
                    <p>
                      Puedes usar el generador ficticio para simular un turno, hacer cambios adicionales en la tabla principal de OMEGA, exportar el archivo JSON como respaldo, y luego cargarlo de nuevo para verificar el correcto funcionamiento de la persistencia persistente de OMEGA CORE.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2 text-slate-700 font-bold text-xs">
                    <Shield className="w-4 h-4 text-indigo-600" />
                    <span>Resumen de Seguridad de la Sucursal ({branch})</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed font-medium">
                    Como Supervisor de Operaciones, dispones de acceso para descargar copias de respaldo JSON en cualquier momento. Los módulos de prueba y simulación están inactivos para proteger la integridad operativa de la farmacia.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Switch user password dialog */}
      {showLoginModal && selectedUserToLogin && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[99999] animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-slate-200 animate-scaleUp">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2 mb-2">
              <Shield className="w-5 h-5 text-indigo-600" />
              Autenticación Requerida
            </h3>
            <p className="text-xs text-zinc-600 mb-4">
              Ingresa la contraseña para iniciar sesión como <b className="text-zinc-900">@{selectedUserToLogin.username}</b> ({selectedUserToLogin.fullName}).
            </p>
            <form onSubmit={handleLoginSubmit}>
              <div className="mb-4">
                <input
                  type="password"
                  placeholder="Contraseña del rol"
                  value={passwordInput}
                  onChange={e => setPasswordInput(e.target.value)}
                  className="w-full border border-zinc-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-indigo-500 bg-zinc-50 text-zinc-800"
                  autoFocus
                  required
                />
              </div>
              {loginError && (
                <p className="text-rose-600 text-[11px] mb-4 bg-rose-50 border border-rose-100 p-2 rounded-lg font-medium">
                  {loginError}
                </p>
              )}
              <div className="flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setShowLoginModal(false)}
                  className="border border-zinc-300 text-zinc-600 hover:bg-zinc-100 text-xs px-4 py-2 rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-5 py-2 rounded-xl font-bold transition cursor-pointer"
                >
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL SCREEN ROLES & PERMISSIONS MODAL POPUP */}
      {showFullRolesModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-[99999] animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-5xl w-full max-h-[92vh] overflow-y-auto p-6 md:p-8 text-white shadow-2xl space-y-6 animate-scaleUp">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-800 pb-5">
              <div className="space-y-1">
                <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 font-black text-[10px] px-3 py-1 rounded-full uppercase tracking-wider">
                  Matriz de Control Centralizada
                </span>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <Shield className="w-6 h-6 text-amber-400" />
                  <span>Configuración de Roles y Permisos (3 Niveles)</span>
                </h2>
                <p className="text-xs text-slate-400 font-medium">
                  Reorganización completa de permisos por perfiles de la farmacia OMEGA.
                </p>
              </div>

              <button
                onClick={() => setShowFullRolesModal(false)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition cursor-pointer font-extrabold text-sm"
              >
                ✕ Cerrar
              </button>
            </div>

            {/* 3 Level Roles Grid in Modal */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* LEVEL 1: AUXILIAR */}
              <div className="bg-slate-800/80 rounded-2xl p-5 border border-emerald-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-black text-[10px] px-2.5 py-0.5 rounded-full uppercase">
                    1. AUXILIAR (Empleado)
                  </span>
                  <User className="w-4 h-4 text-emerald-400" />
                </div>
                <h4 className="text-xs font-black text-white">Flujo Operativo Exclusivo</h4>
                <p className="text-[10px] text-slate-300 font-medium">
                  Acceso directo a subida de .xlsx, tabla de productos, edición manual de pedido, carrito y exportación final.
                </p>
                <div className="bg-emerald-950/40 p-2.5 rounded-xl border border-emerald-800/50 text-[9.5px] text-emerald-200 space-y-1">
                  <p className="font-extrabold uppercase text-[8.5px] text-emerald-400">Acceso Habilitado:</p>
                  <p>✓ Cargar .xlsx Paso 1 y Paso 2</p>
                  <p>✓ Modificar Pedido y Recuento Físico</p>
                  <p>✓ Subir Pedido / Exportar Excel & Sheets</p>
                  <p>✓ Ver Historial / Pendientes / Llegó</p>
                </div>
                <div className="bg-rose-950/40 p-2.5 rounded-xl border border-rose-800/50 text-[9.5px] text-rose-300">
                  <p className="font-extrabold uppercase text-[8.5px] text-rose-400">Oculto Estrictamente:</p>
                  <p>❌ Botones de Mantenimiento, Menú Control, Costos y Parámetros.</p>
                </div>
              </div>

              {/* LEVEL 2: SUPERVISOR */}
              <div className="bg-slate-800/80 rounded-2xl p-5 border border-sky-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="bg-sky-500/20 text-sky-300 border border-sky-500/40 font-black text-[10px] px-2.5 py-0.5 rounded-full uppercase">
                    2. SUPERVISOR (Operación)
                  </span>
                  <Shield className="w-4 h-4 text-sky-400" />
                </div>
                <h4 className="text-xs font-black text-white">Operación Completa Sucursal</h4>
                <p className="text-[10px] text-slate-300 font-medium">
                  Gestión integral de la farmacia, costos (+6%), márgenes, reportes, KPIs y configuración global.
                </p>
                <div className="bg-sky-950/40 p-2.5 rounded-xl border border-sky-800/50 text-[9.5px] text-sky-200 space-y-1">
                  <p className="font-extrabold uppercase text-[8.5px] text-sky-400">Acceso Habilitado:</p>
                  <p>✓ Operación completa + Costos +6%</p>
                  <p>✓ Análisis KPIs, Kárdex e Historial</p>
                  <p>✓ Menú Control y Visibilidad Columnas</p>
                  <p>✓ Sincronización GitHub y Reabrir Pedido</p>
                </div>
                <div className="bg-amber-950/40 p-2.5 rounded-xl border border-amber-800/50 text-[9.5px] text-amber-300">
                  <p className="font-extrabold uppercase text-[8.5px] text-amber-400">Oculto Estrictamente:</p>
                  <p>❌ Restaurador de JSON, Borrado de DB y Herramientas Dev.</p>
                </div>
              </div>

              {/* LEVEL 3: ADMINISTRADOR */}
              <div className="bg-slate-800/80 rounded-2xl p-5 border border-purple-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="bg-purple-500/20 text-purple-300 border border-purple-500/40 font-black text-[10px] px-2.5 py-0.5 rounded-full uppercase">
                    3. ADMINISTRADOR (Dev)
                  </span>
                  <Sliders className="w-4 h-4 text-purple-400" />
                </div>
                <h4 className="text-xs font-black text-white">Acceso Total Modo Dev</h4>
                <p className="text-[10px] text-slate-300 font-medium">
                  Control técnico absoluto de la aplicación web, depuración, usuarios y pruebas del frontend.
                </p>
                <div className="bg-purple-950/40 p-2.5 rounded-xl border border-purple-800/50 text-[9.5px] text-purple-200 space-y-1">
                  <p className="font-extrabold uppercase text-[8.5px] text-purple-400">Acceso Total:</p>
                  <p>✓ Restaurador / Importador de JSON</p>
                  <p>✓ Borrado de Memoria DB / Reset</p>
                  <p>✓ Simulación de Historial Ficticio</p>
                  <p>✓ Gestión Total de Cuentas y Parámetros</p>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="flex items-center justify-end border-t border-slate-800 pt-4">
              <button
                onClick={() => setShowFullRolesModal(false)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs px-6 py-2.5 rounded-xl transition cursor-pointer shadow-md"
              >
                Entendido, Continuar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
