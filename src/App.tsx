import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { InventoryTable } from './components/InventoryTable';
import { PurchaseOrdersView } from './components/PurchaseOrdersView';
import { DocumentScanner } from './components/DocumentScanner';
import { StatisticsRanking } from './components/StatisticsRanking';
import { CatalogView } from './components/CatalogView';
import { ReportsView } from './components/ReportsView';
import { GoogleSheetsExportModal } from './components/GoogleSheetsExportModal';
import { InventoryItem, CatalogItem } from './types';
import { INITIAL_INVENTORY } from './data/initialInventory';
import { useGoogleSheets } from './lib/useGoogleSheets';

export function App() {
  const [activeTab, setActiveTab] = useState<'inventory' | 'orders' | 'scanner' | 'stats' | 'catalog' | 'reports'>('inventory');
  const [inventory, setInventory] = useState<InventoryItem[]>(INITIAL_INVENTORY);
  const [isLoading, setIsLoading] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('hah_theme_mode');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });

  const googleSheets = useGoogleSheets();

  // Sync Tailwind .dark class and browser theme-color with active theme
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('hah_theme_mode', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#000000' : '#FFFFFF');
    }
  }, [theme]);

  // Load inventory from server API on mount
  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/inventory');
      const data = await res.json();
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        setInventory(data.data);
      }
    } catch (err) {
      console.warn('Usando datos locales iniciales de inventario:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Add items via API + Auto Sync to Google Sheets
  const handleAddItems = async (newItems: Omit<InventoryItem, 'id'>[]) => {
    let createdItems: InventoryItem[] = [];

    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newItems),
      });

      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        createdItems = data.data;
      } else {
        createdItems = newItems.map((it, idx) => ({
          ...it,
          id: `inv-local-${Date.now()}-${idx}`,
          creadoEn: new Date().toISOString(),
        }));
      }
    } catch (err) {
      console.error('Error guardando en API, agregando localmente:', err);
      createdItems = newItems.map((it, idx) => ({
        ...it,
        id: `inv-local-${Date.now()}-${idx}`,
        creadoEn: new Date().toISOString(),
      }));
    }

    setInventory((prev) => {
      const updatedInventory = [...createdItems, ...prev];
      googleSheets.triggerAutoSyncNewItems(createdItems, updatedInventory);
      return updatedInventory;
    });
  };

  // Add single item helper
  const handleAddSingleItem = (item: Omit<InventoryItem, 'id'>) => {
    handleAddItems([item]);
  };

  // Update item via API + Auto Sync to Google Sheets
  const handleUpdateItem = async (id: string, updatedFields: Partial<InventoryItem>) => {
    try {
      await fetch(`/api/inventory/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedFields),
      });
    } catch (err) {
      console.error('Error actualizando ítem en API:', err);
    }

    setInventory((prev) => {
      const nextInventory = prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, ...updatedFields };
        const cant = Number(updated.cantidad) || 0;
        const unit = Number(updated.valorUnitario) || 0;
        updated.valorTotal =
          updatedFields.valorTotal !== undefined && Number(updatedFields.valorTotal) > 0
            ? Number(updatedFields.valorTotal)
            : Math.round(cant * unit);
        return updated;
      });

      googleSheets.triggerAutoSyncFullUpdate(nextInventory);
      return nextInventory;
    });
  };

  // Delete item via API + Auto Sync to Google Sheets
  const handleDeleteItem = async (id: string) => {
    try {
      await fetch(`/api/inventory/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error('Error eliminando ítem de la API:', err);
    }

    setInventory((prev) => {
      const nextInventory = prev.filter((item) => item.id !== id);
      googleSheets.triggerAutoSyncFullUpdate(nextInventory);
      return nextInventory;
    });
  };

  // Select item from catalog view
  const handleSelectCatalogItem = (catalogItem: CatalogItem) => {
    const newItem: Omit<InventoryItem, 'id'> = {
      fecha: new Date().toISOString().split('T')[0],
      tipoDocumento: 'FACTURA',
      numeroDocumento: `DOC-${Math.floor(1000 + Math.random() * 9000)}`,
      proveedor: 'Vix Spa',
      producto: catalogItem.producto,
      unidadMedida: catalogItem.formatoSolicitado || 'unidad',
      cantidad: 10,
      quienRecibe: 'Arturo Gómez Echegoyen (Bodega Tránsito)',
      fechaVencimiento: '',
      valorUnitario: 1200,
      porcentajeIva: 19,
      valorTotal: 14280,
      observaciones: `Registro rápido desde Catálogo (${catalogItem.categoria || 'Alimentos'})`,
      creadoEn: new Date().toISOString(),
    };

    handleAddItems([newItem]);
    setActiveTab('inventory');
  };

  // Clear all items handler for clean state testing
  const handleClearAllItems = async () => {
    try {
      await fetch('/api/inventory/clear-all', { method: 'POST' });
    } catch (err) {
      console.error('Error vaciando servidor:', err);
    }
    setInventory([]);
    googleSheets.triggerAutoSyncFullUpdate([]);
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#000000] text-[#1D1D1F] dark:text-[#F5F5F7] font-sans flex flex-col antialiased transition-colors duration-200 selection:bg-[#0071E3]/15 dark:selection:bg-[#2997FF]/25 selection:text-[#0071E3] dark:selection:text-[#2997FF]">
      {/* App Navigation & Summary Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        inventory={inventory}
        onOpenExportModal={() => setIsExportModalOpen(true)}
        googleSheets={googleSheets}
        theme={theme}
        onChangeTheme={setTheme}
      />

      {/* Main Content Body */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {activeTab === 'inventory' && (
          <InventoryTable
            inventory={inventory}
            onAddItem={handleAddSingleItem}
            onUpdateItem={handleUpdateItem}
            onDeleteItem={handleDeleteItem}
            onExportExcel={() => setIsExportModalOpen(true)}
            onClearAll={handleClearAllItems}
            onNavigateToOrders={() => setActiveTab('orders')}
          />
        )}

        {activeTab === 'orders' && (
          <PurchaseOrdersView
            inventory={inventory}
            onAddItems={handleAddItems}
            onUpdateItem={handleUpdateItem}
            onDeleteItem={handleDeleteItem}
            onNavigateToScanner={() => setActiveTab('scanner')}
            onNavigateToInventory={() => setActiveTab('inventory')}
          />
        )}

        {activeTab === 'scanner' && (
          <DocumentScanner
            onSaveItems={handleAddItems}
            onNavigateToTable={() => setActiveTab('inventory')}
            onNavigateToOrders={() => setActiveTab('orders')}
            existingOrders={inventory.filter(i => i.tipoDocumento === 'ORDEN_COMPRA' || Boolean(i.numeroOrdenCompra))}
          />
        )}

        {activeTab === 'stats' && (
          <StatisticsRanking inventory={inventory} theme={theme} />
        )}

        {activeTab === 'catalog' && (
          <CatalogView onSelectCatalogItem={handleSelectCatalogItem} />
        )}

        {activeTab === 'reports' && (
          <ReportsView inventory={inventory} googleSheets={googleSheets} />
        )}
      </main>

      {/* Google Sheets Modal */}
      <GoogleSheetsExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        inventory={inventory}
        googleSheets={googleSheets}
      />

      {/* Minimalist Apple-Inspired Footer */}
      <footer className="bg-[#F5F5F7] dark:bg-[#000000] text-[#6E6E73] dark:text-[#86868B] border-t border-black/[0.08] dark:border-white/[0.10] text-xs py-6 px-4 sm:px-6 lg:px-8 mt-auto print:hidden transition-colors">
        <div className="w-full max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
            Unidad de Alimentación HAH &copy; {new Date().getFullYear()}
          </span>
          <span className="text-[#6E6E73] dark:text-[#86868B]">
            Servicio de Salud Tarapacá · Hospital Alto Hospicio · Responsable: Arturo Gómez Echegoyen
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
