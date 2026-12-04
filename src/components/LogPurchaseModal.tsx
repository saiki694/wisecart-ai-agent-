import React, { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { AppSettings } from '../types';

interface LogPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  currencySymbol: string;
  settings: AppSettings;
  onSubmit: (payload: {
    itemName: string;
    category: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    purchaseDate: string;
    expiryDate: string;
    storeName: string;
    storageLocation: string;
    notes: string;
    addToInventory: boolean;
    logAsExpense: boolean;
  }) => Promise<void>;
}

const CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Grains & Staples',
  'Dairy & Protein',
  'Oils & Condiments',
  'Spices & Seasoning',
  'Bakery',
  'Beverages',
  'Household Supplies',
  'Groceries',
];

const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'dozen', 'pack', 'bunch', 'bottle'];
const LOCATIONS = ['Refrigerator', 'Freezer', 'Dry Pantry', 'Pantry Basket', 'Spice Rack', 'Countertop'];

const createInitialState = (settings: AppSettings) => ({
  itemName: '',
  category: 'Vegetables',
  quantity: '',
  unit: 'kg',
  unitPrice: '',
  purchaseDate: new Date().toISOString().slice(0, 10),
  expiryDate: '',
  storeName: '',
  storageLocation: 'Refrigerator',
  notes: '',
  addToInventory: settings.autoAddPurchasesToInventory,
  logAsExpense: settings.autoLogPurchasesAsExpenses,
});

