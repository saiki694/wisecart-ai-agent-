import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus, Plus, Search, Trash2 } from 'lucide-react';
import { PriceComparisonItem, PurchaseRecord } from '../types';

interface PurchasesPageProps {
  purchases: PurchaseRecord[];
  priceComparisons: PriceComparisonItem[];
  currencySymbol: string;
  onOpenLogPurchase: () => void;
  onDeletePurchase: (id: number) => Promise<void>;
}

export function PurchasesPage({
  purchases,
  priceComparisons,
  currencySymbol,
  onOpenLogPurchase,
  onDeletePurchase,
}: PurchasesPageProps) {
  const [search, setSearch] = useState('');
  const [storeFilter, setStoreFilter] = useState('All');

  const stores = ['All', ...Array.from(new Set(purchases.map((p) => p.storeName))).sort()];

  const filteredPurchases = purchases.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.itemName.toLowerCase().includes(q) ||
      p.storeName.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    const matchesStore = storeFilter === 'All' || p.storeName === storeFilter;
    return matchesSearch && matchesStore;
  });

  const filteredComparisons = priceComparisons.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || c.itemName.toLowerCase().includes(q) || c.latestStore.toLowerCase().includes(q);
  });

  const totalSpent = filteredPurchases.reduce((sum, p) => sum + p.totalPrice, 0);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-300 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">Purchases &amp; Price History</h1>
          <p className="text-sm text-slate-800 mt-1">
            Compare historical unit prices across your recorded purchases and track grocery spending by store.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLogPurchase}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          Log a Purchase
        </button>
      </div>

      {/* Search & Store Filter */}
      <div className="bg-white rounded-xl border border-slate-300 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search grocery item or store name..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
          />
        </div>
        <select
          aria-label="Filter by store"
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value)}
          className="px-3.5 py-2.5 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-950"
        >
          {stores.map((s) => (
            <option key={s} value={s}>
              {s === 'All' ? 'All Stores' : s}
            </option>
          ))}
        </select>
      </div>

      {/* Historical Price Comparison Grid */}
      <div className="bg-white rounded-xl border border-slate-300 p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Historical Grocery Price Comparison</h2>
          <p className="text-sm text-slate-700">
            Calculated strictly from your logged purchases (no external or invented market prices).
          </p>
        </div>

        {filteredComparisons.length === 0 ? (
          <p className="text-sm font-medium text-slate-800 py-4">No purchase records match your search.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredComparisons.map((item) => {
              const inc = item.delta > 0;
              const dec = item.delta < 0;
              return (
                <div
                  key={`${item.itemName}-${item.unit}`}
                  className="p-4 rounded-xl border border-slate-300 bg-[#F9FBFA] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-950">{item.itemName}</h3>
                      <p className="text-xs font-medium text-slate-700">
                        Unit: {item.unit} · {item.purchaseCount} purchase(s)
                      </p>
                    </div>
                    {item.previousPrice !== null ? (
                      <span
                        className={`inline-flex items-center gap-1 text-sm font-mono-tabular font-bold ${
                          inc ? 'text-red-700' : dec ? 'text-emerald-800' : 'text-slate-800'
                        }`}
                      >
                        {inc && <ArrowUpRight className="w-4 h-4" />}
                        {dec && <ArrowDownRight className="w-4 h-4" />}
                        {!inc && !dec && <Minus className="w-4 h-4" />}
                        {inc
                          ? `+${currencySymbol}${item.delta}/${item.unit}`
                          : dec
                          ? `-${currencySymbol}${Math.abs(item.delta)}/${item.unit}`
                          : 'Unchanged'}
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-slate-700">Baseline price</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-sm">
                    <div>
                      <div className="text-xs font-semibold text-slate-700">Previous Purchase</div>
                      <div className="font-mono-tabular font-semibold text-slate-900">
                        {item.previousPrice !== null
                          ? `${currencySymbol}${item.previousPrice}/${item.unit}`
                          : '—'}
                      </div>
                      {item.previousDate && (
                        <div className="text-xs font-mono-tabular text-slate-700">{item.previousDate}</div>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-700">Latest Purchase</div>
                      <div className="font-mono-tabular font-bold text-slate-950">
                        {currencySymbol}
                        {item.latestPrice}/{item.unit}
                      </div>
                      <div className="text-xs font-mono-tabular text-slate-700">
                        {item.latestDate} · {item.latestStore}
                      </div>
                    </div>
                  </div>

                  {item.previousPrice !== null && (
                    <div className="text-xs font-semibold pt-1">
                      {inc ? (
                        <span className="text-red-800">
                          Price increased by {currencySymbol}
                          {item.delta}/{item.unit} ({item.percentChange > 0 ? `+${item.percentChange}%` : ''})
                        </span>
                      ) : dec ? (
                        <span className="text-emerald-800">
                          Price decreased by {currencySymbol}
                          {Math.abs(item.delta)}/{item.unit} ({item.percentChange}%)
                        </span>
                      ) : (
                        <span className="text-slate-800">Price stayed the same as last purchase.</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Purchase Ledger Table */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-950">Purchase History Ledger</h2>
          <div className="text-sm font-semibold text-slate-900 font-mono-tabular">
            Showing {filteredPurchases.length} entries · Total: {currencySymbol}
            {totalSpent.toFixed(2)}
          </div>
        </div>

        {filteredPurchases.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-base font-bold text-slate-950">No purchases found</p>
            <p className="text-sm text-slate-700">Log your first grocery purchase to start tracking price history.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F3F6F4] border-b border-slate-300 font-bold text-slate-900">
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Grocery Item</th>
                  <th className="py-3.5 px-4">Store</th>
                  <th className="py-3.5 px-4">Quantity</th>
                  <th className="py-3.5 px-4">Unit Price</th>
                  <th className="py-3.5 px-4">Total Price</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPurchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-mono-tabular text-slate-800">{p.purchaseDate}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-950">{p.itemName}</div>
                      <div className="text-xs text-slate-700">
                        {p.category}
                        {p.notes ? ` · ${p.notes}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{p.storeName}</td>
                    <td className="py-3.5 px-4 font-mono-tabular text-slate-900">
                      {p.quantity} {p.unit}
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular text-slate-900">
                      {currencySymbol}
                      {p.unitPrice.toFixed(2)}/{p.unit}
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular font-bold text-slate-950">
                      {currencySymbol}
                      {p.totalPrice.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeletePurchase(p.id)}
                        aria-label={`Delete purchase ${p.itemName}`}
                        className="p-2 rounded-lg text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
