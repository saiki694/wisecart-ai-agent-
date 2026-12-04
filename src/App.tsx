import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bot,
  ChefHat,
  Home,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  Receipt,
  Settings as SettingsIcon,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { api } from './api';
import { BootstrapData, InventoryItem, NavSection } from './types';
import { LogPurchaseModal } from './components/LogPurchaseModal';
import { OverviewPage } from './pages/OverviewPage';
import { AssistantPage } from './pages/AssistantPage';
import { InventoryPage } from './pages/InventoryPage';
import { CookingAIPage } from './pages/CookingAIPage';
import { ShoppingListPage } from './pages/ShoppingListPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { WasteTrackerPage } from './pages/WasteTrackerPage';
import { ReportsPage } from './pages/ReportsPage';
import { HouseholdPage } from './pages/HouseholdPage';
import { SettingsPage } from './pages/SettingsPage';

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'inventory', label: 'Kitchen Inventory', icon: Package },
  { id: 'recipes', label: 'Recipes / Cooking AI', icon: ChefHat },
  { id: 'shopping', label: 'Shopping List', icon: ShoppingCart },
  { id: 'purchases', label: 'Purchases & Prices', icon: Receipt },
  { id: 'waste', label: 'Waste Tracker', icon: Trash2 },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'household', label: 'My Household', icon: Home },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [wastePreselect, setWastePreselect] = useState<InventoryItem | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoadError('');
      const snapshot = await api.bootstrap();
      setData(snapshot);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to WISECART AI database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Preserve any v1 localStorage records seamlessly if present and not yet migrated
  useEffect(() => {
    if (!data) return;
    const migratedFlag = window.localStorage.getItem('wisecart_v2_migrated');
    if (migratedFlag) return;

    try {
      const legacyInv = window.localStorage.getItem('wisecart_inventory');
      const legacyPurchases = window.localStorage.getItem('wisecart_purchases');
      const legacyShopping = window.localStorage.getItem('wisecart_shopping');
      const legacyWaste = window.localStorage.getItem('wisecart_waste');
      const legacyExpenses = window.localStorage.getItem('wisecart_expenses');

      const hasLegacy =
        legacyInv || legacyPurchases || legacyShopping || legacyWaste || legacyExpenses;

      if (hasLegacy) {
        const payload = {
          inventory: legacyInv ? JSON.parse(legacyInv) : [],
          purchases: legacyPurchases ? JSON.parse(legacyPurchases) : [],
          shoppingList: legacyShopping ? JSON.parse(legacyShopping) : [],
          wasteLogs: legacyWaste ? JSON.parse(legacyWaste) : [],
          expenses: legacyExpenses ? JSON.parse(legacyExpenses) : [],
        };
        api
          .restoreBackup(payload, 'merge')
          .then((updated) => {
            setData(updated);
            window.localStorage.setItem('wisecart_v2_migrated', 'true');
          })
          .catch(() => {
            window.localStorage.setItem('wisecart_v2_migrated', 'true');
          });
      } else {
        window.localStorage.setItem('wisecart_v2_migrated', 'true');
      }
    } catch {
      window.localStorage.setItem('wisecart_v2_migrated', 'true');
    }
  }, [data]);

  const navigateTo = (target: NavSection) => {
    setSection(target);
    setMobileMenuOpen(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3F6F4] flex items-center justify-center p-6">
        <div className="bg-white rounded-xl border border-slate-300 p-8 max-w-md w-full text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <h1 className="text-lg font-bold text-slate-950">Loading WISECART AI</h1>
          <p className="text-sm text-slate-800">Connecting to your household grocery intelligence database...</p>
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="min-h-screen bg-[#F3F6F4] flex items-center justify-center p-6">
        <div className="bg-white rounded-xl border border-red-300 p-8 max-w-md w-full text-center space-y-4">
          <h1 className="text-xl font-bold text-red-900">Connection Error</h1>
          <p className="text-sm text-slate-900">{loadError || 'Unable to load application data.'}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadData();
            }}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const activeNavObj = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];

  const handleExportBackup = async () => {
    const backupObj = await api.exportBackup();
    const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wisecart-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen flex bg-[#F3F6F4] text-slate-950">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (Green & Black Brand Identity) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[264px] shrink-0 bg-[#0B110E] text-white flex flex-col border-r border-emerald-950 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigateTo('overview')}
            className="flex items-center gap-3 text-left"
          >
            <img
              src="/src/assets/images/household_profile_avatar_1795714230473.jpg"
              alt="WISECART AI"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-emerald-700/60 shrink-0"
            />
            <div>
              <div className="text-base font-extrabold tracking-tight text-white whitespace-nowrap">
                WISECART AI
              </div>
              <div className="text-xs font-medium text-emerald-300 whitespace-nowrap">
                Household Intelligence
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-emerald-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs text-slate-200 space-y-1">
          <div className="font-semibold text-white truncate">{data.household.name}</div>
          <div className="text-emerald-300 font-mono-tabular">
            {data.household.memberCount} members · Budget {data.household.currencySymbol}
            {data.household.monthlyBudget.toLocaleString()}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-300 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-900 hover:bg-slate-100 border border-slate-300"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              {section !== 'overview' && (
                <button
                  type="button"
                  onClick={() => navigateTo('overview')}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Overview
                </button>
              )}
              {section !== 'overview' && <span className="text-slate-400">/</span>}
              <span className="text-sm sm:text-base font-bold text-slate-950 truncate">
                {activeNavObj.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsPurchaseModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Log a Purchase
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto">
          {section === 'overview' && (
            <OverviewPage
              data={data}
              onNavigate={navigateTo}
              onOpenLogPurchase={() => setIsPurchaseModalOpen(true)}
            />
          )}

          {section === 'assistant' && (
            <AssistantPage
              history={data.assistantHistory}
              aiStatus={data.aiStatus}
              onSendMessage={async (message) => {
                const res = await api.askAssistant(message);
                setData((prev) => (prev ? { ...prev, assistantHistory: res.history } : prev));
              }}
              onClearHistory={async () => {
                await api.clearChatHistory('assistant');
                setData((prev) => (prev ? { ...prev, assistantHistory: [] } : prev));
              }}
            />
          )}

          {section === 'inventory' && (
            <InventoryPage
              inventory={data.inventory}
              currencySymbol={data.household.currencySymbol}
              settings={data.settings}
              onSaveItem={async (item) => {
                const res = await api.saveInventory(item);
                setData((prev) => (prev ? { ...prev, inventory: res.inventory } : prev));
              }}
              onDeleteItem={async (id) => {
                const res = await api.deleteInventory(id);
                setData((prev) => (prev ? { ...prev, inventory: res.inventory } : prev));
              }}
              onAddToShoppingList={async (item) => {
                const res = await api.addShoppingItem({ ...item, source: 'low_stock' });
                setData((prev) => (prev ? { ...prev, shoppingList: res.shoppingList } : prev));
              }}
              onRecordWasteQuick={(item) => {
                setWastePreselect(item);
                navigateTo('waste');
              }}
            />
          )}

          {section === 'recipes' && (
            <CookingAIPage
              household={data.household}
              inventory={data.inventory}
              history={data.cookingHistory}
              savedRecipes={data.savedRecipes}
              aiStatus={data.aiStatus}
              onAskCookingAI={async (payload) => {
                const res = await api.askCookingAI(payload);
                setData((prev) => (prev ? { ...prev, cookingHistory: res.history } : prev));
              }}
              onClearHistory={async () => {
                await api.clearChatHistory('cooking');
                setData((prev) => (prev ? { ...prev, cookingHistory: [] } : prev));
              }}
              onConfirmCooking={async (payload) => {
                const res = await api.confirmCooking(payload);
                setData((prev) =>
                  prev
                    ? { ...prev, inventory: res.inventory, savedRecipes: res.savedRecipes }
                    : prev
                );
                return { message: res.message };
              }}
              onAddMissingToShoppingList={async (recipeTitle, missingItems) => {
                const res = await api.bulkAddMissingToShoppingList(recipeTitle, missingItems);
                setData((prev) => (prev ? { ...prev, shoppingList: res.shoppingList } : prev));
                return { addedNames: res.addedNames, mergedNames: res.mergedNames };
              }}
              onSaveRecipe={async (recipe) => {
                const res = await api.saveRecipe(recipe);
                setData((prev) => (prev ? { ...prev, savedRecipes: res.savedRecipes } : prev));
              }}
              onDeleteSavedRecipe={async (id) => {
                const res = await api.deleteSavedRecipe(id);
                setData((prev) => (prev ? { ...prev, savedRecipes: res.savedRecipes } : prev));
              }}
              onEvaluateIngredients={async (ingredients) => {
                const res = await api.evaluateCookingIngredients(ingredients);
                return res.ingredients;
              }}
            />
          )}

          {section === 'shopping' && (
            <ShoppingListPage
              items={data.shoppingList}
              inventory={data.inventory}
              currencySymbol={data.household.currencySymbol}
              onAddItem={async (payload) => {
                const res = await api.addShoppingItem({ ...payload, source: 'manual' });
                setData((prev) => (prev ? { ...prev, shoppingList: res.shoppingList } : prev));
              }}
              onUpdateItem={async (id, updates) => {
                const res = await api.updateShoppingItem(id, updates);
                setData((prev) => (prev ? { ...prev, shoppingList: res.shoppingList } : prev));
              }}
              onDeleteItem={async (id) => {
                const res = await api.deleteShoppingItem(id);
                setData((prev) => (prev ? { ...prev, shoppingList: res.shoppingList } : prev));
              }}
              onSyncLowStock={async () => {
                const lowItems = data.inventory
                  .filter((i) => i.quantity <= i.minStock)
                  .map((i) => ({
                    name: i.name,
                    quantity: Math.max(1, i.minStock * 2 - i.quantity),
                    unit: i.unit,
                  }));
                if (lowItems.length === 0) return 0;
                const res = await api.bulkAddMissingToShoppingList('Low Stock Replenishment', lowItems);
                setData((prev) => (prev ? { ...prev, shoppingList: res.shoppingList } : prev));
                return lowItems.length;
              }}
            />
          )}

          {section === 'purchases' && (
            <PurchasesPage
              purchases={data.purchases}
              priceComparisons={data.priceComparisons}
              currencySymbol={data.household.currencySymbol}
              onOpenLogPurchase={() => setIsPurchaseModalOpen(true)}
              onDeletePurchase={async (id) => {
                const updated = await api.deletePurchase(id);
                setData((prev) => (prev ? { ...updated, aiStatus: prev.aiStatus } : updated));
              }}
            />
          )}

          {section === 'waste' && (
            <WasteTrackerPage
              wasteLogs={data.wasteLogs}
              inventory={data.inventory}
              currencySymbol={data.household.currencySymbol}
              preselectedInventoryItem={wastePreselect}
              onClearPreselected={() => setWastePreselect(null)}
              onRecordWaste={async (payload) => {
                const updated = await api.recordWaste(payload);
                setData((prev) => (prev ? { ...updated, aiStatus: prev.aiStatus } : updated));
              }}
              onDeleteWaste={async (id) => {
                const res = await api.deleteWaste(id);
                setData((prev) => (prev ? { ...prev, wasteLogs: res.wasteLogs } : prev));
              }}
            />
          )}

          {section === 'reports' && (
            <ReportsPage
              data={data}
              onAddExpense={async (payload) => {
                const res = await api.addExpense(payload);
                setData((prev) => (prev ? { ...prev, expenses: res.expenses } : prev));
              }}
              onDeleteExpense={async (id) => {
                const res = await api.deleteExpense(id);
                setData((prev) => (prev ? { ...prev, expenses: res.expenses } : prev));
              }}
            />
          )}

          {section === 'household' && (
            <HouseholdPage
              household={data.household}
              onSaveHousehold={async (payload) => {
                const res = await api.updateHousehold(payload);
                setData((prev) => (prev ? { ...prev, household: res.household } : prev));
              }}
            />
          )}

          {section === 'settings' && (
            <SettingsPage
              settings={data.settings}
              aiStatus={data.aiStatus}
              onSaveSettings={async (updates) => {
                const res = await api.updateSettings(updates);
                setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
              }}
              onExportBackup={handleExportBackup}
              onRestoreBackup={async (payload, mode) => {
                const updated = await api.restoreBackup(payload, mode);
                setData((prev) => (prev ? { ...updated, aiStatus: prev.aiStatus } : updated));
              }}
            />
          )}
        </main>
      </div>

      {/* Global Log a Purchase Modal (Cancel/X always closes & resets immediately) */}
      <LogPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
        currencySymbol={data.household.currencySymbol}
        settings={data.settings}
        onSubmit={async (payload) => {
          const updated = await api.createPurchase(payload);
          setData((prev) => (prev ? { ...updated, aiStatus: prev.aiStatus } : updated));
        }}
      />
    </div>
  );
}
