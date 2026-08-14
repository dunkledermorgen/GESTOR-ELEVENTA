import React, { useState, useEffect, useMemo, useCallback, useDeferredValue } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { getCycleBadgeConfig } from './lib/cycleUtils';
import { 
  FileSpreadsheet, 
  BarChart3,
  UploadCloud, 
  RefreshCw, 
  Trash2, 
  Search, 
  Settings, 
  Download, 
  ShieldAlert, 
  Layers, 
  Plus, 
  Check, 
  CheckCircle,
  X, 
  HelpCircle,
  Database,
  History,
  Clock,
  Users,
  TrendingUp,
  PlusCircle,
  User,
  Shield,
  Activity,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Printer,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Calendar,
  SlidersHorizontal,
  StickyNote,
  Star,
  ShoppingCart,
  ArrowRight,
  ArrowLeft,
  FileJson,
  FileText
} from 'lucide-react';

import { CatalogItem, VentasItem, PendingItem, RowData, UserAccount, AppFiles, DiscrepancyItem, ColumnVisibilityConfig, DEFAULT_COLUMN_VISIBILITY, PopupColumnVisibilityConfig, DEFAULT_POPUP_COLUMN_VISIBILITY, ProductNote, OrderHistoryItem, CycleHistoryEntry } from './types';
import { generateOrderPDF } from './lib/pdfExporter';
import UserDatabase, { DEFAULT_USERS } from './components/UserDatabase';
import KPIs from './components/KPIs';
import HistoryModal from './components/HistoryModal';
import ExcelTable from './components/ExcelTable';
import KardexReport, { KardexEntry } from './components/KardexReport';
import LoginScreen from './components/LoginScreen';
import PhysicalCountModal from './components/PhysicalCountModal';
import SalesComparisonChart from './components/SalesComparisonChart';
import GoogleSheetsModal from './components/GoogleSheetsModal';
import { FilaPorFilaView } from './components/FilaPorFilaView';
import { BasicOrderView } from './components/BasicOrderView';
import { HistorialPedidoView } from './components/HistorialPedidoView';
import { getStoredHistoricalSales, loadStoredHistoricalSalesAsync, DEFAULT_FARMACIAS_LIST, weekToMonth, HistoricalSalesRecord, syncSalesOnline, getRecordsForCode, getBranchRankMap } from './data/historicalSalesData';
import { saveToDB, getFromDB, clearDB, removeFromDB } from './lib/db';

const KEY_PENDING = 'omega_v19_pending';
const KEY_SESSION = 'omega_v19_session';
const KEY_CART = 'omega_v19_cart';
const KEY_LOGS = 'omega_v19_logs';

export const normCode = (c: any) => String(c || '').trim().toUpperCase();

export function safeSetLocalStorage(key: string, value: any): void {
  try {
    const str = typeof value === 'string' ? value : JSON.stringify(value);
    // Double persistence: Always mirror into IndexedDB asynchronously for bulletproof data recovery
    saveToDB(key, value);
    if (str.length > 500000) {
      console.warn(`[Storage] Mirroring '${key}' (${(str.length / 1024).toFixed(0)} KB) to IndexedDB for 120 FPS performance.`);
      return;
    }
    localStorage.setItem(key, str);
  } catch (e) {
    console.warn(`[Storage] QuotaExceeded writing '${key}' to localStorage (persisted in IndexedDB):`, e);
    saveToDB(key, value);
  }
}

export const todayFormatted4Digits = (): string => {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

export const getFileDate4Digits = (filename?: string): string => {
  if (!filename) return '—';
  const m = String(filename).match(/(\d{2})[-_](\d{2})[-_](\d{2,4})/);
  if (!m) return todayFormatted4Digits();
  const day = m[1].padStart(2, '0');
  const month = m[2].padStart(2, '0');
  const year = m[3].length === 2 ? '20' + m[3] : m[3];
  return `${day}/${month}/${year}`;
};

export const getShortDateFromFilename = (filename?: string): string => {
  if (!filename) return '';
  const full = getFileDate4Digits(filename);
  if (!full || full === '—') return '';
  const parts = full.split('/');
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return full;
};

export const formatDate4Digits = (val: any): string => {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  const m = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
  if (m) {
    const day = m[1].padStart(2, '0');
    const month = m[2].padStart(2, '0');
    const year = m[3].length === 2 ? '20' + m[3] : m[3];
    return `${day}/${month}/${year}`;
  }
  return str;
};

export interface ParsedDateResult {
  isValid: boolean;
  dateStr: string;
  dateObj: Date | null;
  isFuture: boolean;
  errorReason?: string;
}

const SPANISH_MONTHS: Record<string, number> = {
  ene: 1, enero: 1,
  feb: 2, febrero: 2,
  mar: 3, marzo: 3,
  abr: 4, abril: 4,
  may: 5, mayo: 5,
  jun: 6, junio: 6,
  jul: 7, julio: 7,
  ago: 8, agosto: 8,
  sep: 9, sept: 9, septiembre: 9,
  oct: 10, octubre: 10,
  nov: 11, noviembre: 11,
  dic: 12, diciembre: 12
};

export const getGlobalHistoryMonthsLimit = (): number => {
  try {
    const saved = localStorage.getItem('omega_historyMonths');
    if (saved) {
      const val = parseInt(saved, 10);
      if ([1, 2, 3, 4, 5, 6].includes(val)) return val;
    }
  } catch (e) {}
  return 6;
};

const parseAnyDateCache = new Map<string, ParsedDateResult>();

export const parseAnyDate = (rawVal: any, customMonthsLimit?: number): ParsedDateResult => {
  if (rawVal === null || rawVal === undefined) {
    return { isValid: false, dateStr: '', dateObj: null, isFuture: false, errorReason: 'FECHA VACÍA / SIN DATO' };
  }

  const cacheKey = `${String(rawVal)}_${customMonthsLimit || ''}`;
  const cached = parseAnyDateCache.get(cacheKey);
  if (cached) return cached;

  const limitMonths = customMonthsLimit || getGlobalHistoryMonthsLimit();
  const limitDays = limitMonths * 30; // 30, 60, 90, 120, 150, or 180 days

  // Helper to validate configurable history cutoff limit (30 to 180 days)
  const isOlderThanCutoff = (dObj: Date): boolean => {
    const refTime = new Date(2026, 6, 22).getTime(); // July 22, 2026
    const LIMIT_MS = limitDays * 24 * 60 * 60 * 1000;
    return (refTime - dObj.getTime()) > LIMIT_MS;
  };

  // 1. If JS Date object from XLSX
  if (rawVal instanceof Date) {
    if (isNaN(rawVal.getTime())) {
      return { isValid: false, dateStr: 'INVALID_DATE', dateObj: null, isFuture: false, errorReason: 'OBJETO FECHA CORRUPTO' };
    }
    const day = rawVal.getDate();
    const month = rawVal.getMonth() + 1;
    const year = rawVal.getFullYear();
    const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    if (year > 2027) {
      return { isValid: false, dateStr: formatted, dateObj: rawVal, isFuture: true, errorReason: `FECHA FUTURA EXCESIVA (${year} > 2027)` };
    }
    if (isOlderThanCutoff(rawVal) || year < 2026) {
      return { isValid: false, dateStr: formatted, dateObj: rawVal, isFuture: false, errorReason: `FECHA OBSOLETA (> ${limitMonths} MES(ES) DE HISTORIAL: '${formatted}')` };
    }
    return { isValid: true, dateStr: formatted, dateObj: rawVal, isFuture: false };
  }

  let str = String(rawVal).trim();
  if (!str) {
    return { isValid: false, dateStr: '', dateObj: null, isFuture: false, errorReason: 'FECHA VACÍA / SIN DATO' };
  }

  // 2. Check for zero / corrupt patterns (e.g. '00/00/00', '00/00/0000', '00-00-0000', '--/--/----', '0/0/0')
  if (/^0+[./-]0+[./-]0+$/.test(str) || /^0+[./-]0+[./-]\d+$/.test(str) || /^[-.\/\s]+$/.test(str) || str === '0') {
    return { isValid: false, dateStr: str, dateObj: null, isFuture: false, errorReason: `FECHA CORRUPTA / CERO ('${str}')` };
  }

  // 3. Numeric Excel serial number (e.g. 45850, "45850", "45850.0")
  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const serial = parseFloat(str);
    if (serial > 30000 && serial < 60000) { // Excel serial range between 1982 and 2064
      const utc_days = Math.floor(serial - 25569);
      const utc_value = utc_days * 86400;
      const date_info = new Date(utc_value * 1000);
      if (!isNaN(date_info.getTime())) {
        const day = date_info.getUTCDate();
        const month = date_info.getUTCMonth() + 1;
        const year = date_info.getUTCFullYear();
        const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
        if (year > 2027) {
          return { isValid: false, dateStr: formatted, dateObj: date_info, isFuture: true, errorReason: `FECHA SERIAL FUTURA (${year} > 2027)` };
        }
        if (isOlderThanCutoff(date_info) || year < 2026) {
          return { isValid: false, dateStr: formatted, dateObj: date_info, isFuture: false, errorReason: `FECHA OBSOLETA (> ${limitMonths} MES(ES) DE HISTORIAL: '${formatted}')` };
        }
        return { isValid: true, dateStr: formatted, dateObj: date_info, isFuture: false };
      }
    }
  }

  // 4. ISO Date format (YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss)
  const isoMatch = str.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dObj = new Date(year, month - 1, day);
      const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
      if (year > 2027) {
        return { isValid: false, dateStr: formatted, dateObj: dObj, isFuture: true, errorReason: `FECHA FUTURA EXCESIVA (${year} > 2027)` };
      }
      if (isOlderThanCutoff(dObj) || year < 2026) {
        return { isValid: false, dateStr: formatted, dateObj: dObj, isFuture: false, errorReason: `FECHA OBSOLETA (> ${limitMonths} MES(ES) DE HISTORIAL: '${formatted}')` };
      }
      return { isValid: true, dateStr: formatted, dateObj: dObj, isFuture: false };
    }
  }

  // 5. Standard 3-part format (DD/MM/YYYY, DD-MM-YYYY, DD/MM/YY)
  const parts3 = str.split(/[./-]/).map(p => p.trim()).filter(Boolean);
  if (parts3.length === 3) {
    let p1 = parseInt(parts3[0], 10);
    let p2 = parseInt(parts3[1], 10);
    let p3 = parseInt(parts3[2], 10);

    if (isNaN(p1) || isNaN(p2) || isNaN(p3) || p1 === 0 || p2 === 0) {
      return { isValid: false, dateStr: str, dateObj: null, isFuture: false, errorReason: `FECHA VALORES CERO O INVÁLIDOS ('${str}')` };
    }

    let day = p1;
    let month = p2;
    let year = p3;

    if (parts3[0].length === 4) { // YYYY-MM-DD
      year = p1;
      month = p2;
      day = p3;
    } else {
      if (year < 100) {
        year = year >= 70 ? 1900 + year : 2000 + year;
      }
      // If month > 12 and day <= 12, swap (e.g. 12/25/2026 -> month 12, day 25)
      if (month > 12 && day <= 12) {
        const tmp = day;
        day = month;
        month = tmp;
      }
    }

    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return { isValid: false, dateStr: str, dateObj: null, isFuture: false, errorReason: `DÍA O MES FUERA DE RANGO D:${day} M:${month} Y:${year}` };
    }

    const dObj = new Date(year, month - 1, day);
    const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    if (year > 2027) {
      return { isValid: false, dateStr: formatted, dateObj: dObj, isFuture: true, errorReason: `FECHA FUTURA EXCESIVA (${year} > 2027)` };
    }
    if (isOlderThanCutoff(dObj) || year < 2026) {
      return { isValid: false, dateStr: formatted, dateObj: dObj, isFuture: false, errorReason: `FECHA OBSOLETA (> ${limitMonths} MES(ES) DE HISTORIAL: '${formatted}')` };
    }
    return { isValid: true, dateStr: formatted, dateObj: dObj, isFuture: false };
  }

  // 6. 2-part format (e.g., "06-2026", "05-25", "06/2026", "05/25", "2026-06")
  if (parts3.length === 2) {
    let p1 = parseInt(parts3[0], 10);
    let p2 = parseInt(parts3[1], 10);

    if (!isNaN(p1) && !isNaN(p2) && p1 > 0 && p2 > 0) {
      let month = 1;
      let year = 2026;
      let day = 1;

      if (parts3[0].length === 4) { // 2026-06
        year = p1;
        month = p2;
      } else if (parts3[1].length === 4) { // 06-2026
        month = p1;
        year = p2;
      } else if (p2 >= 20 && p2 <= 50) { // e.g. 05-25, 06-26 -> Year = 2025, 2026
        month = p1;
        year = 2000 + p2;
      } else if (p1 >= 20 && p1 <= 50) { // e.g. 25-05
        year = 2000 + p1;
        month = p2;
      } else if (p1 <= 12 && p2 <= 31) { // e.g. 15-07 (day-month with current year 2026)
        day = p1;
        month = p2;
        year = 2026;
      }

      if (month >= 1 && month <= 12) {
        const dObj = new Date(year, month - 1, day);
        const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
        if (year > 2027) {
          return { isValid: false, dateStr: formatted, dateObj: dObj, isFuture: true, errorReason: `FECHA FUTURA EXCESIVA (${year} > 2027)` };
        }
        return { isValid: true, dateStr: formatted, dateObj: dObj, isFuture: false };
      }
    }
  }

  // 7. Spanish text parsing (e.g., "JULIO 2026", "22 DE JULIO DE 2026", "MAY-25")
  const lowerStr = str.toLowerCase();
  let foundMonth = 0;
  for (const [mKey, mVal] of Object.entries(SPANISH_MONTHS)) {
    if (lowerStr.includes(mKey)) {
      foundMonth = mVal;
      break;
    }
  }

  if (foundMonth > 0) {
    const numMatches = str.match(/\d+/g) || [];
    let day = 1;
    let year = 2026;

    if (numMatches.length >= 2) {
      day = parseInt(numMatches[0], 10);
      let yNum = parseInt(numMatches[1], 10);
      year = yNum < 100 ? 2000 + yNum : yNum;
    } else if (numMatches.length === 1) {
      let yNum = parseInt(numMatches[0], 10);
      if (yNum < 31) {
        day = yNum;
      } else {
        year = yNum < 100 ? 2000 + yNum : yNum;
      }
    }

    const dObj = new Date(year, foundMonth - 1, day);
    const formatted = `${String(day).padStart(2, '0')}/${String(foundMonth).padStart(2, '0')}/${year}`;
    if (year > 2027) {
      return { isValid: false, dateStr: formatted, dateObj: dObj, isFuture: true, errorReason: `FECHA TEXTO FUTURA EXCESIVA (${year} > 2027)` };
    }
    return { isValid: true, dateStr: formatted, dateObj: dObj, isFuture: false };
  }

  return {
    isValid: false,
    dateStr: str,
    dateObj: null,
    isFuture: false,
    errorReason: `TEXTO NO RECONOCIDO COMO FECHA ('${str}')`
  };
};

export const parseDateSafely = (dateStr?: string, customMonthsLimit?: number): { date: Date; isFuture: boolean; isSwapped: boolean } | null => {
  if (!dateStr) return null;
  const res = parseAnyDate(dateStr, customMonthsLimit);
  if (!res.isValid || !res.dateObj) return null;
  return {
    date: res.dateObj,
    isFuture: res.isFuture,
    isSwapped: false
  };
};

export const getNormalizedTimestamp = (dateStr?: string, customMonthsLimit?: number): number => {
  const parsed = parseDateSafely(dateStr, customMonthsLimit);
  return parsed ? parsed.date.getTime() : 0;
};

export const getFullDate = (dateStr?: string, customMonthsLimit?: number): string => {
  const parsed = parseDateSafely(dateStr, customMonthsLimit);
  if (!parsed) return dateStr || '';
  const d = parsed.date;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
};

export const isFutureDateObj = (dateStr?: string, customMonthsLimit?: number): boolean => {
  const parsed = parseDateSafely(dateStr, customMonthsLimit);
  return parsed ? parsed.isFuture : false;
};

export const isDateVieja = (dateStr?: string, maxTsForProvider?: number, customMonthsLimit?: number): boolean => {
  if (!dateStr) return true;
  const parsed = parseDateSafely(dateStr, customMonthsLimit);
  if (!parsed) return true;
  if (parsed.isFuture) return false;
  
  const ts = parsed.date.getTime();
  const refTime = new Date(2026, 6, 22).getTime(); // July 22, 2026
  
  const limitMonths = customMonthsLimit || getGlobalHistoryMonthsLimit();
  const limitDays = limitMonths * 30;
  const limitMs = limitDays * 24 * 60 * 60 * 1000;
  
  // 1. Older than limitMs from reference date (e.g. 30 days for 1 month) is vieja
  if (refTime - ts > limitMs) {
    return true;
  }
  
  // 2. Relative aging: if this offer is > 15 days older than THAT PROVIDER'S latest list date
  if (maxTsForProvider && maxTsForProvider > ts) {
    const fifteenDaysInMs = 15 * 24 * 60 * 60 * 1000;
    if (maxTsForProvider - ts > fifteenDaysInMs) {
      return true;
    }
  }
  
  return false;
};

export interface ParsedSearchQuery {
  raw: string;
  firstPartWords: string[];
  extraParts: string[];
}

export const parseSearchQuery = (query: string): ParsedSearchQuery => {
  if (!query || !query.trim()) return { raw: '', firstPartWords: [], extraParts: [] };
  const norm = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const segments = norm.split('%');
  const firstPart = segments[0].trim();
  const extraParts = segments.slice(1).map(p => p.trim()).filter(Boolean);
  const firstPartWords = firstPart ? firstPart.split(/\s+/).filter(Boolean).map(w => w.replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9]+$/, '')).filter(Boolean) : [];
  return { raw: query, firstPartWords, extraParts };
};

export const fastMatchNormalized = (haystackNorm: string, pq: ParsedSearchQuery): boolean => {
  if (!pq.raw) return true;
  for (let i = 0; i < pq.firstPartWords.length; i++) {
    if (!haystackNorm.includes(pq.firstPartWords[i])) return false;
  }
  for (let i = 0; i < pq.extraParts.length; i++) {
    if (!haystackNorm.includes(pq.extraParts[i])) return false;
  }
  return true;
};

export const matchQuery = (haystack: string, query: string): boolean => {
  if (!query || !query.trim()) return true;
  if (!haystack) return false;
  const pq = parseSearchQuery(query);
  const normHaystack = haystack.includes('%') || /[A-Z\u00C0-\u024F]/.test(haystack)
    ? haystack.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    : haystack;
  return fastMatchNormalized(normHaystack, pq);
};

export const getSearchScore = (haystack: string, query: string): number => {
  const q = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!q) return 0;
  const h = haystack.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  
  // 1. Exact match or starts with query
  if (h === q || h.startsWith(q)) return 40;
  
  // 2. Starts with query words sequentially
  const queryWords = q.split('%')[0].trim().split(/\s+/).filter(Boolean);
  if (queryWords.length > 0) {
    const haystackWords = h.split(/\s+/).filter(Boolean);
    let sequentialMatch = false;
    for (let j = 0; j <= haystackWords.length - queryWords.length; j++) {
      let match = true;
      for (let i = 0; i < queryWords.length; i++) {
        const hWord = haystackWords[j + i].replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9]+$/, '');
        const qWord = queryWords[i].replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9]+$/, '');
        if (!hWord.startsWith(qWord)) {
          match = false;
          break;
        }
      }
      if (match) {
        sequentialMatch = true;
        break;
      }
    }
    if (sequentialMatch) return 30;
  }
  
  // 3. Word starts with prefix (contains word starts)
  if (queryWords.length > 0) {
    const haystackWords = h.split(/\s+/).filter(Boolean);
    const matchesAllWordPrefixes = queryWords.every(qWord => 
      haystackWords.some(hWord => {
        const hw = hWord.replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9]+$/, '');
        const qw = qWord.replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9]+$/, '');
        return hw.startsWith(qw);
      })
    );
    if (matchesAllWordPrefixes) return 20;
  }
  
  // 4. Default contains
  if (h.includes(q)) return 10;
  
  return 0;
};

export class TrieNode {
  children = new Map<string, TrieNode>();
  indices = new Set<number>();
}

export class FastTrieSearchIndex<T extends { normalizedSearchStr?: string; code?: string }> {
  private root = new TrieNode();
  private items: T[] = [];

  constructor(items: T[]) {
    this.items = items;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const str = item.normalizedSearchStr || '';
      const words = str.split(/[^a-z0-9]+/).filter(Boolean);
      for (const w of words) {
        let curr = this.root;
        const limit = Math.min(w.length, 15);
        for (let charIdx = 0; charIdx < limit; charIdx++) {
          const ch = w[charIdx];
          let nextNode = curr.children.get(ch);
          if (!nextNode) {
            nextNode = new TrieNode();
            curr.children.set(ch, nextNode);
          }
          nextNode.indices.add(i);
          curr = nextNode;
        }
      }
    }
  }

  public getCandidates(pq: ParsedSearchQuery): T[] {
    if (!pq.firstPartWords || pq.firstPartWords.length === 0) {
      return this.items;
    }

    let candidateIndices: Set<number> | null = null;

    for (const w of pq.firstPartWords) {
      const cleanWord = w.replace(/[^a-z0-9]/g, '');
      if (!cleanWord) continue;

      let curr: TrieNode | undefined = this.root;
      for (let i = 0; i < cleanWord.length; i++) {
        curr = curr.children.get(cleanWord[i]);
        if (!curr) break;
      }

      if (!curr || curr.indices.size === 0) {
        return [];
      }

      if (candidateIndices === null) {
        candidateIndices = new Set(curr.indices);
      } else {
        const intersected = new Set<number>();
        for (const idx of candidateIndices) {
          if (curr.indices.has(idx)) {
            intersected.add(idx);
          }
        }
        candidateIndices = intersected;
        if (candidateIndices.size === 0) return [];
      }
    }

    if (candidateIndices === null) {
      return this.items;
    }

    return Array.from(candidateIndices).map(idx => this.items[idx]);
  }

  public search(
    query: string,
    parseQueryFn: (q: string) => ParsedSearchQuery,
    fastMatchFn: (h: string, pq: ParsedSearchQuery) => boolean,
    scoreFn: (h: string, q: string) => number
  ): T[] {
    if (!query || !query.trim()) return this.items;

    const pq = parseQueryFn(query);
    if (!pq.raw.trim()) return this.items;

    const candidateList = this.getCandidates(pq);
    if (candidateList.length === 0) return [];

    const searchQueryNorm = query.trim();
    const matched: { item: T; score: number }[] = [];

    for (let i = 0; i < candidateList.length; i++) {
      const item = candidateList[i];
      const haystack = item.normalizedSearchStr || '';
      if (fastMatchFn(haystack, pq)) {
        const score = searchQueryNorm ? scoreFn(haystack, searchQueryNorm) : 0;
        matched.push({ item, score });
      }
    }

    matched.sort((a, b) => b.score - a.score);
    return matched.map(m => m.item);
  }
}

interface ProductDetailModalProps {
  row: RowData;
  onClose: () => void;
  productNotesMap: Map<string, ProductNote>;
  onSaveNote: (code: string, note: string, patientName: string, isSpecialOrder: boolean) => void;
  onDeleteNote: (code: string) => void;
  kardexList: KardexEntry[];
  onUpdatePedido: (code: string, qty: number) => void;
  currentUser: UserAccount | null;
  historicalRecords?: HistoricalSalesRecord[];
  branch?: string;
}

function ProductDetailModal({
  row,
  onClose,
  productNotesMap,
  onSaveNote,
  onDeleteNote,
  kardexList,
  onUpdatePedido,
  currentUser,
  historicalRecords,
  branch
}: ProductDetailModalProps) {
  const existingNote = productNotesMap.get(row.code);

  const [activeTab, setActiveTab] = useState<'datos' | 'pedido'>('datos');
  const [noteText, setNoteText] = useState(existingNote?.note || '');
  const [patientText, setPatientText] = useState(existingNote?.patientName || '');
  const [isSpecialOrder, setIsSpecialOrder] = useState(existingNote?.isSpecialOrder || false);
  const [isEditingNote, setIsEditingNote] = useState(!existingNote);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(false);

  // Local state for historical records in modal
  const [localHistoricalRecords, setLocalHistoricalRecords] = useState<HistoricalSalesRecord[]>(() => {
    return historicalRecords && historicalRecords.length > 0 ? historicalRecords : getStoredHistoricalSales();
  });

  useEffect(() => {
    if (historicalRecords && historicalRecords.length > 0) {
      setLocalHistoricalRecords(historicalRecords);
    } else {
      setLocalHistoricalRecords(getStoredHistoricalSales());
    }
  }, [historicalRecords]);

  // Compute concrete sales metrics for 10, 20 and 30 days from loaded JSON records
  const activeBranchName = (branch || 'TODOS').toUpperCase().trim();
  const normalizedCode = normCode(row.code);

  const matchedSalesRecords = useMemo(() => {
    const codeRecords = getRecordsForCode(row.code, localHistoricalRecords);
    return codeRecords.filter(r => {
      if (activeBranchName === 'TODOS' || activeBranchName === 'TODAS' || !activeBranchName) return true;
      return r.farmacia.toUpperCase().trim().includes(activeBranchName) || activeBranchName.includes(r.farmacia.toUpperCase().trim());
    });
  }, [row.code, branch, localHistoricalRecords, activeBranchName]);

  const { totalHistoricalQty, monthlySales, annualSales, pzs10Days, pzs20Days, pzs30Days, pzs365Days, rankSucursal, abcSucursal, isRotationA, diasStock, pz7Days } = useMemo(() => {
    let total = 0;
    let s2024 = 0;
    let s2025 = 0;
    let s2026 = 0;

    matchedSalesRecords.forEach(r => {
      const q = Number(r.qty) || 0;
      total += q;
      if (r.year === 2024) s2024 += q;
      else if (r.year === 2025) s2025 += q;
      else if (r.year >= 2026) s2026 += q;
    });

    // The historical dataset spans 2024 and 2025 (2 full years = 24 months = 730 days)
    const yearsCount = Math.max(2, (s2024 > 0 ? 1 : 0) + (s2025 > 0 ? 1 : 0) + (s2026 > 0 ? 1 : 0));
    const annSales = total / yearsCount;
    const mSales = total / (yearsCount * 12);
    const dSales = total / (yearsCount * 365);

    const d10 = Math.ceil(dSales * 10);
    const d20 = Math.ceil(dSales * 20);
    const d30 = Math.ceil(mSales);
    const d365 = Math.ceil(annSales);

    // ABC Classification
    let abc = 'C - baja rotacion';
    if (annSales > 50 || mSales >= 4) abc = 'A - alta rotacion';
    else if (annSales >= 20 || mSales >= 1.5) abc = 'B - media rotacion';
    else if (annSales >= 3) abc = 'C - baja rotacion';
    else if (annSales > 0) abc = 'D - esporadico';
    else abc = 'E - sin ventas';

    const rotA = abc.startsWith('A') || annSales > 10;

    // Compute Rank in Sucursal via fast memoized map
    const rankMap = getBranchRankMap(activeBranchName, localHistoricalRecords);
    const currentNorm = normCode(row.code);
    const rank = currentNorm && rankMap.has(currentNorm) ? rankMap.get(currentNorm)! : '-';

    const dailyRate = annSales / 365;
    const pz7Days = Number((dailyRate * 7).toFixed(1));
    const currentInv = Number(row.inv || 0);
    let diasStock = 0;
    if (currentInv === 0) {
      diasStock = 0;
    } else if (dailyRate > 0) {
      diasStock = Number((currentInv / dailyRate).toFixed(1));
    } else {
      diasStock = 999;
    }

    return {
      totalHistoricalQty: total,
      monthlySales: mSales,
      annualSales: annSales,
      pzs10Days: d10,
      pzs20Days: d20,
      pzs30Days: d30,
      pzs365Days: d365,
      rankSucursal: rank,
      abcSucursal: abc,
      isRotationA: rotA,
      diasStock,
      pz7Days
    };
  }, [matchedSalesRecords, localHistoricalRecords, activeBranchName, row.code]);

  useEffect(() => {
    const current = productNotesMap.get(row.code);
    setNoteText(current?.note || '');
    setPatientText(current?.patientName || '');
    setIsSpecialOrder(current?.isSpecialOrder || false);
    setIsEditingNote(!current);
  }, [row.code, productNotesMap]);

  const calculateDaysDifference = (dateStr?: string): number => {
    if (!dateStr) return 0;
    try {
      let targetDate: Date;
      let parts = dateStr.split('/');
      if (parts.length === 3) {
        let day = parseInt(parts[0], 10);
        let month = parseInt(parts[1], 10) - 1;
        let year = parseInt(parts[2], 10);
        if (year < 100) year += 2000;
        targetDate = new Date(year, month, day);
      } else {
        targetDate = new Date(dateStr);
      }
      const diffTime = new Date().getTime() - targetDate.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 3600 * 24));
      return isNaN(diffDays) || diffDays < 0 ? 0 : diffDays;
    } catch (e) {
      return 0;
    }
  };

  const daysElapsed = existingNote ? calculateDaysDifference(existingNote.date) : 0;
  const vend = Number(row.vend || 0);
  const currentInv = Number(row.inv || 0);
  const costOmega = Number(row.cost || 0) * 1.06;
  const price = Number(row.price || 0);
  const profit = price - costOmega;
  const marginPct = price > 0 ? (profit / price) * 100 : 0;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveNote(row.code, noteText, patientText, isSpecialOrder);
    setIsEditingNote(false);
    setSaveSuccessMsg(true);
    setTimeout(() => setSaveSuccessMsg(false), 2500);
  };

  const handleDelete = () => {
    onDeleteNote(row.code);
    setNoteText('');
    setPatientText('');
    setIsSpecialOrder(false);
    setIsEditingNote(true);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-[99999] animate-fadeIn overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl lg:max-w-3xl w-full p-4 sm:p-5 shadow-2xl border border-slate-200 animate-scaleUp relative flex flex-col max-h-[92vh] my-auto overflow-hidden">
        
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 pr-8 pb-3 border-b border-slate-100 shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="font-mono text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-md tracking-wider">
                {row.code}
              </span>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide bg-slate-100 px-2 py-0.5 rounded">
                Dpto: {row.dept || 'GENÉRICO'}
              </span>
              {(() => {
                const numR = typeof rankSucursal === 'number' ? rankSucursal : parseInt(String(rankSucursal), 10);
                let rClass = "text-rose-800 bg-rose-50 border-rose-200";
                if (!isNaN(numR) && numR > 0) {
                  if (numR <= 25) rClass = "text-emerald-950 bg-emerald-100 border-emerald-300";
                  else if (numR <= 60) rClass = "text-sky-950 bg-sky-100 border-sky-300";
                  else if (numR <= 100) rClass = "text-amber-950 bg-amber-100 border-amber-300";
                  else rClass = "text-rose-950 bg-rose-100 border-rose-300";
                }
                return (
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase font-mono border ${rClass}`}>
                    Rank #{rankSucursal}
                  </span>
                );
              })()}
              <span className="text-[10px] font-black text-amber-950 bg-yellow-300 border border-yellow-400 px-2.5 py-0.5 rounded-full font-mono shadow-2xs" title={`Cobertura de inventario actual (${row.inv} pz): ${diasStock} días de stock`}>
                🥚 {Math.round(pz7Days)}pz/7d
              </span>
              <span className="text-[10px] font-black text-indigo-900 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded uppercase">
                ABC: {abcSucursal}
              </span>
            </div>
            <h3 className="font-extrabold text-slate-900 text-sm sm:text-base leading-snug line-clamp-1">
              {row.desc}
            </h3>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-800 p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer shrink-0"
            title="Cerrar (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Step Navigation Tab Selector */}
        <div className="flex items-center gap-1.5 my-2.5 bg-slate-100/90 p-1 rounded-xl shrink-0">
          <button
            onClick={() => setActiveTab('datos')}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'datos'
                ? 'bg-white text-indigo-900 shadow-xs border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
            <span>1. Datos del Medicamento</span>
          </button>

          <button
            onClick={() => setActiveTab('pedido')}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'pedido'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>2. Pedido & Anotación</span>
            {(row.pedido || 0) > 0 && (
              <span className="bg-white text-amber-950 text-[10px] font-black px-1.5 py-0.2 rounded-full shadow-2xs">
                {row.pedido} pz
              </span>
            )}
            {existingNote && (
              <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse"></span>
            )}
          </button>
        </div>

        {/* Content Body (Clean uniform light theme, no scrollbar needed) */}
        <div className="overflow-y-auto pr-1 space-y-3 flex-1 scrollbar-none [scrollbar-width:none]">
          {(row.isRepeatedSale || row.isEqualInvSales) && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-950 text-xs font-bold shadow-2xs flex flex-col gap-1">
              <div className="flex items-center gap-1.5 font-black text-rose-900">
                <span className="text-sm">⚠️</span>
                <span>VENTA REPETIDA DETECTADA / REVISAR CON INVENTARIO</span>
              </div>
              <p className="text-[11px] font-semibold text-rose-800 leading-snug">
                El inventario actual ({row.inv} pz) no refleja la baja reportada en ventas ({row.vend} pz vs inv. anterior {row.invAnt} pz). El pedido sugerido automático ha sido suspendido para evitar duplicados.
              </p>
            </div>
          )}

          {activeTab === 'datos' ? (
            <div className="space-y-3 animate-fadeIn">
              {/* KEY PRODUCT METRICS GRID (3 CARDS IN A SINGLE HORIZONTAL ROW) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-center">
                  <span className="text-slate-400 font-bold block text-[9.5px] uppercase tracking-wide">Existencia Actual</span>
                  <b className="text-slate-900 block font-black text-sm mt-0.5">{row.inv} pz</b>
                  <span className="text-[9.5px] text-slate-500 font-medium">Anterior: {row.invAnt}</span>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-center">
                  <span className="text-slate-400 font-bold block text-[9.5px] uppercase tracking-wide">Límite Máximo</span>
                  <b className="text-slate-900 block font-black text-sm mt-0.5">{row.max || 'Sin definir'} pz</b>
                  <span className="text-[9.5px] text-slate-500 font-medium">Sugerido: {row.autoPedido || 0}</span>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-center">
                  <span className="text-slate-400 font-bold block text-[9.5px] uppercase tracking-wide">Ventas Período</span>
                  <b className="text-slate-900 block font-black text-sm mt-0.5">{row.vend || 0} pz</b>
                  <span className="text-[9.5px] text-emerald-600 font-bold">Registradas</span>
                </div>
              </div>

              {/* REQUERIMIENTO DE PIEZAS (10, 20 DÍAS Y 1 AÑO / 30 DÍAS) - UNIFORM LIGHT THEME */}
              <div className="bg-indigo-50/60 border border-indigo-150 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
                <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-black text-xs sm:text-sm text-indigo-950 uppercase tracking-wider">
                        {isRotationA ? "Piezas Requeridas (10, 20 y 30 Días)" : "Piezas Requeridas (10, 20 Días y 1 Año)"}
                      </h4>
                      <p className="text-[10.5px] text-indigo-800 font-medium">
                        Promedio mensual: <strong className="text-indigo-950 font-black">{monthlySales.toFixed(1)} pz/mes</strong> • <span className="font-bold text-rose-800">Rank #{rankSucursal}</span> • <span className="font-bold text-indigo-900">Rotación: {abcSucursal}</span>
                      </p>
                    </div>
                  </div>
                  <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${
                    matchedSalesRecords.length > 0 
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300' 
                      : 'bg-amber-100 text-amber-900 border-amber-300'
                  }`}>
                    {matchedSalesRecords.length > 0 ? `${totalHistoricalQty} pz históricas` : 'Sin datos JSON'}
                  </span>
                </div>

                {/* EGG-YELLOW COVERAGE BANNER (AMARILLO HUEVO) */}
                <div className="bg-yellow-100/90 border border-yellow-300 rounded-xl p-2.5 flex items-center justify-between text-amber-950 font-black text-xs shadow-2xs">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🥚</span>
                    <span className="uppercase tracking-wider text-[11px]">Cobertura de Inventario (Días de Stock)</span>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-xs font-black text-amber-950 bg-yellow-300 border border-yellow-400 px-2.5 py-0.5 rounded-lg shadow-3xs inline-block">
                      {diasStock > 0 ? (diasStock < 900 ? `${diasStock} DÍAS DE STOCK` : 'EXCESO (+90 DÍAS)') : '0 DÍAS (AGOTADO)'}
                    </span>
                    <span className="text-[10px] font-extrabold text-amber-900 block mt-0.5">
                      Ritmo: {pz7Days} pz / 7 días
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center pt-0.5">
                  <div className="bg-white border border-amber-200 rounded-xl p-3 flex flex-col items-center shadow-2xs hover:border-amber-400 transition">
                    <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider">10 DÍAS</span>
                    <b className="font-black font-mono text-xl sm:text-2xl text-amber-600 mt-0.5">{pzs10Days} <span className="text-xs font-bold text-slate-500">pz</span></b>
                  </div>

                  <div className="bg-white border border-sky-200 rounded-xl p-3 flex flex-col items-center shadow-2xs hover:border-sky-400 transition">
                    <span className="text-[10px] font-black uppercase text-sky-800 tracking-wider">20 DÍAS</span>
                    <b className="font-black font-mono text-xl sm:text-2xl text-sky-600 mt-0.5">{pzs20Days} <span className="text-xs font-bold text-slate-500">pz</span></b>
                  </div>

                  {isRotationA ? (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex flex-col items-center shadow-2xs hover:border-emerald-400 transition">
                      <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">30 DÍAS (1 MES)</span>
                      <b className="font-black font-mono text-xl sm:text-2xl text-emerald-600 mt-0.5">{pzs30Days} <span className="text-xs font-bold text-emerald-700">pz</span></b>
                      <span className="text-[9px] font-extrabold text-emerald-800 mt-0.5">{abcSucursal}</span>
                    </div>
                  ) : (
                    <div className="bg-rose-50/70 border border-rose-300 rounded-xl p-3 flex flex-col items-center shadow-2xs hover:border-rose-400 transition">
                      <span className="text-[10px] font-black uppercase text-rose-800 tracking-wider">1 AÑO (365 DÍAS)</span>
                      <b className="font-black font-mono text-xl sm:text-2xl text-rose-600 mt-0.5">{pzs365Days} <span className="text-xs font-bold text-rose-700">pz</span></b>
                      <span className="text-[9px] font-extrabold text-rose-800 mt-0.5">{abcSucursal}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* BOTTOM ROW: Action Callout & Active Note or Supplier Data */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {/* ACTION CALLOUT TO STEP 2 */}
                <div className="bg-gradient-to-r from-amber-500 to-indigo-600 p-3 rounded-xl text-white shadow-xs flex items-center justify-between gap-2">
                  <div>
                    <span className="font-black text-xs uppercase tracking-wider block">¿Pedir o anotar?</span>
                    <p className="text-[11px] text-amber-100 font-medium mt-0.5">
                      {row.pedido && row.pedido > 0 
                        ? `Pedido en carrito: ${row.pedido} pz` 
                        : existingNote 
                        ? 'Tiene anotación activa' 
                        : 'Agrega unidades al carrito o crea anotación'}
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab('pedido')}
                    className="bg-white text-indigo-950 hover:bg-amber-100 font-black text-xs px-3 py-1.5 rounded-lg shadow-xs transition cursor-pointer shrink-0 flex items-center gap-1"
                  >
                    <span>Ir a Pedido</span>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-700" />
                  </button>
                </div>

                {/* ACTIVE NOTE SUMMARY OR SUPPLIER INFO */}
                {existingNote ? (
                  <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-2.5 text-xs flex flex-col justify-center">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-black uppercase text-amber-900 flex items-center gap-1">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                        Anotación registrada ({existingNote.date})
                      </span>
                      <span className="text-[9.5px] text-slate-500 font-medium">Hace {daysElapsed}d</span>
                    </div>
                    <p className="text-slate-800 text-[11px] font-semibold line-clamp-1 italic mt-1">
                      "{existingNote.note}"
                    </p>
                  </div>
                ) : row.provText ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs flex items-center justify-between">
                    <div>
                      <span className="font-extrabold text-slate-900 text-[10.5px] block uppercase">Proveedor Local</span>
                      <span className="text-slate-600 text-[11px]">Código: <b>{row.provText}</b> | Stock: {row.provStock} pz</span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-2.5 text-xs flex items-center justify-center text-slate-400 italic font-medium">
                    Sin notas o proveedor especial
                  </div>
                )}
              </div>

              {/* KARDEX LAST MOVEMENT (IF ANY) */}
              {kardexList.filter(x => x.code === row.code).length > 0 && (
                <div className="pt-2 border-t border-slate-200/80">
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Último movimiento de Kárdex</span>
                    </h4>
                  </div>
                  {(() => {
                    const lastMove = kardexList.filter(x => x.code === row.code)[0];
                    if (!lastMove) return null;
                    return (
                      <div className="bg-slate-50 border border-slate-200/80 p-2 rounded-lg text-xs flex justify-between items-center">
                        <span className="font-bold text-slate-700">{lastMove.status} ({lastMove.date})</span>
                        <span className="text-indigo-700 font-bold">{lastMove.worker ? `Por: ${lastMove.worker}` : ''}</span>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3.5 animate-fadeIn">
              {/* QUICK PEDIDO ADJUSTMENT CONTROLS */}
              <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl p-3 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-black uppercase text-indigo-900 tracking-wider block">
                    Ajuste de Pedido en Carrito:
                  </span>
                  <span className="text-xs font-black text-indigo-950">
                    Actualmente: <b className="text-indigo-700 text-sm font-black">{row.pedido || 0} pz</b>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onUpdatePedido(row.code, Math.max(0, (row.pedido || 0) - 1))}
                    className="w-8 h-8 bg-white border border-indigo-300 text-indigo-900 font-black rounded-lg hover:bg-indigo-100 transition cursor-pointer flex items-center justify-center text-sm shadow-2xs"
                    title="Restar 1 pz"
                  >
                    -1
                  </button>
                  <button
                    onClick={() => onUpdatePedido(row.code, (row.pedido || 0) + 1)}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-lg text-xs transition cursor-pointer flex items-center gap-1 shadow-xs"
                    title="Sumar 1 pz"
                  >
                    +1 pz
                  </button>
                  <button
                    onClick={() => onUpdatePedido(row.code, (row.pedido || 0) + 5)}
                    className="px-2.5 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white font-black rounded-lg text-xs transition cursor-pointer shadow-xs"
                    title="Sumar 5 pz"
                  >
                    +5 pz
                  </button>
                  {(row.pedido || 0) > 0 && (
                    <button
                      onClick={() => onUpdatePedido(row.code, 0)}
                      className="px-2 py-1.5 bg-rose-100 text-rose-800 border border-rose-300 font-black rounded-lg text-xs hover:bg-rose-200 transition cursor-pointer"
                      title="Quitar del pedido"
                    >
                      Zero
                    </button>
                  )}
                </div>
              </div>

              {/* SPECIAL ORDER ANNOTATION FORM & DIAGNOSTICS */}
              <div className="bg-gradient-to-br from-amber-500/10 via-amber-50/50 to-indigo-50/40 border-2 border-amber-300/80 rounded-xl p-3.5 shadow-xs relative">
                <div className="flex items-center justify-between gap-2 mb-2 border-b border-amber-200/60 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-xs">
                      <StickyNote className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h4 className="font-black text-xs text-amber-950 uppercase tracking-wider">
                        Anotación de Pedido Especial / Monitoreo
                      </h4>
                      <p className="text-[10px] text-amber-800 font-medium">
                        Seguimiento con fecha real y días transcurridos
                      </p>
                    </div>
                  </div>

                  {existingNote ? (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-200 text-amber-950 border border-amber-400">
                      ⭐ Activa
                    </span>
                  ) : (
                    <span className="bg-slate-100 text-slate-600 border border-slate-300 px-2 py-0.5 rounded-full text-[9px] font-bold">
                      Sin Anotación
                    </span>
                  )}
                </div>

                {existingNote && (
                  <div className="bg-white/90 border border-amber-200 rounded-xl p-2.5 mb-2.5 text-xs shadow-3xs">
                    <div className="grid grid-cols-3 gap-2 text-[10px] mb-2 pb-1.5 border-b border-slate-100">
                      <div>
                        <span className="text-slate-400 block font-bold uppercase text-[9px]">Registrado el:</span>
                        <b className="text-slate-800 font-black flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3 text-amber-600" />
                          {existingNote.date}
                        </b>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold uppercase text-[9px]">Días en tienda:</span>
                        <b className={`font-black flex items-center gap-1 mt-0.5 ${
                          daysElapsed >= 14 ? 'text-rose-600' : daysElapsed >= 7 ? 'text-amber-700' : 'text-slate-800'
                        }`}>
                          <Clock className="w-3 h-3 text-amber-600" />
                          {daysElapsed} {daysElapsed === 1 ? 'día' : 'días'}
                        </b>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold uppercase text-[9px]">Registrado por:</span>
                        <b className="text-slate-800 font-bold truncate block mt-0.5">
                          👤 {existingNote.worker || 'Auxiliar'}
                        </b>
                      </div>
                    </div>

                    <div className="bg-amber-50/60 border border-amber-200/80 rounded-lg p-2 mb-2">
                      {existingNote.patientName && (
                        <p className="text-[10.5px] font-black text-amber-950 mb-0.5 flex items-center gap-1">
                          <User className="w-3 h-3 text-amber-700" />
                          Cliente: <span className="underline">{existingNote.patientName}</span>
                        </p>
                      )}
                      <p className="text-slate-800 font-bold leading-relaxed whitespace-pre-wrap text-[11px]">
                        "{existingNote.note}"
                      </p>
                    </div>

                    {/* Automatic Diagnostics */}
                    <div className="mt-1 text-[10.5px]">
                      {vend > 0 ? (
                        <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 p-1.5 rounded-lg font-bold flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-black text-emerald-900">✅ SURTIDO Y VENDIDO ({vend} pz vendidas)</p>
                            <p className="text-[10px] font-medium text-emerald-800">
                              El producto ya registra ventas reales en el período.
                            </p>
                          </div>
                        </div>
                      ) : currentInv > 0 ? (
                        <div className={`p-1.5 rounded-lg border font-bold flex items-start gap-1.5 ${
                          daysElapsed >= 7 
                            ? 'bg-amber-100/90 border-amber-400 text-amber-950' 
                            : 'bg-sky-50 border-sky-300 text-sky-950'
                        }`}>
                          <AlertTriangle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${daysElapsed >= 7 ? 'text-amber-700' : 'text-sky-600'}`} />
                          <div>
                            <p className="font-black">
                              {daysElapsed >= 7 
                                ? `⚠️ EN STOCK SIN VENTA HACE ${daysElapsed} DÍAS` 
                                : `📦 DISPONIBLE EN TIENDA (${currentInv} PZ)`}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-slate-100 border border-slate-300 text-slate-800 p-1.5 rounded-lg font-bold flex items-start gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-black">🔵 PENDIENTE DE SURTIR EN PEDIDO</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Edit / New Note Form */}
                {isEditingNote ? (
                  <form onSubmit={handleSave} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9.5px] font-extrabold uppercase text-amber-900 mb-0.5">
                          Cliente / Paciente (Opcional):
                        </label>
                        <input
                          type="text"
                          value={patientText}
                          onChange={(e) => setPatientText(e.target.value)}
                          placeholder="Ej. Sra. María Gómez"
                          className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1 text-xs text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[9.5px] font-extrabold uppercase text-amber-900 mb-0.5">
                          Tipo de Registro:
                        </label>
                        <label className="flex items-center gap-1.5 bg-white border border-amber-300 rounded-lg px-2 py-1 text-xs font-bold text-amber-950 cursor-pointer hover:bg-amber-50">
                          <input
                            type="checkbox"
                            checked={isSpecialOrder}
                            onChange={(e) => setIsSpecialOrder(e.target.checked)}
                            className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                          />
                          <span>⭐ Pedido Especial</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[9.5px] font-extrabold uppercase text-amber-900 mb-0.5">
                        Anotación / Detalle del medicamento solicitado:
                      </label>
                      <textarea
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="Escribe aquí los detalles del pedido especial..."
                        rows={2}
                        className="w-full bg-white border border-amber-300 rounded-lg p-2 text-xs text-slate-900 font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"
                        required
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      {existingNote && (
                        <button
                          type="button"
                          onClick={() => setIsEditingNote(false)}
                          className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      )}
                      <div className="flex items-center gap-2 ml-auto">
                        {existingNote && (
                          <button
                            type="button"
                            onClick={handleDelete}
                            className="px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 rounded-lg text-xs font-bold cursor-pointer transition flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                            Eliminar
                          </button>
                        )}
                        <button
                          type="submit"
                          className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-lg text-xs shadow-xs cursor-pointer transition flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Guardar Anotación
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      onClick={() => setIsEditingNote(true)}
                      className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-lg text-xs shadow-xs cursor-pointer transition flex items-center gap-1"
                    >
                      ✏️ Editar Anotación
                    </button>

                    {saveSuccessMsg && (
                      <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-[10px] font-black animate-fadeIn flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Guardado
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* BACK TO TAB 1 BUTTON */}
              <div className="pt-1 flex justify-start">
                <button
                  onClick={() => setActiveTab('datos')}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold rounded-lg text-xs transition cursor-pointer flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver a Datos & Métricas</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  // App primary states
  const [baseMap, setBaseMap] = useState<Map<string, CatalogItem>>(new Map());
  const [actualMap, setActualMap] = useState<Map<string, CatalogItem>>(new Map());
  const [ventasMap, setVentasMap] = useState<Map<string, VentasItem>>(new Map());
  const [prevVentasMap, setPrevVentasMap] = useState<Map<string, VentasItem>>(new Map());
  const [maximosMap, setMaximosMap] = useState<Map<string, number>>(new Map());
  const [providersMap, setProvidersMap] = useState<Map<string, any[]>>(new Map());
  const [appTheme, setAppTheme] = useState<'default' | 'vista'>(() => {
    return new Date().getHours() >= 15 ? 'vista' : 'default';
  });

  // Automatic Theme Switcher at 3:00 PM (15:00 hrs)
  useEffect(() => {
    const checkThemeTime = () => {
      const isAfter3PM = new Date().getHours() >= 15;
      setAppTheme(isAfter3PM ? 'vista' : 'default');
    };
    checkThemeTime();
    const timer = setInterval(checkThemeTime, 30000); // Check every 30 seconds
    return () => clearInterval(timer);
  }, []);

  const [closedOrderSnapshot, setClosedOrderSnapshot] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('omega_v19_closed_order_snapshot');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [cycleHistoryList, setCycleHistoryList] = useState<CycleHistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem('omega_v19_cycleHistory');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [historyMonths, setHistoryMonths] = useState<number>(() => {
    const saved = localStorage.getItem('omega_historyMonths');
    if (saved) {
      const val = parseInt(saved, 10);
      if ([1, 2, 3, 4, 5, 6].includes(val)) return val;
    }
    return 6;
  });

  const maxTimestampByProvider = useMemo(() => {
    const map = new Map<string, number>();
    providersMap.forEach((offerings) => {
      offerings.forEach((x) => {
        const providerId = String(x.provider ?? x.proveedor ?? '').trim();
        if (!providerId) return;

        const dateStr = String(x.date ?? '').trim();
        const parsed = parseDateSafely(dateStr, historyMonths);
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
  }, [providersMap, historyMonths]);

  const processedProvidersMap = useMemo(() => {
    const providerDates = new Map<string, number[]>();
    providersMap.forEach((offerings) => {
      offerings.forEach((x) => {
        const providerId = String(x.provider ?? x.proveedor ?? '').trim();
        if (!providerId) return;
        const dateStr = String(x.date ?? '').trim();
        const parsed = parseDateSafely(dateStr, historyMonths);
        if (!parsed || parsed.isFuture) return;
        const ts = parsed.date.getTime();
        if (!providerDates.has(providerId)) {
          providerDates.set(providerId, []);
        }
        const list = providerDates.get(providerId)!;
        if (!list.includes(ts)) {
          list.push(ts);
        }
      });
    });
    
    providerDates.forEach((list) => {
      list.sort((a, b) => b - a);
    });

    const map = new Map<string, any[]>();

    providersMap.forEach((offerings, code) => {
      const byProv = new Map<string, any[]>();
      offerings.forEach(x => {
        const provId = String(x.provider ?? x.proveedor ?? 'P').trim();
        if (!byProv.has(provId)) byProv.set(provId, []);
        byProv.get(provId)!.push(x);
      });

      const processedOfferings: any[] = [];

      byProv.forEach((provOfferings, provId) => {
        const dates = providerDates.get(provId) || [];
        if (dates.length === 0) return;

        const T_recent = dates[0];
        const T_anterior = dates[1];

        const recentOffering = provOfferings.find(x => {
          const p = parseDateSafely(String(x.date ?? '').trim(), historyMonths);
          return p && !p.isFuture && p.date.getTime() === T_recent;
        });

        if (recentOffering) {
          processedOfferings.push({
            ...recentOffering,
            isNotAvailable: false
          });
        } else if (T_anterior) {
          const anteriorOffering = provOfferings.find(x => {
            const p = parseDateSafely(String(x.date ?? '').trim(), historyMonths);
            return p && !p.isFuture && p.date.getTime() === T_anterior;
          });
          if (anteriorOffering) {
            processedOfferings.push({
              ...anteriorOffering,
              existence: 0,
              existencia: 0,
              stock: 0,
              cant: 0,
              cantidad: 0,
              isNotAvailable: true
            });
          }
        }
      });

      if (processedOfferings.length > 0) {
        map.set(code, processedOfferings);
      }
    });

    return map;
  }, [providersMap, historyMonths]);

  const futureDatesCount = useMemo(() => {
    let count = 0;
    providersMap.forEach((provList) => {
      provList.forEach(item => {
        const dateStr = item.date || '';
        if (dateStr && isFutureDateObj(dateStr, historyMonths)) {
          count++;
        }
      });
    });
    return count;
  }, [providersMap, historyMonths]);

  // Pre-computed, normalized search indices for lightning-fast search queries
  const baseSearchIndex = useMemo(() => {
    const arr: { code: string; normalizedSearchStr: string }[] = [];
    baseMap.forEach((item, code) => {
      const haystack = `${code} ${item.desc || ''} ${item.dept || ''}`;
      arr.push({
        code,
        normalizedSearchStr: haystack.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      });
    });
    return arr;
  }, [baseMap]);

  const actualSearchIndex = useMemo(() => {
    const arr: { code: string; normalizedSearchStr: string }[] = [];
    actualMap.forEach((item, code) => {
      const haystack = `${code} ${item.desc || ''} ${item.dept || ''}`;
      arr.push({
        code,
        normalizedSearchStr: haystack.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      });
    });
    return arr;
  }, [actualMap]);

  const ventasSearchIndex = useMemo(() => {
    const arr: { code: string; normalizedSearchStr: string }[] = [];
    ventasMap.forEach((item, code) => {
      const haystack = `${code} ${item.desc || ''} ${item.dept || ''}`;
      arr.push({
        code,
        normalizedSearchStr: haystack.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      });
    });
    return arr;
  }, [ventasMap]);

  const providersSearchIndex = useMemo(() => {
    const index: { code: string; normalizedSearchStr: string; finalDescStr: string; bestItem: any }[] = [];
    providersMap.forEach((provList, code) => {
      // Filter provList to valid items within historyMonths limit
      const validProvList = provList.filter(x => {
        const parsed = parseDateSafely(String(x.date ?? '').trim(), historyMonths);
        return parsed && !parsed.isFuture;
      });

      if (validProvList.length === 0) return;

      const itemWithDesc = validProvList.find(x => x.desc || x.descripcion || x.description || x.name);
      const descStr = itemWithDesc 
        ? String(itemWithDesc.desc || itemWithDesc.descripcion || itemWithDesc.description || itemWithDesc.name || '')
        : '';
        
      const fallbackItem = validProvList[0];
      if (!fallbackItem) return;
      
      const finalDescStr = descStr || String(fallbackItem.providerName || fallbackItem.name || 'PRODUCTO EN PROVEEDORES');

      const allTexts = validProvList.map(x => 
        `${x.providerName || ''} ${x.provider || ''} ${x.desc || ''} ${x.descripcion || ''} ${x.description || ''} ${x.name || ''}`
      ).join(' ');

      const rawHaystack = `${code} ${finalDescStr} ${allTexts}`;
      const normalizedSearchStr = rawHaystack.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      index.push({
        code,
        normalizedSearchStr,
        finalDescStr,
        bestItem: itemWithDesc || fallbackItem
      });
    });
    return index;
  }, [providersMap, historyMonths]);

  const providersSearchIndexMap = useMemo(() => {
    const map = new Map<string, typeof providersSearchIndex[0]>();
    providersSearchIndex.forEach(item => map.set(item.code, item));
    return map;
  }, [providersSearchIndex]);

  const baseTrieIndex = useMemo(() => {
    return new FastTrieSearchIndex(baseSearchIndex);
  }, [baseSearchIndex]);

  const actualTrieIndex = useMemo(() => {
    return new FastTrieSearchIndex(actualSearchIndex);
  }, [actualSearchIndex]);

  const ventasTrieIndex = useMemo(() => {
    return new FastTrieSearchIndex(ventasSearchIndex);
  }, [ventasSearchIndex]);

  const providersTrieIndex = useMemo(() => {
    return new FastTrieSearchIndex(providersSearchIndex);
  }, [providersSearchIndex]);

  const [pending, setPending] = useState<Record<string, PendingItem>>(() => {
    try {
      const stored = localStorage.getItem('omega_v19_pending');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });
  const [discrepancies, setDiscrepancies] = useState<Record<string, DiscrepancyItem>>(() => {
    try {
      const stored = localStorage.getItem('omega_v19_discrepancies');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });
  const [cart, setCart] = useState<Record<string, { qty: number; desc: string; originType: string }>>(() => {
    try {
      const stored = localStorage.getItem('omega_v19_cart');
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed.cart || {};
      }
    } catch {}
    return {};
  });
  const [edited, setEdited] = useState<Record<string, boolean>>(() => {
    try {
      const stored = localStorage.getItem('omega_v19_cart');
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed.edited || {};
      }
    } catch {}
    return {};
  });
  
  // Navigation & filter states
  const [isBasicMode, setIsBasicMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_is_basic_mode');
    return saved !== null ? JSON.parse(saved) : false;
  });
  const [tab, setTab] = useState<string>('all');
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [localSearchInput, setLocalSearchInput] = useState<string>('');
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [showGoogleSheetsModal, setShowGoogleSheetsModal] = useState<boolean>(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(localSearchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearchInput]);

  const [provFilter, setProvFilter] = useState<string>('all');
  const [accessibilityMode, setAccessibilityMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_accessibility_mode');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [blockAge, setBlockAge] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_blockAge');
    return saved !== null ? JSON.parse(saved) : false;
  });
  const [hideArr, setHideArr] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_hideArr');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [useInventoryMax, setUseInventoryMax] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_useInventoryMax');
    return saved !== null ? JSON.parse(saved) : false;
  });
  const [flagEqualInvSales, setFlagEqualInvSales] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_flag_equal_inv_sales');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [searchInJSON, setSearchInJSON] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_search_in_json');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [orderMode, setOrderMode] = useState<'TRADICIONAL' | 'VENTA_PERIODO'>(() => {
    const saved = localStorage.getItem('omega_order_mode');
    return (saved === 'VENTA_PERIODO' || saved === 'TRADICIONAL') ? saved : 'TRADICIONAL';
  });

  const [isFilaPorFilaView, setIsFilaPorFilaView] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_is_fila_por_fila');
    return saved !== null ? JSON.parse(saved) : false;
  });

  const [showExtraTabs, setShowExtraTabs] = useState<boolean>(() => {
    const saved = localStorage.getItem('omega_show_extra_tabs');
    return saved !== null ? JSON.parse(saved) : false;
  });

  const handleSetFilaPorFilaView = (val: boolean) => {
    setIsFilaPorFilaView(val);
    localStorage.setItem('omega_is_fila_por_fila', JSON.stringify(val));
    addLog(`Vista Fila por Fila ${val ? 'activada' : 'desactivada'}`);
    addToast(`Vista Fila por Fila ${val ? 'activada' : 'desactivada'}`, 'info');
  };

  const handleSetShowExtraTabs = (val: boolean) => {
    setShowExtraTabs(val);
    localStorage.setItem('omega_show_extra_tabs', JSON.stringify(val));
    if (!val && (mainScreen === 'analisis' || mainScreen === 'historial' || mainScreen === 'kardex')) {
      setMainScreen('pedidos');
    }
    addLog(`Pestañas avanzadas (Análisis, Historial, Kárdex) ${val ? 'activadas' : 'desactivadas'}`);
    addToast(`Pestañas avanzadas ${val ? 'activadas' : 'desactivadas'}`, 'info');
  };

  const handleUpdateOrderMode = (mode: 'TRADICIONAL' | 'VENTA_PERIODO') => {
    setOrderMode(mode);
    localStorage.setItem('omega_order_mode', mode);
    addLog(`Modo de Generación de Pedidos cambiado a ${mode}`);
    addToast(`Modo de Pedidos establecido en ${mode === 'VENTA_PERIODO' ? 'Venta Período (Fila por Fila)' : 'Tradicional Completo'}`, 'info');
  };

  const handleSetSearchInJSON = (val: boolean) => {
    setSearchInJSON(val);
    localStorage.setItem('omega_search_in_json', JSON.stringify(val));
    addLog(`Búsqueda en Catálogo Proveedores (JSON) ${val ? 'activada' : 'desactivada'}`);
    addToast(`Búsqueda en Catálogo Proveedores (JSON) ${val ? 'activada' : 'desactivada'}`, 'info');
  };
  const [workerName, setWorkerName] = useState<string>(() => localStorage.getItem('omega_worker_name') || '');
  const [isUserControlUnlocked, setIsUserControlUnlocked] = useState<boolean>(false);
  const [showPasswordPromptForAdmin, setShowPasswordPromptForAdmin] = useState<boolean>(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState<string>('');
  const [loginSelectVal, setLoginSelectVal] = useState<string>('farmacia_aux');
  const [floatingWidgetOpen, setFloatingWidgetOpen] = useState<boolean>(true);
  const [floatingPos, setFloatingPos] = useState<{ x: number; y: number }>(() => {
    const saved = localStorage.getItem('omega_floating_pos');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return { x: window.innerWidth - 280, y: 150 };
  });
  const isDraggingRef = React.useRef(false);
  const dragStartRef = React.useRef({ x: 0, y: 0 });
  const elementStartRef = React.useRef({ x: 0, y: 0 });
  const [hasMoved, setHasMoved] = useState(false);

  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const handleCloseSearchModal = () => {
    setShowSearchModal(false);
    setPopupSearchQuery('');
    setLocalSearchInput('');
    setSearchQuery('');
  };

  useEffect(() => {
    if (showSearchModal) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [showSearchModal]);

  useEffect(() => {
    if (!showSearchModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseSearchModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSearchModal]);
  
  // File metadata
  const [files, setFiles] = useState<AppFiles>(() => {
    try {
      const stored = localStorage.getItem('omega_v19_files');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });
  const [maxHeader, setMaxHeader] = useState<string>(() => localStorage.getItem('omega_v19_maxHeader') || '');
  const [orderClosed, setOrderClosed] = useState<boolean>(() => localStorage.getItem('omega_v19_orderClosed') === 'true');
  const [branch, setBranch] = useState<string>(() => {
    const fixed = localStorage.getItem('omega_fixed_sucursal');
    if (fixed) return fixed;
    const savedBranch = localStorage.getItem('omega_branch');
    if (savedBranch) return savedBranch;
    try {
      const savedList = localStorage.getItem('omega_branches_list');
      if (savedList) {
        const arr = JSON.parse(savedList);
        if (Array.isArray(arr) && arr.length > 0) return arr[0];
      }
    } catch (e) {}
    return 'SAN MARTIN';
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  
  // Audit log list
  const [logs, setLogs] = useState<{ timestamp: string; username: string; action: string }[]>(() => {
    try {
      const stored = localStorage.getItem('omega_v19_logs');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  
  // Dialog / Toast states
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [selectedRowDetail, setSelectedRowDetail] = useState<RowData | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    extraMessage?: string;
  } | null>(null);
  
  const [toasts, setToasts] = useState<{ id: string | number; message: string; type: 'success' | 'info' | 'error' }[]>([]);

  const [popupSearchQuery, setPopupSearchQuery] = useState<string>('');
  const deferredPopupSearchQuery = useDeferredValue(popupSearchQuery);
  const [popupTypeFilter, setPopupTypeFilter] = useState<'all' | 'inventory' | 'provider_ext'>('all');
  const [discrepancyFilter, setDiscrepancyFilter] = useState<'all' | 'pedido' | 'nopedido_ventas' | 'nopedido_sinventas' | 'nopedido'>('all');
  const [discrepancySearch, setDiscrepancySearch] = useState<string>('');
  const [discrepancyDateFilter, setDiscrepancyDateFilter] = useState<string>('all');
  const [kardexModalCode, setKardexModalCode] = useState<string | null>(null);
  const [providerSelector, setProviderSelector] = useState<{
    code: string;
    desc: string;
    currentProviderId?: string;
  } | null>(null);

  // OMEGA Core Expanded States
  const [mainScreen, setMainScreen] = useState<'pedidos' | 'analisis' | 'kardex' | 'usuarios'>('pedidos');
  const [selectedProviders, setSelectedProviders] = useState<Map<string, string>>(new Map());
  const [customProductsMap, setCustomProductsMap] = useState<Map<string, CatalogItem>>(new Map());
  const [productNotesMap, setProductNotesMap] = useState<Map<string, ProductNote>>(new Map());
  const [kardexList, setKardexList] = useState<KardexEntry[]>([]);
  const [showNewProductModal, setShowNewProductModal] = useState<boolean>(false);
  const [showSummaryModal, setShowSummaryModal] = useState<boolean>(false);
  const [showPhysicalCountModal, setShowPhysicalCountModal] = useState<boolean>(false);
  const [showColVisModal, setShowColVisModal] = useState<boolean>(false);
  const [colVisAdmin, setColVisAdmin] = useState<ColumnVisibilityConfig>(() => {
    try {
      const saved = localStorage.getItem('omega_column_visibility_admin_v1');
      if (saved) return JSON.parse(saved);
      const old = localStorage.getItem('omega_column_visibility_v2');
      if (old) return JSON.parse(old);
    } catch (e) {}
    return DEFAULT_COLUMN_VISIBILITY;
  });

  const [colVisAuxiliar, setColVisAuxiliar] = useState<ColumnVisibilityConfig>(() => {
    try {
      const saved = localStorage.getItem('omega_column_visibility_auxiliar_v1');
      if (saved) return JSON.parse(saved);
      const old = localStorage.getItem('omega_column_visibility_v2');
      if (old) {
        const parsed = JSON.parse(old);
        return { ...parsed, teorico: false, discrepancyTeorico: false };
      }
    } catch (e) {}
    return {
      ...DEFAULT_COLUMN_VISIBILITY,
      teorico: false,
      discrepancyTeorico: false,
    };
  });

  const handleUpdateColVisAdmin = (config: ColumnVisibilityConfig) => {
    setColVisAdmin(config);
    localStorage.setItem('omega_column_visibility_admin_v1', JSON.stringify(config));
  };

  const handleUpdateColVisAuxiliar = (config: ColumnVisibilityConfig) => {
    setColVisAuxiliar(config);
    localStorage.setItem('omega_column_visibility_auxiliar_v1', JSON.stringify(config));
  };

  const [popupColVisAdmin, setPopupColVisAdmin] = useState<PopupColumnVisibilityConfig>(() => {
    try {
      const saved = localStorage.getItem('omega_popup_col_vis_admin');
      if (saved) return JSON.parse(saved);
      const old = localStorage.getItem('omega_popup_column_visibility_v1');
      if (old) return JSON.parse(old);
    } catch (e) {}
    return DEFAULT_POPUP_COLUMN_VISIBILITY;
  });

  const [popupColVisAuxiliar, setPopupColVisAuxiliar] = useState<PopupColumnVisibilityConfig>(() => {
    try {
      const saved = localStorage.getItem('omega_popup_col_vis_auxiliar');
      if (saved) return JSON.parse(saved);
      const old = localStorage.getItem('omega_popup_column_visibility_v1');
      if (old) return JSON.parse(old);
    } catch (e) {}
    return DEFAULT_POPUP_COLUMN_VISIBILITY;
  });

  const handleUpdatePopupColVisAdmin = (config: PopupColumnVisibilityConfig) => {
    setPopupColVisAdmin(config);
    localStorage.setItem('omega_popup_col_vis_admin', JSON.stringify(config));
  };

  const handleUpdatePopupColVisAuxiliar = (config: PopupColumnVisibilityConfig) => {
    setPopupColVisAuxiliar(config);
    localStorage.setItem('omega_popup_col_vis_auxiliar', JSON.stringify(config));
  };

  const [simplifyNextCycleMode, setSimplifyNextCycleMode] = useState<boolean>(() => {
    return localStorage.getItem('omega_simplifyNextCycleMode') !== 'false';
  });

  const handleUpdateSimplifyNextCycleMode = (val: boolean) => {
    setSimplifyNextCycleMode(val);
    localStorage.setItem('omega_simplifyNextCycleMode', String(val));
  };

  // Compute effective column visibility depending on logged-in user role
  const colVisibility = currentUser?.role === 'admin' ? colVisAdmin : colVisAuxiliar;
  const popupColVis = currentUser?.role === 'admin' ? popupColVisAdmin : popupColVisAuxiliar;

  const handleUpdateColumnVisibility = (config: ColumnVisibilityConfig) => {
    if (currentUser?.role === 'admin') {
      handleUpdateColVisAdmin(config);
    } else {
      handleUpdateColVisAuxiliar(config);
    }
  };

  const handleUpdatePopupColumnVisibility = (config: PopupColumnVisibilityConfig) => {
    if (currentUser?.role === 'admin') {
      handleUpdatePopupColVisAdmin(config);
    } else {
      handleUpdatePopupColVisAuxiliar(config);
    }
  };

  const [popupColWidths, setPopupColWidths] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem('omega_popup_column_widths_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      status: 55,
      code: 110,
      desc: 320,
      stock: 80,
      vend: 70,
      prov: 220,
      sugerido: 90,
      pedido: 120,
      action: 110
    };
  });

  const POPUP_COLS_DEF: Record<string, { label: string; defaultWidth: number }> = {
    status: { label: 'Estado', defaultWidth: 55 },
    code: { label: 'Código', defaultWidth: 110 },
    desc: { label: 'Descripción / Producto', defaultWidth: 320 },
    stock: { label: 'Stock', defaultWidth: 80 },
    vend: { label: 'Ventas', defaultWidth: 70 },
    prov: { label: 'Proveedor / Oferta', defaultWidth: 220 },
    sugerido: { label: 'Sugerido', defaultWidth: 90 },
    pedido: { label: 'Pedido Manual', defaultWidth: 120 },
    action: { label: 'Acción', defaultWidth: 110 }
  };

  const handlePopupResizeStart = (e: React.MouseEvent, colId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.pageX;
    const startWidth = popupColWidths[colId] || POPUP_COLS_DEF[colId]?.defaultWidth || 100;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.pageX - startX;
      const newWidth = Math.max(40, startWidth + deltaX);
      setPopupColWidths(prev => ({
        ...prev,
        [colId]: newWidth
      }));
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      setPopupColWidths(current => {
        localStorage.setItem('omega_popup_column_widths_v1', JSON.stringify(current));
        return current;
      });
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };
  const [newProdForm, setNewProdForm] = useState({
    code: '',
    desc: '',
    cost: 0,
    price: 0,
    dept: 'PRODUCTOS NUEVOS',
    qty: 1
  });

  // Initialize
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F3' || ((e.ctrlKey || e.metaKey) && e.key === 'f')) {
        e.preventDefault();
        setShowSearchModal(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    // Load active session user if any
    try {
      const storedSession = localStorage.getItem(KEY_SESSION);
      if (storedSession) {
        const u = JSON.parse(storedSession);
        setCurrentUser(u);
        if (u) {
          setWorkerName(u.fullName);
          localStorage.setItem('omega_worker_name', u.fullName);
          if (u.role === 'admin') {
            setIsUserControlUnlocked(true);
          }
        }
      } else {
        setCurrentUser(null);
        setWorkerName('');
        localStorage.removeItem('omega_worker_name');
      }
    } catch (e) {
      setCurrentUser(null);
      setWorkerName('');
    }

    // Restore Maps from IndexedDB
    const restoreMaps = async () => {
      try {
        const baseEntries = await getFromDB<[string, CatalogItem][]>('baseMap');
        if (baseEntries && baseEntries.length > 0) setBaseMap(new Map(baseEntries));

        const actualEntries = await getFromDB<[string, CatalogItem][]>('actualMap');
        if (actualEntries && actualEntries.length > 0) setActualMap(new Map(actualEntries));

        const ventasEntries = await getFromDB<[string, VentasItem][]>('ventasMap');
        if (ventasEntries && ventasEntries.length > 0) setVentasMap(new Map(ventasEntries));

        const prevVentasEntries = await getFromDB<[string, VentasItem][]>('prevVentasMap');
        if (prevVentasEntries && prevVentasEntries.length > 0) setPrevVentasMap(new Map(prevVentasEntries));

        const maximosEntries = await getFromDB<[string, number][]>('maximosMap');
        if (maximosEntries && maximosEntries.length > 0) {
          setMaximosMap(new Map(maximosEntries));
        }

        const providersEntries = await getFromDB<[string, any[]][]>('providersMap');
        if (providersEntries && providersEntries.length > 0) {
          setProvidersMap(new Map(providersEntries));
        }

        // Load historical sales from IndexedDB into memory
        await loadStoredHistoricalSalesAsync();

        // Always trigger a background sync to keep maximums, providers and quarterly sales fully fresh on load
        loadMaximosOnline(true);
        loadProvidersOnline(true);
        syncSalesOnline(true);

        // Expanded states
        const providersOverride = await getFromDB<[string, string][]>('selectedProviders');
        if (providersOverride && providersOverride.length > 0) {
          setSelectedProviders(new Map(providersOverride));
        }

        const customProducts = await getFromDB<[string, CatalogItem][]>('customProductsMap');
        if (customProducts && customProducts.length > 0) {
          setCustomProductsMap(new Map(customProducts));
        }

        const notesEntries = await getFromDB<[string, ProductNote][]>('productNotesMap');
        if (notesEntries && notesEntries.length > 0) {
          setProductNotesMap(new Map(notesEntries));
        }

        const kardex = await getFromDB<KardexEntry[]>('kardexList');
        if (kardex && kardex.length > 0) {
          setKardexList(kardex);
        }

        const savedSnapshot = await getFromDB<any[]>('closedOrderSnapshot');
        if (savedSnapshot && Array.isArray(savedSnapshot) && savedSnapshot.length > 0) {
          setClosedOrderSnapshot(savedSnapshot);
        }

        const savedCycleHistory = await getFromDB<CycleHistoryEntry[]>('cycleHistoryList');
        if (savedCycleHistory && Array.isArray(savedCycleHistory) && savedCycleHistory.length > 0) {
          setCycleHistoryList(savedCycleHistory);
        }

        // Restore pending items from IndexedDB if not in localStorage or if localStorage was emptied
        const savedPending = await getFromDB<Record<string, PendingItem>>('pending') || await getFromDB<Record<string, PendingItem>>(KEY_PENDING);
        if (savedPending && Object.keys(savedPending).length > 0) {
          setPending(prev => Object.keys(prev).length > 0 ? prev : savedPending);
        }

        // Restore cart data from IndexedDB fallback
        const savedCartData = await getFromDB<{ cart: any; edited: any }>(KEY_CART);
        if (savedCartData && savedCartData.cart && Object.keys(savedCartData.cart).length > 0) {
          setCart(prev => Object.keys(prev).length > 0 ? prev : savedCartData.cart);
          if (savedCartData.edited) {
            setEdited(prev => Object.keys(prev).length > 0 ? prev : savedCartData.edited);
          }
        }
      } catch (e) {
        console.error('Failed to restore maps from IndexedDB', e);
        loadMaximosOnline(true);
        loadProvidersOnline(true);
        syncSalesOnline(true);
      }
    };
    restoreMaps();
  }, []);

  // Background auto-sync providers and quarterly sales every 10 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      loadProvidersOnline(true);
      syncSalesOnline(true);
    }, 10 * 60 * 1000); // 10 minutes
    return () => clearInterval(interval);
  }, []);

  // Save Cart to persistent storage with dual-layer safety (LocalStorage + IndexedDB)
  useEffect(() => {
    const handler = setTimeout(() => {
      safeSetLocalStorage(KEY_CART, { cart, edited });
    }, 250);
    return () => clearTimeout(handler);
  }, [cart, edited]);

  // Save Pending items with dual-layer safety
  useEffect(() => {
    const handler = setTimeout(() => {
      safeSetLocalStorage(KEY_PENDING, pending);
      saveToDB('pending', pending);
    }, 250);
    return () => clearTimeout(handler);
  }, [pending]);

  // Save Discrepancies with dual-layer safety
  useEffect(() => {
    const handler = setTimeout(() => {
      safeSetLocalStorage('omega_v19_discrepancies', discrepancies);
    }, 300);
    return () => clearTimeout(handler);
  }, [discrepancies]);

  // Save files metadata and keep strictly in sync with actual Map sizes
  useEffect(() => {
    setFiles(prev => {
      let changed = false;
      const updated = { ...prev };
      if (!baseMap.size && updated.base) {
        updated.base = undefined;
        changed = true;
      }
      if (!ventasMap.size && updated.ventas) {
        updated.ventas = undefined;
        changed = true;
      }
      if (!actualMap.size && updated.actual) {
        updated.actual = undefined;
        changed = true;
      }
      return changed ? updated : prev;
    });

    if (Object.keys(files).length > 0) {
      localStorage.setItem('omega_v19_files', JSON.stringify(files));
    } else {
      localStorage.removeItem('omega_v19_files');
    }
  }, [files, baseMap.size, ventasMap.size, actualMap.size]);

  useEffect(() => {
    if (maxHeader) {
      localStorage.setItem('omega_v19_maxHeader', maxHeader);
    }
  }, [maxHeader]);

  useEffect(() => {
    localStorage.setItem('omega_v19_orderClosed', String(orderClosed));
  }, [orderClosed]);

  // Save Map states to IndexedDB asynchronously with debouncing
  useEffect(() => {
    if (baseMap.size > 0) {
      const handler = setTimeout(() => saveToDB('baseMap', Array.from(baseMap.entries())), 500);
      return () => clearTimeout(handler);
    } else {
      removeFromDB('baseMap');
    }
  }, [baseMap]);

  useEffect(() => {
    if (actualMap.size > 0) {
      const handler = setTimeout(() => saveToDB('actualMap', Array.from(actualMap.entries())), 500);
      return () => clearTimeout(handler);
    } else {
      removeFromDB('actualMap');
    }
  }, [actualMap]);

  useEffect(() => {
    if (ventasMap.size > 0) {
      const handler = setTimeout(() => saveToDB('ventasMap', Array.from(ventasMap.entries())), 500);
      return () => clearTimeout(handler);
    } else {
      removeFromDB('ventasMap');
    }
  }, [ventasMap]);

  useEffect(() => {
    if (prevVentasMap.size > 0) {
      const handler = setTimeout(() => saveToDB('prevVentasMap', Array.from(prevVentasMap.entries())), 500);
      return () => clearTimeout(handler);
    } else {
      removeFromDB('prevVentasMap');
    }
  }, [prevVentasMap]);

  useEffect(() => {
    if (maximosMap.size > 0) {
      const handler = setTimeout(() => saveToDB('maximosMap', Array.from(maximosMap.entries())), 500);
      return () => clearTimeout(handler);
    }
  }, [maximosMap]);

  useEffect(() => {
    if (selectedProviders.size > 0) {
      const handler = setTimeout(() => saveToDB('selectedProviders', Array.from(selectedProviders.entries())), 500);
      return () => clearTimeout(handler);
    }
  }, [selectedProviders]);

  useEffect(() => {
    const handler = setTimeout(() => saveToDB('customProductsMap', Array.from(customProductsMap.entries())), 500);
    return () => clearTimeout(handler);
  }, [customProductsMap]);

  useEffect(() => {
    const handler = setTimeout(() => saveToDB('productNotesMap', Array.from(productNotesMap.entries())), 500);
    return () => clearTimeout(handler);
  }, [productNotesMap]);

  useEffect(() => {
    const handler = setTimeout(() => saveToDB('kardexList', kardexList), 500);
    return () => clearTimeout(handler);
  }, [kardexList]);

  // Security check: Force Auxiliar (pharmacist) to 'pedidos', 'analisis', or 'historial' view
  useEffect(() => {
    if (currentUser?.role === 'pharmacist' && mainScreen !== 'pedidos' && mainScreen !== 'analisis' && mainScreen !== 'historial') {
      setMainScreen('pedidos');
    }
  }, [currentUser, mainScreen]);

  const addLog = (action: string) => {
    const timestamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const username = currentUser ? currentUser.username : 'sistema';
    const newLog = { timestamp, username, action };
    const updatedLogs = [...logs, newLog].slice(-50); // Keep last 50
    setLogs(updatedLogs);
    localStorage.setItem(KEY_LOGS, JSON.stringify(updatedLogs));
  };

  let toastSeqCounter = 0;
  const addToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    toastSeqCounter++;
    const id = `${Date.now()}-${toastSeqCounter}-${Math.random().toString(36).substring(2, 7)}`;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  // Helper date/time functions
  const today = () => new Date().toISOString().slice(0, 10);
  
  const getFileDate = (name: string) => {
    const m = String(name || '').match(/(\d{2})[-_](\d{2})[-_](\d{2,4})/);
    if (!m) return today();
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    return `${y}-${m[2]}-${m[1]}`;
  };

  const parseExcelDate = (v: any) => {
    if (v == null || v === '') return '';
    if (typeof v === 'number') {
      try {
        const d = XLSX.SSF.parse_date_code(v);
        if (d) return `${String(d.d).padStart(2, '0')}/${String(d.m).padStart(2, '0')}/${d.y}`;
      } catch (e) {}
    }
    let s = String(v).trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const [y, m, d] = s.slice(0, 10).split('-');
      return `${d}/${m}/${y}`;
    }
    return s;
  };

  const dateToObj = (v: string) => {
    if (!v) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00');
    const p = String(v).split(/[\/\-]/).map(Number);
    if (p.length >= 3) {
      const y = p[2] < 100 ? 2000 + p[2] : p[2];
      const d = new Date(y, p[1] - 1, p[0]);
      if (!isNaN(d.getTime())) return d;
    }
    return null;
  };

  const daysSince = (v: string) => {
    const d = dateToObj(v);
    if (!d) return '';
    return Math.max(0, Math.floor((new Date().getTime() - d.getTime()) / 86400000)) + 'd';
  };

  const ageText = (fecha: string) => {
    const d = dateToObj(fecha);
    if (!d) return 'Sin fecha';
    const days = Math.floor((new Date().getTime() - d.getTime()) / 86400000);
    if (days <= 0) return 'No ha caducado';
    if (days <= 180) return 'No han pasado 6 meses';
    if (days <= 335) return 'Han pasado más de 6 meses';
    return 'Tiene más de 11 meses';
  };

  const nval = (v: any) => {
    if (typeof v === 'number') return v;
    const s = String(v ?? '').replace(/[$,\s]/g, '').replace(/[^0-9.\-]/g, '');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  };

  const normCode = (v: any) => {
    if (v == null) return '';
    let s = '';
    if (typeof v === 'number' && Number.isFinite(v)) {
      s = String(Math.trunc(v));
    } else {
      s = String(v).trim();
    }
    if (!s) return '';
    s = s.replace(/^'/, '').replace(/^\.+/, '').replace(/\.0+$/, '');
    if (/[eE][+\-]?\d+/.test(s)) {
      const n = Number(s);
      if (Number.isFinite(n)) s = String(Math.trunc(n));
    }
    if (/^\d+\.\d+$/.test(s)) s = String(Math.trunc(Number(s)));
    s = s.replace(/^0+/, ''); // Strip leading zeros for robust barcode matching (e.g., matching 0750123... to 750123...)
    return s || '0';
  };

  // State calculations exactly as OMEGA CORE
  const cycleStatus = () => {
    if (!baseMap.size) return 'SIN_BASE';
    if (baseMap.size && !ventasMap.size) return 'BASE_CARGADA';
    if (baseMap.size && ventasMap.size && orderClosed) return 'PEDIDO_EXPORTADO';
    if (baseMap.size && ventasMap.size) return 'CICLO_CALCULADO';
    return 'SIN_BASE';
  };

  const isCycleCalculated = cycleStatus() === 'CICLO_CALCULADO' || cycleStatus() === 'PEDIDO_EXPORTADO';
  const isWaitingForActual = false;

  const prepareNewCycle = () => {
    if (ventasMap.size > 0) {
      const prevMap = new Map<string, any>();
      ventasMap.forEach((v, code) => {
        const base = baseMap.get(code);
        prevMap.set(code, {
          ...v,
          invAnt: base ? Number(base.inv || 0) : 0
        });
      });
      setPrevVentasMap(prevMap);
    }
    setVentasMap(new Map());
    setCart({});
    setEdited({});
    setOrderClosed(false);
    localStorage.setItem('omega_v19_orderClosed', 'false');
    addLog('Se preparó nuevo ciclo: listo para cargar nuevo inventario y ventas.');
    addToast('Nuevo ciclo preparado con éxito.', 'info');
  };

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

  const EMPTY_PROVIDER_INFO = {
    count: 0,
    stock: 0,
    text: 'Sin proveedor',
    provDate: '',
    provDateOutdated: false,
    bestProviderName: '',
    colorState: 'gris' as const,
    bestProviderPrice: 0,
    date: ''
  };

  const providerInfo = useCallback((code: string, pedidoQty = 0) => {
    if (!processedProvidersMap || processedProvidersMap.size === 0) {
      return EMPTY_PROVIDER_INFO;
    }
    const provList = processedProvidersMap.get(code);
    if (!provList || provList.length === 0) {
      return EMPTY_PROVIDER_INFO;
    }

    const raw = provList
      .map(x => ({
        exist: Number(x.existence ?? x.existencia ?? x.stock ?? x.cant ?? x.cantidad ?? 0),
        providerName: String(x.providerName ?? x.name ?? 'Proveedor').trim(),
        providerId: String(x.provider ?? x.proveedor ?? 'P').trim(),
        price: Number(x.price ?? x.precio ?? x.cost ?? x.costo ?? x.net_cost ?? x.costo_neto ?? x.neto ?? 0),
        date: String(x.date ?? '').trim(),
        isNotAvailable: !!x.isNotAvailable
      }));

    const availableRaw = raw.filter(x => x.exist > 0 && !x.isNotAvailable);
    const displayRaw = availableRaw.length > 0 ? availableRaw : raw;
      
    const count = raw.length;
    if (!displayRaw.length) {
      return {
        count: 0,
        stock: 0,
        text: 'Sin proveedor',
        bestProviderName: '',
        colorState: 'gris' as const,
        bestProviderPrice: 0,
        date: ''
      };
    }

    const processed = displayRaw.map(x => {
      const provMaxTs = maxTimestampByProvider.get(x.providerId) || 0;
      const isVieja = isDateVieja(x.date, provMaxTs, historyMonths);
      const isFutura = isFutureDateObj(x.date, historyMonths);
      return {
        ...x,
        isVieja,
        isFutura
      };
    });

    // 1. Check if there is an overridden/selected provider
    let bestProv = null;
    const overrideId = selectedProviders.get(code);
    if (overrideId) {
      bestProv = processed.find(x => x.providerId === overrideId);
    }

    // 2. If no override, sort to find the best provider: cheaper non-old first
    if (!bestProv) {
      const sorted = [...processed].sort((a, b) => {
        const aAvail = a.exist > 0 && !a.isNotAvailable ? 1 : 0;
        const bAvail = b.exist > 0 && !b.isNotAvailable ? 1 : 0;
        if (aAvail !== bAvail) {
          return bAvail - aAvail;
        }

        const aBad = a.isVieja || a.isFutura;
        const bBad = b.isVieja || b.isFutura;
        
        if (aBad !== bBad) {
          return aBad ? 1 : -1; // recent (non-bad) first
        }

        if (a.price > 0 && b.price > 0) {
          if (a.price !== b.price) {
            return a.price - b.price; // cheapest first
          }
        } else if (a.price > 0) {
          return -1;
        } else if (b.price > 0) {
          return 1;
        }
        return b.exist - a.exist; // highest stock first
      });
      bestProv = sorted[0];
    }

    const bestStock = bestProv.exist;
    const bestName = bestProv.providerName;
    const bestId = bestProv.providerId;
    const bestPrice = bestProv.price;
    const bestDate = bestProv.date;
    const isAvailable = bestStock > 0 && !bestProv.isNotAvailable;

    let colorState: 'verde' | 'amarillo' | 'naranja' | 'cobre' | 'rojo' | 'rojo_negrita' | 'gris' = 'rojo';

    if (!isAvailable) {
      colorState = 'gris';
    } else if (pedidoQty > 0 && bestStock < pedidoQty) {
      colorState = 'rojo_negrita';
    } else if (bestStock >= 100) {
      colorState = 'verde';
    } else if (bestStock >= 50) {
      colorState = 'amarillo';
    } else if (bestStock >= 20) {
      colorState = 'naranja';
    } else if (bestStock >= 10) {
      colorState = 'cobre';
    } else {
      colorState = 'rojo';
    }

    const fullDate = getFullDate(bestDate);
    const dateText = fullDate ? ` (${fullDate})` : '';

    // TEXT DISPLAY RULE: Show provider ID (like P8) and stock and full date
    const text = isAvailable 
      ? `${bestId} / ${bestStock}${dateText}`
      : `${bestId} / NO DISP${dateText}`;

    const bestProvMaxTs = maxTimestampByProvider.get(bestId) || 0;
    const provDateOutdated = isDateVieja(bestDate, bestProvMaxTs, historyMonths) || isFutureDateObj(bestDate, historyMonths);

    return {
      count,
      stock: bestStock,
      text,
      provDate: fullDate,
      provDateOutdated,
      bestProviderName: bestName,
      colorState,
      bestProviderPrice: bestPrice,
      date: bestDate
    };
  }, [processedProvidersMap, selectedProviders, maxTimestampByProvider, historyMonths]);

  const providerInfoCacheMap = useMemo(() => {
    return new Map<string, ReturnType<typeof providerInfo>>();
  }, [processedProvidersMap, selectedProviders, maxTimestampByProvider, historyMonths]);

  const getProviderInfoCached = useCallback((code: string, displayPedido = 0) => {
    const key = `${code}_${displayPedido}`;
    if (providerInfoCacheMap.has(key)) {
      return providerInfoCacheMap.get(key)!;
    }
    const result = providerInfo(code, displayPedido);
    providerInfoCacheMap.set(key, result);
    return result;
  }, [providerInfo, providerInfoCacheMap]);

  const maxFor = (code: string, act: Partial<CatalogItem>, base: Partial<CatalogItem>) => {
    // ALWAYS and ONLY take maximums from GitHub online (stored in maximosMap).
    // Do NOT take any values from Excel/xlsx catalog columns (act?.max or base?.max) nor local uploaded sheets.
    const ext = Number(maximosMap.get(code) || 0);
    return ext;
  };

  const roundClosedPack = (qty: number, max: number) => {
    qty = Math.max(0, Math.ceil(Number(qty || 0)));
    max = Math.max(0, Math.ceil(Number(max || 0)));
    if (qty <= 0 || max <= 0) return 0;
    if (max <= 10) return Math.min(qty, max);
    
    // Closed packs IA rules matching OMEGA limits
    const packs = [5, 10, 15, 20, 25, 30, 35, 40];
    const closed = packs.find(p => qty <= p);
    if (closed) return closed;
    return Math.ceil(qty / 5) * 5;
  };

  const coverageInfo = (vend: number, inv: number, max: number) => {
    vend = Number(vend || 0);
    inv = Number(inv || 0);
    max = Number(max || 0);
    const cycles = vend > 0 ? inv / vend : 999;
    const pct = max > 0 ? inv / max : 0;
    const aguanta = vend > 0 ? inv >= vend * 2 : (inv > 0);
    const faltaCiclo = vend > 0 ? Math.max(0, (vend * 2) - inv) : 0;
    return { cycles, pct, aguanta, faltaCiclo };
  };

  const isBugambiliaText = (desc: string, dept: string) => {
    return /bugambilia/i.test(`${desc || ''} ${dept || ''}`);
  };

  const suggestedPedido = (
    vend: number, 
    inv: number, 
    max: number, 
    blocked: boolean, 
    noVenta: boolean, 
    llego: boolean, 
    bugambilia: boolean, 
    pendingQty: number = 0, 
    isRepeatedSale: boolean = false,
    bajaVisible: number = 0,
    hasStockIncrease: boolean = false
  ) => {
    if (noVenta || llego || blocked || bugambilia || pendingQty > 0 || hasStockIncrease) return 0;
    if (!max || max <= 0) return 0;
    vend = Number(vend || 0);
    inv = Number(inv || 0);
    max = Number(max || 0);

    // Regla de Cobertura / Stock Suficiente:
    // Evalúa el porcentaje de cobertura = inv / max.
    // Si la cobertura es >= 60% (>= 0.60), la sugerencia DEBE SER 0 piezas.
    const coverage = inv / max;
    if (coverage >= 0.60) return 0;

    // Únicamente si la cobertura es menor al 60% (< 0.60), se calcula:
    // SUG 1 = Inventario Máximo - Inventario Actual
    const faltante = Math.max(0, max - inv);
    return roundClosedPack(faltante, max);
  };

  // Build base rows array matching full calculations without search-query dependencies
  const allBaseRows = useMemo((): RowData[] => {
    const cycleReady = baseMap.size > 0 && ventasMap.size > 0;
    
    const codes = new Set<string>();
    const localProvidersExtMap = new Map<string, CatalogItem>();
    
    // Always include pending items, cart items, baseMap, actualMap, and ventasMap
    Object.keys(pending).forEach(code => codes.add(code));
    Object.keys(cart).forEach(code => codes.add(code));

    if (cycleReady) {
      ventasMap.forEach((_, code) => codes.add(code));
      baseMap.forEach((_, code) => codes.add(code));
      actualMap.forEach((_, code) => codes.add(code));
    } else {
      baseMap.forEach((_, code) => codes.add(code));
      actualMap.forEach((_, code) => codes.add(code));
    }

    const rows: RowData[] = [];

    codes.forEach(code => {
      const currentCycle = ventasMap.has(code);
      const v = ventasMap.get(code) || { vend: 0, desc: '', cost: 0, price: 0, dept: '', catalog: '' };
      const base = baseMap.get(code) || localProvidersExtMap.get(code) || customProductsMap.get(code) || { inv: 0, max: 0, fecha: '', catalog: '' };
      const act = actualMap.get(code) || localProvidersExtMap.get(code) || customProductsMap.get(code) || { inv: 0, max: 0, fecha: '', catalog: '' };
      const pendOld = pending[code];

      const vend = currentCycle ? Number(v.vend || 0) : 0;
      const invAnt = Number(base.inv ?? (currentCycle ? (v as any).invAnt : 0) ?? 0);
      const inv = invAnt;
      const teorico = currentCycle ? Math.max(0, inv - vend) : inv;
      const dif = 0;

      const prevV = prevVentasMap.get(code);
      const prevVend = prevV ? Number(prevV.vend || 0) : 0;
      const prevInv = prevV ? Number((prevV as any).invAnt ?? (prevV as any).inv ?? 0) : 0;
      const theoreticalPrev = Math.max(0, prevInv - prevVend);

      const hasStockIncrease = (prevInv > 0 && inv > prevInv) || (prevInv > 0 && inv > theoreticalPrev) || (discrepancies[code] && Number(discrepancies[code].excessQty || 0) > 0);
      const llego = !!(hasStockIncrease || (act.inv && act.inv > base.inv) || (pendOld && inv > 0));
      const salidaExtra = false;
      
      const desc = v.desc || act.desc || base.desc || pendOld?.desc || cart[code]?.desc || '';
      const cost = Number(v.cost || act.cost || base.cost || 0);
      const price = Number(v.price || act.price || base.price || 0);
      const dept = v.dept || act.dept || base.dept || '';
      const fecha = act.fecha || base.fecha || '';
      const age = ageText(fecha);

      const bajaVisible = Math.max(0, invAnt - inv);
      const ventaSospechosa = Math.max(0, vend - bajaVisible);

      const hasPrevSale = !!(prevV && prevVend > 0);
      const hasPhysicalFile = !!(files.actual && actualMap.size > 0);
      const isTwoFileMode = hasPhysicalFile;
      const stockIncreasedOrArrived = llego || (hasPrevSale && inv > prevInv);
      const isCycleRepeatedSale = hasPrevSale && !stockIncreasedOrArrived && inv >= prevInv;
      const isTwoFileRepeatedSale = isTwoFileMode && !llego && (act.inv || 0) > 0 && inv >= invAnt;
      const isEqualInvSales = !!(isCycleRepeatedSale || isTwoFileRepeatedSale);

      const isRepeatedSale = !!(
        cycleReady &&
        currentCycle &&
        vend > 0 &&
        (isCycleRepeatedSale || isTwoFileRepeatedSale)
      );
      
      const noVenta = currentCycle && cost > 0 && price > 0 && Math.abs(cost - price) < 0.0001;
      const max = maxFor(code, act, base);
      const bugambilia = currentCycle && isBugambiliaText(desc, dept);
      
      // Regla: Si tienen más de 10 pz en existencia y vendieron menos del 20%, bloquear la celda y colocar 0 pz
      const excessStockLowSalesBlock = currentCycle && inv > 10 && (vend < inv * 0.20);
      const block = (currentCycle && blockAge && inv > 0 && /6 meses|11 meses/.test(age)) || excessStockLowSalesBlock;
      
      const cartConfirmed = !!edited[code] && Number(cart[code]?.qty || 0) > 0;
      const isExplicitZero = !!edited[code] && Number(cart[code]?.qty ?? 0) === 0;
      const manual = cartConfirmed;
      const manualExtra = cycleReady && !currentCycle && !pendOld && manual;
      const searchOnly = false;
      
      const pedidoManual = Number(cart[code]?.qty || 0);
      const pendingQty = Number(pendOld?.qty || 0);
      const autoPedido = (cycleReady && currentCycle) ? suggestedPedido(vend, inv, max, block, noVenta, llego, bugambilia, pendingQty, isRepeatedSale, bajaVisible, hasStockIncrease) : 0;
      
      const cobertura = coverageInfo(vend, inv, max);
      const excelenteSinMax = !!(cycleReady && currentCycle && !bugambilia && !llego && !noVenta && !block && !max && vend > 0 && cobertura.aguanta);
      const sinmax = !!(currentCycle && !max && !excelenteSinMax);
      
      const goodInventory = !!(cycleReady && currentCycle && !bugambilia && !llego && !noVenta && !block && autoPedido === 0 && ((max > 0 && (inv >= max || cobertura.aguanta || Number(dif) === 0)) || excelenteSinMax));
      const excelente = !manual && goodInventory;

      const pedido = pedidoManual;
      const origin = pendOld?.origin || today();
      const cycle = pendOld ? Number(pendOld.cycle || 1) : '';
      const pendingCost = Number(pendOld?.cost || cost || 0);
      const pendingTotal = pendingQty * (pendingCost * 1.06);

      const displayPedido = (pendOld && !currentCycle && !manual) ? pendingQty : pedido;
      const provData = getProviderInfoCached(code, displayPedido);
      const zeroNoProvider = !!(currentCycle && Number(inv || 0) <= 0 && provData.count <= 0);
      const provPrice = provData.bestProviderPrice > 0 ? provData.bestProviderPrice : cost;

      const rDesc = desc || '';
      const rDept = dept || '';
      const rProvText = provData.text || '';
      const rawRowHaystack = `${code} ${rDesc} ${rDept} ${rProvText}`;
      const normalizedSearchStr = rawRowHaystack.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      rows.push({
        code,
        currentCycle,
        isPending: !!pendOld,
        manualExtra,
        searchOnly,
        vend,
        prov: provData.count,
        provStock: provData.stock,
        provText: provData.text,
        provDate: provData.provDate,
        provDateOutdated: provData.provDateOutdated,
        provColorState: provData.colorState,
        pedido,
        displayPedido,
        autoPedido,
        manual,
        cartConfirmed,
        goodInventory,
        excelente,
        excelenteSinMax,
        bugambilia,
        zeroNoProvider,
        coverage: vend > 0 ? cobertura.cycles : '',
        coveragePct: cobertura.pct,
        inv,
        invAnt,
        teorico,
        dif,
        salidaExtra,
        desc,
        cost,
        pendingQty,
        pendingCost,
        pendingTotal,
        price,
        dept,
        fecha,
        age,
        noVenta,
        llego,
        sinmax,
        block,
        edited: manual,
        origin,
        days: pendOld ? daysSince(origin) : '',
        cycle,
        max,
        catalog: act.catalog || base.catalog || v.catalog || pendOld?.catalog || '',
        devProv: cycleReady && Number(dif || 0) > 0 && pedido === 0,
        provPrice,
        normalizedSearchStr,
        isExplicitZero,
        previousProviderId: pendOld?.previousProviderId || '',
        previousProviderStock: pendOld?.previousProviderStock || 0,
        previousProviderDate: pendOld?.previousProviderDate || '',
        previousProviderText: pendOld?.previousProviderText || '',
        cycleNum: pendOld ? Number(pendOld.cycle || 1) : 1,
        isEqualInvSales,
        isRepeatedSale,
        bajaVisible,
        ventaSospechosa,
        prevVend
      });
    });

    const provColorRank = (r: RowData) => {
      switch (r.provColorState) {
        case 'verde': return 0;
        case 'amarillo': return 1;
        case 'naranja': return 2;
        case 'cobre': return 3;
        case 'rojo': return 4;
        case 'rojo_negrita': return 5;
        case 'gris':
        default:
          return 6;
      }
    };

    return rows.sort((a, b) => {
      const rankDiff = provColorRank(a) - provColorRank(b);
      if (rankDiff !== 0) return rankDiff;
      const descA = a.desc || '';
      const descB = b.desc || '';
      return descA < descB ? -1 : (descA > descB ? 1 : 0);
    });
  }, [
    baseMap,
    ventasMap,
    actualMap,
    customProductsMap,
    pending,
    cart,
    edited,
    blockAge,
    useInventoryMax,
    maximosMap,
    providersMap,
    processedProvidersMap,
    prevVentasMap,
    discrepancies,
    getProviderInfoCached
  ]);

  const allRows = useMemo(() => {
    if (!searchQuery.trim()) {
      return allBaseRows;
    }
    const trieIndex = new FastTrieSearchIndex(allBaseRows);
    return trieIndex.search(
      searchQuery,
      parseSearchQuery,
      fastMatchNormalized,
      getSearchScore
    );
  }, [allBaseRows, searchQuery]);

  const allRowsMap = useMemo(() => {
    const map = new Map<string, RowData>();
    allRows.forEach(r => map.set(r.code, r));
    return map;
  }, [allRows]);

  const popupFilteredRows = useMemo(() => {
    if (!showSearchModal) return [];
    if (!deferredPopupSearchQuery.trim()) return [];
    
    const pq = parseSearchQuery(deferredPopupSearchQuery);
    if (!pq.raw.trim()) return [];

    const matchedCodes = new Set<string>();
    
    // 1. Search in providersSearchIndex (covers ALL provider descriptions) using Trie
    const provCand = providersTrieIndex.getCandidates(pq);
    for (let i = 0; i < provCand.length; i++) {
      if (fastMatchNormalized(provCand[i].normalizedSearchStr, pq)) {
        matchedCodes.add(provCand[i].code);
      }
    }

    // 2. Search in actualSearchIndex using Trie
    const actCand = actualTrieIndex.getCandidates(pq);
    for (let i = 0; i < actCand.length; i++) {
      if (fastMatchNormalized(actCand[i].normalizedSearchStr, pq)) {
        matchedCodes.add(actCand[i].code);
      }
    }

    // 3. Search in baseSearchIndex using Trie
    const baseCand = baseTrieIndex.getCandidates(pq);
    for (let i = 0; i < baseCand.length; i++) {
      if (fastMatchNormalized(baseCand[i].normalizedSearchStr, pq)) {
        matchedCodes.add(baseCand[i].code);
      }
    }

    // 4. Search in ventasSearchIndex using Trie
    const ventasCand = ventasTrieIndex.getCandidates(pq);
    for (let i = 0; i < ventasCand.length; i++) {
      if (fastMatchNormalized(ventasCand[i].normalizedSearchStr, pq)) {
        matchedCodes.add(ventasCand[i].code);
      }
    }

    // 5. Search in customProductsMap
    customProductsMap.forEach((item, code) => {
      const haystack = `${code} ${item.desc || ''} ${item.dept || ''}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (fastMatchNormalized(haystack, pq)) {
        matchedCodes.add(code);
      }
    });

    // Limit matchedCodes to max 150 items for instant response
    const codeList = Array.from(matchedCodes).slice(0, 150);
    const cycleReady = baseMap.size > 0 && ventasMap.size > 0 && actualMap.size > 0;
    const localProvidersExtMap = new Map<string, CatalogItem>();

    // Prepare local providers ext items for provider-only items
    codeList.forEach(code => {
      if (!allRowsMap.has(code)) {
        const entry = providersSearchIndexMap.get(code);
        if (entry && !baseMap.has(code) && !actualMap.has(code) && !customProductsMap.has(code)) {
          localProvidersExtMap.set(code, {
            code,
            desc: entry.finalDescStr.toUpperCase(),
            cost: Number(entry.bestItem.price ?? entry.bestItem.precio ?? entry.bestItem.cost ?? entry.bestItem.costo ?? 0),
            price: Number(entry.bestItem.price ?? entry.bestItem.precio ?? entry.bestItem.cost ?? entry.bestItem.costo ?? 0) * 1.5,
            dept: 'PROVEEDOR EXT',
            inv: 0,
            max: 0,
            fecha: today(),
            catalog: 'PROVEEDOR_EXT'
          });
        }
      }
    });

    const results: (RowData & { _score: number })[] = [];
    const searchNorm = deferredPopupSearchQuery.trim();

    codeList.forEach(code => {
      const existingRow = allRowsMap.get(code);
      if (existingRow) {
        const _score = searchNorm ? getSearchScore(existingRow.normalizedSearchStr || '', searchNorm) : 0;
        results.push({ ...existingRow, _score });
      } else {
        // Build RowData dynamically for this matched code
        const currentCycle = ventasMap.has(code);
        const v = ventasMap.get(code) || { vend: 0, desc: '', cost: 0, price: 0, dept: '', catalog: '' };
        const base = baseMap.get(code) || localProvidersExtMap.get(code) || customProductsMap.get(code) || { inv: 0, max: 0, fecha: '', catalog: '' };
        const act = actualMap.get(code) || localProvidersExtMap.get(code) || customProductsMap.get(code) || { inv: 0, max: 0, fecha: '', catalog: '' };
        const pendOld = pending[code];

        const vend = currentCycle ? Number(v.vend || 0) : 0;
        const invAnt = Number(base.inv ?? (currentCycle ? (v as any).invAnt : 0) ?? 0);
        const actualExiste = actualMap.has(code);
        const inv = cycleReady ? (actualExiste ? Number(act.inv ?? 0) : invAnt) : invAnt;
        const teorico = currentCycle ? Math.max(0, invAnt - vend) : invAnt;
        const dif = (cycleReady && currentCycle) ? Number(inv - teorico) : '';
        const llego = !!(cycleReady && currentCycle && Number(dif) > 0);
        const salidaExtra = !!(cycleReady && currentCycle && Number(dif) < 0);
        
        const desc = v.desc || act.desc || base.desc || pendOld?.desc || cart[code]?.desc || '';
        const cost = Number(v.cost || act.cost || base.cost || 0);
        const price = Number(v.price || act.price || base.price || 0);
        const dept = v.dept || act.dept || base.dept || '';
        const fecha = act.fecha || base.fecha || '';
        const age = ageText(fecha);
        
        const noVenta = currentCycle && cost > 0 && price > 0 && Math.abs(cost - price) < 0.0001;
        const max = maxFor(code, act, base);
        const bugambilia = currentCycle && isBugambiliaText(desc, dept);
        const block = currentCycle && blockAge && inv > 0 && /6 meses|11 meses/.test(age);
        
        const cartConfirmed = !!edited[code] && Number(cart[code]?.qty || 0) > 0;
        const isExplicitZero = !!edited[code] && Number(cart[code]?.qty ?? 0) === 0;
        const manual = cartConfirmed;
        const manualExtra = cycleReady && !currentCycle && !pendOld && manual;
        const searchOnly = true;
        
        const pedidoManual = Number(cart[code]?.qty || 0);
        const pendingQty = Number(pendOld?.qty || 0);
        const autoPedido = (cycleReady && currentCycle) ? suggestedPedido(vend, inv, max, block, noVenta, llego, bugambilia, pendingQty) : 0;
        
        const cobertura = coverageInfo(vend, inv, max);
        const excelenteSinMax = !!(cycleReady && currentCycle && !bugambilia && !llego && !noVenta && !block && !max && vend > 0 && cobertura.aguanta);
        const sinmax = !!(currentCycle && !max && !excelenteSinMax);
        
        const goodInventory = !!(cycleReady && currentCycle && !bugambilia && !llego && !noVenta && !block && autoPedido === 0 && ((max > 0 && (inv >= max || cobertura.aguanta || Number(dif) === 0)) || excelenteSinMax));
        const excelente = !manual && goodInventory;

        const pedido = pedidoManual;
        const origin = pendOld?.origin || today();
        const cycle = pendOld ? Number(pendOld.cycle || 1) : '';
        const pendingCost = Number(pendOld?.cost || cost || 0);
        const pendingTotal = pendingQty * (pendingCost * 1.06);

        const displayPedido = (pendOld && !currentCycle && !manual) ? pendingQty : pedido;
        const provData = getProviderInfoCached(code, displayPedido);
        const zeroNoProvider = !!(currentCycle && Number(inv || 0) <= 0 && provData.count <= 0);
        const provPrice = provData.bestProviderPrice > 0 ? provData.bestProviderPrice : cost;

        const rDesc = desc || '';
        const rDept = dept || '';
        const rProvText = provData.text || '';
        const rawRowHaystack = `${code} ${rDesc} ${rDept} ${rProvText}`;
        const normalizedSearchStr = rawRowHaystack.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const _score = searchNorm ? getSearchScore(normalizedSearchStr, searchNorm) : 0;

        results.push({
          code,
          currentCycle,
          isPending: !!pendOld,
          manualExtra,
          searchOnly,
          vend,
          prov: provData.count,
          provStock: provData.stock,
          provText: provData.text,
          provDate: provData.provDate,
          provDateOutdated: provData.provDateOutdated,
          provColorState: provData.colorState,
          pedido,
          displayPedido,
          autoPedido,
          manual,
          cartConfirmed,
          goodInventory,
          excelente,
          excelenteSinMax,
          bugambilia,
          zeroNoProvider,
          coverage: vend > 0 ? cobertura.cycles : '',
          coveragePct: cobertura.pct,
          inv,
          invAnt,
          teorico,
          dif,
          salidaExtra,
          desc,
          cost,
          pendingQty,
          pendingCost,
          pendingTotal,
          price,
          dept,
          fecha,
          age,
          noVenta,
          llego,
          sinmax,
          block,
          edited: manual,
          origin,
          days: pendOld ? daysSince(origin) : '',
          cycle,
          max,
          catalog: act.catalog || base.catalog || v.catalog || pendOld?.catalog || '',
          devProv: cycleReady && Number(dif || 0) > 0 && pedido === 0,
          provPrice,
          normalizedSearchStr,
          isExplicitZero,
          previousProviderId: pendOld?.previousProviderId || '',
          previousProviderStock: pendOld?.previousProviderStock || 0,
          previousProviderDate: pendOld?.previousProviderDate || '',
          previousProviderText: pendOld?.previousProviderText || '',
          cycleNum: pendOld ? Number(pendOld.cycle || 1) : 1,
          _score
        });
      }
    });

    const provColorRank = (r: RowData) => {
      switch (r.provColorState) {
        case 'verde': return 0;
        case 'amarillo': return 1;
        case 'naranja': return 2;
        case 'cobre': return 3;
        case 'rojo': return 4;
        case 'rojo_negrita': return 5;
        case 'gris':
        default:
          return 6;
      }
    };

    return results.sort((a, b) => {
      if (a._score !== b._score) {
        return b._score - a._score;
      }
      const rankDiff = provColorRank(a) - provColorRank(b);
      if (rankDiff !== 0) return rankDiff;
      const descA = a.desc || '';
      const descB = b.desc || '';
      return descA < descB ? -1 : (descA > descB ? 1 : 0);
    });
  }, [
    showSearchModal,
    deferredPopupSearchQuery,
    allRowsMap,
    providersSearchIndex,
    actualSearchIndex,
    baseSearchIndex,
    ventasSearchIndex,
    providersTrieIndex,
    actualTrieIndex,
    baseTrieIndex,
    ventasTrieIndex,
    customProductsMap,
    baseMap,
    ventasMap,
    actualMap,
    pending,
    cart,
    edited,
    blockAge,
    getProviderInfoCached,
    providersSearchIndexMap
  ]);

  // Filters logic - Mutually Exclusive Partition for Main Tabs
  const isChecarPiezas = (r: RowData) => !!r.currentCycle && !r.llego && !r.noVenta && !r.block && (!!r.sinmax || !!r.zeroNoProvider);
  const isCarritoConfirmado = (r: RowData) => {
    const qty = Number(r.pedido || 0);
    if (qty <= 0) return false;
    // Items explicitly added/confirmed in cart (from search, providers, manual entry, or pending) are always confirmed
    if (r.cartConfirmed) return true;
    return !r.noVenta && !r.block && (!r.bugambilia || r.cartConfirmed) && (!!r.currentCycle || !!r.manualExtra || !!r.isPending);
  };

  // Priority 1: ANALIZAR tab
  const isAnalizarTabRow = (r: RowData) => {
    if (r.isPending && !r.cartConfirmed) return false;
    if (!r.currentCycle || r.llego || r.noVenta || r.block) return false;
    return isChecarPiezas(r) || (!!r.currentCycle && !!r.goodInventory);
  };

  // Priority 2: SIN MAXIMOS tab (Excluded if in ANALIZAR)
  const isSinMaxTabRow = (r: RowData) => {
    if (r.isPending && !r.cartConfirmed) return false;
    if (!r.currentCycle || r.llego || r.noVenta || r.block) return false;
    if (isAnalizarTabRow(r)) return false;
    return !!r.sinmax || r.max === 0 || !r.max;
  };

  // Priority 3: VENTA PERIODO tab (Excluded if in ANALIZAR or SIN MAXIMOS)
  const isVentaPeriodoTabRow = (r: RowData) => {
    if (r.isPending && !r.cartConfirmed) return false;
    if (!r.currentCycle || r.llego || r.noVenta || r.block) return false;
    if (isAnalizarTabRow(r)) return false;
    if (isSinMaxTabRow(r)) return false;
    return !!r.autoPedido || !!r.cartConfirmed || (!!r.bugambilia && !r.cartConfirmed) || Number(r.vend || 0) > 0;
  };

  const isGeneralPedidoRow = (r: RowData) => {
    if (r.cartConfirmed) return true;
    if (r.isPending) return false; // Pending items strictly managed in PENDIENTES / CICLOS tab
    if (!ventasMap.size && baseMap.size > 0) return true; // Show base catalog rows when waiting for Paso 2 (Ventas)
    if (!r.currentCycle || r.llego || r.noVenta || r.block) return false;
    return isVentaPeriodoTabRow(r) || isAnalizarTabRow(r) || isSinMaxTabRow(r);
  };

  const isVentaPeriodo = isGeneralPedidoRow;

  const getFilteredRows = React.useCallback((): RowData[] => {
    const terms = searchQuery.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().split(/\s+/).filter(Boolean);
    const pf = provFilter;
    const hide = currentUser?.role === 'admin' && hideArr;

    return allRows.filter(r => {
      // 1. Check basic tabs/filters first before doing string matching
      if (tab === 'cart' || tab === 'carrito') {
        if (!isCarritoConfirmado(r)) return false;
      } else if (tab === 'analizar') {
        if (!isAnalizarTabRow(r)) return false;
      } else if (tab === 'sinmax') {
        if (!isSinMaxTabRow(r)) return false;
      } else if (tab === 'pend') {
        if (!r.isPending) return false;
      } else if (tab === 'repetidas') {
        if (!r.isRepeatedSale) return false;
      } else if (tab === 'llego') {
        if (!r.llego) return false;
      } else if (tab === 'block') {
        if (!(currentUser?.role === 'admin' && r.block)) return false;
      } else if (tab === 'noventa') {
        if (!(currentUser?.role === 'admin' && r.noVenta)) return false;
      } else { // 'all' tab -> VENTA PERIODO / ANALIZAR / SIN MÁXIMOS (UNIFIED TAB)
        if (hide && (r.llego || (r.noVenta && !r.cartConfirmed))) return false;
        if (r.searchOnly && terms.length === 0 && !r.cartConfirmed) return false;
        if (r.manualExtra && terms.length === 0 && !r.cartConfirmed) return false;
        
        if (terms.length > 0) {
          if (!isGeneralPedidoRow(r) && !r.searchOnly && !r.manualExtra && !r.cartConfirmed) return false;
        } else {
          if (!isGeneralPedidoRow(r)) return false;
        }
      }

      if (pf === 'with' && r.prov <= 0) return false;
      if (pf === 'without' && r.prov > 0) return false;

      // 2. Perform lightning-fast pre-normalized string comparison if search terms exist
      if (searchQuery.trim().length > 0) {
        if (r.normalizedSearchStr) {
          if (!matchQuery(r.normalizedSearchStr, searchQuery)) return false;
        } else {
          const haystack = `${r.code} ${r.desc} ${r.dept} ${r.provText || ''}`;
          if (!matchQuery(haystack, searchQuery)) return false;
        }
      }

      return true;
    });
  }, [allRows, searchQuery, provFilter, hideArr, currentUser?.role, tab]);

  const tableRows = useMemo(() => getFilteredRows(), [getFilteredRows]);

  const compareInventoryWithSnapshot = (newInventoryMap: Map<string, CatalogItem>, overrideFlag?: boolean) => {
    const activeFlag = overrideFlag !== undefined ? overrideFlag : flagEqualInvSales;
    const snapshotStr = localStorage.getItem('omega_v19_closed_order_snapshot');
    let snapshot: any[] = [];
    if (snapshotStr) {
      try {
        snapshot = JSON.parse(snapshotStr);
      } catch (e) {
        console.error('Error parsing closed order snapshot:', e);
      }
    }

    try {
      const newKardexEntries: KardexEntry[] = [];
      const nextPending = { ...pending };
      const nextDiscrepancies: Record<string, DiscrepancyItem> = {};
      const nextCart = { ...cart };
      const nextEdited = { ...edited };

      // Map snapshot for quick lookup
      const snapMap = new Map<string, any>();
      snapshot.forEach(item => snapMap.set(normCode(item.code), item));

      // We reconcile items in the newly uploaded catalog (newInventoryMap)
      newInventoryMap.forEach((newItem, code) => {
        // Find if this item has sales of the period
        const ventasItem = ventasMap.get(code);
        const sales = ventasItem ? Number(ventasItem.vend || 0) : 0;

        // Find starting inventory of this cycle
        const baseItem = baseMap.get(code);
        const oldInv = baseItem ? Number(baseItem.inv || 0) : 0;

        // Calculate correct theoretical inventory: base - sales
        const teorico = Math.max(0, oldInv - sales);

        // Scanned actual inventory
        const newInv = Number(newItem.inv || 0);

        // Real arrived quantity (any increase over theoretical)
        const realArrived = newInv - teorico;

        // Check if we had an active pending transit or a snapshot item for this code
        const snapItem = snapMap.get(code);
        const pendingItem = pending[code];

        const orderedQty = snapItem 
          ? Number(snapItem.displayPedido || snapItem.pedido || 0)
          : (pendingItem ? Number(pendingItem.qty || 0) : 0);

        // Clean from active cart for the new cycle
        delete nextCart[code];
        delete nextEdited[code];

        if (realArrived > 0) {
          const excess = Math.max(0, realArrived - orderedQty);
          const isEqualInvSales = (orderedQty > 0 || !!snapItem || !!pendingItem) && sales > 0 && oldInv > 0 && oldInv === newInv;

          // Every arrival/increase in inventory generates an entry in the Discrepancies & Entradas panel
          nextDiscrepancies[code] = {
            code,
            desc: newItem.desc || snapItem?.desc || pendingItem?.desc || 'PRODUCTO',
            expectedQty: orderedQty,
            arrivedQty: realArrived,
            excessQty: excess,
            oldInv,
            newInv,
            sales,
            cost: newItem.cost || snapItem?.cost || pendingItem?.cost || 0,
            date: todayFormatted4Digits(),
            isEqualInvSales
          };

          if (orderedQty > 0) {
            const itemMax = Number(newItem.max || snapItem?.max || pendingItem?.max || baseItem?.max || 0);
            const targetStockReached = (itemMax > 0 && newInv >= itemMax) || (newInv >= oldInv + orderedQty);

            // Regla Eleventa: Si hubo aumento de inventario (realArrived > 0 / newInv > oldInv),
            // el producto YA NO DEBE ESTAR EN CICLO PENDIENTE, aunque haya llegado menos de lo solicitado.
            if (realArrived > 0 || targetStockReached || newInv > oldInv) {
              if (activeFlag && isEqualInvSales && !targetStockReached && realArrived <= 0) {
                // Special case: Retain in pending and flag in Sky Blue because it had sales and ended with same stock
                nextPending[code] = {
                  code,
                  desc: newItem.desc || snapItem?.desc || pendingItem?.desc || 'PRODUCTO',
                  qty: orderedQty,
                  origin: pendingItem?.origin || todayFormatted4Digits(),
                  cycle: Number(pendingItem?.cycle || 1),
                  manual: !!(snapItem?.manual || pendingItem?.manual),
                  cost: newItem.cost || snapItem?.cost || pendingItem?.cost || 0,
                  price: newItem.price || snapItem?.price || pendingItem?.price || 0,
                  dept: newItem.dept || snapItem?.dept || pendingItem?.dept || '',
                  max: newItem.max || snapItem?.max || pendingItem?.max || 0,
                  catalog: newItem.catalog || snapItem?.catalog || pendingItem?.catalog || '',
                  originType: 'INV. IGUAL CON VENTA (REVISAR MÁXIMO)',
                  isEqualInvSales: true,
                  previousProviderId: pendingItem?.previousProviderId || snapItem?.previousProviderId || '',
                  previousProviderStock: pendingItem?.previousProviderStock || snapItem?.previousProviderStock || 0,
                  previousProviderDate: pendingItem?.previousProviderDate || snapItem?.previousProviderDate || '',
                  previousProviderText: pendingItem?.previousProviderText || snapItem?.previousProviderText || ''
                };

                newKardexEntries.push({
                  id: Math.random().toString(36).substring(2, 9),
                  date: new Date().toISOString().slice(0, 19).replace('T', ' '),
                  code,
                  desc: newItem.desc,
                  orderedQty,
                  oldInv,
                  newInv,
                  diffInv: realArrived,
                  status: 'STOCK IGUAL CON VENTA (AZUL CIELO - REVISAR MÁXIMO)',
                  price: newItem.cost || snapItem?.cost || pendingItem?.cost || 0,
                  worker: workerName || currentUser?.username || 'Sistema'
                });
              } else {
                // Surtido / Aumento de inventario: Se remueve completamente de la lista de pendientes por ciclo
                delete nextPending[code];

                newKardexEntries.push({
                  id: Math.random().toString(36).substring(2, 9),
                  date: new Date().toISOString().slice(0, 19).replace('T', ' '),
                  code,
                  desc: newItem.desc,
                  orderedQty,
                  oldInv,
                  newInv,
                  diffInv: realArrived,
                  status: realArrived < orderedQty ? 'LLEGÓ PARCIAL (ENTREGADO/QUITADO DE CICLO)' : (excess > 0 ? 'LLEGÓ CON EXCEDENTE' : 'LLEGÓ'),
                  price: newItem.cost || snapItem?.cost || pendingItem?.cost || 0,
                  worker: workerName || currentUser?.username || 'Sistema'
                });
              }
            }
          } else {
            // It arrived without being ordered!
            newKardexEntries.push({
              id: Math.random().toString(36).substring(2, 9),
              date: new Date().toISOString().slice(0, 19).replace('T', ' '),
              code,
              desc: newItem.desc,
              orderedQty: 0,
              oldInv,
              newInv,
              diffInv: realArrived,
              status: 'ENTRÓ SIN PEDIR',
              price: newItem.cost,
              worker: workerName || currentUser?.username || 'Sistema'
            });
          }
        } else {
          // realArrived <= 0
          if (orderedQty > 0) {
            // Did not arrive at all. It stays in pending but increments its cycle!
            nextPending[code] = {
              code: code,
              desc: newItem.desc || snapItem?.desc || pendingItem?.desc || 'Producto',
              qty: orderedQty,
              origin: pendingItem?.origin || today(),
              cycle: Number((pendingItem?.cycle || 0)) + 1,
              manual: !!(snapItem?.manual || pendingItem?.manual),
              cost: newItem.cost || snapItem?.cost || pendingItem?.cost || 0,
              price: newItem.price || snapItem?.price || pendingItem?.price || 0,
              dept: newItem.dept || snapItem?.dept || pendingItem?.dept || '',
              max: newItem.max || snapItem?.max || pendingItem?.max || 0,
              catalog: newItem.catalog || snapItem?.catalog || pendingItem?.catalog || '',
              originType: 'NO LLEGÓ',
              previousProviderId: pendingItem?.previousProviderId || snapItem?.previousProviderId || '',
              previousProviderStock: pendingItem?.previousProviderStock || snapItem?.previousProviderStock || 0,
              previousProviderDate: pendingItem?.previousProviderDate || snapItem?.previousProviderDate || '',
              previousProviderText: pendingItem?.previousProviderText || snapItem?.previousProviderText || ''
            };

            newKardexEntries.push({
              id: Math.random().toString(36).substring(2, 9),
              date: new Date().toISOString().slice(0, 19).replace('T', ' '),
              code,
              desc: newItem.desc || snapItem?.desc || pendingItem?.desc || 'Producto',
              orderedQty,
              oldInv,
              newInv,
              diffInv: 0,
              status: 'NO LLEGÓ',
              price: newItem.cost || snapItem?.cost || pendingItem?.cost || 0,
              worker: workerName || currentUser?.username || 'Sistema'
            });
          }
        }
      });

      // Handle any pending item not even present in the new catalog
      Object.keys(pending).forEach(code => {
        if (!newInventoryMap.has(code)) {
          const pendingItem = pending[code];
          nextPending[code] = {
            ...pendingItem,
            cycle: Number(pendingItem.cycle || 1) + 1,
            originType: 'NO LLEGÓ'
          };
        }
      });

      // Save states safely to both LocalStorage and IndexedDB
      setPending(nextPending);
      safeSetLocalStorage(KEY_PENDING, nextPending);
      saveToDB('pending', nextPending);

      setDiscrepancies(nextDiscrepancies);
      safeSetLocalStorage('omega_v19_discrepancies', nextDiscrepancies);
      saveToDB('discrepancies', nextDiscrepancies);

      setCart(nextCart);
      setEdited(nextEdited);

      const updatedKardex = [...newKardexEntries, ...kardexList].slice(0, 500);
      setKardexList(updatedKardex);

      // Preserve closed order snapshot and cycle history across reconciliations
      // localStorage.removeItem('omega_v19_closed_order_snapshot');
      addLog(`Conciliación de ciclo completada por ${workerName || 'sistema'}. Se detectaron ${Object.keys(nextDiscrepancies).length} discrepancias y ${newKardexEntries.length} entradas en el Kárdex.`);
      addToast('Conciliación y cálculo de discrepancias finalizado con éxito.', 'success');
    } catch (error) {
      console.error('Error during reconciliation:', error);
      addToast('Error durante la conciliación del ciclo.', 'error');
    }
  };

  // Excel handlers utilizing standard browser FileReader and xlsx
  const handleNextCycleInventoryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json: any[] = XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });

      if (!json || json.length === 0) {
        addToast('El archivo seleccionado está vacío.', 'error');
        return;
      }

      const sampleRow = json[0] || {};
      const itemKeys = Object.keys(sampleRow);
      const hasExist = itemKeys.some(k => ['Existencia', 'Stock', 'Inv', 'INV'].some(x => k.toLowerCase().includes(x.toLowerCase())));
      if (!hasExist) {
        addToast('El catálogo seleccionado no contiene columna de Existencia.', 'error');
        return;
      }

      const codeKey = itemKeys.find(k => ['Código', 'Codigo', 'COD', 'code', 'barcode'].some(x => k.toLowerCase().includes(x.toLowerCase()))) || itemKeys[0];
      const descKey = itemKeys.find(k => ['Producto', 'Descripción', 'Descripcion', 'desc'].some(x => k.toLowerCase().includes(x.toLowerCase()))) || itemKeys[1];
      const costKey = itemKeys.find(k => ['P. Costo', 'Precio Costo', 'Costo', 'cost'].some(x => k.toLowerCase().includes(x.toLowerCase())));
      const priceKey = itemKeys.find(k => ['P. Venta', 'Precio Venta', 'Precio Usado', 'price'].some(x => k.toLowerCase().includes(x.toLowerCase())));
      const deptKey = itemKeys.find(k => ['Departamento', 'DEPTO'].some(x => k.toLowerCase().includes(x.toLowerCase())));
      const existKey = itemKeys.find(k => ['Existencia', 'Stock', 'INV', 'Inv'].some(x => k.toLowerCase().includes(x.toLowerCase())));
      const maxKey = itemKeys.find(k => ['Inv. Máximo', 'Inv Máximo', 'Maximo', 'Máximo'].some(x => k.toLowerCase().includes(x.toLowerCase())));
      const dateKey = itemKeys.find(k => ['Proveedor', 'Fecha', 'date'].some(x => k.toLowerCase().includes(x.toLowerCase()))) || itemKeys[10];

      const map = new Map<string, CatalogItem>();
      for (let i = 0; i < json.length; i++) {
        const r = json[i];
        if (!r) continue;
        const code = normCode(codeKey ? r[codeKey] : undefined);
        if (!code) continue;

        map.set(code, {
          code,
          desc: String((descKey && r[descKey]) || '').trim(),
          cost: costKey ? nval(r[costKey]) : 0,
          price: priceKey ? nval(r[priceKey]) : 0,
          dept: String((deptKey && r[deptKey]) || '').trim(),
          inv: existKey ? nval(r[existKey]) : 0,
          max: maxKey ? nval(r[maxKey]) : 0,
          fecha: parseExcelDate(dateKey ? r[dateKey] : undefined),
          catalog: file.name
        });
      }

      setConfirmDialog({
        show: true,
        title: 'Iniciar Siguiente Ciclo con Inventario Físico',
        message: `¿Deseas iniciar el nuevo ciclo con el archivo "${file.name}" de ${map.size} registros? Esto comparará las existencias para conciliar las entregas del pedido anterior.`,
        onConfirm: () => {
          compareInventoryWithSnapshot(map);

          if (actualMap.size > 0) {
            // Promote previous actual map to baseMap, and set new map as actualMap
            setBaseMap(new Map(actualMap));
            saveToDB('baseMap', Array.from(actualMap.entries()));
            setActualMap(map);
            saveToDB('actualMap', Array.from(map.entries()));
            setFiles(prev => ({
              base: prev.actual || prev.base,
              actual: file.name,
              ventas: undefined,
              maximos: prev.maximos
            }));
          } else {
            // Standard 1-file cycle transition: The new uploaded inventory file becomes the new Base Inventory
            setBaseMap(map);
            saveToDB('baseMap', Array.from(map.entries()));
            setActualMap(new Map());
            removeFromDB('actualMap');
            setFiles(prev => ({
              base: file.name,
              actual: undefined,
              ventas: undefined,
              maximos: prev.maximos
            }));
          }

          setVentasMap(new Map());
          removeFromDB('ventasMap');
          setCart({});
          setEdited({});
          setOrderClosed(false);
          localStorage.setItem('omega_v19_orderClosed', 'false');

          addLog(`Siguiente ciclo iniciado: Se reconciliaron entregas usando el nuevo Inventario ${file.name} y se limpiaron ventas.`);
          addToast('Ciclo iniciado. Carga las Ventas del período para continuar.', 'success');
          setConfirmDialog(null);
        }
      });

    } catch (e: any) {
      addToast(`Error al procesar archivo: ${e.message || e}`, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, kind: 'base' | 'actual' | 'ventas' | 'maximos') => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json: any[] = XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });

      if (!json || json.length === 0) {
        addToast('El archivo seleccionado está vacío.', 'error');
        return;
      }

      const sampleRow = json[0] || {};
      const itemKeys = Object.keys(sampleRow);

      if (kind === 'base' || kind === 'actual') {
        const hasExist = itemKeys.some(k => ['Existencia', 'Stock', 'Inv', 'INV'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        if (!hasExist) {
          addToast('El catálogo seleccionado no contiene columna de Existencia.', 'error');
          return;
        }

        const codeKey = itemKeys.find(k => ['Código', 'Codigo', 'COD', 'code', 'barcode'].some(x => k.toLowerCase().includes(x.toLowerCase()))) || itemKeys[0];
        const descKey = itemKeys.find(k => ['Producto', 'Descripción', 'Descripcion', 'desc'].some(x => k.toLowerCase().includes(x.toLowerCase()))) || itemKeys[1];
        const costKey = itemKeys.find(k => ['P. Costo', 'Precio Costo', 'Costo', 'cost'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        const priceKey = itemKeys.find(k => ['P. Venta', 'Precio Venta', 'Precio Usado', 'price'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        const deptKey = itemKeys.find(k => ['Departamento', 'DEPTO'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        const existKey = itemKeys.find(k => ['Existencia', 'Stock', 'INV', 'Inv'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        const maxKey = itemKeys.find(k => ['Inv. Máximo', 'Inv Máximo', 'Maximo', 'Máximo'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        const dateKey = itemKeys.find(k => ['Proveedor', 'Fecha', 'date'].some(x => k.toLowerCase().includes(x.toLowerCase()))) || itemKeys[10];

        const map = new Map<string, CatalogItem>();
        for (let i = 0; i < json.length; i++) {
          const r = json[i];
          if (!r) continue;
          const code = normCode(codeKey ? r[codeKey] : undefined);
          if (!code) continue;

          map.set(code, {
            code,
            desc: String((descKey && r[descKey]) || '').trim(),
            cost: costKey ? nval(r[costKey]) : 0,
            price: priceKey ? nval(r[priceKey]) : 0,
            dept: String((deptKey && r[deptKey]) || '').trim(),
            inv: existKey ? nval(r[existKey]) : 0,
            max: maxKey ? nval(r[maxKey]) : 0,
            fecha: parseExcelDate(dateKey ? r[dateKey] : undefined),
            catalog: file.name
          });
        }

        if (map.size === 0) {
          addToast('El archivo de catálogo base no contiene registros válidos con código y existencia.', 'error');
          return;
        }

        setConfirmDialog({
          show: true,
          title: 'Cargar Catálogo e Inventario Base',
          message: `¿Deseas cargar el archivo "${file.name}" con ${map.size} registros como inventario base de este ciclo?`,
          onConfirm: () => {
            // 1. Preserve previous baseMap as prevVentasMap so delta calculations & history persist
            if (baseMap.size > 0) {
              const prevMap = new Map<string, any>();
              baseMap.forEach((item, code) => {
                const v = ventasMap.get(code);
                prevMap.set(code, {
                  code,
                  vend: v ? Number(v.vend || 0) : 0,
                  invAnt: Number(item.inv || 0),
                  inv: Number(item.inv || 0),
                  desc: item.desc,
                  cost: item.cost,
                  dept: item.dept
                });
              });
              setPrevVentasMap(prevMap);
              saveToDB('prevVentasMap', Array.from(prevMap.entries()));
            }

            // 2. Automatically generate discrepancies for any stock increase (+2 pz of XL-3, etc.)
            const newDiscrepancies: Record<string, DiscrepancyItem> = { ...discrepancies };
            map.forEach((newItem, code) => {
              const oldItem = baseMap.get(code) || prevVentasMap.get(code);
              if (oldItem) {
                const oldInv = Number((oldItem as any).invAnt ?? (oldItem as any).inv ?? 0);
                const newInv = Number(newItem.inv || 0);
                if (newInv > oldInv) {
                  const diff = newInv - oldInv;
                  newDiscrepancies[code] = {
                    code,
                    desc: newItem.desc || oldItem.desc || 'PRODUCTO',
                    expectedQty: 0,
                    arrivedQty: diff,
                    excessQty: diff,
                    oldInv,
                    newInv,
                    sales: 0,
                    cost: Number(newItem.cost || oldItem.cost || 0),
                    date: todayFormatted4Digits(),
                    isEqualInvSales: false
                  };
                }
              }
            });
            setDiscrepancies(newDiscrepancies);
            saveToDB('discrepancies', newDiscrepancies);
            safeSetLocalStorage('omega_v19_discrepancies', newDiscrepancies);

            // 3. Save snapshot to cycleHistoryList and closedOrderSnapshot for Historial de Pedidos
            const historyEntryItems: OrderHistoryItem[] = Array.from(map.values())
              .filter(item => Number(item.inv || 0) > 0)
              .slice(0, 1000)
              .map(item => ({
                code: item.code,
                desc: item.desc,
                vend: 0,
                pedido: 0,
                inv: Number(item.inv || 0),
                cost: Number(item.cost || 0),
                costSource: 'INVENTARIO' as const,
                catalogCost: Number(item.cost || 0),
                dept: item.dept || 'GENERAL',
                provider: item.catalog || file.name,
                cycleName: `Inventario: ${file.name}`
              }));

            const newCycleEntry: CycleHistoryEntry = {
              id: `inv_${Date.now()}`,
              title: `Inventario: ${file.name}`,
              date: today(),
              branch,
              ordersCount: map.size,
              ordersPieces: Array.from(map.values()).reduce((sum, i) => sum + Number(i.inv || 0), 0),
              items: historyEntryItems
            };

            setCycleHistoryList(prev => {
              const updated = [newCycleEntry, ...prev];
              saveToDB('cycleHistoryList', updated);
              safeSetLocalStorage('omega_v19_cycleHistory', updated);
              return updated;
            });
            setClosedOrderSnapshot(historyEntryItems);
            saveToDB('closedOrderSnapshot', historyEntryItems);

            setBaseMap(map);
            saveToDB('baseMap', Array.from(map.entries()));
            setActualMap(new Map());
            removeFromDB('actualMap');
            setVentasMap(new Map());
            removeFromDB('ventasMap');
            setCart({});
            setEdited({});
            setOrderClosed(false);
            localStorage.setItem('omega_v19_orderClosed', 'false');
            setFiles(prev => ({ base: file.name, actual: undefined, ventas: undefined, maximos: prev.maximos }));
            addLog(`Carga de Catálogo/Inventario Base: ${file.name} (${map.size} registros)`);
            addToast('Catálogo e Inventario cargado con éxito y registrado en Historial.', 'success');
            setConfirmDialog(null);
          }
        });
      }

      if (kind === 'ventas') {
        if (!baseMap.size && !files.base) {
          addToast('Carga primero el Catálogo e Inventario Base.', 'error');
          return;
        }

        const codeKey = itemKeys.find(k => ['Código', 'Codigo', 'COD', 'code', 'barcode'].some(x => k.toLowerCase().includes(x.toLowerCase()))) || itemKeys[0];
        const descKey = itemKeys.find(k => ['Descripción', 'Descripcion', 'Producto', 'desc'].some(x => k.toLowerCase().includes(x.toLowerCase()))) || itemKeys[1];
        const qtyKey = itemKeys.find(k => ['Cantidad', 'Vendidas', 'VEN', 'Cant', 'Piezas', 'Unidades', 'Venta'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        const costKey = itemKeys.find(k => ['Precio Costo', 'P. Costo', 'Costo'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        const priceKey = itemKeys.find(k => ['Precio Usado', 'P. Venta', 'Precio Venta'].some(x => k.toLowerCase().includes(x.toLowerCase())));
        const deptKey = itemKeys.find(k => ['Departamento', 'DEPTO'].some(x => k.toLowerCase().includes(x.toLowerCase())));

        const map = new Map<string, VentasItem>();
        for (let i = 0; i < json.length; i++) {
          const r = json[i];
          if (!r) continue;
          const code = normCode(codeKey ? r[codeKey] : undefined);
          if (!code) continue;
          const q = qtyKey ? nval(r[qtyKey]) : 0;
          if (q <= 0) continue;

          const old = map.get(code) || { code, vend: 0, desc: '', cost: 0, price: 0, dept: '', catalog: file.name };
          old.vend += q;
          if (!old.desc && descKey && r[descKey]) old.desc = String(r[descKey]).trim();
          if (!old.cost && costKey && r[costKey]) old.cost = nval(r[costKey]);
          if (!old.price && priceKey && r[priceKey]) old.price = nval(r[priceKey]);
          if (!old.dept && deptKey && r[deptKey]) old.dept = String(r[deptKey]).trim();
          map.set(code, old);
        }

        if (map.size === 0) {
          addToast('El archivo de ventas no contiene registros válidos con cantidad vendida (>0). Verifique los nombres de las columnas (Cantidad, Vendidas, etc.).', 'error');
          return;
        }

        setConfirmDialog({
          show: true,
          title: 'Cargar Ventas del Período',
          message: `¿Deseas cargar el archivo de ventas "${file.name}" con ${map.size} registros? Esto calculará el pedido automáticamente y sincronizará proveedores y máximos.`,
          onConfirm: () => {
            setVentasMap(map);
            saveToDB('ventasMap', Array.from(map.entries()));

            // Update active cycle history entry & closedOrderSnapshot with sales data
            if (closedOrderSnapshot && closedOrderSnapshot.length > 0) {
              const updatedSnapshot = closedOrderSnapshot.map(item => {
                const v = map.get(item.code);
                return {
                  ...item,
                  vend: v ? Number(v.vend || 0) : item.vend
                };
              });
              setClosedOrderSnapshot(updatedSnapshot);
              saveToDB('closedOrderSnapshot', updatedSnapshot);

              setCycleHistoryList(prev => {
                if (!prev.length) return prev;
                const updated = prev.map((entry, idx) => {
                  if (idx === 0) {
                    return {
                      ...entry,
                      items: entry.items?.map(i => {
                        const v = map.get(i.code);
                        return {
                          ...i,
                          vend: v ? Number(v.vend || 0) : i.vend
                        };
                      })
                    };
                  }
                  return entry;
                });
                saveToDB('cycleHistoryList', updated);
                localStorage.setItem('omega_v19_cycleHistory', JSON.stringify(updated));
                return updated;
              });
            }

            setCart({});
            setEdited({});
            setFiles(prev => ({ ...prev, ventas: file.name }));
            addLog(`Carga de Ventas: ${file.name} (${map.size} registros)`);
            addToast('¡Ventas cargadas exitosamente! Sincronizando proveedores y máximos...', 'success');
            setConfirmDialog(null);

            // Automatically trigger sync of Proveedores and Máximos right after loading Ventas
            Promise.all([
              loadMaximosOnline(false),
              loadProvidersOnline(false)
            ]).catch(err => console.error('Error during automatic sync on Ventas load:', err));
          }
        });
      }

      if (kind === 'maximos') {
        addToast('La carga directa de máximos desde Excel está inhabilitada. Por el momento use la Sincronización Directa de GitHub.', 'error');
        return;
      }

    } catch (e: any) {
      addToast(`Error al procesar archivo: ${e.message || e}`, 'error');
    } finally {
      e.target.value = '';
    }
  };

  // Switch Provider index online repository
  const loadProvidersOnline = async (silent = true) => {
    try {
      if (!silent) addToast('Sincronizando proveedores...', 'info');
      
      let res;
      try {
        res = await fetch('https://raw.githubusercontent.com/dunkledermorgen/omega-data/main/proveedores_actual.json', { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to fetch primary raw github');
      } catch (err) {
        res = await fetch('https://dunkledermorgen.github.io/omega-data/proveedores_actual.json.json', { cache: 'no-store' });
      }

      const data = await res.json();
      const rows = data.rows || data || [];
      
      let oldTotalItems = 0;
      providersMap.forEach(arr => { oldTotalItems += arr.length; });

      const map = new Map<string, any[]>();
      rows.forEach((x: any) => {
        const code = normCode(x.code || x.codigo || x.barcode);
        if (!code) return;
        if (!map.has(code)) map.set(code, []);
        if (Number(x.existence ?? x.existencia ?? 0) > 0) {
          map.get(code)!.push(x);
        }
      });

      let newTotalItems = 0;
      map.forEach(arr => { newTotalItems += arr.length; });

      const hasChanged = oldTotalItems !== newTotalItems || providersMap.size !== map.size;

      if (hasChanged || providersMap.size === 0) {
        setProvidersMap(map);
        saveToDB('providersMap', Array.from(map.entries()));
        addLog(`Indexación de proveedores exitosa: ${map.size} códigos (${newTotalItems} ofertas).`);
        if (!silent) {
          addToast(`Proveedores actualizados con éxito (${map.size} códigos nuevos/actualizados).`, 'success');
        } else {
          addToast('Catálogo de proveedores sincronizado en segundo plano.', 'success');
        }
      } else {
        addLog('Sincronización finalizada: El catálogo local ya está al día.');
        if (!silent) {
          addToast('Proveedores ya están al día (sin cambios en el servidor).', 'success');
        }
      }
    } catch (e) {
      if (!silent) addToast('No se pudo conectar al repositorio de proveedores.', 'error');
    }
  };

  // Background automatic maximums downloader corresponding to active sucursal (branch)
  const loadMaximosOnline = async (silent = true, overrideBranch?: string) => {
    const activeBranch = overrideBranch || branch;
    try {
      if (!silent) addToast('Sincronizando máximos...', 'info');
      
      const targetUrl = 'https://raw.githubusercontent.com/dunkledermorgen/omega-data/main/maximos_sucursales.json';
      const res = await fetch(targetUrl, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Error de red (${res.status})`);
      
      const data = await res.json();
      const rows = Array.isArray(data) ? data : (data.rows || []);
      if (rows.length === 0) throw new Error('Archivo de límites máximos vacío');

      // Clean keys efficiently
      const firstRaw = rows[0] || {};
      const keyMap = Object.keys(firstRaw).map(k => ({ raw: k, clean: k.trim() }));
      const cleanedRows: any[] = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r) continue;
        const newObj: any = {};
        for (let j = 0; j < keyMap.length; j++) {
          const km = keyMap[j];
          newObj[km.clean] = r[km.raw];
        }
        cleanedRows.push(newObj);
      }

      // Save to IndexedDB
      saveToDB('omega_max_loaded_rows', cleanedRows);

      const firstRow = cleanedRows[0] || {};
      const rowKeys = Object.keys(firstRow);
      const keys = rowKeys.filter(k => 
        !['código', 'codigo', 'cod', 'code', 'barcode', 'producto', 'product', 'desc', 'descripcion', 'name', 'nombre'].includes(k.toLowerCase())
      );
      localStorage.setItem('omega_max_detected_cols', JSON.stringify(keys));
      localStorage.setItem('omega_max_loaded_source_type', 'github');

      const bestMatchCol = keys.find(k => k.toUpperCase().trim() === activeBranch.toUpperCase().trim()) || keys[0] || '';
      if (!bestMatchCol) throw new Error('No se detectó columna de sucursal válida');

      const codeKey = rowKeys.find(k => ['Código', 'Codigo', 'COD', 'code', 'codigo', 'barcode'].some(x => k.toLowerCase() === x.toLowerCase() || k.toLowerCase().includes(x.toLowerCase()))) || rowKeys[0];

      const map = new Map<string, number>();
      cleanedRows.forEach((r: any) => {
        const rawCode = normCode(r[codeKey]);
        if (!rawCode) return;
        const maxVal = Number(r[bestMatchCol]);
        if (!isNaN(maxVal) && maxVal > 0) {
          map.set(rawCode, maxVal);
        }
      });

      if (map.size > 0) {
        setMaximosMap(map);
        saveToDB('maximosMap', Array.from(map.entries()));
        setMaxHeader(bestMatchCol);
        localStorage.setItem('omega_v19_maxHeader', bestMatchCol);
        setFiles(prev => ({ ...prev, maximos: 'Sincronización GitHub' }));
        
        addLog(`Carga automática de máximos desde GitHub para ${activeBranch}: Columna "${bestMatchCol}" con ${map.size} límites.`);
        if (!silent) {
          addToast(`Límites de la sucursal ${activeBranch} actualizados (${bestMatchCol}).`, 'success');
        }
      }
    } catch (e: any) {
      console.error('Failed to load maximums from GitHub:', e);
      if (!silent) addToast('No se pudo conectar al repositorio de límites máximos.', 'error');
    }
  };

  const handleManualSyncAll = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      addToast('🔄 Sincronizando Proveedores, Límites Máximos y Ventas Trimestrales (2024-2030)...', 'info');
      const [maxRes, provRes, salesRes] = await Promise.all([
        loadMaximosOnline(false),
        loadProvidersOnline(false),
        syncSalesOnline(false)
      ]);
      addToast(`🚀 Sincronización completa: Proveedores, Límites Máximos y Ventas Trimestrales (2024-2030 con ${salesRes?.totalLoaded || 0} registros) al día.`, 'success');
    } catch (e: any) {
      console.error('Sync error:', e);
      addToast('Error durante la sincronización de archivos desde GitHub.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('select') || target.closest('input') || target.closest('a')) {
      return;
    }
    isDraggingRef.current = true;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    elementStartRef.current = { x: floatingPos.x, y: floatingPos.y };
    setHasMoved(false);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      console.warn('Pointer capture failed:', err);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      setHasMoved(true);
    }
    
    let newX = elementStartRef.current.x + dx;
    let newY = elementStartRef.current.y + dy;
    
    const cardWidth = floatingWidgetOpen ? 260 : 56;
    const cardHeight = floatingWidgetOpen ? 280 : 56;
    
    newX = Math.max(10, Math.min(window.innerWidth - cardWidth - 10, newX));
    newY = Math.max(10, Math.min(window.innerHeight - cardHeight - 10, newY));
    
    setFloatingPos({ x: newX, y: newY });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (err) {}
    localStorage.setItem('omega_floating_pos', JSON.stringify(floatingPos));
  };

  const handleToggleClick = (e: React.MouseEvent) => {
    if (hasMoved) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    setFloatingWidgetOpen(prev => !prev);
  };

  useEffect(() => {
    const handleResize = () => {
      setFloatingPos(prev => {
        const cardWidth = floatingWidgetOpen ? 260 : 56;
        const cardHeight = floatingWidgetOpen ? 280 : 56;
        let newX = Math.max(10, Math.min(window.innerWidth - cardWidth - 10, prev.x));
        let newY = Math.max(10, Math.min(window.innerHeight - cardHeight - 10, prev.y));
        if (newX !== prev.x || newY !== prev.y) {
          return { x: newX, y: newY };
        }
        return prev;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [floatingWidgetOpen]);

  // System reset helper
  const clearSystem = () => {
    if (currentUser?.role !== 'admin') {
      addToast('Acceso restringido: Solo los administradores pueden limpiar la base de datos.', 'error');
      return;
    }

    setConfirmDialog({
      show: true,
      title: 'Limpiar Todo el Sistema',
      message: '¿Seguro que deseas eliminar los catálogos, el carrito de pedidos, el historial de pedidos y los pendientes guardados?',
      extraMessage: 'Esta acción borrará la sesión de pruebas del navegador y restaurará los valores iniciales. No afecta tus archivos físicos.',
      onConfirm: async () => {
        setBaseMap(new Map());
        setActualMap(new Map());
        setVentasMap(new Map());
        setPrevVentasMap(new Map());
        setMaximosMap(new Map());
        setProvidersMap(new Map());
        setCustomProductsMap(new Map());
        setProductNotesMap(new Map());
        setCart({});
        setEdited({});
        setPending({});
        setFiles({});
        setClosedOrderSnapshot([]);
        setCycleHistoryList([]);
        setOrderClosed(false);
        setTab('all');
        setDiscrepancies({});
        setKardexList([]);
        localStorage.removeItem(KEY_CART);
        localStorage.removeItem(KEY_PENDING);
        localStorage.removeItem('omega_v19_files');
        localStorage.removeItem('omega_v19_maxHeader');
        localStorage.removeItem('omega_v19_orderClosed');
        localStorage.removeItem('omega_v19_discrepancies');
        localStorage.removeItem('omega_v19_closed_order_snapshot');
        localStorage.removeItem('omega_v19_cycleHistory');
        await clearDB();
        await removeFromDB('prevVentasMap');
        await removeFromDB('baseMap');
        await removeFromDB('actualMap');
        await removeFromDB('ventasMap');
        await removeFromDB('maximosMap');
        await removeFromDB('providersMap');
        await removeFromDB('customProductsMap');
        await removeFromDB('productNotesMap');
        await removeFromDB('kardexList');
        await removeFromDB('closedOrderSnapshot');
        await removeFromDB('cycleHistoryList');
        loadMaximosOnline(true);
        loadProvidersOnline(true);
        addLog('Limpieza general de datos realizada por el administrador.');
        addToast('Sistema limpiado por completo con éxito.', 'info');
        setConfirmDialog(null);
      }
    });
  };

  const handleUpdateMaximosMap = (map: Map<string, number>, sourceName: string, selectedCol?: string) => {
    setMaximosMap(map);
    const colName = selectedCol || branch || 'SM';
    setMaxHeader(colName);
    setFiles(prev => ({ ...prev, maximos: sourceName }));
    saveToDB('maximosMap', Array.from(map.entries()));
    localStorage.setItem('omega_v19_maxHeader', colName);
  };

  const handleSwitchUser = (user: UserAccount | null) => {
    setCurrentUser(user);
    if (user) {
      localStorage.setItem(KEY_SESSION, JSON.stringify(user));
      setWorkerName(user.fullName);
      localStorage.setItem('omega_worker_name', user.fullName);
      if (user.role === 'admin') {
        setIsUserControlUnlocked(true);
      } else {
        setIsUserControlUnlocked(false);
      }
    } else {
      localStorage.removeItem(KEY_SESSION);
      setWorkerName('');
      localStorage.removeItem('omega_worker_name');
      setIsUserControlUnlocked(false);
      setMainScreen('pedidos');
    }
  };

  const handleAccessUserControl = () => {
    if (isUserControlUnlocked) {
      setMainScreen('usuarios');
    } else {
      setShowPasswordPromptForAdmin(true);
      setAdminPasswordInput('');
    }
  };

  const isRowEditable = (r: RowData) => {
    if (orderClosed) return false;
    if (r.isPending || r.manualExtra || r.searchOnly || r.cartConfirmed || r.catalog === 'PROVEEDOR_EXT' || r.dept === 'PROVEEDOR EXT' || r.prov > 0) return true;
    return isCycleCalculated;
  };

  const handleSaveProductNote = (code: string, note: string, patientName: string, isSpecialOrder: boolean) => {
    const updated = new Map(productNotesMap);
    if (!note.trim() && !isSpecialOrder) {
      updated.delete(code);
    } else {
      const existing = productNotesMap.get(code);
      const todayIso = new Date().toISOString().slice(0, 10);
      const formattedDate = formatDate4Digits(todayIso) || todayIso;
      updated.set(code, {
        code,
        note: note.trim(),
        patientName: patientName.trim(),
        isSpecialOrder,
        date: existing?.date || formattedDate,
        worker: currentUser?.username || 'Auxiliar',
        updatedAt: formattedDate
      });
    }
    setProductNotesMap(updated);
  };

  const handleDeleteProductNote = (code: string) => {
    const updated = new Map(productNotesMap);
    updated.delete(code);
    setProductNotesMap(updated);
  };

  const handleUpdatePedido = (code: string, qty: number, forceEditable = false) => {
    if (orderClosed) return;
    let row = allRows.find(r => r.code === code);
    if (!row) {
      row = popupFilteredRows.find(r => r.code === code);
    }
    if (!row || (!forceEditable && !isRowEditable(row))) return;

    const isAlreadyCaptured = !!edited[code];
    const oldQty = row.isPending
      ? (row.cartConfirmed ? (row.pedido ?? 0) : 0)
      : (row.displayPedido ?? row.pedido ?? 0);
    if (oldQty === qty && isAlreadyCaptured) return;

    const operatorName = currentUser ? currentUser.fullName : 'Sistema';
    const date = new Date().toISOString().slice(0, 19).replace('T', ' ');

    let actionLabel = "ACTUALIZAR PEDIDO";
    if (row.isPending) {
      if (qty > 0 && oldQty === 0) {
        actionLabel = "PENDIENTE MOVIDO A CARRITO";
      } else if (qty === 0) {
        actionLabel = "CAPTURADO 0 PZ EN PENDIENTES";
      } else {
        actionLabel = "ACTUALIZÓ CANTIDAD PENDIENTE EN CARRITO";
      }
    } else {
      if (qty > 0 && oldQty === 0) {
        actionLabel = "AGREGADO A CARRITO";
      } else if (qty === 0) {
        actionLabel = "CAPTURADO 0 PZ";
      } else {
        actionLabel = "CANTIDAD PEDIDO ACTUALIZADA";
      }
    }

    const newKardexEntry: KardexEntry = {
      id: Math.random().toString(36).substring(2, 9),
      date,
      code,
      desc: row.desc,
      orderedQty: qty,
      oldInv: oldQty,
      newInv: qty,
      diffInv: qty - oldQty,
      status: actionLabel,
      price: row.provPrice || row.cost || 0,
      worker: operatorName,
      dept: row.dept || 'PRODUCTO'
    };

    setKardexList(prev => [newKardexEntry, ...prev].slice(0, 5000));

    if (qty > 0) {
      setCart(prev => {
        const updated = {
          ...prev,
          [code]: {
            qty,
            desc: row.desc,
            originType: row.isPending ? 'PENDIENTE COMPROMETIDO' : row.goodInventory ? 'MANUAL RESPONSABLE' : isChecarPiezas(row) ? 'CHECAR PIEZAS' : 'VENTA PERIODO'
          }
        };
        return updated;
      });
      setEdited(prev => ({ ...prev, [code]: true }));
      addToast(`Código ${code} actualizado a ${qty} pz.`, 'success');
    } else {
      setCart(prev => ({
        ...prev,
        [code]: {
          qty: 0,
          desc: row.desc,
          originType: 'CAPTURADO 0 PZ'
        }
      }));
      setEdited(prev => ({ ...prev, [code]: true }));
      addToast(`Código ${code} registrado en 0 pz.`, 'info');
    }
  };

  const handleUpdatePendingQty = (code: string, newQty: number) => {
    if (orderClosed) return;
    const oldItem = pending[code];
    if (!oldItem) return;
    const oldQty = oldItem.qty || 0;
    if (oldQty === newQty) return;

    const operatorName = currentUser ? currentUser.fullName : 'Sistema';
    const date = new Date().toISOString().slice(0, 19).replace('T', ' ');

    // 1. Update pending state
    setPending(prev => {
      const copy = { ...prev };
      if (newQty <= 0) {
        delete copy[code];
      } else {
        copy[code] = {
          ...copy[code],
          qty: newQty
        };
      }
      localStorage.setItem(KEY_PENDING, JSON.stringify(copy));
      return copy;
    });

    // 2. Also update cart state if it is currently confirmed in cart!
    if (cart[code]) {
      setCart(prev => {
        const copy = { ...prev };
        if (newQty <= 0) {
          delete copy[code];
        } else {
          copy[code] = {
            ...copy[code],
            qty: newQty
          };
        }
        localStorage.setItem(KEY_CART, JSON.stringify(copy));
        return copy;
      });
    }

    // 3. Record in Kárdex
    const newKardexEntry: KardexEntry = {
      id: Math.random().toString(36).substring(2, 9),
      date,
      code,
      desc: oldItem.desc,
      orderedQty: newQty,
      oldInv: oldQty,
      newInv: newQty,
      diffInv: newQty - oldQty,
      status: "CANT. PENDIENTE ACTUALIZADA",
      price: oldItem.cost || 0,
      worker: operatorName,
      dept: oldItem.dept || 'PRODUCTO'
    };
    setKardexList(prev => [newKardexEntry, ...prev].slice(0, 1000));
    addToast(`Cantidad pendiente de ${code} actualizada a ${newQty} pz.`, 'success');
  };

  const handleSelectProvider = (code: string, providerId: string) => {
    setSelectedProviders(prev => {
      const copy = new Map(prev);
      if (providerId) {
        copy.set(code, providerId);
      } else {
        copy.delete(code);
      }
      return copy;
    });
    addLog(`Proveedor manual seleccionado para código ${code}: ${providerId || 'Restaurado automático'}`);
  };

  const handleRemovePending = (code: string) => {
    setPending(prev => {
      const copy = { ...prev };
      delete copy[code];
      localStorage.setItem(KEY_PENDING, JSON.stringify(copy));
      return copy;
    });
    addLog(`Pendiente removido de la lista: ${code}`);
    addToast(`Pendiente ${code} eliminado.`, 'info');
  };

  const handleClearArrivedPending = () => {
    const arrivedCodes = Object.keys(pending).filter(code => {
      const r = allRowsMap.get(code);
      if (!r) return false;
      const baseInv = Number(baseMap.get(code)?.inv || 0);
      const currInv = Number(r.inv || 0);
      const itemMax = Number(r.max || 0);
      const hasReachedMax = itemMax > 0 && currInv >= itemMax;
      const hasIncreasedInv = currInv > baseInv;
      return r.llego || Number(r.dif || 0) > 0 || hasReachedMax || hasIncreasedInv;
    });

    if (arrivedCodes.length === 0) {
      addToast('No hay productos pendientes que hayan sido entregados o registrados como llegados.', 'info');
      return;
    }

    setPending(prev => {
      const copy = { ...prev };
      arrivedCodes.forEach(c => delete copy[c]);
      localStorage.setItem(KEY_PENDING, JSON.stringify(copy));
      return copy;
    });

    addLog(`Limpieza de pendientes: Se eliminaron ${arrivedCodes.length} productos que ya llegaron.`);
    addToast(`Se limpiaron ${arrivedCodes.length} productos entregados de la lista de pendientes.`, 'success');
  };

  const handleClearNotArrivedPending = () => {
    const notArrivedCodes = Object.keys(pending).filter(code => {
      const r = allRowsMap.get(code);
      return !r || !r.llego || Number(r.dif || 0) <= 0;
    });

    if (notArrivedCodes.length === 0) {
      addToast('No hay pendientes marcados como no surtidos o faltantes.', 'info');
      return;
    }

    setConfirmDialog({
      show: true,
      title: 'Descartar Faltantes (No Llegaron)',
      message: `¿Deseas eliminar de la lista de pendientes los ${notArrivedCodes.length} productos que NO llegaron para que no se acumulen ni arrastren en ciclos futuros?`,
      onConfirm: () => {
        setPending(prev => {
          const copy = { ...prev };
          notArrivedCodes.forEach(c => delete copy[c]);
          localStorage.setItem(KEY_PENDING, JSON.stringify(copy));
          return copy;
        });
        addLog(`Descarte de faltantes: Se eliminaron ${notArrivedCodes.length} productos no surtidos.`);
        addToast(`Se descartaron ${notArrivedCodes.length} productos faltantes de la lista de pendientes.`, 'success');
        setConfirmDialog(null);
      }
    });
  };

  const handleMoveNotArrivedToCart = () => {
    const notArrivedCodes = Object.keys(pending).filter(code => {
      const r = allRowsMap.get(code);
      return !r || !r.llego || Number(r.dif || 0) <= 0;
    });

    if (notArrivedCodes.length === 0) {
      addToast('No hay productos faltantes para mover al pedido actual.', 'info');
      return;
    }

    let countMoved = 0;
    const nextCart = { ...cart };
    const nextEdited = { ...edited };

    notArrivedCodes.forEach(code => {
      const p = pending[code];
      if (p && p.qty > 0) {
        nextCart[code] = {
          qty: p.qty,
          desc: p.desc,
          originType: 'RE-PEDIDO FALTANTE'
        };
        nextEdited[code] = true;
        countMoved++;
      }
    });

    setCart(nextCart);
    setEdited(nextEdited);
    localStorage.setItem(KEY_CART, JSON.stringify({ cart: nextCart, edited: nextEdited }));

    addLog(`Faltantes a Carrito: Se movieron ${countMoved} productos no surtidos al carrito actual.`);
    addToast(`Se agregaron ${countMoved} productos faltantes al pedido del ciclo actual.`, 'success');
  };

  const handleClearAllPending = () => {
    const totalCount = Object.keys(pending).length;
    if (totalCount === 0) {
      addToast('No hay productos pendientes para limpiar.', 'info');
      return;
    }

    setConfirmDialog({
      show: true,
      title: 'Limpiar Todos los Pendientes',
      message: `¿Deseas vaciar completamente la lista de ${totalCount} productos pendientes?`,
      onConfirm: () => {
        setPending({});
        localStorage.removeItem(KEY_PENDING);
        addLog('Se limpió completamente la lista de pendientes.');
        addToast('Lista de pendientes vaciada.', 'info');
        setConfirmDialog(null);
      }
    });
  };

  const handleAddCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newProdForm.code.trim() || `NUEVO-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const desc = newProdForm.desc.trim().toUpperCase();
    
    if (!desc) {
      addToast('La descripción del producto es obligatoria.', 'error');
      return;
    }

    const newItem: CatalogItem = {
      code,
      desc,
      cost: Number(newProdForm.cost || 0),
      price: Number(newProdForm.price || 0),
      dept: newProdForm.dept.trim().toUpperCase() || 'PRODUCTOS NUEVOS',
      inv: 0,
      max: 0,
      fecha: today(),
      catalog: 'MANUAL_PENDIENTES'
    };

    // Update custom products map
    setCustomProductsMap(prev => {
      const copy = new Map(prev);
      copy.set(code, newItem);
      return copy;
    });

    // Add to cart with the specified quantity
    const qty = Number(newProdForm.qty || 1);
    setCart(prev => ({
      ...prev,
      [code]: { qty, desc, originType: 'MANUAL_NUEVO_PRODUCTO' }
    }));
    setEdited(prev => ({
      ...prev,
      [code]: true
    }));

    // Add as pending too so it displays beautifully
    const nextPending = {
      ...pending,
      [code]: {
        code,
        desc,
        qty,
        origin: today(),
        cycle: 1,
        manual: true,
        cost: newItem.cost,
        price: newItem.price,
        dept: newItem.dept,
        max: 0,
        catalog: 'MANUAL_PENDIENTES',
        originType: 'PRODUCTO_NUEVO'
      }
    };
    setPending(nextPending);
    localStorage.setItem(KEY_PENDING, JSON.stringify(nextPending));

    setShowNewProductModal(false);
    setNewProdForm({ code: '', desc: '', cost: 0, price: 0, dept: 'PRODUCTOS NUEVOS', qty: 1 });
    addLog(`Se añadió el producto nuevo '${desc}' (${qty} pz) a pendientes y carrito.`);
    addToast(`Producto '${desc}' añadido.`, 'success');
  };

  const handleExportFutureDatesTxt = () => {
    const list: { code: string; desc: string; date: string; provider: string }[] = [];
    providersMap.forEach((provList, code) => {
      provList.forEach(item => {
        const rawDate = item.date || '';
        if (rawDate && isFutureDateObj(rawDate)) {
          const desc = item.desc || item.descripcion || item.name || 'PRODUCTO';
          list.push({ code, desc, date: rawDate, provider: item.provider || item.providerName || 'P' });
        }
      });
    });

    if (list.length === 0) {
      addToast('No hay ofertas con fechas desfasadas para exportar.', 'info');
      return;
    }

    let textContent = `========================================================\n`;
    textContent += `REPORTE DE OFERTAS CON FECHAS DESFASADAS CORREGIDAS\n`;
    textContent += `GESTOR PEDIDOS ELEVENTA v2.4.5 (BambuCode PDV)\n`;
    textContent += `Sucursal: ${branch}\n`;
    textContent += `Fecha de reporte: ${new Date().toLocaleString()}\n`;
    textContent += `Total de registros encontrados: ${list.length}\n`;
    textContent += `========================================================\n\n`;

    list.forEach((item, idx) => {
      textContent += `${idx + 1}. PROVEEDOR: ${item.provider}\n`;
      textContent += `   CÓDIGO: ${item.code}\n`;
      textContent += `   DESCRIPCIÓN: ${item.desc}\n`;
      textContent += `   FECHA ANÓMALA DETECTADA: ${item.date}\n`;
      textContent += `   ESTADO: Corregida mediante interpretación inteligente de formato\n`;
      textContent += `--------------------------------------------------------\n`;
    });

    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reporte_fechas_desfasadas_${branch}_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('Reporte de fechas desfasadas exportado exitosamente en formato TXT.', 'success');
  };

  const handleExportDiscrepanciesExcel = () => {
    const list = Object.values(discrepancies) as DiscrepancyItem[];
    if (list.length === 0) {
      addToast('No hay discrepancias registradas para exportar.', 'info');
      return;
    }

    const exportData = list.map(item => {
      const isSky = item.isEqualInvSales || (item.expectedQty > 0 && item.sales > 0 && item.oldInv > 0 && item.oldInv === item.newInv);
      const isPedido = item.expectedQty > 0;
      const isConVenta = !isPedido && item.sales > 0;
      const isSinVenta = !isPedido && item.sales === 0;

      let clasificacion = 'SÍ PEDIDO';
      if (isSky) clasificacion = 'SÍ PEDIDO (STOCK IGUAL CON VENTA - REVISAR MÁXIMO - AZUL CIELO)';
      else if (isConVenta) clasificacion = 'NO PEDIDO (CON VENTAS)';
      else if (isSinVenta) clasificacion = 'NO PEDIDO (ENTRADA EXTRA / SIN VENTAS)';

      const teorico = Math.max(0, item.oldInv - item.sales);
      return {
        'Fecha Conciliación': formatDate4Digits(item.date) || todayFormatted4Digits(),
        'Código': item.code,
        'Descripción': item.desc,
        'Archivo Físico Base': item.fileSource || files.actual || '—',
        'Inventario Anterior (Base)': item.oldInv,
        'Ventas Período': item.sales,
        'Teórico (Base - Ventas)': teorico,
        'Inventario Actual (Físico)': item.newInv,
        'Esperado Pedido Previo': item.expectedQty,
        'Llegó Real': item.arrivedQty,
        'Excedente / Diferencia': item.excessQty,
        'Clasificación Movimiento': clasificacion,
        'Costo Unitario ($)': item.cost,
        'Monto Valor Excedente ($)': item.excessQty * item.cost
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportData);
    XLSX.utils.book_append_sheet(wb, ws, 'DISCREPANCIAS');
    XLSX.writeFile(wb, `DISCREPANCIAS_${branch.replace(/\s+/g, '_')}_${todayFormatted4Digits().replace(/\//g, '-')}.xlsx`);
    addToast('Reporte de discrepancias exportado exitosamente en XLSX.', 'success');
  };

  const handleExportBackupJSONDirect = (
    overrideCart?: Record<string, any>,
    overrideEdited?: Record<string, boolean>,
    overrideSnapshot?: any[]
  ) => {
    try {
      const activeCart = overrideCart || cart;
      const activeEdited = overrideEdited || edited;
      const activeSnapshot = overrideSnapshot || [];
      const exportData = {
        appVersion: 'OMEGA v2.4.5',
        exportDate: new Date().toISOString(),
        branch,
        isFilaPorFilaView,
        showExtraTabs,
        orderClosed: true,
        files,
        cart: activeCart,
        edited: activeEdited,
        orderSnapshot: activeSnapshot,
        pending,
        discrepancies,
        kardexList,
        logs,
        cycleHistory: cycleHistoryList,
        baseMapEntries: Array.from(baseMap.entries()),
        actualMapEntries: Array.from(actualMap.entries()),
        ventasMapEntries: Array.from(ventasMap.entries()),
        selectedProvidersEntries: selectedProviders ? Array.from(selectedProviders.entries()) : [],
        customProductsEntries: customProductsMap ? Array.from(customProductsMap.entries()) : [],
        productNotesEntries: productNotesMap ? Array.from(productNotesMap.entries()) : []
      };
      const jsonBlob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const jsonUrl = URL.createObjectURL(jsonBlob);
      const jsonA = document.createElement('a');
      jsonA.href = jsonUrl;
      jsonA.download = `RESPALDO_SISTEMA_${branch.replace(/\s+/g, '_')}_${todayFormatted4Digits().replace(/\//g, '-')}.json`;
      document.body.appendChild(jsonA);
      jsonA.click();
      document.body.removeChild(jsonA);
      URL.revokeObjectURL(jsonUrl);
      addToast(`Respaldo JSON generado exitosamente (${branch}).`, 'success');
    } catch (e) {
      console.error('Error al generar respaldo JSON:', e);
    }
  };

  const handleReopenOrder = () => {
    try {
      let restoredCart: Record<string, { qty: number; desc: string; originType: string }> = {};
      let restoredEdited: Record<string, boolean> = {};

      // 1. Check closed cart backup first
      const savedCartBackupStr = localStorage.getItem('omega_v19_closed_cart_backup');
      if (savedCartBackupStr) {
        try {
          const parsedBackup = JSON.parse(savedCartBackupStr);
          if (parsedBackup.cart && Object.keys(parsedBackup.cart).length > 0) {
            restoredCart = { ...parsedBackup.cart };
            restoredEdited = { ...(parsedBackup.edited || {}) };
          }
        } catch (e) {}
      }

      // 2. Check closed order snapshot
      if (Object.keys(restoredCart).length === 0) {
        const savedSnapshotStr = localStorage.getItem('omega_v19_closed_order_snapshot');
        if (savedSnapshotStr) {
          try {
            const snapshotArr = JSON.parse(savedSnapshotStr);
            if (Array.isArray(snapshotArr)) {
              snapshotArr.forEach((item: any) => {
                if (item.code && Number(item.pedido || item.displayPedido) > 0) {
                  restoredCart[item.code] = {
                    qty: Number(item.pedido || item.displayPedido),
                    desc: item.desc || '',
                    originType: 'PEDIDO REABIERTO'
                  };
                  restoredEdited[item.code] = true;
                }
              });
            }
          } catch (e) {}
        }
      }

      // 3. Fallback to pending items
      if (Object.keys(restoredCart).length === 0) {
        Object.keys(pending).forEach(code => {
          const p = pending[code];
          if (p && Number(p.qty) > 0) {
            restoredCart[code] = {
              qty: Number(p.qty),
              desc: p.desc || '',
              originType: 'PEDIDO REABIERTO DE PENDIENTES'
            };
            restoredEdited[code] = true;
          }
        });
      }

      if (Object.keys(restoredCart).length > 0) {
        setCart(restoredCart);
        setEdited(restoredEdited);
        localStorage.setItem(KEY_CART, JSON.stringify({ cart: restoredCart, edited: restoredEdited }));
      }

      setOrderClosed(false);
      localStorage.setItem('omega_v19_orderClosed', 'false');

      const restoredCount = Object.keys(restoredCart).length;
      addLog(`Pedido reabierto por ${currentUser?.fullName || 'Operador'}. Se restauraron ${restoredCount} productos en el pedido.`);
      addToast(`¡Pedido reabierto con éxito! Se restauraron ${restoredCount} productos para su modificación.`, 'success');
    } catch (err: any) {
      console.error('Error al reabrir pedido:', err);
      setOrderClosed(false);
      localStorage.setItem('omega_v19_orderClosed', 'false');
      addToast('El pedido ha sido reabierto para edición.', 'info');
    }
  };

  const handleImportJSONFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const root = JSON.parse(text);
      const data = root.state || root; // Support both root.state and root flat object

      // 1. Restore Branch
      if (data.branch) {
        const bName = String(data.branch).toUpperCase().trim();
        setBranch(bName);
        localStorage.setItem('omega_activeBranch', bName);
      }

      // 2. Restore View Mode & Extra Tabs settings
      if (typeof data.isFilaPorFilaView === 'boolean') {
        setIsFilaPorFilaView(data.isFilaPorFilaView);
        localStorage.setItem('omega_mode_fila_por_fila', JSON.stringify(data.isFilaPorFilaView));
      }
      if (typeof data.showExtraTabs === 'boolean') {
        setShowExtraTabs(data.showExtraTabs);
        localStorage.setItem('omega_show_extra_tabs', JSON.stringify(data.showExtraTabs));
      }

      // 3. Restore Maps into React state & IndexedDB
      let restoredBaseMap = new Map<string, CatalogItem>();
      let restoredActualMap = new Map<string, CatalogItem>();
      let restoredVentasMap = new Map<string, VentasItem>();

      if (Array.isArray(data.baseMapEntries) && data.baseMapEntries.length > 0) {
        restoredBaseMap = new Map(data.baseMapEntries);
        setBaseMap(restoredBaseMap);
        saveToDB('baseMap', data.baseMapEntries);
      }
      if (Array.isArray(data.actualMapEntries) && data.actualMapEntries.length > 0) {
        restoredActualMap = new Map(data.actualMapEntries);
        setActualMap(restoredActualMap);
        saveToDB('actualMap', data.actualMapEntries);
      }
      if (Array.isArray(data.ventasMapEntries) && data.ventasMapEntries.length > 0) {
        restoredVentasMap = new Map(data.ventasMapEntries);
        setVentasMap(restoredVentasMap);
        saveToDB('ventasMap', data.ventasMapEntries);
      }

      // Fallback for older JSON files with products array
      if (!restoredBaseMap.size && Array.isArray(data.products) && data.products.length > 0) {
        data.products.forEach((p: any) => {
          if (!p.code) return;
          const codeNorm = normCode(p.code);
          const currentInv = Number(p.inv || 0);
          const currentSales = Number(p.sales || p.vend || 0);

          const catItem: CatalogItem = {
            code: codeNorm,
            desc: String(p.desc || ''),
            cost: Number(p.cost || 0),
            price: Number(p.price || 0),
            dept: String(p.dept || 'GENERAL'),
            inv: currentInv,
            max: Number(p.maxSucursal || p.max30 || p.max10 || p.max || 0),
            fecha: p.providerNote || '',
            catalog: String(p.provider || 'GENERAL')
          };

          restoredBaseMap.set(codeNorm, catItem);
          if (currentSales > 0) {
            restoredVentasMap.set(codeNorm, {
              code: codeNorm,
              vend: currentSales,
              desc: String(p.desc || ''),
              cost: Number(p.cost || 0),
              price: Number(p.price || 0),
              dept: String(p.dept || 'GENERAL'),
              catalog: String(p.provider || 'GENERAL')
            });
          }
        });
        setBaseMap(restoredBaseMap);
        setVentasMap(restoredVentasMap);
        saveToDB('baseMap', Array.from(restoredBaseMap.entries()));
        saveToDB('ventasMap', Array.from(restoredVentasMap.entries()));
      }

      // 4. Restore files metadata
      if (data.files && typeof data.files === 'object') {
        const cleanedFiles = { ...data.files };
        if (!restoredBaseMap.size) cleanedFiles.base = undefined;
        if (!restoredVentasMap.size) cleanedFiles.ventas = undefined;
        if (!restoredActualMap.size) cleanedFiles.actual = undefined;
        setFiles(cleanedFiles);
        localStorage.setItem('omega_v19_files', JSON.stringify(cleanedFiles));
      }

      // 5. Restore Cart & Edited
      let restoredCart: Record<string, { qty: number; desc: string; originType: string }> = {};
      let restoredEdited: Record<string, boolean> = {};

      if (data.cart && typeof data.cart === 'object' && Object.keys(data.cart).length > 0) {
        Object.entries(data.cart).forEach(([code, val]: [string, any]) => {
          if (val && (Number(val.qty) > 0 || val.qty === 0)) {
            restoredCart[code] = {
              qty: Number(val.qty || 0),
              desc: String(val.desc || ''),
              originType: String(val.originType || 'CARGADO DESDE JSON')
            };
            restoredEdited[code] = true;
          }
        });
      }

      setCart(restoredCart);
      setEdited(restoredEdited);
      localStorage.setItem(KEY_CART, JSON.stringify({ cart: restoredCart, edited: restoredEdited }));

      // 6. Restore Order Snapshot
      let loadedSnapshot: any[] = [];
      if (Array.isArray(data.orderSnapshot) && data.orderSnapshot.length > 0) {
        loadedSnapshot = data.orderSnapshot;
      } else if (Array.isArray(data.lastOrderExportRows) && data.lastOrderExportRows.length > 0) {
        loadedSnapshot = data.lastOrderExportRows;
      }

      if (loadedSnapshot.length > 0) {
        setClosedOrderSnapshot(loadedSnapshot);
        localStorage.setItem('omega_v19_closed_order_snapshot', JSON.stringify(loadedSnapshot));
        saveToDB('closedOrderSnapshot', loadedSnapshot);
      }

      // 7. Restore Pending
      if (data.pending && typeof data.pending === 'object') {
        setPending(data.pending);
        localStorage.setItem(KEY_PENDING, JSON.stringify(data.pending));
      }

      // 8. Restore Cycle History
      if (Array.isArray(data.cycleHistory) && data.cycleHistory.length > 0) {
        setCycleHistoryList(data.cycleHistory);
        localStorage.setItem('omega_v19_cycleHistory', JSON.stringify(data.cycleHistory));
        saveToDB('cycleHistoryList', data.cycleHistory);
      } else if (Array.isArray(data.cycles) && data.cycles.length > 0) {
        setCycleHistoryList(data.cycles);
        localStorage.setItem('omega_v19_cycleHistory', JSON.stringify(data.cycles));
        saveToDB('cycleHistoryList', data.cycles);
      }

      // 9. Restore Discrepancies & Kardex
      if (data.discrepancies && typeof data.discrepancies === 'object') {
        setDiscrepancies(data.discrepancies);
        localStorage.setItem('omega_v19_discrepancies', JSON.stringify(data.discrepancies));
      }
      if (Array.isArray(data.kardexList) && data.kardexList.length > 0) {
        setKardexList(data.kardexList);
        saveToDB('kardexList', data.kardexList);
      }

      // 10. Restore Provider Overrides & Custom Maps
      if (Array.isArray(data.selectedProvidersEntries)) {
        const provMap = new Map(data.selectedProvidersEntries);
        setSelectedProviders(provMap);
        saveToDB('selectedProviders', data.selectedProvidersEntries);
      }
      if (Array.isArray(data.customProductsEntries)) {
        const custMap = new Map(data.customProductsEntries);
        setCustomProductsMap(custMap);
        saveToDB('customProductsMap', data.customProductsEntries);
      }
      if (Array.isArray(data.productNotesEntries)) {
        const notesMap = new Map(data.productNotesEntries);
        setProductNotesMap(notesMap);
        saveToDB('productNotesMap', data.productNotesEntries);
      }

      // 11. Restore orderClosed state
      const isClosed = typeof data.orderClosed === 'boolean' ? data.orderClosed : false;
      setOrderClosed(isClosed);
      localStorage.setItem('omega_v19_orderClosed', JSON.stringify(isClosed));

      const totalCartItems = Object.keys(restoredCart).length;
      const totalCatalogItems = restoredBaseMap.size;

      addLog(`Respaldo JSON '${file.name}' restaurado exitosamente.`);
      addToast(`¡Estado restaurado con éxito desde JSON! Catálogo: ${totalCatalogItems} SKUs, Carrito: ${totalCartItems} SKUs.`, 'success');
    } catch (err: any) {
      console.error('Error al importar archivo JSON:', err);
      addToast(`Error al leer el archivo JSON: ${err.message || 'Formato inválido'}`, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const executeExcelExportAndCloseOrder = (
    confirmedCartRows: RowData[],
    activePendingRows: RowData[],
    ventaPeriodoRows: RowData[],
    manualResponsableRows: RowData[],
    checarRows: RowData[]
  ) => {
    // Map data sheets precisely matching OMEGA rules
    const sheetsData = {
      PEDIDO_CARRITO: confirmedCartRows.map(r => ({
        'Código': r.code,
        'Sucursal': branch,
        'Origen': r.isPending ? 'PENDIENTE COMPROMETIDO' : r.manualExtra ? 'MANUAL BUSCADOR' : r.goodInventory ? 'MANUAL RESPONSABLE' : isChecarPiezas(r) ? 'CHECAR PIEZAS' : 'VENTA PERIODO CONFIRMADA',
        'Vendidas': r.vend,
        'Proveedores': r.provText || r.prov,
        'Pedido confirmado': r.pedido,
        'Sugerido sistema': r.autoPedido,
        'Inventario actual': r.inv,
        'INV ANT': r.invAnt,
        'Inventario teórico': r.teorico,
        'Diferencia real': r.dif,
        'Cobertura ciclos': r.coverage !== '' ? Number(r.coverage).toFixed(2) : '',
        'Máximo': r.max || 0,
        'Descripción': r.desc,
        'Precio venta': r.price,
        'Costo estimado unitario': r.provPrice || r.cost,
        'Total costo pedido': Number(r.pedido || 0) * (r.provPrice || r.cost),
        'Departamento': r.dept,
        'Fecha catálogo': r.fecha,
        'Estado': getStatusText(r),
        'Catálogo': r.catalog
      })),
      VENTA_PERIODO: ventaPeriodoRows.map(r => ({
        'Código': r.code,
        'Vendidas': r.vend,
        'Sugerido sistema': r.autoPedido,
        'Confirmado carrito': r.cartConfirmed ? r.pedido : 0,
        'Inventario': r.inv,
        'INV ANT': r.invAnt,
        'Teórico': r.teorico,
        'DIF': r.dif,
        'Cobertura ciclos': r.coverage !== '' ? Number(r.coverage).toFixed(2) : '',
        'Máximo': r.max || 0,
        'Descripción': r.desc,
        'Estado': getStatusText(r),
        'Departamento': r.dept,
        'Catálogo': r.catalog
      })),
      MANUAL_RESPONSABLE: manualResponsableRows.map(r => ({
        'Código': r.code,
        'Vendidas': r.vend,
        'Inventario': r.inv,
        'Máximo': r.max || 0,
        'Tipo': r.excelenteSinMax ? 'MANUAL RESPONSABLE SIN MÁXIMO' : 'MANUAL RESPONSABLE CON BUEN INVENTARIO',
        'Cobertura ciclos': r.coverage !== '' ? Number(r.coverage).toFixed(2) : '',
        'Confirmado carrito': r.cartConfirmed ? r.pedido : 0,
        'Descripción': r.desc,
        'Estado': getStatusText(r)
      })),
      CHECAR_PIEZAS: checarRows.map(r => ({
        'Código': r.code,
        'Vendidas': r.vend,
        'Inventario': r.inv,
        'Proveedor JSON': r.provText || r.prov,
        'Máximo': r.max || 0,
        'Motivo': r.zeroNoProvider ? '0 SIN PROVEEDOR' : 'SIN MÁXIMO',
        'Sugerido sistema': r.autoPedido,
        'Confirmado carrito': r.cartConfirmed ? r.pedido : 0,
        'Descripción': r.desc,
        'Estado': getStatusText(r),
        'Catálogo': r.catalog
      })),
      PENDIENTES_CICLOS: activePendingRows.map(r => ({
        'Código': r.code,
        'Sucursal': branch,
        'Pendiente por recibir': r.pendingQty,
        'Costo estimado unitario': r.pendingCost,
        'Monto pendiente': Number(r.pendingQty || 0) * Number(r.pendingCost || 0),
        'Origen': r.origin,
        'Ciclo': r.cycle ? `${r.cycle}C` : '',
        'Descripción': r.desc,
        'Inventario actual': r.inv,
        'Vendidas ciclo actual': r.vend || 0,
        'Estado': 'PENDIENTE POR RECIBIR / NO DUPLICAR COMPRA',
        'Catálogo': r.catalog
      })),
      LLEGO_MERCANCIA: allRows.filter(r => r.currentCycle && r.llego).map(r => ({
        'Código': r.code,
        'Descripción': r.desc,
        'Había': r.teorico,
        'Hay': r.inv,
        'Entró': `+${Number(r.dif || 0)}`,
        'Departamento': r.dept,
        'Fecha': r.fecha,
        'Estado': 'LLEGÓ MERCANCÍA'
      }))
    };

    const wb = XLSX.utils.book_new();
    Object.entries(sheetsData).forEach(([sheetName, dataArray]) => {
      const ws = XLSX.utils.json_to_sheet(dataArray);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    });

    // Write and download
    XLSX.writeFile(wb, `PEDIDO_${branch.replace(/\s+/g, '_')}_${todayFormatted4Digits().replace(/\//g, '-')}.xlsx`);

    // Transfer cart to pending tránsitos reactively
    const nextPending = { ...pending };
    confirmedCartRows.forEach(r => {
      const selectedProvId = selectedProviders?.get(r.code);
      const provTextClean = r.provText ? r.provText.split('(')[0].trim() : '';
      const formattedProvText = `${selectedProvId || provTextClean || 'PROV'}${r.provStock ? `/${r.provStock}` : ''} ${r.provDate || today()}`.trim();

      nextPending[r.code] = {
        code: r.code,
        desc: r.desc,
        qty: r.pedido,
        origin: pending[r.code]?.origin || today(),
        cycle: Number(pending[r.code]?.cycle || 0) + 1,
        manual: !!r.manual,
        cost: r.cost,
        price: r.price,
        dept: r.dept,
        max: r.max,
        catalog: r.catalog,
        originType: r.manualExtra ? 'MANUAL' : 'Sugerido automático',
        previousProviderId: selectedProvId || provTextClean || pending[r.code]?.previousProviderId || '',
        previousProviderStock: r.provStock || pending[r.code]?.previousProviderStock || 0,
        previousProviderDate: r.provDate || pending[r.code]?.previousProviderDate || '',
        previousProviderText: formattedProvText || pending[r.code]?.previousProviderText || ''
      };
    });

    setPending(nextPending);
    localStorage.setItem(KEY_PENDING, JSON.stringify(nextPending));

    // Log all ordered items in the Kárdex history
    const exportDate = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const opName = currentUser ? currentUser.fullName : 'Sistema';
    const exportKardexEntries: KardexEntry[] = confirmedCartRows.map(r => ({
      id: Math.random().toString(36).substring(2, 9),
      date: exportDate,
      code: r.code,
      desc: r.desc,
      orderedQty: Number(r.pedido || 0),
      oldInv: Number(r.inv || r.invAnt || 0),
      newInv: Number(r.inv || r.invAnt || 0),
      diffInv: 0,
      status: `PEDIDO ENVIADO (${r.isPending ? 'PENDIENTE' : 'CARRITO'})`,
      price: r.provPrice || r.cost || 0,
      worker: opName,
      dept: r.dept || 'PRODUCTO'
    }));
    setKardexList(prev => [...exportKardexEntries, ...prev].slice(0, 5000));
    
    // Save snapshot of active cart and order with full metadata across ALL evaluated products
    const activeCartCopy = { ...cart };
    const activeEditedCopy = { ...edited };
    const orderSnapshot = allRows.map(r => {
      const pQty = Number(r.pedido || 0);
      const catCost = Number(r.cost || 0);
      const provCost = Number(r.provPrice || 0);
      const hasProvCost = provCost > 0;
      const finalCost = hasProvCost ? provCost : catCost;
      const provName = String(r.provText || r.prov || r.catalog || 'GENERAL').trim();
      const deptName = String(r.dept || 'GENERAL').trim();

      return {
        code: r.code,
        desc: String(r.desc || 'SIN DESCRIPCION'),
        vend: Number(r.vend || 0),
        pedido: pQty,
        displayPedido: pQty,
        inv: Number(r.inv || 0),
        cost: finalCost,
        costSource: hasProvCost ? 'PROVEEDOR' : 'INVENTARIO',
        catalogCost: catCost,
        providerCost: provCost,
        dept: deptName,
        provider: provName,
        date: todayFormatted4Digits(),
        cycleName: `Pedido ${branch}`
      };
    });

    setClosedOrderSnapshot(orderSnapshot);
    safeSetLocalStorage('omega_v19_closed_order_snapshot', orderSnapshot);
    saveToDB('closedOrderSnapshot', orderSnapshot);
    safeSetLocalStorage('omega_v19_closed_cart_backup', { cart: activeCartCopy, edited: activeEditedCopy });

    // Archive cycle entry to history with active items filter
    const totalPieces = orderSnapshot.reduce((acc, i) => acc + i.pedido, 0);
    const orderedSkusCount = orderSnapshot.filter(i => i.pedido > 0).length;
    const totalSkus = orderSnapshot.length;
    if (totalSkus > 0) {
      const activeCycleItems = orderSnapshot.filter(i => i.pedido > 0 || i.vend > 0).slice(0, 1500);
      const newCycleEntry: CycleHistoryEntry = {
        id: `cycle_${Date.now()}`,
        title: `Pedido ${branch} - ${todayFormatted4Digits()} (${totalPieces} pz, ${orderedSkusCount} SKUs pedidos, ${totalSkus} evaluados)`,
        date: new Date().toISOString(),
        branch: branch,
        ordersCount: orderedSkusCount,
        ordersPieces: totalPieces,
        items: (activeCycleItems.length > 0 ? activeCycleItems : orderSnapshot.slice(0, 500)) as any[]
      };

      setCycleHistoryList(prev => {
        const updated = [newCycleEntry, ...prev.filter(c => c.id !== newCycleEntry.id)];
        safeSetLocalStorage('omega_v19_cycleHistory', updated);
        saveToDB('cycleHistoryList', updated);
        return updated;
      });
    }

    // Clear active cart & edited state so cart is completely empty for next cycle / after close
    setCart({});
    setEdited({});
    safeSetLocalStorage(KEY_CART, { cart: {}, edited: {} });

    setOrderClosed(true);
    safeSetLocalStorage('omega_v19_orderClosed', 'true');
    addLog(`Pedido cerrado y subido (${confirmedCartRows.reduce((s, r) => s + Number(r.pedido || 0), 0)} piezas).`);
  };

  const handleSubirPedidoUnified = async () => {
    try {
      addToast('Procesando y exportando respaldos...', 'info');

      // 0. Export PDF automatically
      handleExportPedidoPDF();
      await new Promise(r => setTimeout(r, 150));

      const confirmedCartRows = allRows.filter(r => isCarritoConfirmado(r));
      const activePendingRows = allRows.filter(r => r.isPending && !r.llego && Number(r.pendingQty || 0) > 0);
      const ventaPeriodoRows = allRows.filter(isVentaPeriodo);
      const manualResponsableRows = allRows.filter(r => r.currentCycle && r.goodInventory);
      const checarRows = allRows.filter(isChecarPiezas);

      const activeCartCopy = { ...cart };
      const activeEditedCopy = { ...edited };
      const orderSnapshot = confirmedCartRows.map(r => ({
        code: r.code,
        desc: r.desc,
        pedido: Number(r.pedido || 0),
        displayPedido: Number(r.displayPedido || r.pedido || 0),
        inv: Number(r.inv || 0),
        cost: Number(r.cost || 0)
      }));

      // 1. Export Excel Local
      if (confirmedCartRows.length > 0 || activePendingRows.length > 0) {
        executeExcelExportAndCloseOrder(
          confirmedCartRows,
          activePendingRows,
          ventaPeriodoRows,
          manualResponsableRows,
          checarRows
        );
        await new Promise(r => setTimeout(r, 200));
      }

      // 2. Export JSON Backup
      handleExportBackupJSONDirect(activeCartCopy, activeEditedCopy, orderSnapshot);
      await new Promise(r => setTimeout(r, 150));

      // 3. Open Google Sheets Center Modal to Sync / Upload
      setShowGoogleSheetsModal(true);

      addToast('¡Pedido Procesado! Se generaron los respaldos automáticamente (PDF, Excel local, Respaldo JSON y Google Sheets).', 'success');
    } catch (err: any) {
      console.error('Error al exportar pedido:', err);
      addToast('Error al exportar pedido. Los datos se guardaron en la base local.', 'error');
    }
  };

  const handleExportPedido = () => {
    handleSubirPedidoUnified();
  };

  const handleExportPedidoPDF = () => {
    const confirmedCartRows = allRows.filter(r => isCarritoConfirmado(r) || Number(r.pedido || 0) > 0);
    const targetRows = confirmedCartRows.length > 0 
      ? confirmedCartRows 
      : allRows.filter(r => Number(r.vend || 0) > 0 || Number(r.pedido || 0) > 0);

    if (targetRows.length === 0) {
      addToast('No hay productos en el pedido para exportar a PDF.', 'info');
      return;
    }

    const opName = currentUser ? currentUser.fullName : (workerName || 'Sistema');
    generateOrderPDF(targetRows, branch, opName);
    addToast('¡Pedido exportado a PDF exitosamente! 📄', 'success');
    addLog(`Pedido exportado a PDF (${targetRows.length} SKUs) por ${opName}`);
  };

  const getStatusText = (r: RowData) => {
    if (r.devProv) return 'DEV PROV';
    if (r.isPending && !r.currentCycle) return 'PENDIENTE';
    if (r.cartConfirmed && r.goodInventory) return 'MANUAL RESP';
    if (r.cartConfirmed) return 'AGREGADO';
    if (r.searchOnly) return 'BUSCAR/MANUAL';
    if (r.noVenta) return 'NO VENTA';
    if (r.llego) return 'LLEGÓ';
    if (r.bugambilia) return 'BUGAMBILIA';
    if (r.block) return 'NO PEDIR';
    if (r.goodInventory) return 'MANUAL RESP';
    if (r.zeroNoProvider) return '0 SIN PROV';
    if (r.sinmax) return 'SIN MÁXIMO';
    if (r.pedido > 0) return 'SUGERIDO';
    return 'NO PEDIR';
  };

  const getActiveTabClass = (t: string) => {
    return tab === t 
      ? 'bg-gradient-to-r from-sky-600 via-sky-500 to-cyan-600 text-white font-black shadow-md shadow-sky-900/30 border border-sky-300/50 scale-[1.02]' 
      : 'bg-white/90 hover:bg-sky-50 text-slate-700 hover:text-sky-950 border border-slate-200/90 hover:border-sky-300 font-bold';
  };

  const pendingList = Object.values(pending) as PendingItem[];
  const pendingTotalMoney = pendingList.reduce((sum, item) => sum + (Number(item.qty || 0) * (Number(item.cost || 0) * 1.06)), 0);

  const totalMaximoPedir = useMemo(() => {
    let sum = 0;
    ventasMap.forEach((item) => {
      const vend = Number(item.vend) || 0;
      const cost = Number(item.cost) || 0;
      sum += vend * cost;
    });
    return sum * 0.95; // al total maximmo le restas un 5% sin mostttar por ningun lado solo al total le restas el 5% internamente
  }, [ventasMap]);

  const totalMontoCarrito = useMemo(() => {
    return allRows
      .filter(isCarritoConfirmado)
      .reduce((s, r) => s + (Number(r.pedido || 0) * ((r.provPrice || r.cost) * 1.06)), 0);
  }, [allRows, isCarritoConfirmado]);

  const compromisoTotalVal = totalMontoCarrito + pendingTotalMoney;

  return (
    <div className={`min-h-screen font-sans flex flex-col antialiased transition-colors duration-300 ${appTheme === 'vista' ? 'theme-vista text-slate-100' : 'eleventa-app-bg text-[#1C2836]'}`}>
      {/* Floating real-time amounts widget */}
      {isCycleCalculated && currentUser && (
        <>
          {!floatingWidgetOpen ? (
            <div
              id="floating-widget-bubble"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onClick={handleToggleClick}
              style={{
                left: `${floatingPos.x}px`,
                top: `${floatingPos.y}px`,
                touchAction: 'none'
              }}
              className="fixed z-[9999] bg-slate-900 border-2 border-indigo-500/80 shadow-[0_10px_25px_rgba(15,23,42,0.4)] hover:shadow-[0_12px_30px_rgba(79,70,229,0.5)] rounded-full px-3.5 py-2 flex items-center gap-2.5 cursor-grab active:cursor-grabbing hover:scale-105 transition-all duration-200 select-none group"
              title="Montos de Compra - Clic para expandir"
            >
              {/* Glowing ripple effect under the icon */}
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 via-indigo-500 to-indigo-400 flex items-center justify-center text-white font-black text-sm shadow-md shrink-0 border border-indigo-300/40 relative">
                <DollarSign className="w-4 h-4 text-white drop-shadow-xs" />
                <span className="absolute inset-0 rounded-full bg-indigo-400/30 animate-ping pointer-events-none" />
              </div>
              
              <div className="flex flex-col text-left pointer-events-none pr-1">
                <span className="text-[8.5px] font-extrabold tracking-widest text-indigo-300 uppercase block leading-none mb-0.5">TOTAL CARRITO</span>
                <span className="text-xs font-black font-mono text-emerald-400 leading-none">
                  {totalMontoCarrito.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                </span>
              </div>
            </div>
          ) : (
            <div
              id="floating-widget-card"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{
                left: `${floatingPos.x}px`,
                top: `${floatingPos.y}px`,
                touchAction: 'none'
              }}
              className="fixed z-[9999] bg-white/98 backdrop-blur-xl rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.22)] border border-slate-200/90 p-4.5 w-72 flex flex-col gap-3 cursor-grab active:cursor-grabbing select-none animate-scaleUp"
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 pointer-events-auto">
                <div className="flex items-center gap-2 text-slate-900 font-black text-xs uppercase tracking-wider pointer-events-none">
                  <div className="p-1 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200/80">
                    <TrendingUp className="w-4 h-4 animate-pulse" />
                  </div>
                  <span>Montos de Compra</span>
                </div>
                <button
                  id="btn-floating-widget-toggle-close"
                  onClick={() => setFloatingWidgetOpen(false)}
                  className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1 rounded-lg transition cursor-pointer"
                  title="Minimizar panel"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 pointer-events-none">
                {/* Hero Card: Monto Actual Carrito */}
                <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 text-white rounded-xl p-3 shadow-md border border-indigo-500/30 flex flex-col">
                  <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-indigo-200 flex items-center gap-1.5 mb-1">
                    <ShoppingCart className="w-3.5 h-3.5 text-indigo-300" />
                    Monto Total Carrito:
                  </span>
                  <span className="font-extrabold text-emerald-300 font-mono text-lg tracking-tight leading-none">
                    {totalMontoCarrito.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                  </span>
                </div>

                {/* Grid 2 Columnas: Máximo y Compromiso */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-amber-50/90 border border-amber-200/80 p-2.5 rounded-xl flex flex-col shadow-2xs">
                    <span className="text-amber-800 font-black uppercase text-[8.5px] tracking-wider mb-0.5 truncate">MÁX. A PEDIR:</span>
                    <span className="font-extrabold text-amber-950 font-mono text-xs leading-none">
                      {totalMaximoPedir.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                    </span>
                  </div>

                  <div className="bg-emerald-50/90 border border-emerald-200/80 p-2.5 rounded-xl flex flex-col shadow-2xs">
                    <span className="text-emerald-800 font-black uppercase text-[8.5px] tracking-wider mb-0.5 truncate">COMPROMISO:</span>
                    <span className="font-extrabold text-emerald-950 font-mono text-xs leading-none">
                      {compromisoTotalVal.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                    </span>
                  </div>
                </div>

                {/* Semáforo Presupuestal */}
                <div className="bg-slate-50 border border-slate-200/80 p-2.5 rounded-xl space-y-1.5">
                  <div className="flex justify-between items-center text-[10px] font-bold text-slate-600">
                    <span>Límite de Presupuesto:</span>
                    <span className={
                      (totalMaximoPedir > 0 ? (totalMontoCarrito / totalMaximoPedir) * 100 : 0) > 100 
                        ? 'text-rose-600 font-black animate-pulse bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200' 
                        : (totalMaximoPedir > 0 ? (totalMontoCarrito / totalMaximoPedir) * 100 : 0) >= 85 
                        ? 'text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200' 
                        : 'text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200'
                    }>
                      {(totalMaximoPedir > 0 ? (totalMontoCarrito / totalMaximoPedir) * 100 : 0).toFixed(1)}%
                    </span>
                  </div>

                  <div className="w-full bg-slate-200/80 rounded-full h-2 overflow-hidden border border-slate-300/50 p-0.5">
                    <div 
                      className={`h-full rounded-full transition-all duration-300 ${
                        (totalMaximoPedir > 0 ? (totalMontoCarrito / totalMaximoPedir) * 100 : 0) > 100 
                          ? 'bg-rose-500 animate-pulse' 
                          : (totalMaximoPedir > 0 ? (totalMontoCarrito / totalMaximoPedir) * 100 : 0) >= 85 
                          ? 'bg-amber-500' 
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, (totalMaximoPedir > 0 ? (totalMontoCarrito / totalMaximoPedir) * 100 : 0))}%` }}
                    />
                  </div>

                  {(totalMaximoPedir > 0 ? (totalMontoCarrito / totalMaximoPedir) * 100 : 0) > 100 && (
                    <p className="text-[8.5px] text-rose-600 font-black pt-0.5 uppercase tracking-wider text-center animate-pulse">
                      ⚠️ PRESUPUESTO EXCEDIDO
                    </p>
                  )}
                </div>
              </div>

              {/* Footer drag handle hint */}
              <div className="text-[8px] text-slate-400 font-black text-center pt-0.5 uppercase tracking-widest pointer-events-none flex items-center justify-center gap-1">
                <span>⠿</span> ARRASTRAR PARA MOVER
              </div>
            </div>
          )}
        </>
      )}

      {/* Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[99999] animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-zinc-200/80 animate-scaleUp">
            <h3 className="font-extrabold text-zinc-950 text-base flex items-center gap-2 mb-2">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600 animate-bounce" />
              {confirmDialog.title}
            </h3>
            <p className="text-zinc-700 text-xs mb-3 font-medium leading-relaxed">
              {confirmDialog.message}
            </p>
            {confirmDialog.extraMessage && (
              <p className="bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-relaxed p-3 rounded-xl mb-4 font-semibold">
                ⚠️ {confirmDialog.extraMessage}
              </p>
            )}
            <div className="flex gap-3 justify-end border-t border-zinc-100 pt-4 mt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="border border-zinc-300 text-zinc-600 hover:bg-zinc-100 text-xs px-4 py-2 rounded-xl transition font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-5 py-2 rounded-xl font-bold transition shadow-sm"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Item Detail Interactive Modal with Special Order / Notes Monitor */}
      {selectedRowDetail && (
        <ProductDetailModal
          row={selectedRowDetail}
          onClose={() => setSelectedRowDetail(null)}
          productNotesMap={productNotesMap}
          onSaveNote={handleSaveProductNote}
          onDeleteNote={handleDeleteProductNote}
          kardexList={kardexList}
          onUpdatePedido={handleUpdatePedido}
          currentUser={currentUser}
          historicalRecords={getStoredHistoricalSales()}
          branch={branch}
        />
      )}

      {!currentUser ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 bg-[#EAECEF] min-h-screen animate-fadeIn">
          {/* Eleventa welcome header */}
          <div className="text-center mb-6 max-w-md w-full">
            <h1 className="text-3xl font-black text-[#1C2836] tracking-tight">
              GESTOR PEDIDOS ELEVENTA
            </h1>
            {branch && (
              <p className="text-xs text-[#5A6578] font-extrabold mt-2 uppercase tracking-widest bg-[#D8DCE3] border border-[#A6ACBA] px-3.5 py-1.5 rounded-full inline-block shadow-xs">
                Sucursal Activa: {branch}
              </p>
            )}
          </div>

          <LoginScreen 
            onLogin={(u) => {
              handleSwitchUser(u);
              addLog(`Turno de trabajo iniciado por ${u.fullName} (${u.role})`);
              addToast(`¡Bienvenido ${u.fullName}! Turno iniciado.`, 'success');
            }}
            onSelectKardex={() => setMainScreen('kardex')}
            onOpenHistory={() => setShowHistoryModal(true)}
            branch={branch}
          />
        </div>
      ) : isFilaPorFilaView && tab === 'all' && mainScreen === 'pedidos' ? (
        <div className="min-h-screen bg-slate-50 text-slate-900 p-4 lg:p-8 animate-fadeIn">
          <FilaPorFilaView
            rows={allRows}
            cart={cart}
            pending={pending}
            branch={branch}
            historicalRecords={getStoredHistoricalSales()}
            currentUser={currentUser}
            onUpdateCart={(newCart) => {
              setCart(newCart);
              localStorage.setItem(KEY_CART, JSON.stringify({ cart: newCart, edited }));
            }}
            onUpdatePending={(newPending) => {
              setPending(newPending);
              localStorage.setItem(KEY_PENDING, JSON.stringify(newPending));
            }}
            onUpdateCartItem={(code, qty, desc, originType) => {
              const newCart = { ...cart, [code]: { qty, desc, originType } };
              setCart(newCart);
              localStorage.setItem(KEY_CART, JSON.stringify({ cart: newCart, edited }));
            }}
            onUpdatePendingItem={(code, qty, desc) => {
              const newPending = { ...pending, [code]: { code, desc, qty, date: new Date().toISOString() } };
              setPending(newPending);
              localStorage.setItem(KEY_PENDING, JSON.stringify(newPending));
            }}
            onSwitchToTableView={() => setIsFilaPorFilaView(false)}
            onAddToast={addToast}
            onAddLog={addLog}
          />
        </div>
      ) : (
        <>
          {/* Main Header Banner - Eleventa PDV Official Styling */}
          <header className={appTheme === 'vista' ? "vista-titlebar px-4 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2 sticky top-0 z-[100] shadow-2xl" : "bg-gradient-to-b from-[#2C4B7C] via-[#1F3963] to-[#142646] border-b-2 border-[#0D1A30] px-4 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2 sticky top-0 z-[100] shadow-lg text-white"}>
            <div className="flex flex-wrap items-center gap-3 lg:gap-4">
              {/* Brand and Logo */}
              <div className="flex items-center gap-2.5">
                <div className="h-8.5 w-8.5 rounded-lg bg-gradient-to-b from-[#FFFFFF] to-[#D0DEEF] flex items-center justify-center text-[#18335E] border border-[#2B579A] font-black text-base shadow-md shrink-0">
                  🛒
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-xs font-black text-white tracking-tight leading-none uppercase drop-shadow-xs">GESTOR PEDIDOS ELEVENTA</h1>
                    <span className="bg-gradient-to-b from-[#FFFFFF] to-[#E1E8F4] text-[#002B99] border border-[#2B579A] text-[8.5px] px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider shadow-xs">
                      BambuCode PDV v2.4.5
                    </span>
                  </div>
                  <p className="text-[9.5px] text-blue-100 mt-0.5 flex flex-wrap items-center gap-1">
                    <span className="flex items-center gap-1 font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> 
                      {branch}
                      {localStorage.getItem('omega_fixed_sucursal') === branch && (
                        <span title="Sucursal fijada para esta terminal Eleventa" className="text-[9px] bg-amber-400/20 text-amber-200 border border-amber-400/30 px-1 rounded font-black">🔒 FIJA</span>
                      )}
                    </span>
                    {workerName ? (
                      <>
                        <span className="text-blue-300/50">·</span>
                        <span className="text-blue-200">Atiende:</span>
                        <button 
                          onClick={() => {
                            const name = prompt('Ingrese el nombre del trabajador:', workerName);
                            if (name !== null) {
                              const trimmed = name.trim();
                              if (trimmed) {
                                setWorkerName(trimmed);
                                localStorage.setItem('omega_worker_name', trimmed);
                                addLog(`Operador cambiado a: ${trimmed}`);
                                addToast(`Operador cambiado a ${trimmed}`, 'success');
                              }
                            }
                          }}
                          className="text-white hover:text-amber-200 font-extrabold uppercase text-[8.5px] bg-[#0E1E38]/80 hover:bg-[#18335E] px-1.5 py-0.2 rounded border border-[#2B579A] cursor-pointer transition-all duration-150"
                          title="Haga clic para cambiar el operador que atiende"
                        >
                          {workerName} 👤
                        </button>
                      </>
                    ) : null}
                  </p>
                </div>
              </div>

              {/* Decorative divider */}
              <div className="hidden xl:block h-5 w-px bg-blue-400/30"></div>

              {/* Navigation Capsule Tabs - Eleventa Style */}
              <div className="flex p-0.5 bg-[#0A162B] rounded-lg border border-[#2B579A] shadow-inner shrink-0 gap-1">
                <button
                  onClick={() => setMainScreen('pedidos')}
                  className={`px-3 py-1 rounded text-[10.5px] font-black transition-all duration-150 flex items-center gap-1 cursor-pointer ${
                    mainScreen === 'pedidos'
                      ? 'eleventa-tab-active text-[#002B99] shadow-sm'
                      : 'text-blue-200 hover:text-white hover:bg-blue-900/40'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>F1 Pedidos Eleventa</span>
                </button>

                {showExtraTabs && (
                  <>
                    {currentUser?.role !== 'pharmacist' && (
                      <button
                        onClick={() => setMainScreen('analisis')}
                        className={`px-3 py-1 rounded text-[10.5px] font-black transition-all duration-150 flex items-center gap-1 cursor-pointer ${
                          mainScreen === 'analisis'
                            ? 'eleventa-tab-active text-[#002B99] shadow-sm'
                            : 'text-blue-200 hover:text-white hover:bg-blue-900/40'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span>F2 Análisis</span>
                      </button>
                    )}

                    <button
                      onClick={() => setMainScreen('historial')}
                      className={`px-3 py-1 rounded text-[10.5px] font-black transition-all duration-150 flex items-center gap-1 cursor-pointer ${
                        mainScreen === 'historial'
                          ? 'eleventa-tab-active text-[#002B99] shadow-sm'
                          : 'text-blue-200 hover:text-white hover:bg-blue-900/40'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>F3 Historial {pendingList.length > 0 ? `(${pendingList.length})` : ''}</span>
                    </button>
                    
                    {currentUser?.role !== 'pharmacist' && (
                      <button
                        onClick={() => setMainScreen('kardex')}
                        className={`px-3 py-1 rounded text-[10.5px] font-black transition-all duration-150 flex items-center gap-1 cursor-pointer ${
                          mainScreen === 'kardex'
                            ? 'eleventa-tab-active text-[#002B99] shadow-sm'
                            : 'text-blue-200 hover:text-white hover:bg-blue-900/40'
                        }`}
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>F4 Kárdex</span>
                      </button>
                    )}
                  </>
                )}

                {currentUser?.role !== 'pharmacist' && (
                  <button
                    onClick={handleAccessUserControl}
                    className={`px-3 py-1 rounded text-[10.5px] font-black transition-all duration-150 flex items-center gap-1 cursor-pointer ${
                      mainScreen === 'usuarios'
                        ? 'eleventa-tab-active text-[#002B99] shadow-sm'
                        : 'text-blue-200 hover:text-white hover:bg-blue-900/40'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>F5 Usuarios</span>
                  </button>
                )}
              </div>

              {/* Active User Pill Info */}
              {currentUser && (
                <div className="flex items-center gap-2 bg-[#0C1A30] border border-[#2B579A] rounded-lg px-2.5 py-1 shadow-inner shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse ring-2 ring-emerald-400/20"></span>
                  <div className="flex flex-col">
                    <span className="text-[9.5px] font-black text-white leading-none">
                      {currentUser.fullName}
                    </span>
                    <span className="text-[8px] font-black text-blue-300 tracking-wider uppercase mt-0.5">
                      {currentUser.role === 'admin' ? 'ADMINISTRADOR' : currentUser.role === 'supervisor' ? 'SUPERVISOR' : 'AUXILIAR ELEVENTA'}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      handleSwitchUser(null);
                      addLog(`Turno cerrado por el usuario activo: ${currentUser.fullName}`);
                      addToast('Sesión de trabajo cerrada.', 'info');
                    }}
                    className="text-[8.5px] font-black text-rose-300 hover:text-rose-200 uppercase tracking-wider border-l border-blue-800 pl-2 ml-1 cursor-pointer flex items-center gap-0.5 shrink-0"
                    title="Cerrar turno de trabajo Eleventa"
                  >
                    Salir 🚪
                  </button>
                </div>
              )}
            </div>

            {/* Header Files & Actions - Solid High Contrast Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Paso 1: Catálogo e Inventario Base (Flashing Vivid Red) */}
              {!baseMap.size && (
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-black border transition-all bg-gradient-to-r from-red-600 via-rose-500 to-red-600 hover:from-red-500 hover:to-rose-400 text-white border-red-300/80 shadow-lg shadow-red-600/40 active:scale-95 animate-pulse">
                  <UploadCloud className="w-4 h-4 text-white animate-bounce" />
                  <span>P1: Cargar Inventario Base e Identificar Discrepancias 📥</span>
                  <input type="file" accept=".xlsx,.xls" onChange={e => handleFileUpload(e, 'base')} className="hidden" />
                </label>
              )}

              {/* Unified Action: Subir Pedido (Mandarin Orange Tone) - Solo visible antes de subir pedido */}
              {!orderClosed && (
                <button
                  onClick={handleSubirPedidoUnified}
                  disabled={!isCycleCalculated}
                  className={`text-[11px] font-black px-4 py-1.5 rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer border ${
                    isCycleCalculated
                      ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-black border-orange-300 shadow-lg shadow-orange-500/50 active:scale-95 animate-pulse'
                      : 'bg-sky-950/90 text-sky-300/60 border-sky-800/80 cursor-not-allowed font-bold'
                  }`}
                  title="Subir pedido: Genera automáticamente el libro en Google Sheets (Drive), la descarga local Excel (.xlsx) y el respaldo JSON (.json)"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>🍊 Subir Pedido</span>
                </button>
              )}

              {/* Quick PDF Export Action - Solo visible para Administrador */}
              {currentUser?.role === 'admin' && (
                <button
                  onClick={handleExportPedidoPDF}
                  className="text-[11px] font-black px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border bg-gradient-to-r from-red-600 via-rose-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white border-rose-300 shadow-md shadow-rose-950/40 active:scale-95"
                  title="Exportar pedido oficial en formato PDF con todas las columnas requeridas"
                >
                  <FileText className="w-4 h-4 text-white" />
                  <span>PDF 📄</span>
                </button>
              )}

              {/* Sincronización Manual GitHub (Máximos y Proveedores) - Visible para Supervisor y Admin */}
              {currentUser?.role !== 'pharmacist' && (
                <button
                  onClick={handleManualSyncAll}
                  disabled={isSyncing}
                  className={`p-1.5 border rounded-xl transition cursor-pointer flex items-center justify-center shadow-md shadow-sky-950/40 active:scale-95 ${
                    isSyncing 
                      ? 'bg-sky-900 border-sky-400 text-sky-200 animate-pulse'
                      : 'bg-sky-900/90 border-sky-500/70 text-sky-200 hover:text-white hover:bg-sky-800'
                  }`}
                  title="Sincronizar límites máximos y proveedores desde GitHub"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                </button>
              )}

              {/* Clear database fallback - Solo visible para Administradores */}
              {currentUser?.role === 'admin' && (baseMap.size > 0 || pendingList.length > 0) && (
                <button
                  onClick={clearSystem}
                  className="bg-rose-900/80 hover:bg-rose-800 border border-rose-500/50 text-rose-100 p-1.5 rounded-xl transition cursor-pointer shadow-md active:scale-95"
                  title="Borrar memoria del sistema (Solo Administrador)"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </header>

      {/* Dynamic phase alert strip - Suicune Ocean Theme */}
      <div className="bg-[#0a192f] border-b border-sky-800/60 px-4 py-1 flex flex-wrap gap-3 text-[10.5px] text-sky-100 font-medium shadow-2xs">
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${
            cycleStatus() === 'CICLO_CALCULADO' 
              ? 'bg-emerald-400 animate-pulse' 
              : cycleStatus() === 'PEDIDO_EXPORTADO'
              ? 'bg-sky-400'
              : 'bg-amber-400 animate-pulse'
          }`}></span>
          Estado del ciclo: <b className="text-white uppercase">{
            cycleStatus() === 'SIN_BASE' ? 'Falta catálogo e inventario' : 
            cycleStatus() === 'BASE_CARGADA' ? 'Catálogo listo - falta ventas' : 
            cycleStatus() === 'PEDIDO_EXPORTADO' ? 'Pedido cerrado' : 'Ciclo calculado'
          }</b>
        </span>
        <span className="hidden sm:inline text-sky-800">|</span>
        <span>Catálogo/Inv: <b className="text-sky-200">{files.base ? `${files.base} (${getFileDate4Digits(files.base)})` : '—'}</b></span>
        <span>Ventas: <b className="text-sky-200">{files.ventas ? `${files.ventas} (${getFileDate4Digits(files.ventas)})` : '—'}</b></span>
        <span>Máximos: <b className="text-sky-200">{files.maximos ? `${maxHeader} (${files.maximos})` : '—'}</b></span>
      </div>

      {/* Order Closed Unlock / Next Cycle Banner */}
      {orderClosed && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs font-semibold">
          <div className="flex items-center gap-2 text-amber-200">
            <span className="p-1 bg-amber-500/20 text-amber-400 rounded-lg">
              <ShieldAlert className="w-4 h-4" />
            </span>
            <div>
              <p className="font-extrabold text-amber-900">El pedido de este ciclo ha sido cerrado y exportado.</p>
              <p className="text-[10px] text-amber-700 font-medium">
                {simplifyNextCycleMode 
                  ? 'Listo para el siguiente turno. Carga el nuevo inventario físico a continuación.'
                  : 'Puedes reabrir el pedido para modificarlo o cargar un archivo JSON de respaldo.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {!simplifyNextCycleMode && (currentUser?.role === 'admin' || currentUser?.role === 'supervisor' || currentUser?.role === 'auxiliar') && (
              <>
                <button
                  onClick={handleReopenOrder}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold px-3 py-1.5 rounded-lg text-[10px] uppercase tracking-wider cursor-pointer transition shadow-sm flex items-center gap-1"
                  title="Reabrir el pedido actual y restaurar todos sus productos para edición"
                >
                  <span>🔓 Reabrir Pedido</span>
                </button>

                <label className="cursor-pointer inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-extrabold px-3 py-1.5 rounded-lg text-[10px] uppercase tracking-wider transition shadow-sm" title="Seleccionar y abrir un archivo .json de respaldo guardado">
                  <FileJson className="w-3.5 h-3.5 text-amber-400" />
                  <span>📂 Reabrir desde JSON</span>
                  <input type="file" accept=".json" onChange={handleImportJSONFile} className="hidden" />
                </label>
              </>
            )}

            {/* HIGHLY VISIBLE INVENTORY UPLOAD FOR NEXT CYCLE */}
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-md hover:shadow-lg transition-all duration-200 animate-pulse">
              <UploadCloud className="w-4.5 h-4.5 text-white" />
              <span>📥 Cargar Inventario Nuevo (Físico Actual) y Siguiente Ciclo</span>
              <input type="file" accept=".xlsx,.xls" onChange={handleNextCycleInventoryUpload} className="hidden" />
            </label>

            {!simplifyNextCycleMode && (
              <button
                onClick={() => {
                  setConfirmDialog({
                    show: true,
                    title: 'Iniciar Siguiente Ciclo sin Archivo',
                    message: '¿Estás seguro que deseas iniciar el siguiente ciclo sin cargar un archivo físico? Esto promoverá el catálogo ACTUAL a BASE y limpiará las ventas para recibir los nuevos archivos de hoy.',
                    onConfirm: () => {
                      prepareNewCycle();
                      setConfirmDialog(null);
                    }
                  });
                }}
                className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-extrabold px-3 py-1.5 rounded-lg text-[10px] uppercase tracking-wider cursor-pointer transition shadow-sm"
              >
                🔄 Iniciar sin Archivo
              </button>
            )}
          </div>
        </div>
      )}

      <main className="flex-1 p-4 lg:p-6 max-w-[1800px] mx-auto w-full">
        {mainScreen === 'analisis' && (
          <div className="animate-fadeIn space-y-4">
            <div>
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Resumen KPI de Rotación y Análisis
              </h4>
              <KPIs 
                rows={allRows} 
                ventasSize={ventasMap.size} 
                isCycleCalculated={isCycleCalculated} 
                currentUser={currentUser}
                pendingTotalMoney={pendingTotalMoney}
                pendingCount={pendingList.length}
                className="grid grid-cols-2 sm:grid-cols-4 gap-3"
              />
            </div>

            <SalesComparisonChart 
              rows={allRows} 
              ventasMap={ventasMap} 
              isCycleCalculated={isCycleCalculated} 
            />
          </div>
        )}

        {mainScreen === 'usuarios' && (
          <div className="animate-fadeIn">
            <UserDatabase 
              currentUser={currentUser} 
              onSwitchUser={handleSwitchUser} 
              onAddLog={addLog} 
              logs={logs} 
              branch={branch}
              onUpdateBranch={(newBranch) => {
                setBranch(newBranch);
                localStorage.setItem('omega_branch', newBranch);
                if (localStorage.getItem('omega_fixed_sucursal')) {
                  localStorage.setItem('omega_fixed_sucursal', newBranch);
                }
                addLog(`Sucursal actualizada a: ${newBranch}`);
                addToast(`Sucursal actualizada a ${newBranch}`, 'success');
                loadMaximosOnline(true, newBranch);
              }}
              orderMode={orderMode}
              onUpdateOrderMode={handleUpdateOrderMode}
              blockAge={blockAge}
              onUpdateBlockAge={(val) => {
                setBlockAge(val);
                localStorage.setItem('omega_blockAge', JSON.stringify(val));
                addLog(`Opción 'Bloquear amarillo/rojo' ${val ? 'activada' : 'desactivada'}`);
              }}
              hideArr={hideArr}
              onUpdateHideArr={(val) => {
                setHideArr(val);
                localStorage.setItem('omega_hideArr', JSON.stringify(val));
                addLog(`Opción 'Ocultar llegó / no venta' ${val ? 'activada' : 'desactivada'}`);
              }}
              useInventoryMax={useInventoryMax}
              onUpdateUseInventoryMax={(val) => {
                setUseInventoryMax(val);
                localStorage.setItem('omega_useInventoryMax', JSON.stringify(val));
                addLog(`Opción 'Usar máximo del inventario' ${val ? 'activada' : 'desactivada'}`);
              }}
              historyMonths={historyMonths}
              onUpdateHistoryMonths={(val) => {
                setHistoryMonths(val);
                localStorage.setItem('omega_historyMonths', String(val));
                addLog(`Límite de historial establecido a ${val} Mes(es) (${val * 30} días)`);
                addToast(`Filtro de historial establecido a ${val} Mes(es)`, 'success');
              }}
              maximosMap={maximosMap}
              onUpdateMaximosMap={handleUpdateMaximosMap}
              cart={cart}
              onUpdateCart={(newCart) => {
                setCart(newCart);
                localStorage.setItem(KEY_CART, JSON.stringify({ cart: newCart, edited }));
              }}
              edited={edited}
              onUpdateEdited={(newEdited) => {
                setEdited(newEdited);
                localStorage.setItem(KEY_CART, JSON.stringify({ cart, edited: newEdited }));
              }}
              pending={pending}
              onUpdatePending={(newPending) => {
                setPending(newPending);
                localStorage.setItem(KEY_PENDING, JSON.stringify(newPending));
              }}
              onUpdateLogs={(newLogs) => {
                setLogs(newLogs);
                localStorage.setItem('omega_v19_logs', JSON.stringify(newLogs));
              }}
              files={files}
              onUpdateFiles={(newFiles) => {
                setFiles(newFiles);
                localStorage.setItem('omega_v19_files', JSON.stringify(newFiles));
              }}
              maxHeader={maxHeader}
              onUpdateMaxHeader={(header) => {
                setMaxHeader(header);
                localStorage.setItem('omega_v19_maxHeader', header);
              }}
              orderClosed={orderClosed}
              onUpdateOrderClosed={(closed) => {
                setOrderClosed(closed);
                localStorage.setItem('omega_v19_orderClosed', String(closed));
              }}
              baseMap={baseMap}
              onUpdateBaseMap={(map) => {
                setBaseMap(map as Map<string, CatalogItem>);
                saveToDB('baseMap', Array.from(map.entries()));
              }}
              actualMap={actualMap}
              onUpdateActualMap={(map) => {
                setActualMap(map as Map<string, CatalogItem>);
                saveToDB('actualMap', Array.from(map.entries()));
              }}
              ventasMap={ventasMap}
              onUpdateVentasMap={(map) => {
                setVentasMap(map as Map<string, VentasItem>);
                saveToDB('ventasMap', Array.from(map.entries()));
              }}
              providersMap={providersMap}
              onUpdateProvidersMap={(map) => {
                setProvidersMap(map as Map<string, any[]>);
                saveToDB('providersMap', Array.from(map.entries()));
              }}
              discrepancies={discrepancies}
              onUpdateDiscrepancies={(val) => {
                setDiscrepancies(val);
                localStorage.setItem('omega_v19_discrepancies', JSON.stringify(val));
              }}
              kardexList={kardexList}
              onUpdateKardexList={(val) => {
                setKardexList(val);
                saveToDB('kardexList', val);
              }}
              onSyncMaximosOnline={() => loadMaximosOnline(false)}
              onSyncProvidersOnline={() => loadProvidersOnline(false)}
              addToast={addToast}
              colVisAdmin={colVisAdmin}
              colVisAuxiliar={colVisAuxiliar}
              onUpdateColVisAdmin={handleUpdateColVisAdmin}
              onUpdateColVisAuxiliar={handleUpdateColVisAuxiliar}
              popupColVisAdmin={popupColVisAdmin}
              popupColVisAuxiliar={popupColVisAuxiliar}
              onUpdatePopupColVisAdmin={handleUpdatePopupColVisAdmin}
              onUpdatePopupColVisAuxiliar={handleUpdatePopupColVisAuxiliar}
              simplifyNextCycleMode={simplifyNextCycleMode}
              onUpdateSimplifyNextCycleMode={handleUpdateSimplifyNextCycleMode}
              onImportJSONFile={handleImportJSONFile}
              flagEqualInvSales={flagEqualInvSales}
              onUpdateFlagEqualInvSales={(val) => {
                setFlagEqualInvSales(val);
                localStorage.setItem('omega_flag_equal_inv_sales', JSON.stringify(val));
                if (actualMap.size > 0) {
                  compareInventoryWithSnapshot(actualMap, val);
                }
              }}
            />
          </div>
        )}

        {mainScreen === 'historial' && (
          <div className="animate-fadeIn p-2 max-w-7xl mx-auto">
            <HistoryModal
              pending={pending}
              onClose={() => setMainScreen('pedidos')}
              onRemovePending={handleRemovePending}
              onUpdatePendingQty={handleUpdatePendingQty}
              onUpdatePedido={handleUpdatePedido}
              cart={cart}
              isInline={true}
            />
          </div>
        )}

        {mainScreen === 'kardex' && (
          <div className="animate-fadeIn">
            <KardexReport 
              kardexList={kardexList} 
              onClearKardex={() => {
                setKardexList([]);
                addLog('Se limpió el historial de Kárdex de movimientos.');
                addToast('Kárdex de movimientos limpiado.', 'info');
              }}
            />
          </div>
        )}

        {mainScreen === 'pedidos' && (
          <div className="animate-fadeIn w-full space-y-4">
            {/* Banner Orientativo Paso 1 Completado -> Falta Paso 2 (Ventas) */}
            {baseMap.size > 0 && !ventasMap.size && (
              <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white px-4 py-3 rounded-2xl shadow-md border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs font-black">
                <div className="flex items-center gap-2.5">
                  <UploadCloud className="w-5 h-5 text-amber-100 animate-bounce shrink-0" />
                  <div>
                    <div className="text-[12px] font-black uppercase tracking-wide flex items-center gap-1.5">
                      <span>📥 PASO 1 COMPLETADO: Catálogo e Inventario Base Cargado ({baseMap.size.toLocaleString()} SKUs)</span>
                    </div>
                    <p className="text-[10.5px] text-amber-100 font-medium mt-0.5">
                      Los productos del catálogo base se muestran abajo. Para calcular automáticamente el pedido sugerido, carga las Ventas del Período.
                    </p>
                  </div>
                </div>
                <label className="cursor-pointer bg-white text-orange-950 hover:bg-amber-50 px-4 py-2 rounded-xl font-black text-[11px] shadow-sm active:scale-95 transition-all shrink-0 border border-amber-200 flex items-center gap-1.5 animate-pulse">
                  <FileSpreadsheet className="w-4 h-4 text-orange-600" />
                  <span>Paso 2: Cargar Ventas Periodo 📈</span>
                  <input type="file" accept=".xlsx,.xls" onChange={e => handleFileUpload(e, 'ventas')} className="hidden" />
                </label>
              </div>
            )}
              {/* Filter Toolbar Controls - Single Horizontal Unified Row */}
              <div className="bg-[#f0f7ff] rounded-2xl border border-sky-200/90 p-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 shadow-sm overflow-x-auto">
                <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 w-full">
                  {/* Botón BUSCAR PRODUCTO (F3) */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowSearchModal(true);
                    }}
                    className="bg-gradient-to-r from-sky-600 via-sky-500 to-cyan-600 hover:from-sky-500 hover:to-cyan-500 text-white font-black px-3.5 py-1.5 rounded-xl transition shadow-md shadow-sky-900/20 flex items-center gap-1.5 cursor-pointer text-[11px] uppercase shrink-0 active:scale-95 border border-sky-300/40"
                    title="Abrir Buscador Unificado de Productos (F3 / Ctrl+F)"
                  >
                    <Search className="w-3.5 h-3.5 text-cyan-200 animate-pulse" />
                    <span>BUSCAR PRODUCTO</span>
                    <span className="bg-sky-950/60 text-sky-200 text-[9px] px-1.5 py-0.2 rounded-md font-black ml-0.5 border border-sky-400/30">F3</span>
                  </button>

                  {/* Botón +Nuevo */}
                  <button
                    onClick={() => setShowNewProductModal(true)}
                    className="bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white font-black px-3 py-1.5 rounded-xl transition shadow-md shadow-sky-900/20 flex items-center gap-1 shrink-0 text-[11px] active:scale-95 border border-cyan-300/40 cursor-pointer"
                    title="Añadir Producto Nuevo (Carrito Pendiente)"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Nuevo</span>
                  </button>

                  {/* Botón Verde Sincronizar Datos GitHub */}
                  <button
                    type="button"
                    onClick={handleManualSyncAll}
                    disabled={isSyncing}
                    className={`font-black px-3 py-1.5 rounded-xl transition shadow-md flex items-center gap-1 cursor-pointer text-[11px] uppercase shrink-0 active:scale-95 border border-emerald-300/40 ${
                      isSyncing
                        ? 'bg-emerald-800 text-emerald-100 cursor-wait'
                        : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-900/20'
                    }`}
                    title="Sincronizar límites máximos, proveedores y ventas trimestrales (2024-2030) desde GitHub"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-emerald-100 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar GitHub'}</span>
                  </button>

                  {/* Divisor vertical */}
                  <div className="hidden xl:block h-5 w-px bg-sky-200/80 mx-0.5 shrink-0"></div>

                  {/* Los 3 Indicadores Rápidos */}
                  <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 text-[9.5px] font-black shrink-0">
                    <div className="bg-amber-50 border border-amber-300/80 text-amber-950 px-2.5 py-1 rounded-xl flex items-center gap-1 shadow-3xs">
                      <span className="text-amber-800 font-extrabold uppercase tracking-tight">Máximo a Pedir:</span>
                      <span className="font-extrabold text-amber-950 font-mono text-[10.5px]">
                        {totalMaximoPedir.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                      </span>
                    </div>
                    <div className="bg-sky-50 border border-sky-300/80 text-sky-950 px-2.5 py-1 rounded-xl flex items-center gap-1 shadow-3xs">
                      <span className="text-sky-800 font-extrabold uppercase tracking-tight">Monto:</span>
                      <span className="font-extrabold font-mono text-[10.5px] text-sky-900">
                        {totalMontoCarrito.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                      </span>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-300/80 text-emerald-950 px-2.5 py-1 rounded-xl flex items-center gap-1 shadow-3xs">
                      <span className="text-emerald-800 font-extrabold uppercase tracking-tight">Compromiso Total:</span>
                      <span className="font-extrabold text-emerald-900 font-mono text-[10.5px]">
                        {compromisoTotalVal.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tab Selection */}
              <div className="flex flex-wrap items-center gap-2">
                <button 
                  onClick={() => setTab('all')} 
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${getActiveTabClass('all')}`}
                >
                  🛒 HACER PEDIDO
                  <span className="bg-indigo-100 text-indigo-800 text-[10px] px-2 py-0.5 rounded-full font-black">
                    {isCycleCalculated ? allRows.filter(isGeneralPedidoRow).length : ventasMap.size}
                  </span>
                </button>

                <button 
                  onClick={() => setTab('cart')} 
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${getActiveTabClass('cart')}`}
                >
                  🛒 PEDIDO CARRITO
                  <span className="bg-emerald-100 text-emerald-800 text-[10px] px-2 py-0.5 rounded-full font-black">
                    {isCycleCalculated ? allRows.filter(isCarritoConfirmado).length : 0}
                  </span>
                </button>

                <button 
                  onClick={() => setTab('llego')} 
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${getActiveTabClass('llego')}`}
                >
                  📦 Llegó mercancía
                  <span className="bg-blue-100 text-blue-800 text-[10px] px-2 py-0.5 rounded-full font-black">
                    {allRows.filter(r => r.llego).length}
                  </span>
                </button>

                <button 
                  onClick={() => setTab('pend')} 
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${getActiveTabClass('pend')}`}
                >
                  🔁 PENDIENTES / CICLOS
                  <span className="bg-sky-100 text-sky-800 text-[10px] px-2 py-0.5 rounded-full font-black">
                    {pendingList.length}
                  </span>
                </button>

                <button 
                  onClick={() => setTab('historial')} 
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${getActiveTabClass('historial')}`}
                  title="Ver historial completo de productos pedidos (código, vendido, pedido, inventario, costo, departamento y proveedor)"
                >
                  📋 HISTORIAL DE PEDIDOS
                  <span className="bg-blue-100 text-blue-900 text-[10px] px-2 py-0.5 rounded-full font-black">
                    {Object.keys(cart || {}).length || closedOrderSnapshot.length}
                  </span>
                </button>

                {orderMode === 'TRADICIONAL' && currentUser?.role === 'admin' && (
                  <>
                    <button 
                      onClick={() => setTab('block')} 
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${getActiveTabClass('block')}`}
                    >
                      ⌛ Bloqueados antigüedad
                      <span className="bg-amber-100 text-amber-800 text-[10px] px-2 py-0.5 rounded-full font-black">
                        {allRows.filter(r => r.currentCycle && r.block).length}
                      </span>
                    </button>

                    <button 
                      onClick={() => setTab('noventa')} 
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${getActiveTabClass('noventa')}`}
                    >
                      🚫 No venta
                      <span className="bg-rose-100 text-rose-800 text-[10px] px-2 py-0.5 rounded-full font-black">
                        {allRows.filter(r => r.currentCycle && r.noVenta).length}
                      </span>
                    </button>
                  </>
                )}

                {/* Switch Ocultar/Mostrar SUG 2 en la barra de pestañas (junto al Modo Lupa) */}
                <label 
                  className={`font-black px-3 py-2 rounded-xl transition shadow-3xs flex items-center gap-2 cursor-pointer text-xs uppercase shrink-0 border select-none active:scale-95 transition-all ${
                    colVisibility.sugerido2
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-indigo-400 shadow-indigo-900/20'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-indigo-100'
                  }`}
                  title="Switch para ocultar o mostrar la columna SUG 2 (10D) en la tabla"
                >
                  <span className="text-[11px] font-black uppercase flex items-center gap-1">
                    🎯 SUG 2:
                  </span>
                  <input
                    type="checkbox"
                    checked={!!colVisibility.sugerido2}
                    onChange={(e) => {
                      const nextVal = e.target.checked;
                      handleUpdateColumnVisibility({
                        ...colVisibility,
                        sugerido2: nextVal
                      });
                      addToast(`Columna SUG 2 ${nextVal ? 'activada y visible' : 'ocultada'}`, 'info');
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-7 h-4 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-950 relative"></div>
                  <span className={`text-[12px] px-1 py-0.2 rounded-md font-black ${
                    colVisibility.sugerido2 ? 'bg-indigo-900/80 text-indigo-100' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {colVisibility.sugerido2 ? '👁️' : '🙈'}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    const next = !accessibilityMode;
                    setAccessibilityMode(next);
                    localStorage.setItem('omega_accessibility_mode', JSON.stringify(next));
                    addLog(`Modo Lupa ${next ? 'activado' : 'desactivado'}`);
                    addToast(`Modo Lupa ${next ? 'activado' : 'desactivado'}`, 'info');
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-3xs border select-none transition-all ${
                    accessibilityMode
                      ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-700 font-extrabold shadow-sm'
                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200/50'
                  }`}
                  title="Activar vista de alta visibilidad con letras y botones cómodos"
                >
                  🔍 {accessibilityMode ? 'Desactivar Modo Lupa' : 'Activar Modo Lupa'}
                </button>
              </div>

              {/* Data Grid Table Component */}
              {tab === 'historial' ? (
                <HistorialPedidoView
                  allRows={allRows}
                  cart={cart}
                  closedOrderSnapshot={closedOrderSnapshot}
                  cycleHistoryList={cycleHistoryList}
                  pendingList={pendingList}
                  activeBranchName={branch}
                  onAddToast={addToast}
                  onImportCycleEntry={(entry) => {
                    setCycleHistoryList(prev => {
                      const updated = [entry, ...prev.filter(c => c.id !== entry.id)];
                      localStorage.setItem('omega_v19_cycleHistory', JSON.stringify(updated));
                      saveToDB('cycleHistoryList', updated);
                      return updated;
                    });
                  }}
                  onDeleteCycleEntry={(id) => {
                    setCycleHistoryList(prev => {
                      const updated = prev.filter(c => c.id !== id);
                      localStorage.setItem('omega_v19_cycleHistory', JSON.stringify(updated));
                      saveToDB('cycleHistoryList', updated);
                      return updated;
                    });
                    addToast('Registro de historial eliminado', 'info');
                  }}
                />
              ) : tab === 'discrepancies' ? (
                <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-zinc-150 gap-3">
                    <div>
                      <h3 className="font-extrabold text-zinc-900 text-sm flex items-center gap-1.5">
                        ⚠️ Panel de Discrepancias y Entradas de Mercancía
                      </h3>
                      <p className="text-zinc-500 text-[11px] font-medium">
                        Control histórico de aumentos de inventario detectados en conciliación física. Clasificación de pedidos, productos con venta y entradas extras.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {Object.keys(discrepancies).length > 0 && (
                        <>
                          <button
                            onClick={handleExportDiscrepanciesExcel}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                            title="Exportar reporte de discrepancias en Excel"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Exportar Discrepancias (XLSX)</span>
                          </button>
                          {currentUser?.role === 'admin' && (
                            <button
                              onClick={() => {
                                setDiscrepancies({});
                                localStorage.removeItem('omega_v19_discrepancies');
                                addLog('Se limpió el listado completo de discrepancias.');
                                addToast('Discrepancias eliminadas.', 'info');
                              }}
                              className="bg-zinc-100 hover:bg-zinc-200 text-zinc-700 hover:text-zinc-900 text-[11px] font-extrabold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                              title="Limpiar reporte (Solo Administrador)"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-zinc-500" />
                              <span>Limpiar Discrepancias</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {(() => {
                    const allList = Object.values(discrepancies) as DiscrepancyItem[];
                    if (allList.length === 0) {
                      return (
                        <div className="py-12 text-center text-zinc-400 text-xs font-semibold">
                          🎉 No se han detectado discrepancias en este ciclo. Todo coincide perfectamente.
                        </div>
                      );
                    }

                    const siPedidoItems = allList.filter(d => d.expectedQty > 0 && !(d.isEqualInvSales || (d.sales > 0 && d.oldInv > 0 && d.oldInv === d.newInv)));
                    const igualVentaItems = allList.filter(d => d.isEqualInvSales || (d.expectedQty > 0 && d.sales > 0 && d.oldInv > 0 && d.oldInv === d.newInv));
                    const noPedidoConVentaItems = allList.filter(d => d.expectedQty === 0 && d.sales > 0 && !igualVentaItems.includes(d));
                    const noPedidoSinVentaItems = allList.filter(d => d.expectedQty === 0 && d.sales === 0);

                    const totalExcessMoney = allList.reduce((sum, d) => sum + (d.excessQty * d.cost), 0);
                    const siPedidoMoney = siPedidoItems.reduce((sum, d) => sum + (d.excessQty * d.cost), 0);
                    const igualVentaMoney = igualVentaItems.reduce((sum, d) => sum + (d.excessQty * d.cost), 0);
                    const noPedidoConVentaMoney = noPedidoConVentaItems.reduce((sum, d) => sum + (d.excessQty * d.cost), 0);
                    const noPedidoSinVentaMoney = noPedidoSinVentaItems.reduce((sum, d) => sum + (d.excessQty * d.cost), 0);

                    // Extract unique dates formatted DD/MM/YYYY
                    const uniqueDates = Array.from(new Set(allList.map(d => formatDate4Digits(d.date)).filter(Boolean)));

                    // Filtering
                    const filteredList = allList.filter(item => {
                      // Text Search (Code or Description)
                      if (discrepancySearch.trim()) {
                        const q = discrepancySearch.trim().toLowerCase();
                        const matchesCode = item.code.toLowerCase().includes(q);
                        const matchesDesc = item.desc.toLowerCase().includes(q);
                        if (!matchesCode && !matchesDesc) return false;
                      }

                      // Date Filter
                      if (discrepancyDateFilter !== 'all') {
                        const formattedItemDate = formatDate4Digits(item.date);
                        if (formattedItemDate !== discrepancyDateFilter) return false;
                      }

                      const isSky = item.isEqualInvSales || (item.expectedQty > 0 && item.sales > 0 && item.oldInv > 0 && item.oldInv === item.newInv);

                      // Category Filter
                      if (discrepancyFilter === 'igual_venta') return isSky;
                      if (discrepancyFilter === 'pedido') return item.expectedQty > 0 && !isSky;
                      if (discrepancyFilter === 'nopedido_ventas') return item.expectedQty === 0 && item.sales > 0 && !isSky;
                      if (discrepancyFilter === 'nopedido_sinventas') return item.expectedQty === 0 && item.sales === 0;
                      if (discrepancyFilter === 'nopedido') return item.expectedQty === 0;

                      return true;
                    });

                    return (
                      <div className="space-y-4">
                        {/* KPI Summary Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                          <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-2.5 flex flex-col justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Total Movimientos</span>
                            <div className="flex items-baseline justify-between mt-1">
                              <span className="text-base font-black text-zinc-900 font-mono">{allList.length}</span>
                              <span className="text-[10px] text-zinc-500 font-bold">{totalExcessMoney.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</span>
                            </div>
                          </div>

                          <div className="bg-sky-100/70 border border-sky-300 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs">
                            <span className="text-[10px] font-black uppercase tracking-wider text-sky-900 flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse"></span>
                              Azul Cielo (Revisar Máx)
                            </span>
                            <div className="flex items-baseline justify-between mt-1">
                              <span className="text-base font-black text-sky-950 font-mono">{igualVentaItems.length}</span>
                              <span className="text-[10px] text-sky-800 font-bold">{igualVentaMoney.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</span>
                            </div>
                          </div>

                          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5 flex flex-col justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              Sí fue Pedido
                            </span>
                            <div className="flex items-baseline justify-between mt-1">
                              <span className="text-base font-black text-emerald-950 font-mono">{siPedidoItems.length}</span>
                              <span className="text-[10px] text-emerald-700 font-bold">{siPedidoMoney.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</span>
                            </div>
                          </div>

                          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-2.5 flex flex-col justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-sky-800 flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                              No Pedido (Con Venta)
                            </span>
                            <div className="flex items-baseline justify-between mt-1">
                              <span className="text-base font-black text-sky-950 font-mono">{noPedidoConVentaItems.length}</span>
                              <span className="text-[10px] text-sky-700 font-bold">{noPedidoConVentaMoney.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</span>
                            </div>
                          </div>

                          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5 flex flex-col justify-between col-span-2 sm:col-span-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                              Entrada Extra
                            </span>
                            <div className="flex items-baseline justify-between mt-1">
                              <span className="text-base font-black text-amber-950 font-mono">{noPedidoSinVentaItems.length}</span>
                              <span className="text-[10px] text-amber-700 font-bold">{noPedidoSinVentaMoney.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</span>
                            </div>
                          </div>
                        </div>

                        {/* Search & Filter Toolbar */}
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-zinc-50/80 p-3 rounded-xl border border-zinc-200/80">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Search Input */}
                            <div className="relative">
                              <input
                                type="text"
                                value={discrepancySearch}
                                onChange={e => setDiscrepancySearch(e.target.value)}
                                placeholder="🔍 Buscar por código o descripción..."
                                className="w-full sm:w-64 bg-white border border-zinc-200/90 rounded-xl text-xs font-bold px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                              />
                              {discrepancySearch && (
                                <button
                                  type="button"
                                  onClick={() => setDiscrepancySearch('')}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 text-xs font-bold"
                                >
                                  ✕
                                </button>
                              )}
                            </div>

                            {/* Date Filter Dropdown */}
                            {uniqueDates.length > 0 && (
                              <div className="flex items-center gap-1 bg-white border border-zinc-200/90 rounded-xl px-2 py-1 shadow-2xs">
                                <Calendar className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                                <select
                                  value={discrepancyDateFilter}
                                  onChange={e => setDiscrepancyDateFilter(e.target.value)}
                                  className="text-xs font-extrabold text-zinc-800 bg-transparent focus:outline-none cursor-pointer"
                                >
                                  <option value="all">Todas las fechas ({uniqueDates.length})</option>
                                  {uniqueDates.map(d => (
                                    <option key={d} value={d}>📅 Fecha {d}</option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>

                          {/* Classification Pills */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDiscrepancyFilter('all')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                discrepancyFilter === 'all'
                                  ? 'bg-zinc-800 text-white shadow-xs font-black'
                                  : 'bg-white text-zinc-600 hover:bg-zinc-100 border border-zinc-200'
                              }`}
                            >
                              Todos ({allList.length})
                            </button>

                            <button
                              type="button"
                              onClick={() => setDiscrepancyFilter('igual_venta')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                discrepancyFilter === 'igual_venta'
                                  ? 'bg-sky-600 text-white shadow-xs font-black'
                                  : 'bg-sky-100 text-sky-900 hover:bg-sky-200 border border-sky-300'
                              }`}
                            >
                              <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse"></span>
                              <span>Azul Cielo: Igual con Venta ({igualVentaItems.length})</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setDiscrepancyFilter('pedido')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                discrepancyFilter === 'pedido'
                                  ? 'bg-emerald-600 text-white shadow-xs font-black'
                                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                              }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              <span>Sí Pedido ({siPedidoItems.length})</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setDiscrepancyFilter('nopedido_ventas')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                discrepancyFilter === 'nopedido_ventas'
                                  ? 'bg-sky-600 text-white shadow-xs font-black'
                                  : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200'
                              }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                              <span>Con Venta ({noPedidoConVentaItems.length})</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setDiscrepancyFilter('nopedido_sinventas')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                discrepancyFilter === 'nopedido_sinventas'
                                  ? 'bg-amber-600 text-white shadow-xs font-black'
                                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
                              }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                              <span>Entrada Extra ({noPedidoSinVentaItems.length})</span>
                            </button>
                          </div>
                        </div>

                        {/* Table View */}
                        <div className="overflow-x-auto rounded-xl border border-zinc-200 shadow-2xs">
                          <table className="w-full text-left text-xs text-zinc-700">
                            <thead className="bg-zinc-50 text-[10px] uppercase font-black tracking-wider text-zinc-500 border-b border-zinc-200">
                              <tr>
                                <th className="px-3 py-2.5">Fecha</th>
                                <th className="px-3 py-2.5">Código</th>
                                <th className="px-3 py-2.5">Descripción</th>
                                <th className="px-3 py-2.5 text-center">{getShortDateFromFilename(files.base) || "Inv. Ant"}</th>
                                <th className="px-3 py-2.5 text-center">Ventas</th>
                                {(colVisibility.discrepancyTeorico || colVisibility.teorico) && (
                                  <th className="px-3 py-2.5 text-center bg-indigo-50/50 text-indigo-700 font-extrabold">Teórico</th>
                                )}
                                <th className="px-3 py-2.5 text-center">{getShortDateFromFilename(files.actual) || "Inv. Actual"}</th>
                                <th className="px-3 py-2.5 text-center">Esp. Pedido</th>
                                <th className="px-3 py-2.5 text-center">Llegó Real</th>
                                <th className="px-3 py-2.5 text-center">Excedente</th>
                                <th className="px-3 py-2.5 text-center">Clasificación</th>
                                <th className="px-3 py-2.5 text-right">Costo Unit.</th>
                                <th className="px-3 py-2.5 text-right">Monto Valor</th>
                                <th className="px-3 py-2.5 text-center">Acciones</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-150 font-medium">
                              {filteredList.length === 0 ? (
                                <tr>
                                  <td colSpan={(colVisibility.discrepancyTeorico || colVisibility.teorico) ? 14 : 13} className="py-8 text-center text-zinc-400 font-bold">
                                    No se encontraron productos en discrepancias que coincidan con los filtros aplicados.
                                  </td>
                                </tr>
                              ) : (
                                filteredList.map((item) => {
                                  const teorico = Math.max(0, item.oldInv - item.sales);
                                  const isSky = item.isEqualInvSales || (item.expectedQty > 0 && item.sales > 0 && item.oldInv > 0 && item.oldInv === item.newInv);
                                  const isPedido = item.expectedQty > 0;
                                  const isConVenta = !isPedido && item.sales > 0;
                                  const formattedDate = formatDate4Digits(item.date) || todayFormatted4Digits();

                                  let rowStyle = 'bg-amber-50/40 hover:bg-amber-100/60 border-l-4 border-l-amber-500';
                                  if (isSky) {
                                    rowStyle = 'bg-sky-100/70 hover:bg-sky-200/90 border-l-4 border-l-sky-500 font-bold text-sky-950 shadow-2xs';
                                  } else if (isPedido) {
                                    rowStyle = 'bg-emerald-50/40 hover:bg-emerald-100/60 border-l-4 border-l-emerald-500';
                                  } else if (isConVenta) {
                                    rowStyle = 'bg-sky-50/40 hover:bg-sky-100/60 border-l-4 border-l-sky-500';
                                  }

                                  return (
                                    <tr key={`${item.code}-${item.date || ""}`} className={`transition-colors ${rowStyle}`}>
                                      <td className="px-3 py-2.5 font-mono text-[10px] font-bold text-zinc-600 whitespace-nowrap">
                                        {formattedDate}
                                      </td>
                                      <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-900 font-bold">
                                        {item.code}
                                      </td>
                                      <td className="px-3 py-2.5 max-w-xs truncate font-bold text-zinc-900" title={item.desc}>
                                        {item.desc}
                                      </td>
                                      <td className="px-3 py-2.5 text-center font-mono font-bold">{item.oldInv === 0 ? <span className="text-rose-600 font-black">0</span> : item.oldInv}</td>
                                      <td className="px-3 py-2.5 text-center font-mono text-zinc-500 font-bold">{item.sales}</td>
                                      {(colVisibility.discrepancyTeorico || colVisibility.teorico) && (
                                        <td className="px-3 py-2.5 text-center font-mono text-indigo-800 bg-indigo-50/30 font-bold">{teorico}</td>
                                      )}
                                      <td className="px-3 py-2.5 text-center font-mono font-bold text-zinc-900">{item.newInv === 0 ? <span className="text-rose-600 font-black">0</span> : item.newInv}</td>
                                      <td className="px-3 py-2.5 text-center font-mono text-indigo-600 font-bold">{item.expectedQty}</td>
                                      <td className="px-3 py-2.5 text-center font-mono text-emerald-600 font-bold">{item.arrivedQty}</td>
                                      <td className="px-3 py-2.5 text-center">
                                        <span className="bg-rose-50 border border-rose-200 text-rose-700 font-black px-2 py-0.5 rounded-md text-[10px] font-mono">
                                          +{item.excessQty}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                        {isSky ? (
                                          <span className="bg-sky-200 border border-sky-400 text-sky-950 font-black px-2 py-0.5 rounded-full text-[9.5px] inline-flex items-center gap-1 shadow-2xs">
                                            <AlertTriangle className="w-3 h-3 text-sky-700" />
                                            AZUL CIELO (REVISAR MÁXIMO)
                                          </span>
                                        ) : isPedido ? (
                                          <span className="bg-emerald-100 border border-emerald-300 text-emerald-800 font-extrabold px-2 py-0.5 rounded-full text-[9.5px] inline-flex items-center gap-1">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                            SÍ PEDIDO
                                          </span>
                                        ) : isConVenta ? (
                                          <span className="bg-sky-100 border border-sky-300 text-sky-800 font-extrabold px-2 py-0.5 rounded-full text-[9.5px] inline-flex items-center gap-1">
                                            <TrendingUp className="w-3 h-3 text-sky-600" />
                                            CON VENTA
                                          </span>
                                        ) : (
                                          <span className="bg-amber-100 border border-amber-300 text-amber-800 font-extrabold px-2 py-0.5 rounded-full text-[9.5px] inline-flex items-center gap-1">
                                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                                            ENTRADA EXTRA
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                                        {item.cost.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                                      </td>
                                      <td className="px-3 py-2.5 text-right font-mono font-black text-zinc-900">
                                        {(item.excessQty * item.cost).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                                      </td>
                                      <td className="px-3 py-2.5 text-center">
                                        <div className="flex items-center justify-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => setKardexModalCode(item.code)}
                                            className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg transition-all cursor-pointer font-extrabold text-[10.5px] inline-flex items-center gap-1 shadow-3xs"
                                            title="Ver Kárdex / Historial del producto"
                                          >
                                            <History className="w-3.5 h-3.5" />
                                            <span>Kárdex</span>
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="space-y-3">
                  {tab === 'pend' && (
                    <div className="bg-sky-50/90 border border-sky-200 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3 animate-fadeIn">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-sky-600 text-white rounded-xl shadow-xs shrink-0">
                          <RotateCcw className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-extrabold text-sky-950 text-sm flex items-center gap-2 flex-wrap">
                            <span>Gestión y Purga de Productos Pendientes por Ciclos</span>
                            <span className="bg-sky-200 text-sky-900 text-[10px] px-2 py-0.5 rounded-full font-black">
                              {pendingList.length} SKUs en Tránsito
                            </span>
                            {pendingList.length > 0 && (
                              <div className="flex items-center gap-1.5">
                                <span className="bg-emerald-100 text-emerald-950 border border-emerald-300 text-[10px] px-2 py-0.5 rounded-full font-black">
                                  Ciclo 1: {pendingList.filter(p => Number(p.cycle || 1) <= 1).length} SKUs
                                </span>
                                {pendingList.filter(p => Number(p.cycle || 1) > 1).length > 0 && (
                                  <span className="bg-amber-100 text-amber-950 border border-amber-300 text-[10px] px-2 py-0.5 rounded-full font-black animate-pulse">
                                    Ciclo 2+: {pendingList.filter(p => Number(p.cycle || 1) > 1).length} SKUs
                                  </span>
                                )}
                              </div>
                            )}
                          </h4>
                          <p className="text-sky-800 text-[11px] font-medium">
                            Limpieza inteligente de inventario entregado, descarte de faltantes y reorden en el ciclo actual.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                        <button
                          type="button"
                          onClick={handleClearArrivedPending}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-3 py-1.5 rounded-xl transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                          title="Eliminar de la lista de pendientes los productos cuya mercancía ya llegó"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Limpiar Entregados</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleClearNotArrivedPending}
                          className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold px-3 py-1.5 rounded-xl transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                          title="Descartar productos faltantes no surtidos por el proveedor"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Descartar Faltantes</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleMoveNotArrivedToCart}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold px-3 py-1.5 rounded-xl transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                          title="Agregar faltantes no surtidos al pedido del ciclo actual"
                        >
                          <ShoppingCart className="w-4 h-4" />
                          <span>Reordenar Faltantes</span>
                        </button>

                        {currentUser?.role === 'admin' && (
                          <button
                            type="button"
                            onClick={handleClearAllPending}
                            className="bg-zinc-200 hover:bg-zinc-300 text-zinc-800 text-xs font-extrabold px-2.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer"
                            title="Vaciar completamente la lista de pendientes"
                          >
                            <X className="w-4 h-4 text-zinc-600" />
                            <span>Vaciar Todo</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {tab === 'repetidas' && (
                    <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3 animate-fadeIn">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-amber-600 text-white rounded-xl shadow-xs shrink-0">
                          <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-extrabold text-amber-950 text-sm flex items-center gap-2">
                            <span>Filtro de Anti-Duplicación de Ventas entre Ciclos</span>
                            <span className="bg-amber-200 text-amber-950 text-[10px] px-2 py-0.5 rounded-full font-black">
                              {allRows.filter(r => r.isRepeatedSale).length} SKUs Evaluados
                            </span>
                          </h4>
                          <p className="text-amber-850 text-[11px] font-medium">
                            Productos con venta registrada pero cuyo inventario físico no disminuyó o coincide con ciclos anteriores. Los pedidos sugeridos de estos SKUs se ajustaron/suspendieron para <strong>no pedir de más</strong>.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                  {tab === 'all' && isFilaPorFilaView ? (
                    <FilaPorFilaView
                      rows={tableRows}
                      cart={cart}
                      pending={pending}
                      branch={branch}
                      historicalRecords={getStoredHistoricalSales()}
                      currentUser={currentUser}
                      onSwitchToTableView={() => setIsFilaPorFilaView(false)}
                      onUpdateCart={(newCart) => {
                        setCart(newCart);
                        localStorage.setItem(KEY_CART, JSON.stringify({ cart: newCart, edited }));
                      }}
                      onUpdatePending={(newPending) => {
                        setPending(newPending);
                        localStorage.setItem(KEY_PENDING, JSON.stringify(newPending));
                      }}
                      onAddToast={addToast}
                      onAddLog={addLog}
                    />
                  ) : (
                    <ExcelTable 
                      files={files}
                      rows={allRows}
                      filteredRows={tableRows}
                      tab={tab}
                      isCycleCalculated={isCycleCalculated}
                      isWaitingForActual={isWaitingForActual}
                      orderClosed={orderClosed}
                      currentUser={currentUser}
                      onUpdatePedido={handleUpdatePedido}
                      onRowSelect={setSelectedRowDetail}
                      adminMode={currentUser?.role === 'admin'}
                      providersMap={providersMap}
                      selectedProviders={selectedProviders}
                      onSelectProvider={handleSelectProvider}
                      accessibilityMode={accessibilityMode}
                      columnVisibility={colVisibility}
                      onUpdateColumnVisibility={handleUpdateColumnVisibility}
                      productNotesMap={productNotesMap}
                      branch={branch}
                      historicalRecords={getStoredHistoricalSales()}
                    />
                  )}
                </div>
              )}

            {/* Session Info Bottom Bar */}
            {currentUser && (
              <div className="w-full mt-4 bg-slate-100 border border-zinc-200/80 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
                  <span className="text-xs text-slate-700 font-bold">
                    Sesión Activa: <span className="text-indigo-600 font-extrabold uppercase">{currentUser.fullName}</span>
                  </span>
                </div>
                <button
                  onClick={() => {
                    handleSwitchUser(null);
                    addLog(`Turno cerrado por el usuario activo: ${currentUser.fullName}`);
                    addToast('Sesión de trabajo cerrada.', 'info');
                  }}
                  className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 hover:border-rose-300 text-xs font-black uppercase tracking-wider px-4 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                >
                  <span>Cerrar Turno / Cambiar de Usuario 🚪</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Smart Search Popup Modal */}
      {showSearchModal && (() => {
        const isRegisteredInInventory = (r: RowData) => {
          return baseMap.has(r.code) || actualMap.has(r.code) || ventasMap.has(r.code) || customProductsMap.has(r.code) || (r.catalog !== 'PROVEEDOR_EXT' && r.dept !== 'PROVEEDOR EXT');
        };

        const invCount = popupFilteredRows.filter(r => isRegisteredInInventory(r)).length;
        const provExtCount = popupFilteredRows.length - invCount;

        const displayRows = popupFilteredRows.filter(r => {
          if (popupTypeFilter === 'inventory') return isRegisteredInInventory(r);
          if (popupTypeFilter === 'provider_ext') return !isRegisteredInInventory(r);
          return true;
        });

        return (
          <div 
            className="fixed inset-0 w-screen h-screen bg-slate-950 text-slate-100 z-[99999] flex flex-col p-3 md:p-5 overflow-hidden animate-fadeIn"
          >
            {/* Fullscreen Top Navigation Header */}
            <div className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3 mb-3 shadow-xl shrink-0">
              <div className="flex items-center gap-3">
                <button 
                  onClick={handleCloseSearchModal}
                  className="flex items-center gap-2.5 bg-gradient-to-r from-indigo-600 via-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 active:scale-95 text-white font-black px-4 py-2.5 rounded-xl shadow-lg border border-indigo-400/30 transition cursor-pointer text-xs uppercase tracking-wider group"
                  title="Volver al panel principal (Esc)"
                >
                  <ArrowLeft className="w-5 h-5 transition-transform group-hover:-translate-x-1" />
                  <span>REGRESAR A LA PANTALLA PRINCIPAL</span>
                </button>

                <div className="hidden sm:flex items-center gap-2.5 border-l border-slate-800 pl-4">
                  <div className="p-2 bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 rounded-xl">
                    <Search className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-white text-sm md:text-base flex items-center gap-2">
                      <span>Buscador Unificado de Productos</span>
                      <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] px-2 py-0.5 rounded-full font-black uppercase">
                        F3 / Rápido
                      </span>
                    </h3>
                    <p className="text-slate-400 text-[10.5px] font-medium uppercase tracking-wider">
                      Identificación visual de inventario local vs ofertas exclusivas
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="hidden md:flex items-center gap-2 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300">
                  <span>Atajo:</span>
                  <kbd className="bg-slate-900 text-indigo-300 px-2 py-0.5 rounded font-mono font-bold border border-slate-700 text-[11px]">
                    ESC
                  </kbd>
                </div>
                <button 
                  onClick={handleCloseSearchModal}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white p-2.5 rounded-xl border border-slate-700 transition cursor-pointer"
                  title="Cerrar buscador"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Main Content White Card */}
            <div className="bg-white rounded-2xl w-full flex-1 p-4 md:p-5 shadow-2xl border border-slate-200 flex flex-col min-h-0 overflow-hidden text-zinc-900">

              {/* Input Search Block */}
              <div className="relative mb-3">
                <Search className="w-5 h-5 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Escribe el nombre del medicamento, código de barras, principio activo o departamento..."
                  value={popupSearchQuery}
                  onChange={e => {
                    setPopupSearchQuery(e.target.value);
                    setLocalSearchInput(e.target.value);
                  }}
                  className="w-full pl-11 pr-12 py-3 border border-zinc-300 rounded-xl text-xs text-zinc-800 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-zinc-50/50 font-semibold"
                />
                {popupSearchQuery && (
                  <button
                    onClick={() => {
                      setPopupSearchQuery('');
                      setLocalSearchInput('');
                    }}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 text-xs font-bold bg-zinc-100 hover:bg-zinc-200 px-2 py-0.5 rounded-md transition cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
              </div>

              {/* Color Indicators Legend & Category Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs bg-zinc-50/80 p-2 rounded-xl border border-zinc-200/80">
                {/* Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPopupTypeFilter('all')}
                    className={`px-3 py-1.5 rounded-lg font-extrabold text-[11px] transition cursor-pointer ${
                      popupTypeFilter === 'all'
                        ? 'bg-zinc-900 text-white shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900 bg-white hover:bg-zinc-100 border border-zinc-250'
                    }`}
                  >
                    Todos ({popupFilteredRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPopupTypeFilter('inventory')}
                    className={`px-3 py-1.5 rounded-lg font-extrabold text-[11px] transition flex items-center gap-1.5 cursor-pointer ${
                      popupTypeFilter === 'inventory'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200/80'
                    }`}
                  >
                    <span>🟦 En Inventario ({invCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPopupTypeFilter('provider_ext')}
                    className={`px-3 py-1.5 rounded-lg font-extrabold text-[11px] transition flex items-center gap-1.5 cursor-pointer ${
                      popupTypeFilter === 'provider_ext'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200/80'
                    }`}
                  >
                    <span>🟧 Exclusivos Proveedores ({provExtCount})</span>
                  </button>
                </div>

                {/* Color Legend explanation */}
                <div className="flex items-center gap-3 text-[10.5px] font-black uppercase text-zinc-600 shrink-0">
                  <span className="flex items-center gap-1.5 bg-sky-100/80 text-sky-900 border border-sky-300 px-2.5 py-1 rounded-lg">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block"></span>
                    <span>AZUL = En Inventario</span>
                  </span>
                  <span className="flex items-center gap-1.5 bg-amber-100/80 text-amber-900 border border-amber-300 px-2.5 py-1 rounded-lg">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
                    <span>NARANJA = Exclusivo Proveedores</span>
                  </span>
                </div>
              </div>

              {/* Results Grid / List */}
              <div className="flex-1 overflow-hidden flex flex-col min-h-0 border border-zinc-200 rounded-xl bg-zinc-50/40 p-1">
                {!popupSearchQuery.trim() ? (
                  <div className="flex flex-col items-center justify-center py-16 text-zinc-400">
                    <Search className="w-10 h-10 mb-2.5 text-zinc-300 stroke-[1.5]" />
                    <p className="text-xs font-bold text-zinc-500">Ingresa palabras clave para buscar</p>
                    <p className="text-[10px] text-zinc-400 mt-1">Sugerencia: Puedes buscar por código, marca, principio activo o departamento</p>
                  </div>
                ) : displayRows.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-zinc-400">
                    <AlertCircle className="w-10 h-10 mb-2.5 text-zinc-300 stroke-[1.5]" />
                    <p className="text-xs font-bold text-zinc-500">No se encontraron productos en este filtro</p>
                    <p className="text-[10px] text-zinc-400 mt-1">Prueba seleccionando "Todos" o ajusta tu búsqueda</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto overflow-y-auto h-full flex-1 scrollbar-thin rounded-xl border border-zinc-200">
                    <table className="w-full text-left border-collapse table-fixed text-zinc-800 bg-white">
                      <thead className="sticky top-0 bg-zinc-100 text-zinc-700 z-10 border-b border-zinc-200 select-none text-[10px] uppercase font-bold tracking-wider">
                        <tr>
                          {popupColVis.code && (
                            <th 
                              style={{ width: popupColWidths.code || 110, minWidth: popupColWidths.code || 110 }} 
                              className="relative p-2 text-left border-r border-zinc-200 bg-zinc-100 hover:bg-zinc-200/80 transition"
                            >
                              Código
                              <div 
                                onMouseDown={(e) => handlePopupResizeStart(e, 'code')}
                                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                                title="Arrastra para redimensionar"
                              />
                            </th>
                          )}
                          {popupColVis.stock && (
                            <th 
                              style={{ width: popupColWidths.stock || 80, minWidth: popupColWidths.stock || 80 }} 
                              className="relative p-2 text-center border-r border-zinc-200 bg-zinc-100 hover:bg-zinc-200/80 transition"
                            >
                              Stock
                              <div 
                                onMouseDown={(e) => handlePopupResizeStart(e, 'stock')}
                                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                                title="Arrastra para redimensionar"
                              />
                            </th>
                          )}
                          {popupColVis.vend && (
                            <th 
                              style={{ width: popupColWidths.vend || 70, minWidth: popupColWidths.vend || 70 }} 
                              className="relative p-2 text-center border-r border-zinc-200 bg-zinc-100 hover:bg-zinc-200/80 transition"
                            >
                              Ventas
                              <div 
                                onMouseDown={(e) => handlePopupResizeStart(e, 'vend')}
                                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                                title="Arrastra para redimensionar"
                              />
                            </th>
                          )}
                          {popupColVis.desc && (
                            <th 
                              style={{ width: popupColWidths.desc || 320, minWidth: popupColWidths.desc || 320 }} 
                              className="relative p-2 text-left border-r border-zinc-200 bg-zinc-100 hover:bg-zinc-200/80 transition"
                            >
                              Descripción / Producto
                              <div 
                                onMouseDown={(e) => handlePopupResizeStart(e, 'desc')}
                                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                                title="Arrastra para redimensionar"
                              />
                            </th>
                          )}
                          {popupColVis.prov && (
                            <th 
                              style={{ width: popupColWidths.prov || 220, minWidth: popupColWidths.prov || 220 }} 
                              className="relative p-2 text-center border-r border-zinc-200 bg-zinc-100 hover:bg-zinc-200/80 transition"
                            >
                              Proveedor / Oferta
                              <div 
                                onMouseDown={(e) => handlePopupResizeStart(e, 'prov')}
                                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                                title="Arrastra para redimensionar"
                              />
                            </th>
                          )}
                          {popupColVis.sugerido && (
                            <th 
                              style={{ width: popupColWidths.sugerido || 90, minWidth: popupColWidths.sugerido || 90 }} 
                              className="relative p-2 text-center border-r border-zinc-200 bg-zinc-100 hover:bg-zinc-200/80 transition"
                            >
                              Sugerido
                              <div 
                                onMouseDown={(e) => handlePopupResizeStart(e, 'sugerido')}
                                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                                title="Arrastra para redimensionar"
                              />
                            </th>
                          )}
                          {popupColVis.pedido && (
                            <th 
                              style={{ width: popupColWidths.pedido || 120, minWidth: popupColWidths.pedido || 120 }} 
                              className="relative p-2 text-center border-r border-zinc-200 bg-zinc-100 hover:bg-zinc-200/80 transition"
                            >
                              Pedido Manual
                              <div 
                                onMouseDown={(e) => handlePopupResizeStart(e, 'pedido')}
                                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                                title="Arrastra para redimensionar"
                              />
                            </th>
                          )}
                          {popupColVis.status && (
                            <th 
                              style={{ width: popupColWidths.status || 55, minWidth: popupColWidths.status || 55 }} 
                              className="relative p-2 text-center bg-zinc-100 hover:bg-zinc-200/80 transition"
                            >
                              Estado
                              <div 
                                onMouseDown={(e) => handlePopupResizeStart(e, 'status')}
                                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500 transition-colors z-10"
                                title="Arrastra para redimensionar"
                              />
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 text-xs font-medium">
                        {displayRows.slice(0, 50).map((r, idx) => {
                          const registered = isRegisteredInInventory(r);

                          return (
                            <tr 
                              key={`${r.code}-${idx}`}
                              className={`transition-all ${
                                registered 
                                  ? 'bg-sky-50/70 hover:bg-sky-100/90 text-zinc-900 border-l-4 border-l-sky-600' 
                                  : 'bg-amber-50/70 hover:bg-amber-100/90 text-zinc-900 border-l-4 border-l-amber-500'
                              }`}
                            >
                              {popupColVis.code && (
                                <td style={{ width: popupColWidths.code || 110 }} className="p-2 border-r border-zinc-200/60">
                                  <span 
                                    className="font-mono font-extrabold text-[11px] text-zinc-800 truncate block bg-white/90 border border-zinc-200 px-1.5 py-0.5 rounded shadow-3xs cursor-pointer hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-900 transition-colors" 
                                    title={`Doble clic para buscar código de barras ${r.code} en Google 🔍`}
                                    onDoubleClick={(e) => {
                                      e.stopPropagation();
                                      if (r.code) {
                                        window.open(`https://www.google.com/search?q=${encodeURIComponent(r.code.trim())}`, '_blank', 'noopener,noreferrer');
                                      }
                                    }}
                                  >
                                    {r.code}
                                  </span>
                                </td>
                              )}

                              {popupColVis.stock && (
                                <td style={{ width: popupColWidths.stock || 80 }} className="p-2 text-center border-r border-zinc-200/60 font-bold">
                                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-extrabold inline-block ${r.inv > 0 ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-rose-100 text-rose-900 border border-rose-300'}`}>
                                    {r.inv} pz
                                  </span>
                                </td>
                              )}

                              {popupColVis.vend && (
                                <td style={{ width: popupColWidths.vend || 70 }} className="p-2 text-center border-r border-zinc-200/60 font-mono font-bold text-zinc-700">
                                  {r.vend || 0}
                                </td>
                              )}

                              {popupColVis.desc && (
                                <td style={{ width: popupColWidths.desc || 320 }} className="p-2 border-r border-zinc-200/60">
                                  <p className="font-extrabold text-zinc-950 leading-tight truncate uppercase" title={r.desc}>
                                    {r.desc}
                                  </p>
                                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                    <span className="text-[9px] font-black text-zinc-500 uppercase tracking-wider">
                                      🏷️ {r.dept || 'General'}
                                    </span>
                                    {(r.isEqualInvSales || (r.currentCycle && r.vend > 0 && r.invAnt === r.inv)) && (
                                      <span className="text-[9px] font-black text-rose-950 bg-rose-100 border border-rose-300 rounded px-1.5 py-0.2 inline-block shadow-3xs" title="Venta repetida detectada en la comparación de periodos">
                                        ⚠️ Venta repetida detectada
                                      </span>
                                    )}
                                    {(r.pendingQty > 0 || (pending[r.code]?.qty && Number(pending[r.code]?.qty) > 0)) && (
                                      <span className="text-[9px] font-black text-amber-950 bg-amber-100 border border-amber-300 rounded px-1.5 py-0.2 inline-block shadow-3xs" title={`Ya existe pedido pendiente de llegada: ${r.pendingQty || pending[r.code]?.qty} pz`}>
                                        ⚠️ Ya existe pedido pendiente de llegada: {r.pendingQty || pending[r.code]?.qty} pz
                                      </span>
                                    )}
                                    {(r.isPending || pending[r.code]) && (() => {
                                      const cNum = r.cycleNum || pending[r.code]?.cycle || 1;
                                      const cCfg = getCycleBadgeConfig(cNum);
                                      return (
                                        <span className={`inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.2 rounded font-black border shadow-3xs ${cCfg.bg}`}>
                                          <span>{cCfg.icon}</span>
                                          <span>{cCfg.text}</span>
                                        </span>
                                      );
                                    })()}
                                  </div>
                                </td>
                              )}

                              {popupColVis.prov && (
                                <td style={{ width: popupColWidths.prov || 220 }} className="p-2 border-r border-zinc-200/60 text-center">
                                  {(r.previousProviderText || pending[r.code]?.previousProviderText) && (
                                    <div className="mb-1 text-[9px] font-black text-amber-950 bg-amber-100 border border-amber-300 rounded px-1.5 py-0.5 inline-block shadow-3xs" title={`Anteriormente pedido a: ${r.previousProviderText || pending[r.code]?.previousProviderText}`}>
                                      📌 Anterior: {r.previousProviderText || pending[r.code]?.previousProviderText}
                                    </div>
                                  )}
                                  <div 
                                    className={`w-full min-w-0 px-1 ${r.prov > 0 ? 'cursor-pointer hover:bg-indigo-50/80 border border-zinc-200 rounded-lg py-1 transition-all bg-white/80' : ''}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (r.prov > 0) {
                                        setProviderSelector({
                                          code: r.code,
                                          desc: r.desc,
                                          currentProviderId: selectedProviders?.get(r.code),
                                          previousProviderId: r.previousProviderId || pending[r.code]?.previousProviderId,
                                          previousProviderText: r.previousProviderText || pending[r.code]?.previousProviderText
                                        });
                                      }
                                    }}
                                    title={r.prov > 0 ? `[${r.prov}] proveedores disponibles. Haz clic para cambiar.` : 'Sin proveedores'}
                                  >
                                    {r.prov > 0 ? (
                                      <div className="flex items-center justify-center gap-1 flex-wrap">
                                        <span className={`inline-flex items-center px-1.5 py-0.5 border rounded text-[10px] shadow-3xs ${getProvCountBadgeClass(r.prov)}`}>
                                          [{r.prov}]
                                        </span>
                                        <span className={`inline-flex items-center px-1.5 py-0.5 border rounded text-[10.5px] shadow-3xs ${getProvBadgeClass(r.provColorState)}`}>
                                          {r.provText.split('(')[0].trim()}
                                        </span>
                                        {r.provDate && (
                                          <span className={`inline-flex items-center px-1.5 py-0.5 border rounded text-[9.5px] font-mono font-extrabold shadow-3xs ${
                                            r.provDateOutdated 
                                              ? 'bg-rose-50 text-rose-700 border-rose-200' 
                                              : 'bg-blue-50 text-blue-700 border-blue-200'
                                          }`}>
                                            {r.provDate}
                                          </span>
                                        )}
                                        {r.provPrice > 0 && (
                                          <span className="text-[10px] font-mono font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded shadow-3xs">
                                            ${(r.provPrice * 1.06).toFixed(2)}
                                          </span>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-center">
                                        <span className="text-[10px] font-bold text-zinc-400 uppercase">Sin Prov.</span>
                                      </div>
                                    )}
                                  </div>
                                </td>
                              )}

                              {popupColVis.sugerido && (
                                <td style={{ width: popupColWidths.sugerido || 90 }} className="p-2 text-center border-r border-zinc-200/60">
                                  {r.pendingQty > 0 || (pending[r.code]?.qty && Number(pending[r.code]?.qty) > 0) ? (
                                    <span className="bg-amber-100 border border-amber-300 text-amber-950 text-[9.5px] px-1.5 py-0.5 rounded-full font-black inline-block shadow-3xs" title={`Ya existe pedido pendiente de llegada: ${r.pendingQty || pending[r.code]?.qty} pz`}>
                                      ⚠️ {r.pendingQty || pending[r.code]?.qty} pz pend.
                                    </span>
                                  ) : r.autoPedido > 0 ? (
                                    <span className="bg-amber-100 border border-amber-300 text-amber-900 text-[10px] px-2 py-0.5 rounded-full font-black">
                                      📝 {r.autoPedido} pz
                                    </span>
                                  ) : (!r.max || r.max <= 0) ? (
                                    <span className="bg-slate-100 border border-slate-300 text-slate-700 text-[9px] px-1.5 py-0.5 rounded-full font-bold inline-block shadow-3xs cursor-help">
                                      ⚠️ Sin Máximo
                                    </span>
                                  ) : (
                                    <span className="text-zinc-400 text-[10px] font-semibold uppercase">0</span>
                                  )}
                                </td>
                              )}

                              {popupColVis.pedido && (
                                <td style={{ width: popupColWidths.pedido || 120 }} className="p-2 text-center border-r border-zinc-200/60">
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentVal = Number(cart[r.code]?.qty || 0);
                                        const nextVal = Math.max(0, currentVal - 1);
                                        handleUpdatePedido(r.code, nextVal, true);
                                      }}
                                      className="w-5.5 h-5.5 rounded bg-white hover:bg-zinc-100 border border-zinc-300 text-zinc-900 font-black flex items-center justify-center text-xs transition active:scale-95 cursor-pointer select-none shadow-3xs"
                                    >
                                      -
                                    </button>
                                    <input
                                      type="number"
                                      min="0"
                                      value={cart[r.code]?.qty ?? ''}
                                      placeholder="0"
                                      onChange={e => {
                                        const val = Math.max(0, parseInt(e.target.value) || 0);
                                        handleUpdatePedido(r.code, val, true);
                                      }}
                                      className="w-10 text-center font-extrabold text-xs border border-zinc-300 rounded py-0 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono h-5.5 shadow-3xs"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentVal = Number(cart[r.code]?.qty || 0);
                                        const nextVal = currentVal + 1;
                                        handleUpdatePedido(r.code, nextVal, true);
                                      }}
                                      className="w-5.5 h-5.5 rounded bg-white hover:bg-zinc-100 border border-zinc-300 text-zinc-900 font-black flex items-center justify-center text-xs transition active:scale-95 cursor-pointer select-none shadow-3xs"
                                    >
                                      +
                                    </button>
                                  </div>
                                </td>
                              )}

                              {popupColVis.status && (
                                <td style={{ width: popupColWidths.status || 55 }} className="p-2 text-center shrink-0">
                                  {registered ? (
                                    <span 
                                      className="w-5 h-5 rounded bg-sky-600 border border-sky-500 inline-block shadow-2xs transition-transform hover:scale-110 cursor-help" 
                                      title="EN INVENTARIO (AZUL)" 
                                    />
                                  ) : (
                                    <span 
                                      className="w-5 h-5 rounded bg-amber-500 border border-amber-400 inline-block shadow-2xs transition-transform hover:scale-110 cursor-help animate-pulse" 
                                      title="EXCLUSIVO PROVEEDOR (NARANJA)" 
                                    />
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Footer with counts and status */}
              <div className="border-t border-zinc-200 pt-3 mt-3 flex flex-col sm:flex-row sm:items-center justify-between text-zinc-600 text-[11px] font-semibold uppercase tracking-wider gap-2">
                <div className="flex items-center gap-3">
                  <span>Resultados: <b className="text-zinc-900 font-mono font-extrabold">{displayRows.length}</b></span>
                  <span className="text-sky-800 bg-sky-100/80 px-2 py-0.5 rounded-md border border-sky-200">
                    🟦 En Inventario: <b>{invCount}</b>
                  </span>
                  <span className="text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-md border border-amber-200">
                    🟧 Exclusivo Proveedores: <b>{provExtCount}</b>
                  </span>
                </div>
                <div className="text-[10px] text-zinc-400 flex items-center gap-2">
                  <span>Presiona</span>
                  <kbd 
                    onClick={handleCloseSearchModal}
                    className="bg-zinc-100 hover:bg-zinc-200 cursor-pointer px-1.5 py-0.5 rounded-md font-mono border border-zinc-250 font-bold text-zinc-700"
                  >
                    ESC
                  </kbd>
                  <span>para salir</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* New Product Modal (Carrito Pendiente) */}
      {showNewProductModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[99999] animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-zinc-200/80 animate-scaleUp relative">
            <button 
              onClick={() => setShowNewProductModal(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-800 p-1.5 rounded-lg hover:bg-zinc-50 transition"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="font-extrabold text-zinc-950 text-base mb-1 flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-indigo-600" />
              <span>Añadir Producto Nuevo</span>
            </h3>
            <p className="text-zinc-500 text-xs mb-4">
              Crea un código que no existía en el inventario para agregarlo directamente al carrito pendiente de compra.
            </p>
            <form onSubmit={handleAddCustomProduct} className="space-y-4">
              <div>
                <label className="block text-zinc-700 text-xs font-bold mb-1">Código del Producto (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ej: NUEVO-8812, o dejar vacío para auto-generar"
                  value={newProdForm.code}
                  onChange={e => setNewProdForm(prev => ({ ...prev, code: e.target.value }))}
                  className="w-full border border-zinc-300 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-zinc-700 text-xs font-bold mb-1">Descripción del Producto (Obligatorio)</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: PARACETAMOL 500MG SUSPENSION INFANTIL"
                  value={newProdForm.desc}
                  onChange={e => setNewProdForm(prev => ({ ...prev, desc: e.target.value }))}
                  className="w-full border border-zinc-300 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-700 text-xs font-bold mb-1">Costo ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={newProdForm.cost || ''}
                    onChange={e => setNewProdForm(prev => ({ ...prev, cost: Number(e.target.value || 0) }))}
                    className="w-full border border-zinc-300 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-700 text-xs font-bold mb-1">Precio Venta ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={newProdForm.price || ''}
                    onChange={e => setNewProdForm(prev => ({ ...prev, price: Number(e.target.value || 0) }))}
                    className="w-full border border-zinc-300 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-700 text-xs font-bold mb-1">Departamento</label>
                  <input
                    type="text"
                    placeholder="Ej: FARMACIA"
                    value={newProdForm.dept}
                    onChange={e => setNewProdForm(prev => ({ ...prev, dept: e.target.value }))}
                    className="w-full border border-zinc-300 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-700 text-xs font-bold mb-1">Cantidad a Pedir</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newProdForm.qty}
                    onChange={e => setNewProdForm(prev => ({ ...prev, qty: Number(e.target.value || 1) }))}
                    className="w-full border border-zinc-300 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex gap-3 justify-end border-t border-zinc-100 pt-4 mt-2">
                <button
                  type="button"
                  onClick={() => setShowNewProductModal(false)}
                  className="border border-zinc-300 text-zinc-600 hover:bg-zinc-100 text-xs px-4 py-2 rounded-xl transition font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-5 py-2 rounded-xl font-bold transition shadow-sm"
                >
                  Añadir al Carrito
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal Overlay */}
      {showHistoryModal && (
        <HistoryModal 
          pending={pending} 
          onClose={() => setShowHistoryModal(false)} 
          onRemovePending={handleRemovePending} 
          onUpdatePendingQty={handleUpdatePendingQty}
          onUpdatePedido={handleUpdatePedido}
          cart={cart}
        />
      )}

      {/* Summary and Warnings Popup Modal */}
      {showSummaryModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[99999] animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-5xl w-full p-6 shadow-2xl border border-zinc-200/80 animate-scaleUp relative flex flex-col max-h-[90vh]">
            <button 
              onClick={() => setShowSummaryModal(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-800 p-1.5 rounded-lg hover:bg-zinc-50 transition"
              title="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
            
            <div className="flex items-center gap-2 border-b border-zinc-100 pb-3 mb-4 shrink-0">
              <Activity className="w-5 h-5 text-indigo-600" />
              <h3 className="font-extrabold text-zinc-950 text-base">
                Resumen de Compra & Alertas de Fechas
              </h3>
            </div>

            <div className="space-y-6 overflow-y-auto pr-1 flex-1">
              {/* Purchase summary statistics */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                  Estadísticas de Pedido Actual
                </h4>
                <KPIs 
                  rows={allRows} 
                  ventasSize={ventasMap.size} 
                  isCycleCalculated={isCycleCalculated} 
                  currentUser={currentUser}
                  pendingTotalMoney={pendingTotalMoney}
                  pendingCount={pendingList.length}
                  className="grid grid-cols-2 sm:grid-cols-4 gap-3"
                />
              </div>

              {/* Quick Actions and Utilities Section */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                  Accesos Rápidos y Herramientas de Control
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {currentUser?.role !== 'pharmacist' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSummaryModal(false);
                        setMainScreen('kardex');
                      }}
                      className="p-3.5 bg-indigo-50/50 hover:bg-indigo-100/80 border border-indigo-200/60 rounded-xl text-left transition shadow-3xs flex flex-col gap-1 cursor-pointer group animate-fadeIn"
                    >
                      <div className="flex items-center justify-between w-full">
                        <Layers className="w-4.5 h-4.5 text-indigo-600 group-hover:scale-110 transition" />
                        <span className="text-[9px] bg-indigo-100 text-indigo-800 font-extrabold px-2 py-0.5 rounded-full uppercase">Kárdex</span>
                      </div>
                      <span className="text-xs font-black text-indigo-950 mt-1">Kárdex de Movimientos</span>
                      <span className="text-[10px] text-zinc-500 font-medium">Historial completo de entradas y salidas de mercancía</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowSummaryModal(false);
                      setShowHistoryModal(true);
                    }}
                    className="p-3.5 bg-violet-50/50 hover:bg-violet-100/80 border border-violet-200/60 rounded-xl text-left transition shadow-3xs flex flex-col gap-1 cursor-pointer group"
                  >
                    <div className="flex items-center justify-between w-full">
                      <Clock className="w-4.5 h-4.5 text-violet-600 group-hover:scale-110 transition" />
                      <span className="text-[9px] bg-violet-100 text-violet-800 font-extrabold px-2 py-0.5 rounded-full uppercase">Historial</span>
                    </div>
                    <span className="text-xs font-black text-violet-950 mt-1">Historial de Pedidos</span>
                    <span className="text-[10px] text-zinc-500 font-medium">Revisar registros de pedidos guardados anteriormente</span>
                  </button>

                  {currentUser?.role !== 'pharmacist' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSummaryModal(false);
                        setMainScreen('usuarios');
                      }}
                      className="p-3.5 bg-blue-50/50 hover:bg-blue-100/80 border border-blue-200/60 rounded-xl text-left transition shadow-3xs flex flex-col gap-1 cursor-pointer group animate-fadeIn"
                    >
                      <div className="flex items-center justify-between w-full">
                        <Users className="w-4.5 h-4.5 text-blue-600 group-hover:scale-110 transition" />
                        <span className="text-[9px] bg-blue-100 text-blue-800 font-extrabold px-2 py-0.5 rounded-full uppercase">Control</span>
                      </div>
                      <span className="text-xs font-black text-blue-950 mt-1">Usuarios y Control</span>
                      <span className="text-[10px] text-zinc-500 font-medium">Gestión de operadores y contraseñas de seguridad</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowSummaryModal(false);
                      handleExportPedido();
                    }}
                    className="p-3.5 bg-emerald-50/50 hover:bg-emerald-100/80 border border-emerald-200/60 rounded-xl text-left transition shadow-3xs flex flex-col gap-1 cursor-pointer group"
                  >
                    <div className="flex items-center justify-between w-full">
                      <Download className="w-4.5 h-4.5 text-emerald-600 group-hover:scale-110 transition" />
                      <span className="text-[9px] bg-emerald-100 text-emerald-800 font-extrabold px-2 py-0.5 rounded-full uppercase">Exportar XLSX</span>
                    </div>
                    <span className="text-xs font-black text-emerald-950 mt-1">Exportar Pedido XLSX</span>
                    <span className="text-[10px] text-zinc-500 font-medium">Guardar pedido activo en formato Excel compatible</span>
                  </button>

                  {currentUser?.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSummaryModal(false);
                        handleExportPedidoPDF();
                      }}
                      className="p-3.5 bg-rose-50/50 hover:bg-rose-100/80 border border-rose-200/60 rounded-xl text-left transition shadow-3xs flex flex-col gap-1 cursor-pointer group"
                    >
                      <div className="flex items-center justify-between w-full">
                        <FileText className="w-4.5 h-4.5 text-rose-600 group-hover:scale-110 transition" />
                        <span className="text-[9px] bg-rose-100 text-rose-800 font-extrabold px-2 py-0.5 rounded-full uppercase">Reporte PDF</span>
                      </div>
                      <span className="text-xs font-black text-rose-950 mt-1">Exportar Pedido PDF 📄</span>
                      <span className="text-[10px] text-zinc-500 font-medium">PDF con Código, Vendidas, Pedido, Inventario, Descripción, Precio Venta y Proveedor</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Color legends */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Acotación de Colores de la Tabla
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs text-zinc-600 font-bold bg-zinc-50 rounded-xl border border-zinc-200/60 p-3 shadow-3xs">
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-3 rounded bg-amber-100 border border-amber-300"></span>
                    Sin Máximo / Editable
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-3 rounded bg-indigo-100 border border-indigo-300"></span>
                    Editado / Confirmado
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-3 rounded bg-blue-100 border border-blue-300"></span>
                    Llegó Mercancía
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-3 rounded bg-emerald-100 border border-emerald-300"></span>
                    Inventario Excelente
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-3 rounded bg-zinc-100 border border-zinc-300"></span>
                    Pendiente en Tránsito
                  </span>
                </div>
              </div>

              {/* Dates Warning Block */}
              {futureDatesCount > 0 ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 shadow-3xs space-y-3">
                  <div className="flex gap-2.5 items-start">
                    <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-amber-900">
                        ⚠️ Advertencia de Fechas Desfasadas ({futureDatesCount} ofertas encontradas)
                      </p>
                      <p className="text-amber-800 leading-relaxed">
                        Se detectaron ofertas con fechas futuras o incorrectas en el catálogo de proveedores. 
                        El sistema aplicó una <b>corrección inteligente de formato</b> interpretándolas correctamente.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-amber-200/60 pt-3">
                    <button
                      type="button"
                      onClick={handleExportFutureDatesTxt}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 shadow-2xs text-[11px] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Exportar Reporte a TXT 📋
                    </button>
                  </div>

                  <div className="border-t border-amber-200/40 pt-2">
                    <p className="font-bold text-[11px] text-amber-800 mb-1">Detalle de ofertas con fechas corregidas:</p>
                    <div className="bg-white/60 p-2.5 rounded-lg border border-amber-100 max-h-48 overflow-y-auto space-y-1.5 font-mono text-[10px]">
                      {(() => {
                        const list: { code: string; desc: string; date: string; provider: string }[] = [];
                        providersMap.forEach((provList, code) => {
                          provList.forEach(item => {
                            const rawDate = item.date || '';
                            if (rawDate && isFutureDateObj(rawDate)) {
                              const desc = item.desc || item.descripcion || item.name || 'PRODUCTO';
                              list.push({ code, desc, date: rawDate, provider: item.provider || item.providerName || 'P' });
                            }
                          });
                        });
                        return list.map((item, i) => (
                          <div key={i} className="flex justify-between border-b border-amber-100/30 pb-1">
                            <span><b>{item.provider}</b> - COD: {item.code} ({item.desc.slice(0, 35)}...)</span>
                            <span className="text-rose-700 font-bold shrink-0 pl-2">Orig: {item.date} → Corregida</span>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex gap-2.5 text-xs text-emerald-950 shadow-3xs items-center">
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                  <p className="font-bold text-emerald-900">
                    No se detectaron anomalías ni fechas futuras desfasadas en los catálogos de proveedores.
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 mt-6 border-t border-zinc-100 pt-4 shrink-0">
              <button
                type="button"
                onClick={() => setShowSummaryModal(false)}
                className="bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-bold px-4 py-2 rounded-xl transition text-xs uppercase tracking-wider cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Physical Count Worksheet Modal overlay */}
      {showPhysicalCountModal && (
        <PhysicalCountModal 
          rows={allRows} 
          onClose={() => setShowPhysicalCountModal(false)} 
          branch={branch}
          workerName={currentUser ? currentUser.fullName : ''}
        />
      )}


      {/* Admin Password Prompt Modal for Usuarios y Control */}
      {showPasswordPromptForAdmin && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[99999] animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-zinc-200 animate-scaleUp text-center">
            <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center mx-auto mb-4">
              <Shield className="w-6 h-6 text-amber-600" />
            </div>
            <h3 className="font-extrabold text-slate-900 text-lg mb-1 uppercase tracking-tight">Acceso Restringido</h3>
            <p className="text-xs text-slate-500 mb-6">
              Para gestionar usuarios, crear cuentas y cambiar la sucursal, ingresa la clave de control autorizada.
            </p>
            <form onSubmit={(e) => {
              e.preventDefault();
              if (adminPasswordInput === '134623') {
                setIsUserControlUnlocked(true);
                setMainScreen('usuarios');
                setShowPasswordPromptForAdmin(false);
                addLog('Clave de control ingresada correctamente.');
                addToast('Acceso concedido a Usuarios y Control.', 'success');
              } else {
                addToast('Contraseña incorrecta.', 'error');
              }
            }}>
              <input 
                type="password" 
                placeholder="Contraseña de control" 
                autoFocus
                value={adminPasswordInput}
                onChange={e => setAdminPasswordInput(e.target.value)}
                className="w-full text-sm font-bold uppercase border border-slate-300 rounded-xl p-3 bg-white text-slate-800 text-center focus:outline-none focus:ring-2 focus:ring-indigo-500 mb-4"
              />
              <div className="flex gap-3">
                <button 
                  type="button"
                  onClick={() => setShowPasswordPromptForAdmin(false)}
                  className="w-1/2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold py-3 rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="w-1/2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider py-3 rounded-xl transition shadow-md cursor-pointer"
                >
                  Verificar 🔐
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bottom Sticky Footer - Eleventa PDV Theme */}
      <footer className="eleventa-statusbar px-4 py-2 flex flex-wrap justify-between items-center text-[11px] font-extrabold gap-3 z-50 shadow-lg border-t-2 border-[#9BA2B0] bg-[#EAECEF] text-[#1C2836]">
        <span>Pedido actual: <b className="text-[#002B99] font-black">{allRows.filter(isCarritoConfirmado).length} códigos</b></span>
        <div className="flex flex-wrap items-center gap-5">
          <span>Actual: <b className="text-[#002B99] font-black">
            {allRows.filter(isCarritoConfirmado).reduce((s, r) => s + (Number(r.pedido || 0) * ((r.provPrice || r.cost) * 1.06)), 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
          </b></span>
          <span>Pendiente por recibir: <b className="text-[#856404] font-black">
            {pendingTotalMoney.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
          </b></span>
          <span>Compromiso: <b className="text-[#0F6822] font-black">
            {(allRows.filter(isCarritoConfirmado).reduce((s, r) => s + (Number(r.pedido || 0) * ((r.provPrice || r.cost) * 1.06)), 0) + pendingTotalMoney).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
          </b></span>
          <span className="bg-[#D8DCE3] border border-[#A6ACBA] px-2 py-0.5 rounded text-[#1A2B42] uppercase tracking-wider text-[9.5px] font-black shadow-3xs">
            GESTOR PEDIDOS ELEVENTA v2.4.5 (BambuCode PDV)
          </span>
        </div>
      </footer>

      {/* Floating Toast Notification Container - Translucent & Non-Obscuring */}
      <div className="fixed bottom-14 right-4 z-[999999] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map(t => (
          <div
            key={t.id}
            className={`pointer-events-auto px-3.5 py-2.5 rounded-xl border shadow-xl backdrop-blur-md text-xs font-extrabold transition-all animate-fadeIn flex items-center justify-between gap-3 ${
              t.type === 'error'
                ? 'bg-rose-950/65 border-rose-500/40 text-rose-100 shadow-rose-950/20'
                : t.type === 'info'
                ? 'bg-indigo-950/65 border-indigo-500/40 text-indigo-100 shadow-indigo-950/20'
                : 'bg-emerald-950/65 border-emerald-500/40 text-emerald-100 shadow-emerald-950/20'
            }`}
          >
            <span className="leading-snug">{t.message}</span>
            <button
              onClick={() => setToasts(prev => prev.filter(item => item.id !== t.id))}
              className="text-white/70 hover:text-white font-black p-0.5 cursor-pointer rounded-lg hover:bg-white/10 transition shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {showGoogleSheetsModal && (
        <GoogleSheetsModal
          sucursal={branch}
          cart={allRows.filter(isCarritoConfirmado)}
          pendingList={pendingList}
          kardexList={kardexList}
          fullCatalog={allRows}
          notesMap={productNotesMap}
          currentUser={currentUser}
          onClose={() => setShowGoogleSheetsModal(false)}
        />
      )}

      {providerSelector && (() => {
        const rawItems = (providersMap?.get(providerSelector.code) || []).map(x => ({
          id: String(x.provider ?? '').trim(),
          name: String(x.providerName ?? '').trim(),
          stock: Number(x.existence ?? x.existencia ?? x.stock ?? 0),
          price: Number(x.cost ?? x.price ?? x.costo ?? x.precio ?? 0),
          date: String(x.date ?? '').trim()
        })).filter(x => {
          if (x.stock <= 0) return false;
          const parsed = parseDateSafely(x.date, historyMonths);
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
          const aBad = isDateVieja(a.date, aProvMaxTs, historyMonths) || isFutureDateObj(a.date, historyMonths);
          const bBad = isDateVieja(b.date, bProvMaxTs, historyMonths) || isFutureDateObj(b.date, historyMonths);
          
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
                <p className="text-xs text-slate-500 font-black uppercase tracking-wider">Canales disponibles ({uniqueProviders.length})</p>
                
                {uniqueProviders.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-sm font-semibold">
                    No hay proveedores disponibles para este código dentro del límite de historial activo.
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {uniqueProviders.map((item, idx) => {
                      const isSelected = selectedProviders?.get(providerSelector.code) === item.id || (!selectedProviders?.get(providerSelector.code) && providerSelector.currentProviderId?.startsWith(item.id));
                      const fullDate = getFullDate(item.date, historyMonths);
                      
                      const originalPrice = item.price;
                      const markedUpPrice = originalPrice * 1.06;

                      const provMaxTs = maxTimestampByProvider.get(item.id) || 0;
                      const isVieja = isDateVieja(item.date, provMaxTs, historyMonths);
                      const isFutura = isFutureDateObj(item.date, historyMonths);

                      return (
                        <button
                          key={`${item.id}-${idx}`}
                          type="button"
                          onClick={() => {
                            handleSelectProvider(providerSelector.code, item.id);
                            setProviderSelector(null);
                          }}
                          className={`w-full text-left py-1.5 px-3 rounded-xl border transition-all flex items-center justify-between gap-2 group cursor-pointer ${
                            isSelected 
                              ? 'bg-indigo-50/90 border-indigo-300 text-indigo-950 ring-1 ring-indigo-500/30' 
                              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300 shadow-3xs'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                            <span className="font-mono text-[11px] font-black uppercase text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5 shrink-0">
                              {item.id}
                            </span>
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
                        handleSelectProvider(providerSelector.code, ''); // Clear override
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
      {/* Product Kárdex History Modal */}
      {kardexModalCode && (() => {
        const productKardex = kardexList.filter(k => normCode(k.code) === normCode(kardexModalCode));
        const discItem = discrepancies[kardexModalCode];
        const rowItem = allRows.find(r => normCode(r.code) === normCode(kardexModalCode));
        const pName = discItem?.desc || rowItem?.desc || 'Producto';

        return createPortal(
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[999999]" onClick={() => setKardexModalCode(null)}>
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
              <div className="bg-slate-950 px-6 py-4 border-b border-zinc-800 text-white flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-extrabold text-xs uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                    <History className="w-4 h-4" />
                    <span>Kárdex e Historial de Movimientos</span>
                  </h3>
                  <p className="text-sm text-zinc-100 font-bold mt-0.5 truncate max-w-md" title={pName}>
                    {pName} <span className="font-mono text-indigo-300">({kardexModalCode})</span>
                  </p>
                </div>
                <button 
                  onClick={() => setKardexModalCode(null)}
                  className="text-zinc-400 hover:text-white font-black text-base cursor-pointer p-1"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 overflow-y-auto flex-1 space-y-4">
                {/* Product Summary */}
                <div className="grid grid-cols-3 gap-2 bg-zinc-50 border border-zinc-200/80 p-3 rounded-xl text-xs">
                  <div>
                    <span className="text-[10px] text-zinc-400 font-black uppercase">Inventario Actual</span>
                    <p className="font-mono font-bold text-zinc-900 text-sm">{rowItem?.inv ?? discItem?.newInv ?? 0} pz</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 font-black uppercase">Ventas Período</span>
                    <p className="font-mono font-bold text-zinc-900 text-sm">{rowItem?.vend ?? discItem?.sales ?? 0} pz</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 font-black uppercase">Costo Unitario</span>
                    <p className="font-mono font-bold text-zinc-900 text-sm">{((rowItem?.cost || discItem?.cost || 0)).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</p>
                  </div>
                </div>

                <h4 className="text-xs font-black uppercase tracking-wider text-zinc-700">Registros y Conciliaciones Kárdex ({productKardex.length})</h4>

                {productKardex.length === 0 ? (
                  <div className="py-8 text-center text-zinc-400 text-xs font-semibold bg-zinc-50 rounded-xl border border-dashed border-zinc-200">
                    No hay otros movimientos registrados en Kárdex para este código en este equipo.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-zinc-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-100 text-[10px] uppercase font-black text-zinc-600 border-b border-zinc-200">
                        <tr>
                          <th className="px-3 py-2">Fecha / Hora</th>
                          <th className="px-3 py-2 text-center">Estado</th>
                          <th className="px-3 py-2 text-center">Pedido</th>
                          <th className="px-3 py-2 text-center">Llegó</th>
                          <th className="px-3 py-2 text-center">Inv Ant ➔ Nuevo</th>
                          <th className="px-3 py-2">Usuario</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-150 font-medium font-mono text-[11px]">
                        {productKardex.map((k, idx) => (
                          <tr key={`${k.id || "k"}-${idx}`} className="hover:bg-zinc-50">
                            <td className="px-3 py-2 text-zinc-600">{k.date}</td>
                            <td className="px-3 py-2 text-center font-bold">
                              <span className="bg-indigo-100 text-indigo-800 text-[9px] px-2 py-0.5 rounded-full uppercase">
                                {k.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-center">{k.orderedQty}</td>
                            <td className="px-3 py-2 text-center text-emerald-600 font-bold">+{k.diffInv}</td>
                            <td className="px-3 py-2 text-center text-zinc-500">{k.oldInv} ➔ {k.newInv}</td>
                            <td className="px-3 py-2 text-zinc-700">{k.worker}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Column Visibility Configuration Modal */}
      {showColVisModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-zinc-150 bg-gradient-to-r from-indigo-900 via-indigo-800 to-zinc-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-white/10 rounded-2xl border border-white/20">
                  <SlidersHorizontal className="w-5 h-5 text-indigo-300" />
                </div>
                <div>
                  <h3 className="text-base font-black tracking-tight">Gestor de Visibilidad de Columnas y Datos</h3>
                  <p className="text-xs text-indigo-200">
                    Configure los switches para decidir qué columnas mostrar u ocultar en el catálogo y reportes.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowColVisModal(false)}
                className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs text-zinc-700">
              {/* Banner TEÓRICO */}
              <div className="p-4 bg-indigo-50/80 border border-indigo-200 rounded-2xl flex items-start gap-3">
                <SlidersHorizontal className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-extrabold text-indigo-950 text-xs">
                    Módulo de Control de Columnas para Administradores y Auxiliares
                  </p>
                  <p className="text-[11px] text-indigo-800 leading-relaxed">
                    La columna <b>TEÓRICO</b> se encuentra <b>OCULTA por defecto</b> según las políticas de auditoría. Puede re-activarla encendiendo los switches abajo para el catálogo principal y la tabla de discrepancias.
                  </p>
                </div>
              </div>

              {/* Section 1: Inventario y Teóricos */}
              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-zinc-500 border-b border-zinc-150 pb-1 flex items-center justify-between">
                  <span>📦 Inventario y Teóricos</span>
                  <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-md">
                    Control Directo
                  </span>
                </h4>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* TEÓRICO MAIN */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.teorico ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs flex items-center gap-1.5">
                        📐 Columna "TEÓRICO"
                        {!colVisibility.teorico && <span className="bg-zinc-200 text-zinc-600 text-[9px] px-1.5 py-0.5 rounded font-bold">Oculto</span>}
                      </span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Calcula (Inv. Ant - Ventas) en la tabla principal.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, teorico: !colVisibility.teorico })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs flex items-center gap-1 ${
                        colVisibility.teorico ? 'bg-emerald-600 text-white shadow-emerald-200' : 'bg-zinc-200 text-zinc-600 hover:bg-zinc-300'
                      }`}
                    >
                      {colVisibility.teorico ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* TEÓRICO DISCREPANCIAS */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.discrepancyTeorico ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs flex items-center gap-1.5">
                        ⚠️ "TEÓRICO" en Discrepancias
                        {!colVisibility.discrepancyTeorico && <span className="bg-zinc-200 text-zinc-600 text-[9px] px-1.5 py-0.5 rounded font-bold">Oculto</span>}
                      </span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Muestra la columna Teórico en el panel de discrepancias.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, discrepancyTeorico: !colVisibility.discrepancyTeorico })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs flex items-center gap-1 ${
                        colVisibility.discrepancyTeorico ? 'bg-emerald-600 text-white shadow-emerald-200' : 'bg-zinc-200 text-zinc-600 hover:bg-zinc-300'
                      }`}
                    >
                      {colVisibility.discrepancyTeorico ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* INV ANT */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.invAnt ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs">📦 Inv. Anterior (INV ANT)</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Inventario previo del período anterior.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, invAnt: !colVisibility.invAnt })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        colVisibility.invAnt ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {colVisibility.invAnt ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* DIF */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.dif ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs">⚖️ Diferencia (DIF)</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Diferencia de piezas respecto a teórico.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, dif: !colVisibility.dif })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        colVisibility.dif ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {colVisibility.dif ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 2: Métricas de Venta y Coberturas */}
              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-zinc-500 border-b border-zinc-150 pb-1">
                  📊 Coberturas, Ciclos y Totales
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* COBERTURA */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.coverage ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs">📈 Cobertura (Cob.)</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Suficiencia de stock en meses.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, coverage: !colVisibility.coverage })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        colVisibility.coverage ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {colVisibility.coverage ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* CICLOS */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.cycle ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs">🔄 Ciclos de Venta</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Indicadores de rotación y antigüedad.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, cycle: !colVisibility.cycle, days: !colVisibility.cycle })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        colVisibility.cycle ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {colVisibility.cycle ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* SUBTOTAL */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.subtotal ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs">💲 Total (Pzs × Costo)</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Monto total con recargo del +6%.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, subtotal: !colVisibility.subtotal })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        colVisibility.subtotal ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {colVisibility.subtotal ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* PRECIO VENTA */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.price ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs">🏷️ Precio de Venta</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Precio de venta registrado al público.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, price: !colVisibility.price })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        colVisibility.price ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {colVisibility.price ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 3: Datos de Catálogo y Proveedor */}
              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-zinc-500 border-b border-zinc-150 pb-1">
                  🚚 Proveedores y Estado
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* PROVEEDOR */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.prov ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs">🏢 Proveedor / Oferta</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Badges de ofertas y proveedor activo.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, prov: !colVisibility.prov })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        colVisibility.prov ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {colVisibility.prov ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* ESTADO */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${colVisibility.status ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs">🚦 Estado / Semáforo</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Indicadores visuales de estado de stock.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateColumnVisibility({ ...colVisibility, status: !colVisibility.status })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        colVisibility.status ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {colVisibility.status ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 4: Configuración de Administrador y Búsquedas */}
              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-zinc-500 border-b border-zinc-150 pb-1 flex items-center justify-between">
                  <span>⚙️ Configuración de Administrador (Búsquedas y Catálogos)</span>
                  <span className="text-[10px] text-amber-800 font-bold bg-amber-100 px-2 py-0.5 rounded-md">
                    Opciones de Admin
                  </span>
                </h4>
                <div className="grid grid-cols-1 gap-3">
                  {/* BUSCAR EN CATALOGO PROVEEDORES JSON */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${searchInJSON ? 'bg-emerald-50/60 border-emerald-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs flex items-center gap-1.5">
                        🔍 Buscar en Catálogo Proveedores (JSON)
                      </span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">
                        Activa la búsqueda extendida en el archivo JSON global de proveedores para cotizar y añadir ofertas no registradas en la venta local.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSetSearchInJSON(!searchInJSON)}
                      className={`px-4 py-2 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        searchInJSON ? 'bg-emerald-600 text-white shadow-emerald-200' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {searchInJSON ? '✓ ACTIVADO' : '✕ DESACTIVADO'}
                    </button>
                  </div>

                  {/* MODO FILA POR FILA EN PEDIDOS */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${isFilaPorFilaView ? 'bg-indigo-50/60 border-indigo-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs flex items-center gap-1.5">
                        ⚡ Vista Fila por Fila en Pedidos
                      </span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">
                        Por defecto, HACER PEDIDO se muestra como Tabla Completa. Activa esta opción si prefieres la vista interactiva Fila por Fila.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSetFilaPorFilaView(!isFilaPorFilaView)}
                      className={`px-4 py-2 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        isFilaPorFilaView ? 'bg-indigo-600 text-white shadow-indigo-200' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {isFilaPorFilaView ? '✓ ACTIVADO' : '✕ DESACTIVADO'}
                    </button>
                  </div>

                  {/* PESTAÑAS AVANZADAS (ANÁLISIS, HISTORIAL, KÁRDEX) */}
                  <div className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${showExtraTabs ? 'bg-purple-50/60 border-purple-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs flex items-center gap-1.5">
                        📊 Mostrar Pestañas de Análisis, Historial y Kárdex
                      </span>
                      <p className="text-[10px] text-zinc-500 mt-0.5">
                        Mantiene ocultas las pestañas avanzadas para una interfaz simplificada (Modo Básico). Activa esta opción para mostrarlas en el menú superior.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSetShowExtraTabs(!showExtraTabs)}
                      className={`px-4 py-2 rounded-xl font-black text-[11px] transition-all cursor-pointer shrink-0 shadow-3xs ${
                        showExtraTabs ? 'bg-purple-600 text-white shadow-purple-200' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {showExtraTabs ? '✓ ACTIVADO' : '✕ DESACTIVADO'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 5: Buscador Popup (Visibilidad y Dimensiones - Solo Administrador) */}
              <div className="space-y-3 pt-3 border-t border-zinc-200">
                <h4 className="text-xs font-black uppercase tracking-wider text-zinc-800 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-amber-600" />
                    Buscador Popup: Visibilidad y Gestor de Dimensiones
                  </span>
                  <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase shadow-3xs ${
                    currentUser?.role === 'admin' 
                      ? 'bg-amber-100 text-amber-900 border border-amber-300' 
                      : 'bg-rose-100 text-rose-900 border border-rose-300'
                  }`}>
                    {currentUser?.role === 'admin' ? '👑 Exclusivo Admin' : '🔒 Restringido'}
                  </span>
                </h4>

                {currentUser?.role !== 'admin' && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-[11px] font-extrabold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Solo el Administrador puede personalizar las columnas y dimensiones en el buscador popup.</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {/* STOCK / INVENTARIO */}
                  <div className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${popupColVis.stock ? 'bg-amber-50/60 border-amber-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs block">📦 Stock / Inventario</span>
                      <p className="text-[9.5px] text-zinc-500 mt-0.5">Ajustable en dimensiones.</p>
                    </div>
                    <button
                      type="button"
                      disabled={currentUser?.role !== 'admin'}
                      onClick={() => handleUpdatePopupColumnVisibility({ ...popupColVis, stock: !popupColVis.stock })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs disabled:opacity-50 disabled:cursor-not-allowed ${
                        popupColVis.stock ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {popupColVis.stock ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* PROVEEDOR / PRECIO */}
                  <div className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${popupColVis.prov ? 'bg-amber-50/60 border-amber-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs block">🏷️ Proveedor y Precio</span>
                      <p className="text-[9.5px] text-zinc-500 mt-0.5">Badges de costo y distribuidor.</p>
                    </div>
                    <button
                      type="button"
                      disabled={currentUser?.role !== 'admin'}
                      onClick={() => handleUpdatePopupColumnVisibility({ ...popupColVis, prov: !popupColVis.prov })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs disabled:opacity-50 disabled:cursor-not-allowed ${
                        popupColVis.prov ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {popupColVis.prov ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* VENTAS */}
                  <div className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${popupColVis.vend ? 'bg-amber-50/60 border-amber-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs block">📈 Ventas Históricas</span>
                      <p className="text-[9.5px] text-zinc-500 mt-0.5">Unidades vendidas.</p>
                    </div>
                    <button
                      type="button"
                      disabled={currentUser?.role !== 'admin'}
                      onClick={() => handleUpdatePopupColumnVisibility({ ...popupColVis, vend: !popupColVis.vend })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs disabled:opacity-50 disabled:cursor-not-allowed ${
                        popupColVis.vend ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {popupColVis.vend ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* CÓDIGO */}
                  <div className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${popupColVis.code ? 'bg-amber-50/60 border-amber-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs block">🔢 Código de Barras</span>
                      <p className="text-[9.5px] text-zinc-500 mt-0.5">Doble clic para Google.</p>
                    </div>
                    <button
                      type="button"
                      disabled={currentUser?.role !== 'admin'}
                      onClick={() => handleUpdatePopupColumnVisibility({ ...popupColVis, code: !popupColVis.code })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs disabled:opacity-50 disabled:cursor-not-allowed ${
                        popupColVis.code ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {popupColVis.code ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* DESCRIPCIÓN */}
                  <div className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${popupColVis.desc ? 'bg-amber-50/60 border-amber-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs block">📝 Descripción / Producto</span>
                      <p className="text-[9.5px] text-zinc-500 mt-0.5">Nombre y departamento.</p>
                    </div>
                    <button
                      type="button"
                      disabled={currentUser?.role !== 'admin'}
                      onClick={() => handleUpdatePopupColumnVisibility({ ...popupColVis, desc: !popupColVis.desc })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs disabled:opacity-50 disabled:cursor-not-allowed ${
                        popupColVis.desc ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {popupColVis.desc ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* SUGERIDO */}
                  <div className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${popupColVis.sugerido ? 'bg-amber-50/60 border-amber-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs block">💡 Pedido Sugerido</span>
                      <p className="text-[9.5px] text-zinc-500 mt-0.5">Sugerido automático.</p>
                    </div>
                    <button
                      type="button"
                      disabled={currentUser?.role !== 'admin'}
                      onClick={() => handleUpdatePopupColumnVisibility({ ...popupColVis, sugerido: !popupColVis.sugerido })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs disabled:opacity-50 disabled:cursor-not-allowed ${
                        popupColVis.sugerido ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {popupColVis.sugerido ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* PEDIDO MANUAL */}
                  <div className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${popupColVis.pedido ? 'bg-amber-50/60 border-amber-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs block">🛒 Pedido Manual</span>
                      <p className="text-[9.5px] text-zinc-500 mt-0.5">Controles + / -.</p>
                    </div>
                    <button
                      type="button"
                      disabled={currentUser?.role !== 'admin'}
                      onClick={() => handleUpdatePopupColumnVisibility({ ...popupColVis, pedido: !popupColVis.pedido })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs disabled:opacity-50 disabled:cursor-not-allowed ${
                        popupColVis.pedido ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {popupColVis.pedido ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>

                  {/* ACCIÓN */}
                  <div className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${popupColVis.action ? 'bg-amber-50/60 border-amber-300' : 'bg-zinc-50 border-zinc-200'}`}>
                    <div>
                      <span className="font-extrabold text-zinc-900 text-xs block">➕ Botón Agregar</span>
                      <p className="text-[9.5px] text-zinc-500 mt-0.5">Acción rápida al carrito.</p>
                    </div>
                    <button
                      type="button"
                      disabled={currentUser?.role !== 'admin'}
                      onClick={() => handleUpdatePopupColumnVisibility({ ...popupColVis, action: !popupColVis.action })}
                      className={`px-3 py-1.5 rounded-xl font-black text-[10.5px] transition-all cursor-pointer shrink-0 shadow-3xs disabled:opacity-50 disabled:cursor-not-allowed ${
                        popupColVis.action ? 'bg-amber-600 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {popupColVis.action ? '✓ VISIBLE' : '✕ OCULTO'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between pt-2 gap-2 bg-amber-50/60 p-3 rounded-2xl border border-amber-200">
                  <p className="text-[10.5px] text-zinc-600 font-bold">
                    💡 <span className="text-zinc-900">Ajuste de Dimensiones:</span> Puedes arrastrar los bordes de las columnas directamente en la tabla del buscador popup.
                  </p>
                  <button
                    type="button"
                    disabled={currentUser?.role !== 'admin'}
                    onClick={() => {
                      const resetWidths = {
                        status: 55,
                        code: 110,
                        desc: 320,
                        stock: 80,
                        vend: 70,
                        prov: 220,
                        sugerido: 90,
                        pedido: 120,
                        action: 110
                      };
                      setPopupColWidths(resetWidths);
                      localStorage.setItem('omega_popup_column_widths_v1', JSON.stringify(resetWidths));
                      addToast('Dimensiones de columnas del buscador popup restablecidas', 'info');
                    }}
                    className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-[11px] rounded-xl transition cursor-pointer shadow-3xs shrink-0 uppercase tracking-wider"
                  >
                    Restablecer Anchos del Popup
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-zinc-200 bg-zinc-50 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => {
                  handleUpdateColumnVisibility(DEFAULT_COLUMN_VISIBILITY);
                  addToast('Visibilidad restablecida a valores predeterminados (Teórico Oculto).', 'info');
                }}
                className="px-4 py-2 bg-zinc-200 hover:bg-zinc-300 text-zinc-700 font-extrabold rounded-xl transition cursor-pointer text-xs"
              >
                Restablecer Predeterminados
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowColVisModal(false);
                  addToast('Configuración de visibilidad guardada correctamente.', 'success');
                }}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl transition shadow-md cursor-pointer text-xs uppercase"
              >
                Guardar y Aplicar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )}
</div>
  );
}
