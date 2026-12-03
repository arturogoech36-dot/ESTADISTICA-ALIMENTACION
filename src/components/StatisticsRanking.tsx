import React, { useMemo, useState } from 'react';
import {
  BarChart2,
  PieChart as PieIcon,
  Award,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  CartesianGrid,
  Legend,
} from 'recharts';
import { InventoryItem } from '../types';

interface StatisticsRankingProps {
  inventory: InventoryItem[];
  theme?: 'dark' | 'light';
}

interface FoodRankingEntry {
  producto: string;
  totalCantidad: number;
  totalValor: number;
  frecuencia: number;
  unidadMedidaMediana: string;
  quienRecibePrincipal: string;
  ultimaFecha: string;
}

export const StatisticsRanking: React.FC<StatisticsRankingProps> = ({
  inventory,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const [rankingMetric, setRankingMetric] = useState<'cantidad' | 'valor'>('cantidad');
  const [limitTop, setLimitTop] = useState<number>(10);

  // Group inventory records by food product (from physical receptions in Hoja 1)
  const foodRankingData: FoodRankingEntry[] = useMemo(() => {
    const map = new Map<
      string,
      {
        totalCantidad: number;
        totalValor: number;
        frecuencia: number;
        unidades: Map<string, number>;
        receptores: Map<string, number>;
        fechas: string[];
      }
    >();

    const recepciones = inventory.filter((item) => item.tipoDocumento !== 'ORDEN_COMPRA');

    recepciones.forEach((item) => {
      const name = item.producto.trim();
      if (!name) return;

      if (!map.has(name)) {
        map.set(name, {
          totalCantidad: 0,
          totalValor: 0,
          frecuencia: 0,
          unidades: new Map(),
          receptores: new Map(),
          fechas: [],
        });
      }

      const entry = map.get(name)!;
      entry.totalCantidad += Number(item.cantidad) || 0;
      entry.totalValor += Number(item.valorTotal) || 0;
      entry.frecuencia += 1;

      if (item.unidadMedida) {
        entry.unidades.set(item.unidadMedida, (entry.unidades.get(item.unidadMedida) || 0) + 1);
      }
      if (item.quienRecibe) {
        entry.receptores.set(item.quienRecibe, (entry.receptores.get(item.quienRecibe) || 0) + 1);
      }
      if (item.fecha) {
        entry.fechas.push(item.fecha);
      }
    });

    const result: FoodRankingEntry[] = [];

    map.forEach((val, key) => {
      let topUnit = 'unidad';
      let maxUnitCount = 0;
      val.unidades.forEach((count, u) => {
        if (count > maxUnitCount) {
          maxUnitCount = count;
          topUnit = u;
        }
      });

      let topReceiver = 'Vix Spa';
      let maxRecCount = 0;
      val.receptores.forEach((count, r) => {
        if (count > maxRecCount) {
          maxRecCount = count;
          topReceiver = r;
        }
      });

      val.fechas.sort().reverse();
      const lastDate = val.fechas[0] || '';

      result.push({
        producto: key,
        totalCantidad: val.totalCantidad,
        totalValor: val.totalValor,
        frecuencia: val.frecuencia,
        unidadMedidaMediana: topUnit,
        quienRecibePrincipal: topReceiver,
        ultimaFecha: lastDate,
      });
    });

    if (rankingMetric === 'cantidad') {
      result.sort((a, b) => b.totalCantidad - a.totalCantidad);
    } else {
      result.sort((a, b) => b.totalValor - a.totalValor);
    }

    return result;
  }, [inventory, rankingMetric]);

  // Top N for Bar Chart
  const chartTopData = useMemo(() => {
    return foodRankingData.slice(0, limitTop).map((item) => ({
      name: item.producto.length > 20 ? item.producto.substring(0, 18) + '...' : item.producto,
      fullName: item.producto,
      cantidad: item.totalCantidad,
      valor: item.totalValor,
      frecuencia: item.frecuencia,
    }));
  }, [foodRankingData, limitTop]);

  // Document Type Distribution Data (Adapts to Light & Dark Apple High-Contrast Palette)
  const docTypeData = useMemo(() => {
    const map = { FACTURA: 0, GUIA: 0, ORDEN_COMPRA: 0 };
    inventory.forEach((item) => {
      if (item.tipoDocumento === 'FACTURA') map.FACTURA += item.valorTotal || 0;
      else if (item.tipoDocumento === 'GUIA') map.GUIA += item.valorTotal || 0;
      else if (item.tipoDocumento === 'ORDEN_COMPRA') map.ORDEN_COMPRA += item.valorTotal || 0;
    });

    return [
      { name: 'Facturas', value: map.FACTURA, color: isDark ? '#F5F5F7' : '#1D1D1F' },
      { name: 'Guías Despacho', value: map.GUIA, color: isDark ? '#2997FF' : '#0071E3' },
      { name: 'Órdenes Compra', value: map.ORDEN_COMPRA, color: '#6E6E73' },
    ];
  }, [inventory, isDark]);

  // Receiver Distribution
  const receiverData = useMemo(() => {
    const map = new Map<string, number>();
    inventory.forEach((item) => {
      const r = item.quienRecibe || 'Otros';
      map.set(r, (map.get(r) || 0) + (item.valorTotal || 0));
    });

    const list: { name: string; value: number }[] = [];
    map.forEach((val, key) => list.push({ name: key, value: val }));
    return list.sort((a, b) => b.value - a.value);
  }, [inventory]);

  const top1Product = foodRankingData[0];
  const top2Product = foodRankingData[1];
  const top3Product = foodRankingData[2];

  // Refined Apple-toned chart palette tailored to Dark & Light Mode
  const BAR_COLORS = isDark
    ? [
        '#F5F5F7',
        '#2997FF',
        '#A1A1A6',
        '#30D158',
        '#6E6E73',
        '#64D2FF',
        '#8E8E93',
        '#5E5CE6',
        '#D1D1D6',
        '#48484A',
      ]
    : [
        '#1D1D1F',
        '#0071E3',
        '#424245',
        '#34C759',
        '#6E6E73',
        '#0077ED',
        '#86868B',
        '#5E5CE6',
        '#A1A1A6',
        '#3A3A3C',
      ];

  const gridStroke = isDark ? 'rgba(255,255,255,0.08)' : '#E5E5EA';
  const axisTickColor = isDark ? '#A1A1A6' : '#6E6E73';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#242426',
        color: '#F5F5F7',
        border: '1px solid rgba(255,255,255,0.14)',
        borderRadius: '14px',
        fontSize: '12px',
        padding: '10px 14px',
        boxShadow: '0 16px 36px rgba(0,0,0,0.55)',
      }
    : {
        backgroundColor: '#1D1D1F',
        color: '#FFFFFF',
        border: 'none',
        borderRadius: '14px',
        fontSize: '12px',
        padding: '10px 14px',
        boxShadow: '0 12px 30px rgba(0,0,0,0.18)',
      };

  return (
    <div className="space-y-6">
      {/* Header & Top 3 Podium */}
      <div className="bg-white dark:bg-[#161617] rounded-3xl p-6 sm:p-8 border border-black/[0.08] dark:border-white/[0.10] space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/[0.08] dark:border-white/[0.10]">
          <div>
            <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
              Analítica de Consumo · Recepciones Físicas (Hoja 1)
            </p>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              Ranking Estadístico de Alimentos
            </h2>
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1A6] mt-1.5">
              Consumo consolidado por volumen de unidades y montos ejecutados en CLP.
            </p>
          </div>

          {/* Apple Segmented Control */}
          <div className="inline-flex items-center p-1 rounded-full bg-[#F5F5F7] dark:bg-[#242426] border border-black/[0.06] dark:border-white/[0.08] self-start md:self-auto">
            <button
              type="button"
              onClick={() => setRankingMetric('cantidad')}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                rankingMetric === 'cantidad'
                  ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
              }`}
            >
              Por Cantidad
            </button>
            <button
              type="button"
              onClick={() => setRankingMetric('valor')}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                rankingMetric === 'valor'
                  ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
              }`}
            >
              Por Valor (CLP)
            </button>
          </div>
        </div>

        {/* High-Contrast Apple Podium Top 3 */}
        {foodRankingData.length >= 3 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* #1 Winner — Inverted High-Contrast Focal Card */}
            <div className="bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-2xl p-6 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-1.5 text-white/70 dark:text-[#6E6E73] text-xs font-medium">
                  <Award className="w-4 h-4 text-white dark:text-[#1D1D1F]" />
                  <span>Mayor Consumo</span>
                </div>
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white dark:bg-[#1D1D1F] text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold text-xs tabular-nums">
                  1
                </span>
              </div>
              <div>
                <h3 className="font-semibold text-lg tracking-[-0.02em] text-white dark:text-[#1D1D1F] line-clamp-1">
                  {top1Product.producto}
                </h3>
                <p className="text-xs text-white/60 dark:text-[#6E6E73] mt-0.5">
                  {top1Product.unidadMedidaMediana}
                </p>
              </div>
              <div className="pt-4 border-t border-white/15 dark:border-black/[0.12] flex items-end justify-between text-xs">
                <div>
                  <span className="text-white/60 dark:text-[#6E6E73] block">Total Recibido</span>
                  <span className="font-semibold text-white dark:text-[#1D1D1F] text-xl tracking-[-0.02em] tabular-nums">
                    {top1Product.totalCantidad.toLocaleString('es-CL')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-white/60 dark:text-[#6E6E73] block">Invertido</span>
                  <span className="font-medium text-white dark:text-[#1D1D1F] tabular-nums text-sm">
                    ${top1Product.totalValor.toLocaleString('es-CL')}
                  </span>
                </div>
              </div>
            </div>

            {/* #2 Winner — Apple Grouped Surface */}
            <div className="bg-[#F5F5F7] dark:bg-[#242426] rounded-2xl p-6 border border-black/[0.06] dark:border-white/[0.10] flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-1.5 text-[#6E6E73] dark:text-[#A1A1A6] text-xs font-medium">
                  <Award className="w-4 h-4 text-[#1D1D1F] dark:text-[#F5F5F7]" />
                  <span>Segundo Lugar</span>
                </div>
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#1D1D1F] dark:bg-[#3A3A3C] text-white dark:text-[#F5F5F7] font-semibold text-xs tabular-nums">
                  2
                </span>
              </div>
              <div>
                <h3 className="font-semibold text-lg tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-1">
                  {top2Product.producto}
                </h3>
                <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
                  {top2Product.unidadMedidaMediana}
                </p>
              </div>
              <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.10] flex items-end justify-between text-xs">
                <div>
                  <span className="text-[#6E6E73] dark:text-[#A1A1A6] block">Total Recibido</span>
                  <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xl tracking-[-0.02em] tabular-nums">
                    {top2Product.totalCantidad.toLocaleString('es-CL')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[#6E6E73] dark:text-[#A1A1A6] block">Invertido</span>
                  <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums text-sm">
                    ${top2Product.totalValor.toLocaleString('es-CL')}
                  </span>
                </div>
              </div>
            </div>

            {/* #3 Winner — Subtle Hairline Surface */}
            <div className="bg-white dark:bg-[#1C1C1E] rounded-2xl p-6 border border-black/[0.08] dark:border-white/[0.10] flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-1.5 text-[#6E6E73] dark:text-[#A1A1A6] text-xs font-medium">
                  <Award className="w-4 h-4 text-[#6E6E73] dark:text-[#86868B]" />
                  <span>Tercer Lugar</span>
                </div>
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] border border-black/[0.08] dark:border-white/[0.10] font-semibold text-xs tabular-nums">
                  3
                </span>
              </div>
              <div>
                <h3 className="font-semibold text-lg tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-1">
                  {top3Product.producto}
                </h3>
                <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
                  {top3Product.unidadMedidaMediana}
                </p>
              </div>
              <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.10] flex items-end justify-between text-xs">
                <div>
                  <span className="text-[#6E6E73] dark:text-[#A1A1A6] block">Total Recibido</span>
                  <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xl tracking-[-0.02em] tabular-nums">
                    {top3Product.totalCantidad.toLocaleString('es-CL')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[#6E6E73] dark:text-[#A1A1A6] block">Invertido</span>
                  <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums text-sm">
                    ${top3Product.totalValor.toLocaleString('es-CL')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Visual Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Ranking Bar Chart */}
        <div className="lg:col-span-8 bg-white dark:bg-[#161617] rounded-3xl p-6 sm:p-7 border border-black/[0.08] dark:border-white/[0.10] space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] text-base flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
              <span>Comparativa de Principales Alimentos</span>
            </h3>
            <select
              value={limitTop}
              onChange={(e) => setLimitTop(Number(e.target.value))}
              className="text-xs bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.08] rounded-xl px-3 py-1.5 font-medium text-[#1D1D1F] dark:text-[#F5F5F7] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none cursor-pointer"
            >
              <option value={5}>Top 5</option>
              <option value={10}>Top 10</option>
              <option value={15}>Top 15</option>
            </select>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartTopData} margin={{ top: 10, right: 10, left: -16, bottom: 44 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="name"
                  angle={-30}
                  textAnchor="end"
                  interval={0}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.03)' }}
                  formatter={(val: any) => [
                    rankingMetric === 'cantidad'
                      ? `${Number(val).toLocaleString('es-CL')} unidades`
                      : `$${Number(val).toLocaleString('es-CL')} CLP`,
                    rankingMetric === 'cantidad' ? 'Cantidad Recibida' : 'Valor Total',
                  ]}
                  labelFormatter={(lbl, items) => {
                    if (items && items[0]) {
                      return items[0].payload.fullName;
                    }
                    return lbl;
                  }}
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: '#F5F5F7' }}
                  labelStyle={{ color: '#A1A1A6', marginBottom: '4px', fontWeight: 500 }}
                />
                <Bar dataKey={rankingMetric === 'cantidad' ? 'cantidad' : 'valor'} radius={[8, 8, 0, 0]}>
                  {chartTopData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={BAR_COLORS[index % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Document Type & Receiver Distribution */}
        <div className="lg:col-span-4 bg-white dark:bg-[#161617] rounded-3xl p-6 sm:p-7 border border-black/[0.08] dark:border-white/[0.10] space-y-6">
          <div>
            <h3 className="font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] text-sm flex items-center gap-2 mb-3">
              <PieIcon className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
              <span>Inversión por Tipo de Documento</span>
            </h3>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={docTypeData}
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={3}
                    dataKey="value"
                    stroke={isDark ? '#161617' : '#FFFFFF'}
                    strokeWidth={2}
                  >
                    {docTypeData.map((entry, index) => (
                      <Cell key={`pie-cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [`$${Number(val).toLocaleString('es-CL')} CLP`, 'Monto']}
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: '#F5F5F7' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', color: axisTickColor }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="pt-5 border-t border-black/[0.08] dark:border-white/[0.10]">
            <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs mb-3">
              Distribución por Receptor
            </h4>
            <div className="space-y-2 text-xs">
              {receiverData.map((rec, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 bg-[#F5F5F7] dark:bg-[#242426] px-3 py-2.5 rounded-xl"
                >
                  <span className="font-medium text-[#6E6E73] dark:text-[#A1A1A6] truncate">{rec.name}</span>
                  <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums shrink-0">
                    ${rec.value.toLocaleString('es-CL')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Full Detailed Ranking Table */}
      <div className="bg-white dark:bg-[#161617] rounded-3xl border border-black/[0.08] dark:border-white/[0.10] overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-black/[0.08] dark:border-white/[0.10] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] text-base">
              Tabla Completa de Ranking Estadístico
            </h3>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
              Consolidado de alimentos recibidos ordenados por mayor demanda.
            </p>
          </div>
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
            {foodRankingData.length} alimentos registrados
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F5F7] dark:bg-[#1D1D1F] text-[#6E6E73] dark:text-[#A1A1A6] font-semibold border-b border-black/[0.08] dark:border-white/[0.10] text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3.5 w-14 text-center">Pos</th>
                <th className="px-4 py-3.5 min-w-[200px]">Producto / Alimento</th>
                <th className="px-4 py-3.5 min-w-[130px]">Formato / Unidad</th>
                <th className="px-4 py-3.5 text-right">Cantidad Total</th>
                <th className="px-4 py-3.5 text-center">Frecuencia</th>
                <th className="px-4 py-3.5 min-w-[150px]">Receptor Principal</th>
                <th className="px-4 py-3.5 text-right min-w-[120px]">Valor Total</th>
                <th className="px-4 py-3.5 text-center">Última Recepción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] bg-white dark:bg-[#161617]">
              {foodRankingData.map((item, idx) => (
                <tr key={idx} className="hover:bg-[#F5F5F7]/70 dark:hover:bg-white/[0.04] transition-colors">
                  <td className="px-4 py-3.5 text-center tabular-nums">
                    {idx < 3 ? (
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-semibold text-xs ${
                          idx === 0
                            ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                            : idx === 1
                            ? 'bg-[#6E6E73] dark:bg-[#48484A] text-white'
                            : 'bg-[#E8E8ED] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    ) : (
                      <span className="text-[#86868B] font-medium">{idx + 1}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{item.producto}</td>
                  <td className="px-4 py-3.5 text-[#6E6E73] dark:text-[#A1A1A6]">{item.unidadMedidaMediana}</td>
                  <td className="px-4 py-3.5 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-right tabular-nums">
                    {item.totalCantidad.toLocaleString('es-CL')}
                  </td>
                  <td className="px-4 py-3.5 text-center text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
                    {item.frecuencia} {item.frecuencia === 1 ? 'vez' : 'veces'}
                  </td>
                  <td className="px-4 py-3.5 text-[#6E6E73] dark:text-[#A1A1A6]">{item.quienRecibePrincipal}</td>
                  <td className="px-4 py-3.5 font-semibold text-[#0071E3] dark:text-[#2997FF] text-right tabular-nums">
                    ${item.totalValor.toLocaleString('es-CL')}
                  </td>
                  <td className="px-4 py-3.5 text-center text-[#6E6E73] dark:text-[#A1A1A6] font-mono whitespace-nowrap tabular-nums">
                    {item.ultimaFecha || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
