import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { PendingItem, KardexItem, RowData } from '../types';

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.file');

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initSheetsAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const signInWithGoogleSheets = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se pudo obtener el Token de acceso de Google');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Error al iniciar sesión con Google:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getSheetsAccessToken = (): string | null => {
  return cachedAccessToken;
};

export interface ExportToSheetsParams {
  sucursal: string;
  cart: RowData[];
  pendingList: PendingItem[];
  kardexList: KardexItem[];
  fullCatalog: RowData[];
  allSucursales?: string[];
  notesMap?: Map<string, any>;
}

export interface SheetsExportResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  branch: string;
  createdTime: string;
  modifiedTime?: string;
  webViewLink: string;
  downloadUrl: string;
}

export function saveSheetToRegistry(file: DriveSpreadsheetFile) {
  try {
    const existingStr = localStorage.getItem('omega_google_sheets_registry');
    let list: DriveSpreadsheetFile[] = existingStr ? JSON.parse(existingStr) : [];
    // Remove duplicate by id or name
    list = list.filter(item => item.id !== file.id && item.name !== file.name);
    list.unshift(file);
    localStorage.setItem('omega_google_sheets_registry', JSON.stringify(list));
  } catch (err) {
    console.error('Error saving sheet to local registry:', err);
  }
}

export function getRegisteredSheets(): DriveSpreadsheetFile[] {
  try {
    const existingStr = localStorage.getItem('omega_google_sheets_registry');
    return existingStr ? JSON.parse(existingStr) : [];
  } catch (err) {
    return [];
  }
}

export async function fetchDriveSpreadsheets(token: string): Promise<DriveSpreadsheetFile[]> {
  try {
    const q = encodeURIComponent("(name contains 'LIBRO_PEDIDOS' or name contains 'PEDIDO' or name contains 'KARDEX') and trashed = false");
    const fields = encodeURIComponent('files(id, name, createdTime, modifiedTime, webViewLink)');
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&fields=${fields}`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    let apiFiles: DriveSpreadsheetFile[] = [];
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.files)) {
        apiFiles = data.files.map((f: any) => {
          let branch = 'GENERAL';
          // Name format: LIBRO_PEDIDOS_Y_KARDEX_PALOMAS_2026-08-01
          const match = f.name.match(/PEDIDOS?(?:_Y_KARDEX)?_([A-Z0-9_\s]+?)(?:_\d{4}-\d{2}-\d{2}|$)/i);
          if (match && match[1]) {
            branch = match[1].replace(/_/g, ' ').trim();
          }
          return {
            id: f.id,
            name: f.name,
            branch,
            createdTime: f.createdTime || new Date().toISOString(),
            modifiedTime: f.modifiedTime,
            webViewLink: f.webViewLink || `https://docs.google.com/spreadsheets/d/${f.id}/edit`,
            downloadUrl: `https://docs.google.com/spreadsheets/d/${f.id}/export?format=xlsx`
          };
        });
      }
    } else {
      console.warn('Drive API query failed or restricted, falling back to registry:', res.status);
    }

    // Merge with local registry
    const registryFiles = getRegisteredSheets();
    const map = new Map<string, DriveSpreadsheetFile>();

    apiFiles.forEach(f => map.set(f.id, f));
    registryFiles.forEach(f => {
      if (!map.has(f.id)) {
        map.set(f.id, f);
      }
    });

    const result = Array.from(map.values());
    result.sort((a, b) => new Date(b.createdTime).getTime() - new Date(a.createdTime).getTime());
    return result;
  } catch (err) {
    console.error('Error fetching Drive files:', err);
    return getRegisteredSheets();
  }
}

