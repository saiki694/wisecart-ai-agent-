import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Edit3, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { InventoryItem, ShoppingListItem } from '../types';
import { Modal } from '../components/Modal';

interface ShoppingListPageProps {
  items: ShoppingListItem[];
  inventory: InventoryItem[];
  currencySymbol: string;
  onAddItem: (payload: {
    name: string;
    category: string;
    quantity: number;
    unit: string;
    estimatedUnitPrice: number;
    notes: string;
  }) => Promise<void>;
  onUpdateItem: (id: number, updates: Partial<ShoppingListItem>) => Promise<void>;
  onDeleteItem: (id: number) => Promise<void>;
  onSyncLowStock: () => Promise<number>;
}

const CATEGORIES = [
  'Groceries',
  'Vegetables',
  'Fruits',
  'Grains & Staples',
  'Dairy & Protein',
  'Oils & Condiments',
  'Bakery',
  'Household Supplies',
];
const UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'dozen', 'pack', 'bunch', 'bottle'];

const blankForm = () => ({
  name: '',
  category: 'Groceries',
  quantity: '1',
  unit: 'pcs',
  estimatedUnitPrice: '0',
  notes: '',
});

export function ShoppingListPage({
  items,
  inventory,
  currencySymbol,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onSyncLowStock,
}: ShoppingListPageProps) {
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'pending' | 'purchased'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<ShoppingListItem | null>(null);
  const [form, setForm] = useState(blankForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banner, setBanner] = useState('');

  useEffect(() => {
    if (!isModalOpen) {
      setEditing(null);
      setForm(blankForm());
      setErrors({});
      setIsSubmitting(false);
    }
  }, [isModalOpen]);

  const openAdd = () => {
    setEditing(null);
    setForm(blankForm());
    setErrors({});
    setIsModalOpen(true);
  };

  const openEdit = (item: ShoppingListItem) => {
    setEditing(item);
    setForm({
      name: item.name,
      category: item.category,
      quantity: String(item.quantity),
      unit: item.unit,
      estimatedUnitPrice: String(item.estimatedUnitPrice),
      notes: item.notes,
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errs: Record<string, string> = {};
    const qty = Number(form.quantity);
    const estPrice = Number(form.estimatedUnitPrice || 0);

    if (!form.name.trim()) errs.name = 'Item name is required.';
    if (!Number.isFinite(qty) || qty <= 0) errs.quantity = 'Enter quantity greater than 0.';
    if (!Number.isFinite(estPrice) || estPrice < 0) errs.estimatedUnitPrice = 'Enter valid price.';

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setIsSubmitting(true);
    try {
      if (editing) {
        await onUpdateItem(editing.id, {
          name: form.name.trim(),
          category: form.category,
          quantity: qty,
          unit: form.unit,
          estimatedUnitPrice: estPrice,
          notes: form.notes.trim(),
        });
        setBanner(`Updated "${form.name.trim()}" on Shopping List.`);
      } else {
        await onAddItem({
          name: form.name.trim(),
          category: form.category,
          quantity: qty,
          unit: form.unit,
          estimatedUnitPrice: estPrice,
          notes: form.notes.trim(),
        });
        setBanner(`Added "${form.name.trim()}" to Shopping List (duplicates automatically merged).`);
      }
      setIsModalOpen(false);
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Failed to save item.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePullLowStock = async () => {
    const count = await onSyncLowStock();
    setBanner(
      count > 0
        ? `Added/updated ${count} low-stock item(s) from Kitchen Inventory.`
        : 'All Kitchen Inventory items are currently above minimum stock.'
    );
  };

  const pendingItems = items.filter((i) => !i.purchased);
  const completedItems = items.filter((i) => i.purchased);
  const estimatedPendingTotal = pendingItems.reduce((sum, i) => sum + i.estimatedTotal, 0);
  const lowStockCount = inventory.filter((i) => i.quantity <= i.minStock).length;

  const filtered = items.filter((i) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filterTab === 'pending') return !i.purchased;
    if (filterTab === 'purchased') return i.purchased;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-300 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">Smart Shopping List</h1>
          <p className="text-sm text-slate-800 mt-1">
            Pending items: <strong className="font-mono-tabular">{pendingItems.length}</strong> · Estimated cost:{' '}
            <strong className="font-mono-tabular">
              {currencySymbol}
              {estimatedPendingTotal.toFixed(2)}
            </strong>{' '}
            · Completed: <strong className="font-mono-tabular">{completedItems.length}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {lowStockCount > 0 && (
            <button
              type="button"
              onClick={handlePullLowStock}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-amber-50 border border-amber-400 hover:bg-amber-100 rounded-lg transition-colors"
            >
              <ShoppingBag className="w-4 h-4 text-amber-900" />
              Add {lowStockCount} Low-Stock Items
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Grocery Item
          </button>
        </div>
      </div>

      {banner && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-300 text-sm font-semibold text-emerald-950 flex items-center justify-between">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner('')} className="text-xs font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white rounded-xl border border-slate-300 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search shopping list items..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {(
            [
              ['all', `All (${items.length})`],
              ['pending', `To Buy (${pendingItems.length})`],
              ['purchased', `Purchased (${completedItems.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterTab(key)}
              className={`px-3 py-1.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                filterTab === key ? 'bg-[#0B110E] text-white' : 'text-slate-800 hover:bg-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Checklist */}
      <div className="bg-white rounded-xl border border-slate-300 divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-base font-bold text-slate-950">No shopping items in this view</p>
            <p className="text-sm text-slate-700">
              Add items manually, sync low-stock inventory, or add missing ingredients from Cooking AI.
            </p>
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                item.purchased ? 'bg-slate-50/70' : 'hover:bg-slate-50/60'
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onUpdateItem(item.id, { purchased: !item.purchased })}
                  aria-label={item.purchased ? `Mark ${item.name} unpurchased` : `Mark ${item.name} purchased`}
                  className="mt-0.5 text-emerald-700 hover:text-emerald-900 shrink-0"
                >
                  {item.purchased ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-700" />
                  ) : (
                    <Circle className="w-6 h-6 text-slate-500" />
                  )}
                </button>
                <div className="min-w-0">
                  <div
                    className={`text-base font-bold ${
                      item.purchased ? 'line-through text-slate-600' : 'text-slate-950'
                    }`}
                  >
                    {item.name}
                  </div>
                  <div className="text-sm text-slate-800">
                    {item.category} ·{' '}
                    <span className="font-mono-tabular font-semibold">
                      {item.quantity} {item.unit}
                    </span>
                    {item.source === 'cooking_ai' && ' · From Cooking AI'}
                    {item.source === 'low_stock' && ' · Low-Stock Alert'}
                    {item.notes ? ` · ${item.notes}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                <div className="text-right font-mono-tabular">
                  <div className="text-sm font-bold text-slate-950">
                    {currencySymbol}
                    {item.estimatedTotal.toFixed(2)}
                  </div>
                  <div className="text-xs font-medium text-slate-700">
                    {currencySymbol}
                    {item.estimatedUnitPrice}/{item.unit}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label={`Edit ${item.name}`}
                    className="p-2 rounded-lg text-slate-800 hover:bg-slate-100"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="p-2 rounded-lg text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Shopping List Item'}
        subtitle="Duplicate unpurchased items are automatically combined."
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {errors.submit && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-sm font-medium text-red-900">
              {errors.submit}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="shop-name" className="block text-sm font-semibold text-slate-900 mb-1">
                Item Name *
              </label>
              <input
                id="shop-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Paneer, Coriander"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
              />
              {errors.name && <p className="mt-1 text-sm font-medium text-red-700">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="shop-cat" className="block text-sm font-semibold text-slate-900 mb-1">
                Category
              </label>
              <select
                id="shop-cat"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="shop-qty" className="block text-sm font-semibold text-slate-900 mb-1">
                Quantity *
              </label>
              <input
                id="shop-qty"
                type="number"
                step="any"
                min="0"
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
              />
              {errors.quantity && <p className="mt-1 text-sm font-medium text-red-700">{errors.quantity}</p>}
            </div>

            <div>
              <label htmlFor="shop-unit" className="block text-sm font-semibold text-slate-900 mb-1">
                Unit
              </label>
              <select
                id="shop-unit"
                value={form.unit}
                onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="shop-price" className="block text-sm font-semibold text-slate-900 mb-1">
                Est. Unit Price ({currencySymbol})
              </label>
              <input
                id="shop-price"
                type="number"
                step="any"
                min="0"
                value={form.estimatedUnitPrice}
                onChange={(e) => setForm((f) => ({ ...f, estimatedUnitPrice: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
              />
              {errors.estimatedUnitPrice && (
                <p className="mt-1 text-sm font-medium text-red-700">{errors.estimatedUnitPrice}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="shop-notes" className="block text-sm font-semibold text-slate-900 mb-1">
              Notes (optional)
            </label>
            <input
              id="shop-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Brand preference or recipe link"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {isSubmitting ? 'Saving...' : editing ? 'Update Item' : 'Add to List'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
