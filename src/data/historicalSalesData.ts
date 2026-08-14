export interface HistoricalSalesRecord {
  code: string;
  desc: string;
  qty: number;
  price?: number;
  cost?: number;
  importe?: number;
  dept?: string;
  semana: number;
  year: number; // 2024 or 2025
  farmacia: string; // e.g. MORELOS, IMPULSORA, MUZQUIZ, PALOMAS, SAN MARTIN, VERGEL, NEZA
}

export interface WeeklyComparison {
  semana: number;
  sales2024: number;
  sales2025: number;
  total2024: number;
  total2025: number;
}

import { saveToDB, getFromDB } from '../lib/db';

const STORAGE_KEY_HISTORICAL = 'omega_v19_historical_sales_2024_2025';

let inMemoryHistoricalSales: HistoricalSalesRecord[] | null = null;
let inMemoryIndexedSalesMap: Map<string, HistoricalSalesRecord[]> | null = null;

function buildIndexedSalesMap(records: HistoricalSalesRecord[]): Map<string, HistoricalSalesRecord[]> {
  const map = new Map<string, HistoricalSalesRecord[]>();
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const norm = normCode(r.code);
    if (!norm) continue;
    let list = map.get(norm);
    if (!list) {
      list = [];
      map.set(norm, list);
    }
    list.push(r);
  }
  return map;
}

const customRecordsIndexCache = new WeakMap<HistoricalSalesRecord[], Map<string, HistoricalSalesRecord[]>>();

export function getRecordsForCode(code: string, customRecords?: HistoricalSalesRecord[]): HistoricalSalesRecord[] {
  const norm = normCode(code);
  if (!norm) return [];
  if (customRecords && customRecords.length > 0) {
    if (customRecords === inMemoryHistoricalSales && inMemoryIndexedSalesMap) {
      return inMemoryIndexedSalesMap.get(norm) || [];
    }
    let cached = customRecordsIndexCache.get(customRecords);
    if (!cached) {
      cached = buildIndexedSalesMap(customRecords);
      customRecordsIndexCache.set(customRecords, cached);
    }
    return cached.get(norm) || [];
  }
  const all = getStoredHistoricalSales();
  if (inMemoryIndexedSalesMap) {
    return inMemoryIndexedSalesMap.get(norm) || [];
  }
  inMemoryIndexedSalesMap = buildIndexedSalesMap(all);
  return inMemoryIndexedSalesMap.get(norm) || [];
}

// Default list of 7 pharmacies
export const DEFAULT_FARMACIAS_LIST = [
  'MORELOS',
  'IMPULSORA',
  'MUZQUIZ',
  'PALOMAS',
  'SAN MARTIN',
  'VERGEL',
  'NEZA'
];

/**
 * Load stored sales records from memory / localStorage synchronously
 */
export function getStoredHistoricalSales(): HistoricalSalesRecord[] {
  if (inMemoryHistoricalSales !== null) {
    return inMemoryHistoricalSales;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HISTORICAL);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    inMemoryHistoricalSales = parsed;
    inMemoryIndexedSalesMap = buildIndexedSalesMap(parsed);
    return parsed;
  } catch (e) {
    return [];
  }
}

/**
 * Load stored sales records asynchronously from IndexedDB
 */
export async function loadStoredHistoricalSalesAsync(): Promise<HistoricalSalesRecord[]> {
  try {
    const dbData = await getFromDB<HistoricalSalesRecord[]>(STORAGE_KEY_HISTORICAL);
    if (dbData && Array.isArray(dbData) && dbData.length > 0) {
      inMemoryHistoricalSales = dbData;
      inMemoryIndexedSalesMap = buildIndexedSalesMap(dbData);
      return dbData;
    }
  } catch (e) {
    console.warn('Could not load historical sales from IndexedDB:', e);
  }
  return getStoredHistoricalSales();
}

/**
 * Save historical sales records to IndexedDB and memory cache (safely bypassing localStorage quota)
 */
