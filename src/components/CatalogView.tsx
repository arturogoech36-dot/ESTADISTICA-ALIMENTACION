import React, { useState, useMemo } from 'react';
import { Search, Plus, Tag } from 'lucide-react';
import { MASTER_CATALOG } from '../data/masterCatalog';
import { CatalogItem } from '../types';

interface CatalogViewProps {
  onSelectCatalogItem: (item: CatalogItem) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({ onSelectCatalogItem }) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('TODAS');

  const categories = useMemo(() => {
    const set = new Set<string>();
    MASTER_CATALOG.forEach((item) => {
      if (item.categoria) set.add(item.categoria);
    });
    return ['TODAS', ...Array.from(set).sort()];
  }, []);

  const filteredCatalog = useMemo(() => {
    return MASTER_CATALOG.filter((item) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        q === '' ||
        item.producto.toLowerCase().includes(q) ||
        item.formatoSolicitado.toLowerCase().includes(q);

      const matchesCat =
        selectedCategory === 'TODAS' || item.categoria === selectedCategory;

      return matchesSearch && matchesCat;
    });
  }, [search, selectedCategory]);

  return (
    <div className="space-y-6">
      {/* Apple Minimalist Header & Filter Surface */}
      <div className="bg-white dark:bg-[#161617] rounded-3xl p-6 sm:p-8 border border-black/[0.08] dark:border-white/[0.10] space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/[0.08] dark:border-white/[0.10]">
          <div>
            <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
              Catálogo Oficial · Hospital Alto Hospicio
            </p>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              Maestro de Productos y Formatos
            </h2>
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1A6] mt-1.5 max-w-2xl">
              Selecciona cualquier alimento del maestro institucional para registrar una recepción inmediata en Hoja 1.
            </p>
          </div>

          <div className="text-left md:text-right shrink-0">
            <span className="text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
              {filteredCatalog.length}
            </span>
            <span className="text-xs text-[#6E6E73] dark:text-[#86868B] block">productos disponibles</span>
          </div>
        </div>

        {/* Search & Category Select */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar producto o formato..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.06] rounded-xl text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 dark:focus:ring-[#2997FF]/25 transition-all"
            />
          </div>

          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#6E6E73] dark:text-[#A1A1A6] shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-sm font-medium bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.06] rounded-xl px-3.5 py-2.5 text-[#1D1D1F] dark:text-[#F5F5F7] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 cursor-pointer transition-all"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'TODAS' ? 'Todas las categorías' : cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Segmented Category Filter Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                  : 'bg-[#F5F5F7] dark:bg-[#242426] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E]'
              }`}
            >
              {cat === 'TODAS' ? 'Todas' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Crisp 3-Column Minimalist Product Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredCatalog.map((item) => (
          <div
            key={item.id}
            className="apple-card apple-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <p className="text-xs text-[#6E6E73] dark:text-[#86868B] font-mono mb-2">
                {item.codigo} · <span className="font-sans">{item.categoria}</span>
              </p>
              <h3 className="font-semibold text-[15px] tracking-[-0.015em] text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2 leading-snug">
                {item.producto}
              </h3>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-1.5">
                Formato solicitado: <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{item.formatoSolicitado}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectCatalogItem(item)}
              className="w-full py-2.5 px-4 rounded-full bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#0071E3] dark:hover:bg-[#0071E3] text-[#1D1D1F] dark:text-[#F5F5F7] hover:text-white font-medium text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar en Hoja 1</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
