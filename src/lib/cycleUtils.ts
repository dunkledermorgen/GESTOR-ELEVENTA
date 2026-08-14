export interface CycleBadgeConfig {
  bg: string;
  badge: string;
  border: string;
  text: string;
  icon: string;
}

export function getCycleBadgeConfig(cycleNum: number): CycleBadgeConfig {
  const c = Math.max(1, Number(cycleNum || 1));
  if (c === 1) {
    return {
      bg: 'bg-emerald-100 text-emerald-950 border-emerald-300',
      badge: 'bg-emerald-600 text-white',
      border: 'border-l-emerald-500',
      text: 'Ciclo 1',
      icon: '🟢'
    };
  }
  if (c === 2) {
    return {
      bg: 'bg-lime-100 text-lime-950 border-lime-300',
      badge: 'bg-lime-600 text-white',
      border: 'border-l-lime-500',
      text: 'Ciclo 2',
      icon: '🟡'
    };
  }
  if (c === 3) {
    return {
      bg: 'bg-amber-100 text-amber-950 border-amber-300',
      badge: 'bg-amber-600 text-white',
      border: 'border-l-amber-500',
      text: 'Ciclo 3',
      icon: '🟧'
    };
  }
  if (c === 4) {
    return {
      bg: 'bg-orange-200 text-orange-950 border-orange-400',
      badge: 'bg-orange-600 text-white',
      border: 'border-l-orange-600',
      text: 'Ciclo 4',
      icon: '🔴'
    };
  }
  return {
    bg: 'bg-rose-900 text-white border-rose-950 animate-pulse font-black',
    badge: 'bg-rose-950 text-white font-black ring-1 ring-rose-400',
    border: 'border-l-rose-800',
    text: `Ciclo ${c}`,
    icon: '🚨'
  };
}