export function saveHistoricalSales(records: HistoricalSalesRecord[]): void {
  inMemoryHistoricalSales = records;
  inMemoryIndexedSalesMap = buildIndexedSalesMap(records);
  // Save to IndexedDB asynchronously (handles large quota effortlessly)
  saveToDB(STORAGE_KEY_HISTORICAL, records).catch(e => {
    console.error('Failed to save historical sales to IndexedDB:', e);
  });

  // Attempt localStorage backup for small datasets, ignore QuotaExceededError silently
  try {
    // Only attempt localStorage if small enough
    if (records.length < 2000) {
      localStorage.setItem(STORAGE_KEY_HISTORICAL, JSON.stringify(records));
    }
  } catch (e) {
    // QuotaExceededError is safely ignored since data is persisted in IndexedDB and memory
  }
}

/**
 * Map week (1..52) to Quarter (1..4)
 */
export function weekToQuarter(semana: number): number {
  if (semana <= 13) return 1;
  if (semana <= 26) return 2;
  if (semana <= 39) return 3;
  return 4;
}

/**
 * Map week (1..52) to Month (1..12)
 */
export function weekToMonth(semana: number): number {
  if (semana <= 4) return 1;
  if (semana <= 8) return 2;
  if (semana <= 13) return 3;
  if (semana <= 17) return 4;
  if (semana <= 21) return 5;
  if (semana <= 26) return 6;
  if (semana <= 30) return 7;
  if (semana <= 35) return 8;
  if (semana <= 39) return 9;
  if (semana <= 43) return 10;
  if (semana <= 48) return 11;
  return 12;
}

export function getMonthName(m: number): string {
  const names = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  return names[m - 1] || `Mes ${m}`;
}

export function getQuarterName(q: number): string {
  const names = ['Trimestre 1 (Ene-Mar)', 'Trimestre 2 (Abr-Jun)', 'Trimestre 3 (Jul-Sep)', 'Trimestre 4 (Oct-Dic)'];
  return names[q - 1] || `Trimestre ${q}`;
}

export interface SmartDemandPrediction {
  velocityType: 'ESPORADICA_RARA' | 'ROTACION_BAJA' | 'ALTA_ROTACION' | 'SUPER_VENTA' | 'SIN_VENTAS';
  totalSales2024: number;
  totalSales2025: number;
  totalSales2026: number;
  totalAllYears: number;
  avgAnnual: number;
  weeklyRunRate: number; // average weekly pieces
  currentQuarterSales: number;
  currentQuarterNum: number;
  seasonalMultiplier: number;
  suggestedQty: number; // Smart suggested order quantity
  isSporadic: boolean;
  isFastMover: boolean;
  hasData: boolean;
  pzs10Days: number;
  pzs20Days: number;
  pzs30Days: number;
  pzs365Days: number;
  sugerido2: number;
  abcSucursal: string;
  rankSucursal: number | string;
  dailyRate: number;
  pzs7Days: number;
  diasStock: number;
  eggYellowBadgeText: string;
  adminDiagnostic: {
    badgeText: string;
    badgeColor: string;
    title: string;
    detail: string;
    annualSummary: string;
    actionRecommendation: string;
    seasonalNotes: string;
  };
  auxiliarGuidance: {
    badgeLabel: string;
    badgeClass: string;
    tooltip: string;
    simpleInstruction: string;
  };
}

// Highly optimized cached branch rank map
let cachedRankBranch = '';
let cachedRankRecordsRef: HistoricalSalesRecord[] | null = null;
let cachedRankMap = new Map<string, number>();