export async function uploadToGoogleSheets(
  token: string,
  params: ExportToSheetsParams
): Promise<SheetsExportResult> {
  const { sucursal, cart, pendingList, kardexList, fullCatalog, notesMap } = params;
  const todayStr = new Date().toISOString().split('T')[0];
  const title = `LIBRO_PEDIDOS_Y_KARDEX_${sucursal.toUpperCase().replace(/\s+/g, '_')}_${todayStr}`;

  // 1. Create Spreadsheet with multiple formatted tabs
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: '1. Pedidos del Día' } },
        { properties: { title: '2. Historial de Pendientes' } },
        { properties: { title: '3. Kárdex de Movimientos' } },
        { properties: { title: '4. Resumen de Inventario' } },
      ],
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Error al crear Google Sheet (${createRes.status}): ${errText}`);
  }

  const spreadsheetData = await createRes.json();
  const spreadsheetId = spreadsheetData.spreadsheetId;
  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // 2. Build rows for each tab

  // TAB 1: Pedidos del Día
  const pedidosHeader = [
    'Código',
    'Descripción / Medicamento',
    'Departamento',
    'Existencia Actual',
    'Pedido a Surtir (Pz)',
    'Costo Unit. (+6%)',
    'Precio Venta',
    'Total Pedido ($)',
    'Proveedores en Canal',
    'Anotación / Pedido Especial'
  ];
  const pedidosRows = (cart || [])
    .filter(item => (item.pedido || 0) > 0)
    .map(item => {
      const note = notesMap?.get(item.code);
      const noteStr = note 
        ? `[${note.date}] ${note.patientName ? 'Cliente: ' + note.patientName + ' | ' : ''}${note.note}`
        : '';
      const costOmega = (item.cost || 0) * 1.06;
      const totalPed = (item.pedido || 0) * costOmega;

      return [
        item.code,
        item.desc,
        item.dept || 'GENÉRICO',
        item.inv ?? 0,
        item.pedido ?? 0,
        costOmega.toFixed(2),
        (item.price || 0).toFixed(2),
        totalPed.toFixed(2),
        item.provText || 'N/A',
        noteStr
      ];
    });

  // TAB 2: Historial de Pendientes
  const pendientesHeader = [
    'Fecha / Origen',
    'Sucursal',
    'Código',
    'Descripción',
    'Pedidas (Pz)',
    'Proveedor Solicitado',
    'Costo Unit. (+6%)',
    'Ciclo Degradación',
    'Estado'
  ];
  const pendientesRows = (pendingList || []).map(p => [
    p.requestedAt || p.origin || todayStr,
    sucursal,
    p.code,
    p.desc,
    p.qty,
    p.previousProviderText || p.previousProviderId || 'S/D',
    ((p.cost || 0) * 1.06).toFixed(2),
    `Ciclo ${p.cycle || 1}`,
    'PENDIENTE POR RECIBIR'
  ]);

  // TAB 3: Kárdex de Movimientos
  const kardexHeader = [
    'Fecha / Hora',
    'Código',
    'Producto',
    'Tipo de Movimiento',
    'Stock Previo',
    'Stock Nuevo / Pedido',
    'Diferencia',
    'Usuario / Auxiliar'
  ];
  const kardexRows = (kardexList || []).map(k => [
    k.date || todayStr,
    k.code,
    k.desc,
    k.status,
    k.oldInv ?? '',
    k.newInv ?? k.orderedQty ?? '',
    k.diffInv ?? '',
    k.worker || 'Auxiliar'
  ]);

  // TAB 4: Resumen de Inventario
  const inventarioHeader = [
    'Código',
    'Descripción',
    'Departamento',
    'Existencia Actual',
    'Límite Máximo',
    'Sugerido OMEGA',
    'Ventas Período',
    'Costo Unit. (+6%)',
    'Precio Venta'
  ];
  const inventarioRows = (fullCatalog || []).slice(0, 2000).map(item => [
    item.code,
    item.desc,
    item.dept || 'GENÉRICO',
    item.inv ?? 0,
    item.max ?? 0,
    item.autoPedido ?? 0,
    item.vend ?? 0,
    ((item.cost || 0) * 1.06).toFixed(2),
    (item.price || 0).toFixed(2)
  ]);

  // 3. Batch Update Values into Sheets
  const valueRanges = [
    {
      range: "'1. Pedidos del Día'!A1",
      values: [pedidosHeader, ...pedidosRows]
    },
    {
      range: "'2. Historial de Pendientes'!A1",
      values: [pendientesHeader, ...pendientesRows]
    },
    {
      range: "'3. Kárdex de Movimientos'!A1",
      values: [kardexHeader, ...kardexRows]
    },
    {
      range: "'4. Resumen de Inventario'!A1",
      values: [inventarioHeader, ...inventarioRows]
    }
  ];

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: valueRanges
      }),
    }
  );

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    console.warn('Advertencia en actualización de datos de Google Sheets:', errText);
  }

  const result = {
    spreadsheetId,
    spreadsheetUrl,
    title
  };

  saveSheetToRegistry({
    id: spreadsheetId,
    name: title,
    branch: sucursal.toUpperCase(),
    createdTime: new Date().toISOString(),
    webViewLink: spreadsheetUrl,
    downloadUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=xlsx`
  });

  return result;
}