export function LogPurchaseModal({
  isOpen,
  onClose,
  currencySymbol,
  settings,
  onSubmit,
}: LogPurchaseModalProps) {
  const [form, setForm] = useState(() => createInitialState(settings));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Always reset temporary form state when modal opens or closes
  useEffect(() => {
    setForm(createInitialState(settings));
    setErrors({});
    setSubmitError('');
    setIsSubmitting(false);
  }, [isOpen, settings]);

  const handleCancel = () => {
    setForm(createInitialState(settings));
    setErrors({});
    setSubmitError('');
    setIsSubmitting(false);
    onClose();
  };

  const qtyNum = Number(form.quantity);
  const priceNum = Number(form.unitPrice);
  const calculatedTotal =
    Number.isFinite(qtyNum) && qtyNum > 0 && Number.isFinite(priceNum) && priceNum >= 0
      ? (qtyNum * priceNum).toFixed(2)
      : '0.00';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const nextErrors: Record<string, string> = {};
    if (!form.itemName.trim()) {
      nextErrors.itemName = 'Please enter a grocery item name.';
    }
    if (!form.quantity || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      nextErrors.quantity = 'Enter a valid quantity greater than 0.';
    }
    if (form.unitPrice === '' || !Number.isFinite(priceNum) || priceNum < 0) {
      nextErrors.unitPrice = 'Enter a valid unit price (0 or greater).';
    }
    if (!form.purchaseDate) {
      nextErrors.purchaseDate = 'Select a purchase date.';
    }
    if (!form.storeName.trim()) {
      nextErrors.storeName = 'Enter a store or market name.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError('');
    setIsSubmitting(true);
    try {
      await onSubmit({
        itemName: form.itemName.trim(),
        category: form.category,
        quantity: qtyNum,
        unit: form.unit,
        unitPrice: priceNum,
        purchaseDate: form.purchaseDate,
        expiryDate: form.expiryDate,
        storeName: form.storeName.trim(),
        storageLocation: form.storageLocation,
        notes: form.notes.trim(),
        addToInventory: form.addToInventory,
        logAsExpense: form.logAsExpense,
      });
      handleCancel();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save purchase. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleCancel}
      title="Log a Purchase"
      subtitle="Record grocery cost, track price history, and update kitchen inventory."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-sm font-medium">
            {submitError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="purchase-item-name" className="block text-sm font-semibold text-slate-900 mb-1">
              Grocery Item Name *
            </label>
            <input
              id="purchase-item-name"
              type="text"
              value={form.itemName}
              onChange={(e) => setForm((f) => ({ ...f, itemName: e.target.value }))}
              placeholder="e.g. Tomato, Rice, Milk"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            />
            {errors.itemName && <p className="mt-1 text-sm font-medium text-red-700">{errors.itemName}</p>}
          </div>

          <div>
            <label htmlFor="purchase-category" className="block text-sm font-semibold text-slate-900 mb-1">
              Category
            </label>
            <select
              id="purchase-category"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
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
            <label htmlFor="purchase-qty" className="block text-sm font-semibold text-slate-900 mb-1">
              Quantity *
            </label>
            <input
              id="purchase-qty"
              type="number"
              step="any"
              min="0"
              value={form.quantity}
              onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
              placeholder="e.g. 2"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 font-mono-tabular focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            />
            {errors.quantity && <p className="mt-1 text-sm font-medium text-red-700">{errors.quantity}</p>}
          </div>

          <div>
            <label htmlFor="purchase-unit" className="block text-sm font-semibold text-slate-900 mb-1">
              Unit
            </label>
            <select
              id="purchase-unit"
              value={form.unit}
              onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="purchase-unit-price" className="block text-sm font-semibold text-slate-900 mb-1">
              Unit Price ({currencySymbol}) *
            </label>
            <input
              id="purchase-unit-price"
              type="number"
              step="any"
              min="0"
              value={form.unitPrice}
              onChange={(e) => setForm((f) => ({ ...f, unitPrice: e.target.value }))}
              placeholder="e.g. 40"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 font-mono-tabular focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            />
            {errors.unitPrice && <p className="mt-1 text-sm font-medium text-red-700">{errors.unitPrice}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="purchase-store" className="block text-sm font-semibold text-slate-900 mb-1">
              Store Name *
            </label>
            <input
              id="purchase-store"
              type="text"
              value={form.storeName}
              onChange={(e) => setForm((f) => ({ ...f, storeName: e.target.value }))}
              placeholder="e.g. FreshMart"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            />
            {errors.storeName && <p className="mt-1 text-sm font-medium text-red-700">{errors.storeName}</p>}
          </div>

          <div>
            <label htmlFor="purchase-date" className="block text-sm font-semibold text-slate-900 mb-1">
              Purchase Date *
            </label>
            <input
              id="purchase-date"
              type="date"
              value={form.purchaseDate}
              onChange={(e) => setForm((f) => ({ ...f, purchaseDate: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 font-mono-tabular focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            />
            {errors.purchaseDate && <p className="mt-1 text-sm font-medium text-red-700">{errors.purchaseDate}</p>}
          </div>

          <div>
            <label htmlFor="purchase-expiry" className="block text-sm font-semibold text-slate-900 mb-1">
              Expiry Date (optional)
            </label>
            <input
              id="purchase-expiry"
              type="date"
              value={form.expiryDate}
              onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 font-mono-tabular focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="purchase-location" className="block text-sm font-semibold text-slate-900 mb-1">
              Storage Location
            </label>
            <select
              id="purchase-location"
              value={form.storageLocation}
              onChange={(e) => setForm((f) => ({ ...f, storageLocation: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            >
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="purchase-notes" className="block text-sm font-semibold text-slate-900 mb-1">
              Notes (optional)
            </label>
            <input
              id="purchase-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Brand, quality, or discount note"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg bg-[#F3F6F4] border border-slate-200">
          <div className="space-y-2">
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={form.addToInventory}
                onChange={(e) => setForm((f) => ({ ...f, addToInventory: e.target.checked }))}
                className="w-4 h-4 accent-emerald-700 rounded"
              />
              Automatically add stock to Kitchen Inventory
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={form.logAsExpense}
                onChange={(e) => setForm((f) => ({ ...f, logAsExpense: e.target.checked }))}
                className="w-4 h-4 accent-emerald-700 rounded"
              />
              Record in Household Grocery Expenses
            </label>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold text-slate-700">Calculated Total</div>
            <div className="text-2xl font-bold text-slate-950 font-mono-tabular">
              {currencySymbol}
              {calculatedTotal}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={handleCancel}
            className="px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {isSubmitting ? 'Saving...' : 'Save Purchase'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