export function getBranchRankMap(activeBranch: string, records: HistoricalSalesRecord[]): Map<string, number> {
  if (!records || records.length === 0) {
    return new Map<string, number>();
  }
  const branchKey = (activeBranch || 'TODOS').toUpperCase().trim();
  if (cachedRankBranch === branchKey && cachedRankRecordsRef === records && cachedRankMap.size > 0) {
    return cachedRankMap;
  }

  const codeTotals = new Map<string, number>();
  const filterByBranch = branchKey !== 'TODOS' && branchKey !== 'TODAS' && branchKey !== '';

  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (filterByBranch) {
      const farm = r.farmacia.toUpperCase().trim();
      if (!farm.includes(branchKey) && !branchKey.includes(farm)) continue;
    }
    const cNorm = normCode(r.code);
    if (!cNorm) continue;
    codeTotals.set(cNorm, (codeTotals.get(cNorm) || 0) + (Number(r.qty) || 0));
  }

  const sortedCodes = Array.from(codeTotals.entries()).sort((a, b) => b[1] - a[1]);
  const resultMap = new Map<string, number>();
  for (let i = 0; i < sortedCodes.length; i++) {
    resultMap.set(sortedCodes[i][0], i + 1);
  }

  cachedRankBranch = branchKey;
  cachedRankRecordsRef = records;
  cachedRankMap = resultMap;
  return resultMap;
}

/**
 * Intelligent Sales Analytics & Demand Prediction Engine
 * Calculates demand predictions taking into account multi-year historical sales (2024, 2025, 2026),
 * weekly/quarterly patterns, sporadic sales filters, and role-based insights.
 */
