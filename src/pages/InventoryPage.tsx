import React, { useEffect, useState } from 'react';
import { AlertTriangle, Edit3, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { AppSettings, InventoryItem } from '../types';
import { Modal } from '../components/Modal';

interface InventoryPageProps {
  inventory: InventoryItem[];
  currencySymbol: string;
  settings: AppSettings;
  onSaveItem: (item: Partial<InventoryItem> & { id?: number }) => Promise<void>;
  onDeleteItem: (id: number) => Promise<void>;
  onAddToShoppingList: (item: { name: string; category: string; quantity: number; unit: string; estimatedUnitPrice: number }) => Promise<void>;
  onRecordWasteQuick: (item: InventoryItem) => void;
}

const CATEGORIES = [
  'All',
  'Vegetables',
  'Fruits',
  'Grains & Staples',
  'Dairy & Protein',
  'Oils & Condiments',
  'Spices & Seasoning',
  'Bakery',
  'Beverages',
  'Pantry',
];

const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'dozen', 'pack', 'bunch', 'bottle'];
const LOCATIONS = ['Refrigerator', 'Freezer', 'Dry Pantry', 'Pantry Basket', 'Spice Rack', 'Countertop', 'Pantry'];

const blankForm = () => ({
  name: '',
  category: 'Vegetables',
  quantity: '',
  unit: 'pcs',
  minStock: '1',
  storageLocation: 'Refrigerator',
  purchaseDate: new Date().toISOString().slice(0, 10),
  expiryDate: '',
  unitPrice: '',
  notes: '',
});

