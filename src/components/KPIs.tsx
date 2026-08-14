import React from 'react';
import { RowData, UserAccount } from '../types';
import { 
  TrendingUp, 
  ShoppingCart, 
  Package, 
  Globe, 
  CheckCircle, 
  Clock, 
  ThumbsUp, 
  DollarSign, 
  AlertCircle, 
  Activity 
} from 'lucide-react';

interface KPIsProps {
  rows: RowData[];
  ventasSize: number;
  isCycleCalculated: boolean;
  currentUser: UserAccount | null;
  pendingTotalMoney: number;
  pendingCount: number;
  className?: string;
}

export default function KPIs({ rows, ventasSize, isCycleCalculated, currentUser, pendingTotalMoney, pendingCount, className }: KPIsProps) {
  const currentRows = rows.filter(r => r.currentCycle);
  const cartRows = isCycleCalculated ? rows.filter(r => Number(r.pedido || 0) > 0 && !!r.cartConfirmed) : [];
  const piezas = cartRows.reduce((s, r) => s + Number(r.pedido || 0), 0);
  
  const estimatedUnitCost = (cost: number, provPrice?: number) => Number(provPrice || cost || 0) * 1.06;
  const totalPedido = cartRows.reduce((s, r) => s + (Number(r.pedido || 0) * estimatedUnitCost(r.cost, r.provPrice)), 0);
  
  const conProveedor = rows.filter(r => r.prov > 0).length;
  const llegoMercancia = currentRows.filter(r => r.llego).length;
  const manualResponsable = rows.filter(r => r.currentCycle && r.goodInventory).length;
  
  const totalCompromiso = totalPedido + pendingTotalMoney;

  const moneyFormat = (val: number) => {
    return val.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
  };

  const cards: Array<{ title: string; value: string | number; subtitle: string; icon: React.ReactNode; bg: string; textStyle: string; adminOnly?: boolean }> = [
    {
      title: 'Ventas Reales',
      value: ventasSize || currentRows.filter(r => !r.noVenta && r.vend > 0).length,
      subtitle: 'Códigos con venta',
      icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />,
      bg: 'border-slate-200 hover:border-slate-300 shadow-3xs hover:bg-slate-50/10',
      textStyle: 'text-slate-800'
    },
    {
      title: 'Carrito Confirmado',
      value: cartRows.length,
      subtitle: 'Modelos en pedido',
      icon: <ShoppingCart className="w-3.5 h-3.5 text-indigo-600" />,
      bg: 'border-slate-200 hover:border-slate-300 shadow-3xs hover:bg-slate-50/10',
      textStyle: 'text-slate-800 font-black'
    },
    {
      title: 'Piezas Carrito',
      value: piezas,
      subtitle: 'Unidades totales',
      icon: <Package className="w-3.5 h-3.5 text-violet-600" />,
      bg: 'border-slate-200 hover:border-slate-300 shadow-3xs hover:bg-slate-50/10',
      textStyle: 'text-slate-800'
    },
    {
      title: 'Con Proveedor',
      value: conProveedor,
      subtitle: 'En JSON local/online',
      icon: <Globe className="w-3.5 h-3.5 text-blue-600" />,
      bg: 'border-slate-200 hover:border-slate-300 shadow-3xs hover:bg-slate-50/10',
      textStyle: 'text-slate-800'
    },
    {
      title: 'Pendientes Activos',
      value: pendingCount,
      subtitle: 'En tránsito',
      icon: <Clock className="w-3.5 h-3.5 text-slate-600" />,
      bg: 'border-slate-200 hover:border-slate-300 shadow-3xs hover:bg-slate-50/10',
      textStyle: 'text-slate-800'
    },
    {
      title: 'Pedido Actual ($)',
      value: moneyFormat(totalPedido),
      subtitle: 'Costo total estimado',
      icon: <DollarSign className="w-3.5 h-3.5 text-slate-600" />,
      bg: 'border-slate-200 hover:border-slate-300 shadow-3xs hover:bg-slate-50/10',
      textStyle: 'text-indigo-600 font-extrabold'
    },
    {
      title: 'Pendiente ($)',
      value: moneyFormat(pendingTotalMoney),
      subtitle: 'Ya comprometido',
      icon: <Activity className="w-3.5 h-3.5 text-slate-600" />,
      bg: 'border-slate-200 hover:border-slate-300 shadow-3xs hover:bg-slate-50/10',
      textStyle: 'text-slate-800'
    },
    {
      title: 'Compromiso Total',
      value: moneyFormat(totalCompromiso),
      subtitle: 'Actual + Pendiente',
      icon: <AlertCircle className="w-3.5 h-3.5 text-slate-600" />,
      bg: 'border-slate-200 hover:border-slate-300 shadow-3xs hover:bg-slate-50/10',
      textStyle: 'text-indigo-600 font-black'
    }
  ];

  return (
    <div className={className || "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-8 gap-1.5 mb-4"}>
      {cards.map((card, idx) => {
        if (card.adminOnly && currentUser?.role !== 'admin') return null;
        return (
          <div 
            key={idx} 
            className={`bg-white rounded-lg p-1.5 border transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-between ${card.bg}`}
          >
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[8.5px] font-extrabold text-slate-400 uppercase tracking-wider leading-none">
                {card.title}
              </span>
              <div className="shrink-0 p-0.5 rounded bg-slate-50">
                {card.icon}
              </div>
            </div>
            <div>
              <b className={`text-xs md:text-xs font-black tracking-tight ${card.textStyle} block truncate`}>
                {card.value}
              </b>
              <span className="text-[8px] font-bold text-slate-400 block mt-0.5 leading-none">
                {card.subtitle}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