export function calculateSmartDemandPrediction(
  code: string,
  currentStock: number = 0,
  branch: string = 'TODOS',
  records?: HistoricalSalesRecord[]
): SmartDemandPrediction {
  const norm = normCode(code);
  const codeRecords = getRecordsForCode(code, records);
  const activeBranch = branch.toUpperCase().trim();

  // Filter records matching farmacia
  const matched = codeRecords.filter(r => {
    if (activeBranch === 'TODOS' || activeBranch === 'TODAS' || !activeBranch) return true;
    return r.farmacia.toUpperCase().trim().includes(activeBranch) || activeBranch.includes(r.farmacia.toUpperCase().trim());
  });

  let s2024 = 0;
  let s2025 = 0;
  let s2026 = 0;

  // Calculate current calendar week and quarter
  const now = new Date();
  const currentYear = now.getFullYear();
  const startOfYear = new Date(currentYear, 0, 1);
  const pastDaysOfYear = (now.getTime() - startOfYear.getTime()) / 86400000;
  const currentWeek = Math.max(1, Math.min(52, Math.ceil((pastDaysOfYear + startOfYear.getDay() + 1) / 7)));
  const currentQuarterNum = weekToQuarter(currentWeek);

  let currentQuarterSales = 0;

  matched.forEach(r => {
    const q = Number(r.qty) || 0;
    if (r.year === 2024) s2024 += q;
    else if (r.year === 2025) s2025 += q;
    else if (r.year >= 2026) s2026 += q;

    if (weekToQuarter(r.semana) === currentQuarterNum) {
      currentQuarterSales += q;
    }
  });

  const totalAllYears = s2024 + s2025 + s2026;
  // The dataset covers 2024 and 2025 (104 weeks = 2 years minimum)
  const yearsWithData = Math.max(2, (s2024 > 0 ? 1 : 0) + (s2025 > 0 ? 1 : 0) + (s2026 > 0 ? 1 : 0));
  const avgAnnual = Number((totalAllYears / yearsWithData).toFixed(1));
  const avgMonthly = Number((totalAllYears / (yearsWithData * 12)).toFixed(2));
  const dailyRate = totalAllYears / (yearsWithData * 365);
  const weeklyRunRate = Number((avgAnnual / 52).toFixed(2));

  const pzs10Days = Math.ceil(dailyRate * 10);
  const pzs20Days = Math.ceil(dailyRate * 20);
  const pzs30Days = Math.ceil(avgMonthly);
  const pzs365Days = Math.ceil(avgAnnual);
  const sugerido2 = Math.max(0, pzs10Days - currentStock);

  const pzs7Days = Number((dailyRate * 7).toFixed(1));
  const roundedPzs7Days = Math.round(pzs7Days);

  let diasStock = 0;
  if (currentStock === 0) {
    diasStock = 0;
  } else if (dailyRate > 0) {
    diasStock = Number((currentStock / dailyRate).toFixed(1));
  } else {
    diasStock = 999;
  }

  let eggYellowBadgeText = '';
  if (currentStock === 0) {
    eggYellowBadgeText = `0pz/7d`;
  } else if (dailyRate > 0) {
    eggYellowBadgeText = `${roundedPzs7Days}pz/7d`;
  } else {
    eggYellowBadgeText = `0pz/7d`;
  }

  // ABC Classification
  let abcSucursal = 'C - baja rotacion';
  if (avgAnnual > 50 || avgMonthly >= 4) abcSucursal = 'A - alta rotacion';
  else if (avgAnnual >= 20 || avgMonthly >= 1.5) abcSucursal = 'B - media rotacion';
  else if (avgAnnual >= 3) abcSucursal = 'C - baja rotacion';
  else if (avgAnnual > 0) abcSucursal = 'D - esporadico';
  else abcSucursal = 'E - sin ventas';

  // Branch Rank (O(1) lookup via memoized map)
  const allRecords = records || getStoredHistoricalSales();
  const currentNorm = normCode(code);
  const rankMap = getBranchRankMap(activeBranch, allRecords);
  const rankSucursal = currentNorm && rankMap.has(currentNorm) ? rankMap.get(currentNorm)! : '-';

  // Velocity type classification
  let velocityType: SmartDemandPrediction['velocityType'] = 'SIN_VENTAS';
  if (totalAllYears === 0) {
    velocityType = 'SIN_VENTAS';
  } else if (avgAnnual <= 5) {
    velocityType = 'ESPORADICA_RARA';
  } else if (avgAnnual <= 50) {
    velocityType = 'ROTACION_BAJA';
  } else if (avgAnnual <= 250) {
    velocityType = 'ALTA_ROTACION';
  } else {
    velocityType = 'SUPER_VENTA';
  }

  // Seasonal Multiplier check (Compare current quarter sales rate vs average)
  let seasonalMultiplier = 1.0;
  if (totalAllYears > 10 && currentQuarterSales > 0) {
    const expectedQuarterAvg = (totalAllYears / (yearsWithData * 4));
    if (expectedQuarterAvg > 0) {
      const ratio = currentQuarterSales / expectedQuarterAvg;
      if (ratio > 1.25) {
        seasonalMultiplier = 1.25; // Seasonal spike in current quarter!
      } else if (ratio < 0.75) {
        seasonalMultiplier = 0.85; // Off-season
      }
    }
  }

  // Target Stock & Smart Suggested Qty Calculation
  let suggestedQty = 0;
  const isSporadic = velocityType === 'ESPORADICA_RARA';
  const isFastMover = velocityType === 'ALTA_ROTACION' || velocityType === 'SUPER_VENTA';

  if (velocityType === 'SIN_VENTAS') {
    suggestedQty = 0;
  } else if (velocityType === 'ESPORADICA_RARA') {
    // Sporadic / rare item (1-5 pz/year):
    // DO NOT OVERSTOCK! If stock > 0, suggest 0. If stock === 0, suggest 1 piece max.
    suggestedQty = currentStock > 0 ? 0 : 1;
  } else if (velocityType === 'ROTACION_BAJA') {
    // 6-50 pz/year (~1-4/month). Cobertura objetivo: 2 semanas
    const targetStock = Math.max(1, Math.ceil(weeklyRunRate * 2 * seasonalMultiplier));
    suggestedQty = Math.max(0, targetStock - currentStock);
  } else if (velocityType === 'ALTA_ROTACION') {
    // 51-250 pz/year (~1-5/week). Cobertura objetivo: 2.5 semanas
    const targetStock = Math.ceil(weeklyRunRate * 2.5 * seasonalMultiplier);
    suggestedQty = Math.max(0, targetStock - currentStock);
  } else {
    // SUPER_VENTA (>250 pz/year). Cobertura objetivo: 3 semanas
    const targetStock = Math.ceil(weeklyRunRate * 3.0 * seasonalMultiplier);
    suggestedQty = Math.max(0, targetStock - currentStock);
  }

  // Build Diagnostic objects for Admin vs Auxiliar
  let adminDiagBadge = 'bg-slate-100 text-slate-700 border-slate-200';
  let adminBadgeText = 'SIN HISTORIAL';
  let adminTitle = 'Sin datos de ventas registradas';
  let adminDetail = 'No hay registros históricos de ventas en el archivo cargado.';
  let adminAction = 'Evaluar pedido manualmente segun requerimiento del cliente.';
  let auxBadgeLabel = '⛔ Sin Movimiento';
  let auxBadgeClass = 'bg-slate-100 text-slate-600 border-slate-200';
  let auxTooltip = 'Producto sin registro de ventas históricas.';
  let auxSimpleInstruction = 'No pedir salvo requerimiento explícito del cliente.';

  if (velocityType === 'ESPORADICA_RARA') {
    adminDiagBadge = 'bg-amber-500/15 text-amber-800 border-amber-300 font-black';
    adminBadgeText = `VENTA ESPORÁDICA (${avgAnnual} pz/año)`;
    adminTitle = `Venta Esporádica o Rara (${avgAnnual} pz/año)`;
    adminDetail = `El producto solo registra ${totalAllYears} pz vendidas en los últimos años (Promedio: ${weeklyRunRate} pz/semana).`;
    adminAction = currentStock > 0 
      ? `Stock actual (${currentStock} pz) suficiente. Sugerido ajustado a 0 para evitar capital inmovilizado.`
      : `Stock agotado. Sugerido acotado a 1 pz como máximo bajo demanda.`;

    auxBadgeLabel = '⚠️ Venta Esporádica';
    auxBadgeClass = 'bg-amber-100 text-amber-800 border-amber-300 font-bold';
    auxTooltip = `Venta muy rara (${avgAnnual} pz/año). Evitar sobreinventario.`;
    auxSimpleInstruction = currentStock > 0 ? 'Stock suficiente. No pedir más.' : 'Pedir máximo 1 pz (Bajo demanda)';
  } else if (velocityType === 'ROTACION_BAJA') {
    adminDiagBadge = 'bg-blue-500/15 text-blue-800 border-blue-300 font-bold';
    adminBadgeText = `ROTACIÓN MODERADA (${avgAnnual} pz/año)`;
    adminTitle = `Rotación Baja a Moderada (${avgAnnual} pz/año)`;
    adminDetail = `Ventas anuales: 2024: ${s2024} | 2025: ${s2025} | 2026: ${s2026}. Ritmo: ${weeklyRunRate} pz/semana.`;
    adminAction = `Mantener cobertura ligera de 1-2 semanas. Sugerido calculado: ${suggestedQty} pz.`;

    auxBadgeLabel = '🔹 Rotación Baja';
    auxBadgeClass = 'bg-blue-50 text-blue-700 border-blue-200 font-bold';
    auxTooltip = `Rotación baja: ${avgAnnual} pz/año (${weeklyRunRate} pz/sem).`;
    auxSimpleInstruction = `Sugerido de reposición: ${suggestedQty} pz.`;
  } else if (velocityType === 'ALTA_ROTACION') {
    adminDiagBadge = 'bg-emerald-500/15 text-emerald-800 border-emerald-300 font-black';
    adminBadgeText = `ALTA ROTACIÓN 🔥 (${avgAnnual} pz/año)`;
    adminTitle = `Producto de Alta Rotación / Fast Mover (${avgAnnual} pz/año)`;
    adminDetail = `Demanda activa: ~${weeklyRunRate} pz/semana. Histórico: 2024: ${s2024} | 2025: ${s2025} | 2026: ${s2026}.`;
    adminAction = `Asegurar stock de seguridad continuo. Sugerido recomendado: ${suggestedQty} pz.`;

    auxBadgeLabel = '🔥 Alta Rotación';
    auxBadgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300 font-black';
    auxTooltip = `Alta demanda (${avgAnnual} pz/año). Prioridad de inventario.`;
    auxSimpleInstruction = `Asegurar abasto. Sugerido: ${suggestedQty} pz.`;
  } else if (velocityType === 'SUPER_VENTA') {
    adminDiagBadge = 'bg-rose-500 text-white border-rose-600 font-black animate-pulse';
    adminBadgeText = `🚀 SÚPER VENTA (${avgAnnual} pz/año)`;
    adminTitle = `🚀 Súper Venta Ultra Rápida (${avgAnnual} pz/año)`;
    adminDetail = `Desplazamiento alto: ~${weeklyRunRate} pz/semana. Ventas totales acumuladas: ${totalAllYears} pz.`;
    adminAction = `Mantener inventario prioritario de 3 semanas. Sugerido urgente: ${suggestedQty} pz.`;

    auxBadgeLabel = '🚀 Súper Venta';
    auxBadgeClass = 'bg-rose-100 text-rose-800 border-rose-300 font-black';
    auxTooltip = `Súper Venta (>250 pz/año). Evitar que se agote.`;
    auxSimpleInstruction = `Abasto prioritario urgente. Sugerido: ${suggestedQty} pz.`;
  }

  const seasonalNotes = seasonalMultiplier > 1.0 
    ? `📈 Pico estacional en Trimestre ${currentQuarterNum} (+${Math.round((seasonalMultiplier - 1)*100)}% incremento vs promedio)`
    : seasonalMultiplier < 1.0 
    ? `📉 Temporada baja relativa en Trimestre ${currentQuarterNum}`
    : `Ritmo constante en Trimestre ${currentQuarterNum}`;

  return {
    velocityType,
    totalSales2024: s2024,
    totalSales2025: s2025,
    totalSales2026: s2026,
    totalAllYears,
    avgAnnual,
    weeklyRunRate,
    currentQuarterSales,
    currentQuarterNum,
    seasonalMultiplier,
    suggestedQty,
    isSporadic,
    isFastMover,
    hasData: matched.length > 0,
    pzs10Days,
    pzs20Days,
    pzs30Days,
    pzs365Days,
    sugerido2,
    abcSucursal,
    rankSucursal,
    dailyRate,
    pzs7Days,
    diasStock,
    eggYellowBadgeText,
    adminDiagnostic: {
      badgeText: adminBadgeText,
      badgeColor: adminDiagBadge,
      title: adminTitle,
      detail: adminDetail,
      annualSummary: `2024: ${s2024} pz | 2025: ${s2025} pz | 2026: ${s2026} pz`,
      actionRecommendation: adminAction,
      seasonalNotes
    },
    auxiliarGuidance: {
      badgeLabel: auxBadgeLabel,
      badgeClass: auxBadgeClass,
      tooltip: auxTooltip,
      simpleInstruction: auxSimpleInstruction
    }
  };
}

