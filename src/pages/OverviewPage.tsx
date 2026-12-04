import React from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  ChefHat,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { BootstrapData, NavSection } from '../types';
import { HorizontalBarChart, VerticalTrendChart } from '../components/Charts';

interface OverviewPageProps {
  data: BootstrapData;
  onNavigate: (section: NavSection) => void;
  onOpenLogPurchase: () => void;
}

export function OverviewPage({ data, onNavigate, onOpenLogPurchase }: OverviewPageProps) {
  const { household, inventory, purchases, priceComparisons, shoppingList, wasteLogs, expenses, settings } = data;
  const cur = household.currencySymbol;
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  // Expenses calculations
  const monthlyExpenses = expenses.filter((e) => e.expenseDate.startsWith(currentMonth));
  const monthlySpend = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);
  const grocerySpend = monthlyExpenses
    .filter((e) => e.category.toLowerCase().includes('grocer'))
    .reduce((sum, e) => sum + e.amount, 0);
  const budgetRatio = household.monthlyBudget > 0 ? Math.min(100, (monthlySpend / household.monthlyBudget) * 100) : 0;

  // Inventory alerts
  const warnDays = settings.expiryWarningDays || 4;
  const warnLimit = new Date();
  warnLimit.setDate(warnLimit.getDate() + warnDays);
  const warnLimitStr = warnLimit.toISOString().slice(0, 10);

  const lowStockItems = inventory.filter((i) => i.quantity <= i.minStock);
  const expiredItems = inventory.filter((i) => i.expiryDate && i.expiryDate < today && i.quantity > 0);
  const expiringSoonItems = inventory.filter(
    (i) => i.expiryDate && i.expiryDate >= today && i.expiryDate <= warnLimitStr && i.quantity > 0
  );

  // Shopping list pending
  const pendingShopping = shoppingList.filter((s) => !s.purchased);
  const shoppingEstimate = pendingShopping.reduce((sum, s) => sum + s.estimatedTotal, 0);

  // Waste loss
  const totalWasteLoss = wasteLogs.reduce((sum, w) => sum + w.estimatedLoss, 0);

  // Category expense breakdown
  const catTotals = new Map<string, number>();
  for (const e of monthlyExpenses) {
    catTotals.set(e.category, (catTotals.get(e.category) || 0) + e.amount);
  }
  const categoryChartData = Array.from(catTotals.entries())
    .map(([label, value], idx) => ({
      label,
      value,
      color: ['#15803D', '#0F172A', '#047857', '#334155', '#0D9488'][idx % 5],
    }))
    .sort((a, b) => b.value - a.value);

  // Recent 7 days spending trend
  const dailyTrend: { label: string; value: number }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' });
    const daySum = expenses
      .filter((e) => e.expenseDate === iso)
      .reduce((sum, e) => sum + e.amount, 0);
    dailyTrend.push({ label, value: daySum });
  }

  const priceChanges = priceComparisons.filter((p) => p.previousPrice !== null).slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="bg-white rounded-xl border border-slate-300 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">{household.name} Overview</h1>
          <p className="text-base text-slate-800 mt-1">
            {household.memberCount} family members · Monthly budget {cur}
            {household.monthlyBudget.toLocaleString()} · {inventory.length} stocked pantry items
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenLogPurchase}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Log a Purchase
          </button>
          <button
            type="button"
            onClick={() => onNavigate('recipes')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B110E] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <ChefHat className="w-4 h-4 text-emerald-400" />
            Open Cooking AI
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Bot className="w-4 h-4 text-emerald-700" />
            Ask AI Assistant
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-300 p-5">
          <div className="text-sm font-semibold text-slate-700">Monthly Spending</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-950 font-mono-tabular">
              {cur}
              {monthlySpend.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
            <span className="text-sm font-semibold text-emerald-800 font-mono-tabular">
              {Math.round(budgetRatio)}% of budget
            </span>
          </div>
          <div className="mt-3 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full rounded-full ${budgetRatio > 95 ? 'bg-red-600' : 'bg-emerald-700'}`}
              style={{ width: `${budgetRatio}%` }}
            />
          </div>
          <p className="mt-2.5 text-sm text-slate-800">
            Groceries: <span className="font-mono-tabular font-semibold">{cur}{grocerySpend.toFixed(0)}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="text-left bg-white rounded-xl border border-slate-300 p-5 hover:border-emerald-700 transition-colors"
        >
          <div className="text-sm font-semibold text-slate-700">Kitchen Stock Alerts</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-950 font-mono-tabular">
              {lowStockItems.length + expiredItems.length + expiringSoonItems.length}
            </span>
            <span className="text-sm font-semibold text-amber-800">Needs attention</span>
          </div>
          <p className="mt-3 text-sm text-slate-800">
            {lowStockItems.length} low stock · {expiringSoonItems.length} expiring soon · {expiredItems.length} expired
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('shopping')}
          className="text-left bg-white rounded-xl border border-slate-300 p-5 hover:border-emerald-700 transition-colors"
        >
          <div className="text-sm font-semibold text-slate-700">Shopping List Pending</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-950 font-mono-tabular">{pendingShopping.length} items</span>
            <span className="text-sm font-mono-tabular font-semibold text-slate-900">
              Est. {cur}
              {shoppingEstimate.toFixed(0)}
            </span>
          </div>
          <p className="mt-3 text-sm text-slate-800 inline-flex items-center gap-1.5">
            <ShoppingCart className="w-4 h-4 text-emerald-700" />
            Manage checklist & quantities
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('waste')}
          className="text-left bg-white rounded-xl border border-slate-300 p-5 hover:border-emerald-700 transition-colors"
        >
          <div className="text-sm font-semibold text-slate-700">Recorded Food Waste</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-950 font-mono-tabular">
              {cur}
              {totalWasteLoss.toFixed(0)}
            </span>
            <span className="text-sm font-semibold text-slate-800 font-mono-tabular">{wasteLogs.length} logs</span>
          </div>
          <p className="mt-3 text-sm text-slate-800 inline-flex items-center gap-1.5">
            <Trash2 className="w-4 h-4 text-red-700" />
            Track spoiled items & savings tips
          </p>
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-300 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-950">This Month by Category</h2>
              <p className="text-sm text-slate-700">Actual household expenses recorded in database</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-sm font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2"
            >
              View Reports
            </button>
          </div>
          <HorizontalBarChart data={categoryChartData} currencySymbol={cur} />
        </div>

        <div className="bg-white rounded-xl border border-slate-300 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-950">7-Day Spending Activity</h2>
              <p className="text-sm text-slate-700">Daily grocery & household outlays</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('purchases')}
              className="text-sm font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2"
            >
              All Purchases
            </button>
          </div>
          <VerticalTrendChart data={dailyTrend} currencySymbol={cur} />
        </div>
      </div>

      {/* Bottom Split: Alerts & Price Changes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Inventory Alerts */}
        <div className="bg-white rounded-xl border border-slate-300 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-950">Freshness & Stock Watchlist</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-sm font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2"
            >
              Open Inventory
            </button>
          </div>

          {expiredItems.length === 0 && expiringSoonItems.length === 0 && lowStockItems.length === 0 ? (
            <p className="text-sm font-medium text-slate-800 py-4">
              All kitchen inventory items are well stocked and within safe freshness dates.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {expiredItems.map((item) => (
                <div key={`exp-${item.id}`} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-950">{item.name}</div>
                    <div className="text-sm text-red-800 font-medium inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Expired on {item.expiryDate} · {item.storageLocation}
                    </div>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-slate-900">
                    {item.quantity} {item.unit}
                  </span>
                </div>
              ))}
              {expiringSoonItems.map((item) => (
                <div key={`soon-${item.id}`} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-950">{item.name}</div>
                    <div className="text-sm text-amber-900 font-medium">
                      Expiring soon ({item.expiryDate}) · Cook or use promptly
                    </div>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-slate-900">
                    {item.quantity} {item.unit}
                  </span>
                </div>
              ))}
              {lowStockItems.slice(0, 4).map((item) => (
                <div key={`low-${item.id}`} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-950">{item.name}</div>
                    <div className="text-sm text-slate-800">
                      Low stock (Min {item.minStock} {item.unit}) · {item.category}
                    </div>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-slate-900">
                    {item.quantity} {item.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Grocery Price History Highlights */}
        <div className="bg-white rounded-xl border border-slate-300 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-950">Recent Grocery Price Changes</h2>
            <button
              type="button"
              onClick={() => onNavigate('purchases')}
              className="text-sm font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2"
            >
              Price History
            </button>
          </div>

          {priceChanges.length === 0 ? (
            <p className="text-sm font-medium text-slate-800 py-4">
              Log at least two purchases of the same grocery item to see historical price comparisons.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {priceChanges.map((item) => {
                const increased = item.delta > 0;
                const decreased = item.delta < 0;
                return (
                  <div
                    key={`${item.itemName}-${item.unit}`}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-950">{item.itemName}</div>
                      <div className="text-sm text-slate-800">
                        Prev {cur}
                        {item.previousPrice}/{item.unit} · Latest {cur}
                        {item.latestPrice}/{item.unit} ({item.latestStore})
                      </div>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1 text-sm font-mono-tabular font-bold shrink-0 ${
                        increased ? 'text-red-700' : decreased ? 'text-emerald-800' : 'text-slate-800'
                      }`}
                    >
                      {increased && <ArrowUpRight className="w-4 h-4" />}
                      {decreased && <ArrowDownRight className="w-4 h-4" />}
                      {increased ? `+${cur}${item.delta}` : decreased ? `-${cur}${Math.abs(item.delta)}` : 'No change'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between text-sm text-slate-800">
            <span>Total logged purchases: {purchases.length}</span>
            <button
              type="button"
              onClick={onOpenLogPurchase}
              className="font-semibold text-emerald-800 hover:text-emerald-950"
            >
              + Log New Purchase
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
