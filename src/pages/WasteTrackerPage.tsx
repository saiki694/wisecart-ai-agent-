import React, { useEffect, useState } from 'react';
import { Lightbulb, Plus, Trash2 } from 'lucide-react';
import { InventoryItem, WasteLogItem } from '../types';
import { Modal } from '../components/Modal';
import { HorizontalBarChart } from '../components/Charts';

interface WasteTrackerPageProps {
  wasteLogs: WasteLogItem[];
  inventory: InventoryItem[];
  currencySymbol: string;
  preselectedInventoryItem: InventoryItem | null;
  onClearPreselected: () => void;
  onRecordWaste: (payload: {
    inventoryId: number | null;
    itemName: string;
    category: string;
    quantity: number;
    unit: string;
    wasteDate: string;
    reason: string;
    estimatedLoss: number;
    notes: string;
    deductFromInventory: boolean;
  }) => Promise<void>;
  onDeleteWaste: (id: number) => Promise<void>;
}

const REASONS = [
  'Expired / Past Best-Before',
  'Spoiled / Moldy',
  'Wilted / Overripe',
  'Leftover Discarded',
  'Damaged / Spilled',
  'Overbought',
];

const UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'bunch', 'pack'];
const CATEGORIES = ['Vegetables', 'Fruits', 'Dairy & Protein', 'Grains & Staples', 'Bakery', 'Cooked Food', 'Pantry'];