/**
 * Merge new records into existing dataset without duplicating
 */
export function mergeHistoricalRecords(
  existing: HistoricalSalesRecord[],
  incoming: HistoricalSalesRecord[]
): { merged: HistoricalSalesRecord[]; addedCount: number; updatedCount: number } {
  const map = new Map<string, HistoricalSalesRecord>();

  existing.forEach(r => {
    const key = `${normCode(r.code)}_${r.semana}_${r.year}_${r.farmacia.toUpperCase().trim()}`;
    map.set(key, { ...r });
  });

  let addedCount = 0;
  let updatedCount = 0;

  incoming.forEach(r => {
    const key = `${normCode(r.code)}_${r.semana}_${r.year}_${r.farmacia.toUpperCase().trim()}`;
    if (map.has(key)) {
      updatedCount++;
    } else {
      addedCount++;
    }
    map.set(key, { ...r });
  });

  return {
    merged: Array.from(map.values()),
    addedCount,
    updatedCount
  };
}

/**
 * Group records by Year-Quarter (e.g. "2025-Q1")
 */
export function groupRecordsByQuarter(records: HistoricalSalesRecord[]) {
  const byQuarter = new Map<string, HistoricalSalesRecord[]>();
  records.forEach(r => {
    const q = weekToQuarter(r.semana);
    const groupKey = `${r.year}-Q${q}`;
    if (!byQuarter.has(groupKey)) byQuarter.set(groupKey, []);
    byQuarter.get(groupKey)!.push(r);
  });
  return byQuarter;
}