export function InventoryPage({
  inventory,
  currencySymbol,
  settings,
  onSaveItem,
  onDeleteItem,
  onAddToShoppingList,
  onRecordWasteQuick,
}: InventoryPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'low' | 'expiring' | 'expired'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState(blankForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const warnLimit = new Date();
  warnLimit.setDate(warnLimit.getDate() + (settings.expiryWarningDays || 4));
  const warnLimitStr = warnLimit.toISOString().slice(0, 10);

  useEffect(() => {
    if (!isModalOpen) {
      setEditingItem(null);
      setForm(blankForm());
      setFormErrors({});
      setIsSubmitting(false);
    }
  }, [isModalOpen]);

  const openAddModal = () => {
    setEditingItem(null);
    setForm(blankForm());
    setFormErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setForm({
      name: item.name,
      category: item.category,
      quantity: String(item.quantity),
      unit: item.unit,
      minStock: String(item.minStock),
      storageLocation: item.storageLocation,
      purchaseDate: item.purchaseDate,
      expiryDate: item.expiryDate,
      unitPrice: String(item.unitPrice),
      notes: item.notes,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errs: Record<string, string> = {};
    const qty = Number(form.quantity);
    const minStock = Number(form.minStock);
    const unitPrice = form.unitPrice === '' ? 0 : Number(form.unitPrice);

    if (!form.name.trim()) errs.name = 'Item name is required.';
    if (form.quantity === '' || !Number.isFinite(qty) || qty < 0) errs.quantity = 'Enter valid non-negative quantity.';
    if (!Number.isFinite(minStock) || minStock < 0) errs.minStock = 'Enter valid minimum stock.';
    if (!Number.isFinite(unitPrice) || unitPrice < 0) errs.unitPrice = 'Enter valid unit price.';

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSaveItem({
        id: editingItem?.id,
        name: form.name.trim(),
        category: form.category,
        quantity: qty,
        unit: form.unit,
        minStock,
        storageLocation: form.storageLocation,
        purchaseDate: form.purchaseDate,
        expiryDate: form.expiryDate,
        unitPrice,
        notes: form.notes.trim(),
      });
      setIsModalOpen(false);
      setFeedback(editingItem ? `Updated "${form.name.trim()}" in inventory.` : `Added "${form.name.trim()}" to inventory.`);
    } catch (err) {
      setFormErrors({ submit: err instanceof Error ? err.message : 'Failed to save item.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = inventory.filter((item) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.storageLocation.toLowerCase().includes(q);
    const matchesCategory = categoryFilter === 'All' || item.category === categoryFilter;
    const isExpired = Boolean(item.expiryDate && item.expiryDate < today && item.quantity > 0);
    const isExpiring = Boolean(
      item.expiryDate && item.expiryDate >= today && item.expiryDate <= warnLimitStr && item.quantity > 0
    );
    const isLow = item.quantity <= item.minStock;

    if (!matchesSearch || !matchesCategory) return false;
    if (statusFilter === 'low') return isLow;
    if (statusFilter === 'expiring') return isExpiring;
    if (statusFilter === 'expired') return isExpired;
    return true;
  });

  const handleQuickShoppingAdd = async (item: InventoryItem) => {
    const targetQty = Math.max(1, item.minStock * 2 - item.quantity);
    await onAddToShoppingList({
      name: item.name,
      category: item.category,
      quantity: targetQty,
      unit: item.unit,
      estimatedUnitPrice: item.unitPrice,
    });
    setFeedback(`Added "${item.name}" to Shopping List.`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-300 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">Kitchen Inventory</h1>
          <p className="text-sm text-slate-800 mt-1">
            Track stocked groceries, storage locations, low-stock thresholds, and freshness dates.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Grocery Item
        </button>
      </div>

      {feedback && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-300 text-sm font-semibold text-emerald-950 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-emerald-900 underline text-xs font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-slate-300 p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by item name, category, or storage location..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3.5 py-2.5 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                ['all', 'All'],
                ['low', 'Low Stock'],
                ['expiring', 'Expiring Soon'],
                ['expired', 'Expired'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-[#0B110E] text-white'
                    : 'text-slate-800 hover:text-slate-950 hover:bg-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">No matching inventory items found.</p>
            <p className="text-sm text-slate-700">
              Try clearing your filters or add a new grocery item to your kitchen stock.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
            >
              <Plus className="w-4 h-4" />
              Add Grocery Item
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F3F6F4] border-b border-slate-300 text-sm font-bold text-slate-900">
                  <th className="py-3.5 px-4">Item & Category</th>
                  <th className="py-3.5 px-4">Quantity</th>
                  <th className="py-3.5 px-4">Storage</th>
                  <th className="py-3.5 px-4">Dates</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((item) => {
                  const isExpired = Boolean(item.expiryDate && item.expiryDate < today && item.quantity > 0);
                  const isExpiring = Boolean(
                    item.expiryDate && item.expiryDate >= today && item.expiryDate <= warnLimitStr && item.quantity > 0
                  );
                  const isLow = item.quantity <= item.minStock;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-950 text-[15px]">{item.name}</div>
                        <div className="text-sm text-slate-700">
                          {item.category}
                          {item.unitPrice > 0
                            ? ` · ${currencySymbol}${item.unitPrice}/${item.unit}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular font-bold text-slate-950">
                        {item.quantity} {item.unit}
                        <div className="text-xs font-medium text-slate-700">
                          Min: {item.minStock} {item.unit}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-900 font-medium">{item.storageLocation}</td>
                      <td className="py-3.5 px-4 font-mono-tabular text-slate-800">
                        <div>Bought: {item.purchaseDate}</div>
                        <div>Exp: {item.expiryDate || 'Not set'}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-1 font-semibold text-sm">
                          {isExpired && (
                            <div className="text-red-800 inline-flex items-center gap-1">
                              <AlertTriangle className="w-4 h-4 shrink-0" />
                              Expired
                            </div>
                          )}
                          {!isExpired && isExpiring && (
                            <div className="text-amber-800 inline-flex items-center gap-1">
                              <AlertTriangle className="w-4 h-4 shrink-0" />
                              Expiring soon
                            </div>
                          )}
                          {isLow && <div className="text-red-800">Low stock</div>}
                          {!isExpired && !isExpiring && !isLow && (
                            <div className="text-emerald-800">Healthy stock</div>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickShoppingAdd(item)}
                            title="Add to Shopping List"
                            className="p-2 rounded-lg text-slate-800 hover:text-emerald-800 hover:bg-emerald-50 border border-transparent hover:border-emerald-300 transition-colors"
                          >
                            <ShoppingCart className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRecordWasteQuick(item)}
                            title="Record Waste"
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 hover:bg-amber-100 transition-colors"
                          >
                            Waste
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit Item"
                            className="p-2 rounded-lg text-slate-800 hover:text-slate-950 hover:bg-slate-100 transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.id)}
                            title="Delete Item"
                            className="p-2 rounded-lg text-red-700 hover:text-red-900 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingItem ? `Edit ${editingItem.name}` : 'Add Kitchen Inventory Item'}
        subtitle="Keep stock levels, units, storage locations, and expiry dates accurate."
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-sm font-medium text-red-900">
              {formErrors.submit}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inv-name" className="block text-sm font-semibold text-slate-900 mb-1">
                Item Name *
              </label>
              <input
                id="inv-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Tomato, Rice, Milk"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
              />
              {formErrors.name && <p className="mt-1 text-sm font-medium text-red-700">{formErrors.name}</p>}
            </div>

            <div>
              <label htmlFor="inv-category" className="block text-sm font-semibold text-slate-900 mb-1">
                Category
              </label>
              <select
                id="inv-category"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="inv-qty" className="block text-sm font-semibold text-slate-900 mb-1">
                Quantity *
              </label>
              <input
                id="inv-qty"
                type="number"
                step="any"
                min="0"
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950 focus:outline-none focus:border-emerald-700"
              />
              {formErrors.quantity && <p className="mt-1 text-sm font-medium text-red-700">{formErrors.quantity}</p>}
            </div>

            <div>
              <label htmlFor="inv-unit" className="block text-sm font-semibold text-slate-900 mb-1">
                Unit
              </label>
              <select
                id="inv-unit"
                value={form.unit}
                onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inv-min" className="block text-sm font-semibold text-slate-900 mb-1">
                Low-Stock Alert At
              </label>
              <input
                id="inv-min"
                type="number"
                step="any"
                min="0"
                value={form.minStock}
                onChange={(e) => setForm((f) => ({ ...f, minStock: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950 focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="inv-loc" className="block text-sm font-semibold text-slate-900 mb-1">
                Storage Location
              </label>
              <select
                id="inv-loc"
                value={form.storageLocation}
                onChange={(e) => setForm((f) => ({ ...f, storageLocation: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
              >
                {LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inv-pdate" className="block text-sm font-semibold text-slate-900 mb-1">
                Purchase Date
              </label>
              <input
                id="inv-pdate"
                type="date"
                value={form.purchaseDate}
                onChange={(e) => setForm((f) => ({ ...f, purchaseDate: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="inv-edate" className="block text-sm font-semibold text-slate-900 mb-1">
                Expiry Date
              </label>
              <input
                id="inv-edate"
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950 focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inv-price" className="block text-sm font-semibold text-slate-900 mb-1">
                Unit Price ({currencySymbol})
              </label>
              <input
                id="inv-price"
                type="number"
                step="any"
                min="0"
                value={form.unitPrice}
                onChange={(e) => setForm((f) => ({ ...f, unitPrice: e.target.value }))}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="inv-notes" className="block text-sm font-semibold text-slate-900 mb-1">
                Notes
              </label>
              <input
                id="inv-notes"
                type="text"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Optional note"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={closeModal}
              className="px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {isSubmitting ? 'Saving...' : editingItem ? 'Update Item' : 'Add to Inventory'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