export function WasteTrackerPage({
  wasteLogs,
  inventory,
  currencySymbol,
  preselectedInventoryItem,
  onClearPreselected,
  onRecordWaste,
  onDeleteWaste,
}: WasteTrackerPageProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [inventoryId, setInventoryId] = useState<string>('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [wasteDate, setWasteDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState(REASONS[0]);
  const [estimatedLoss, setEstimatedLoss] = useState('');
  const [notes, setNotes] = useState('');
  const [deductFromInventory, setDeductFromInventory] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setInventoryId('');
    setItemName('');
    setCategory('Vegetables');
    setQuantity('1');
    setUnit('pcs');
    setWasteDate(new Date().toISOString().slice(0, 10));
    setReason(REASONS[0]);
    setEstimatedLoss('');
    setNotes('');
    setDeductFromInventory(true);
    setErrors({});
    setIsSubmitting(false);
  };

  useEffect(() => {
    if (preselectedInventoryItem) {
      setInventoryId(String(preselectedInventoryItem.id));
      setItemName(preselectedInventoryItem.name);
      setCategory(preselectedInventoryItem.category);
      setQuantity('1');
      setUnit(preselectedInventoryItem.unit);
      setEstimatedLoss(
        preselectedInventoryItem.unitPrice > 0 ? String(preselectedInventoryItem.unitPrice) : ''
      );
      setIsModalOpen(true);
    }
  }, [preselectedInventoryItem]);

  const closeModal = () => {
    setIsModalOpen(false);
    resetForm();
    onClearPreselected();
  };

  const handleSelectInventoryItem = (idStr: string) => {
    setInventoryId(idStr);
    const inv = inventory.find((i) => String(i.id) === idStr);
    if (inv) {
      setItemName(inv.name);
      setCategory(inv.category);
      setUnit(inv.unit);
      const q = Number(quantity) || 1;
      if (inv.unitPrice > 0) {
        setEstimatedLoss((q * inv.unitPrice).toFixed(2));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errs: Record<string, string> = {};
    const qtyNum = Number(quantity);
    const lossNum = estimatedLoss === '' ? 0 : Number(estimatedLoss);

    if (!itemName.trim()) errs.itemName = 'Enter the wasted grocery name.';
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) errs.quantity = 'Enter wasted quantity > 0.';
    if (!Number.isFinite(lossNum) || lossNum < 0) errs.estimatedLoss = 'Enter valid loss value.';

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setIsSubmitting(true);
    try {
      await onRecordWaste({
        inventoryId: inventoryId ? Number(inventoryId) : null,
        itemName: itemName.trim(),
        category,
        quantity: qtyNum,
        unit,
        wasteDate,
        reason,
        estimatedLoss: lossNum,
        notes: notes.trim(),
        deductFromInventory,
      });
      closeModal();
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Failed to record waste entry.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalLoss = wasteLogs.reduce((sum, w) => sum + w.estimatedLoss, 0);

  // Frequently wasted items aggregation
  const byItem = new Map<string, { loss: number; count: number }>();
  for (const w of wasteLogs) {
    const key = w.itemName;
    const prev = byItem.get(key) || { loss: 0, count: 0 };
    byItem.set(key, { loss: prev.loss + w.estimatedLoss, count: prev.count + 1 });
  }
  const frequentWaste = Array.from(byItem.entries())
    .map(([label, stats]) => ({
      label,
      value: stats.loss,
      sublabel: `${stats.count}x`,
      color: '#B91C1C',
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  // Practical suggestions grounded in actual waste reasons/items
  const suggestions: string[] = [];
  if (wasteLogs.some((w) => w.reason.toLowerCase().includes('expir'))) {
    suggestions.push('Move older dairy and produce to the front shelf and check the Expiring Soon filter twice a week.');
  }
  if (wasteLogs.some((w) => w.itemName.toLowerCase().includes('spinach') || w.category === 'Vegetables')) {
    suggestions.push('Wrap leafy greens in dry paper towels inside breathable bags and use Cooking AI to cook expiring vegetables early.');
  }
  if (frequentWaste[0]) {
    suggestions.push(
      `"${frequentWaste[0].label}" is your highest waste loss (${currencySymbol}${frequentWaste[0].value.toFixed(0)}). Consider buying smaller quantities more frequently.`
    );
  }
  if (suggestions.length === 0) {
    suggestions.push('Keep logging any spoiled items so WISECART AI can spot patterns and lower monthly food waste.');
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-300 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">Food Waste Tracker</h1>
          <p className="text-sm text-slate-800 mt-1">
            Monitor wasted groceries, financial loss, and link deductions directly with Kitchen Inventory.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shrink-0"
        >
          <Plus className="w-4 h-4" />
          Record Waste
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-300 p-5">
          <div className="text-sm font-semibold text-slate-700">Estimated Total Waste Loss</div>
          <div className="mt-2 text-2xl font-bold text-red-800 font-mono-tabular">
            {currencySymbol}
            {totalLoss.toFixed(2)}
          </div>
          <p className="mt-1 text-sm text-slate-800">Across {wasteLogs.length} recorded entries</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-300 p-5">
          <div className="text-sm font-semibold text-slate-700">Most Wasted Item</div>
          <div className="mt-2 text-2xl font-bold text-slate-950">
            {frequentWaste[0] ? frequentWaste[0].label : 'None yet'}
          </div>
          <p className="mt-1 text-sm text-slate-800 font-mono-tabular">
            {frequentWaste[0]
              ? `${currencySymbol}${frequentWaste[0].value.toFixed(0)} lost (${frequentWaste[0].sublabel})`
              : 'No waste recorded'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-300 p-5">
          <div className="text-sm font-semibold text-slate-700">Average Loss Per Incident</div>
          <div className="mt-2 text-2xl font-bold text-slate-950 font-mono-tabular">
            {currencySymbol}
            {wasteLogs.length > 0 ? (totalLoss / wasteLogs.length).toFixed(2) : '0.00'}
          </div>
          <p className="mt-1 text-sm text-slate-800">Track closely to cut monthly grocery waste</p>
        </div>
      </div>

      {/* Chart & Reduction Tips */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-300 p-6">
          <h2 className="text-lg font-bold text-slate-950 mb-1">Frequently Wasted Items (Financial Impact)</h2>
          <p className="text-sm text-slate-700 mb-4">Grouped by grocery item across all waste logs</p>
          <HorizontalBarChart
            data={frequentWaste}
            currencySymbol={currencySymbol}
            emptyText="No wasted items recorded yet."
          />
        </div>

        <div className="bg-white rounded-xl border border-slate-300 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-emerald-700" />
            <h2 className="text-lg font-bold text-slate-950">Waste Reduction Recommendations</h2>
          </div>
          <ul className="space-y-3">
            {suggestions.map((tip, idx) => (
              <li
                key={idx}
                className="p-3.5 rounded-lg bg-[#F3F6F4] border border-slate-200 text-sm font-medium text-slate-900 leading-relaxed"
              >
                {tip}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Waste Log Table */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-950">Waste History Log</h2>
        </div>

        {wasteLogs.length === 0 ? (
          <div className="p-10 text-center text-sm font-medium text-slate-800">
            No food waste recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F3F6F4] border-b border-slate-300 font-bold text-slate-900">
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Item</th>
                  <th className="py-3.5 px-4">Quantity</th>
                  <th className="py-3.5 px-4">Reason</th>
                  <th className="py-3.5 px-4">Est. Loss</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {wasteLogs.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-mono-tabular text-slate-800">{w.wasteDate}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-950">{w.itemName}</div>
                      <div className="text-xs text-slate-700">
                        {w.category}
                        {w.notes ? ` · ${w.notes}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular text-slate-900">
                      {w.quantity} {w.unit}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{w.reason}</td>
                    <td className="py-3.5 px-4 font-mono-tabular font-bold text-red-800">
                      {currencySymbol}
                      {w.estimatedLoss.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteWaste(w.id)}
                        aria-label={`Delete waste entry ${w.itemName}`}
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

      {/* Record Waste Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title="Record Wasted Grocery"
        subtitle="Log spoiled or discarded items and optionally deduct from Kitchen Inventory."
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {errors.submit && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-sm font-medium text-red-900">
              {errors.submit}
            </div>
          )}

          <div>
            <label htmlFor="waste-inv-link" className="block text-sm font-semibold text-slate-900 mb-1">
              Select from Kitchen Inventory (optional)
            </label>
            <select
              id="waste-inv-link"
              value={inventoryId}
              onChange={(e) => handleSelectInventoryItem(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
            >
              <option value="">-- Enter item manually --</option>
              {inventory.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.quantity} {i.unit} in stock)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="waste-name" className="block text-sm font-semibold text-slate-900 mb-1">
                Item Name *
              </label>
              <input
                id="waste-name"
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Spinach, Milk"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
              />
              {errors.itemName && <p className="mt-1 text-sm font-medium text-red-700">{errors.itemName}</p>}
            </div>

            <div>
              <label htmlFor="waste-cat" className="block text-sm font-semibold text-slate-900 mb-1">
                Category
              </label>
              <select
                id="waste-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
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
              <label htmlFor="waste-qty" className="block text-sm font-semibold text-slate-900 mb-1">
                Wasted Qty *
              </label>
              <input
                id="waste-qty"
                type="number"
                step="any"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
              />
              {errors.quantity && <p className="mt-1 text-sm font-medium text-red-700">{errors.quantity}</p>}
            </div>

            <div>
              <label htmlFor="waste-unit" className="block text-sm font-semibold text-slate-900 mb-1">
                Unit
              </label>
              <select
                id="waste-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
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
              <label htmlFor="waste-loss" className="block text-sm font-semibold text-slate-900 mb-1">
                Estimated Loss ({currencySymbol})
              </label>
              <input
                id="waste-loss"
                type="number"
                step="any"
                min="0"
                value={estimatedLoss}
                onChange={(e) => setEstimatedLoss(e.target.value)}
                placeholder="Auto or enter value"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
              />
              {errors.estimatedLoss && (
                <p className="mt-1 text-sm font-medium text-red-700">{errors.estimatedLoss}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="waste-reason" className="block text-sm font-semibold text-slate-900 mb-1">
                Reason
              </label>
              <select
                id="waste-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
              >
                {REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="waste-date" className="block text-sm font-semibold text-slate-900 mb-1">
                Waste Date
              </label>
              <input
                id="waste-date"
                type="date"
                value={wasteDate}
                onChange={(e) => setWasteDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
              />
            </div>
          </div>

          <div>
            <label htmlFor="waste-notes" className="block text-sm font-semibold text-slate-900 mb-1">
              Notes (optional)
            </label>
            <input
              id="waste-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="How to prevent next time"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={deductFromInventory}
              onChange={(e) => setDeductFromInventory(e.target.checked)}
              className="w-4 h-4 accent-emerald-700"
            />
            Deduct wasted quantity from Kitchen Inventory
          </label>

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
              {isSubmitting ? 'Saving...' : 'Save Waste Entry'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