/**
 * Group records by Year (e.g. "2024", "2025")
 */
export function groupRecordsByYear(records: HistoricalSalesRecord[]) {
  const byYear = new Map<string, HistoricalSalesRecord[]>();
  records.forEach(r => {
    const groupKey = `${r.year}`;
    if (!byYear.has(groupKey)) byYear.set(groupKey, []);
    byYear.get(groupKey)!.push(r);
  });
  return byYear;
}

/**
 * Group records by Year-Month or Year-Month-Farmacia for JSON file creation
 */
export function groupRecordsForJSONExport(records: HistoricalSalesRecord[]) {
  const byMonth = new Map<string, HistoricalSalesRecord[]>();

  records.forEach(r => {
    const m = weekToMonth(r.semana);
    const mStr = String(m).padStart(2, '0');
    const groupKey = `${r.year}-${mStr}`; // e.g. "2025-01"

    if (!byMonth.has(groupKey)) {
      byMonth.set(groupKey, []);
    }
    byMonth.get(groupKey)!.push(r);
  });

  return byMonth;
}

const STORAGE_KEY_GITHUB_URLS = 'omega_v19_github_historical_urls';

export interface SavedGithubUrl {
  id: string;
  label: string;
  url: string;
  autoSync?: boolean;
}

export function normalizeGithubRawUrl(url: string): string {
  if (!url) return '';
  let trimmed = url.trim();
  // Transform github.com/user/repo/blob/branch/path -> raw.githubusercontent.com/user/repo/branch/path
  if (trimmed.includes('github.com/') && trimmed.includes('/blob/')) {
    trimmed = trimmed
      .replace('https://github.com/', 'https://raw.githubusercontent.com/')
      .replace('http://github.com/', 'https://raw.githubusercontent.com/')
      .replace('/blob/', '/');
  }
  return trimmed;
}

export function generateStandardGithubMapping2024to2030(): SavedGithubUrl[] {
  const result: SavedGithubUrl[] = [];
  const years = [2024, 2025, 2026, 2027, 2028, 2029, 2030];

  for (const year of years) {
    for (let q = 1; q <= 4; q++) {
      result.push({
        id: `omega_${year}_q${q}`,
        label: `${year} - Trimestre ${q} (Q${q})`,
        url: `https://raw.githubusercontent.com/dunkledermorgen/omega-data/main/ventas_historico_${year}-Q${q}.json`,
        autoSync: true
      });
    }
  }
  return result;
}

export function getSavedGithubUrls(): SavedGithubUrl[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GITHUB_URLS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Error reading saved github urls:', e);
  }
  // Default: Return full 2024-2030 quarterly mapping for dunkledermorgen/omega-data
  return generateStandardGithubMapping2024to2030();
}

export function saveGithubUrls(urls: SavedGithubUrl[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_GITHUB_URLS, JSON.stringify(urls));
  } catch (e) {
    console.error('Error saving github urls:', e);
  }
}

/**
 * Automatically or manually sync quarterly sales JSON files (2024-2030) from GitHub repository
 */
export async function syncSalesOnline(silent: boolean = true): Promise<{ totalLoaded: number; successCount: number; records: HistoricalSalesRecord[] }> {
  const saved = getSavedGithubUrls();
  const validUrls = saved.filter(u => u.url && u.url.trim().startsWith('http'));
  let allFetchedRecords: HistoricalSalesRecord[] = [];
  let successCount = 0;

  for (const item of validUrls) {
    try {
      const rawUrl = normalizeGithubRawUrl(item.url.trim());
      const res = await fetch(rawUrl, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = await res.json();
      const list: HistoricalSalesRecord[] = Array.isArray(data) ? data : (data.records || []);
      if (list.length > 0) {
        allFetchedRecords = [...allFetchedRecords, ...list];
        successCount++;
      }
    } catch (e) {
      // ignore individual failures
    }
  }

  if (allFetchedRecords.length > 0) {
    const existing = getStoredHistoricalSales();
    const { merged } = mergeHistoricalRecords(existing, allFetchedRecords);
    saveHistoricalSales(merged);
    return { totalLoaded: merged.length, successCount, records: merged };
  }

  const current = getStoredHistoricalSales();
  return { totalLoaded: current.length, successCount: 0, records: current };
}

export function normCode(code: any): string {
  if (!code) return '';
  return String(code).trim().toUpperCase();
}

/**
 * Get weekly sales comparison for a specific product and farmacia
 */
export function getProductHistoricalBenchmark(
  code: string,
  farmacia: string,
  records?: HistoricalSalesRecord[]
): {
  byWeek: WeeklyComparison[];
  total2024: number;
  total2025: number;
  avgWeekly2024: number;
  avgWeekly2025: number;
  recommendedQty: number;
  hasData: boolean;
} {
  const norm = normCode(code);
  const codeRecords = getRecordsForCode(code, records);
  const activeBranch = farmacia.toUpperCase().trim();

  // Filter records matching farmacia
  const matched = codeRecords.filter(r => {
    if (activeBranch === 'TODOS' || activeBranch === 'TODAS') return true;
    return r.farmacia.toUpperCase().trim().includes(activeBranch) || activeBranch.includes(r.farmacia.toUpperCase().trim());
  });

  const weekMap = new Map<number, { s2024: number; s2025: number }>();

  let total2024 = 0;
  let total2025 = 0;

  matched.forEach(r => {
    const sem = Number(r.semana) || 1;
    if (!weekMap.has(sem)) {
      weekMap.set(sem, { s2024: 0, s2025: 0 });
    }
    const entry = weekMap.get(sem)!;
    if (r.year === 2024) {
      entry.s2024 += r.qty;
      total2024 += r.qty;
    } else if (r.year === 2025) {
      entry.s2025 += r.qty;
      total2025 += r.qty;
    }
  });

  const byWeek: WeeklyComparison[] = [];
  const weeks = Array.from(weekMap.keys()).sort((a, b) => a - b);
  weeks.forEach(w => {
    const val = weekMap.get(w)!;
    byWeek.push({
      semana: w,
      sales2024: val.s2024,
      sales2025: val.s2025,
      total2024: val.s2024,
      total2025: val.s2025
    });
  });

  const weeksCount2024 = weeks.filter(w => weekMap.get(w)!.s2024 > 0).length || 1;
  const weeksCount2025 = weeks.filter(w => weekMap.get(w)!.s2025 > 0).length || 1;

  const avgWeekly2024 = total2024 > 0 ? Number((total2024 / weeksCount2024).toFixed(1)) : 0;
  const avgWeekly2025 = total2025 > 0 ? Number((total2025 / weeksCount2025).toFixed(1)) : 0;

  // Recommended quantity based on 2025 trend or 2024 baseline
  const recommendedQty = Math.max(Math.ceil(avgWeekly2025 > 0 ? avgWeekly2025 : avgWeekly2024), 0);

  return {
    byWeek,
    total2024,
    total2025,
    avgWeekly2024,
    avgWeekly2025,
    recommendedQty,
    hasData: matched.length > 0
  };
}
