import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { BootstrapData } from '../types';
import { HorizontalBarChart, VerticalTrendChart } from '../components/Charts';
import { Modal } from '../components/Modal';

interface ReportsPageProps {
  data: BootstrapData;
  onAddExpense: (payload: {
    title: string;
    category: string;
    amount: number;
    expenseDate: string;
    notes: string;
  }) => Promise<void>;
  onDeleteExpense: (id: number) => Promise<void>;
}

const EXPENSE_CATEGORIES = ['Groceries', 'Household Supplies', 'Dining', 'Utilities', 'Other'];

export function ReportsPage({ data, onAddExpense, onDeleteExpense }: ReportsPageProps) {
  const { household, expenses, purchases, priceComparisons, inventory, wasteLogs, shoppingList } = data;
  const cur = household.currencySymbol;
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const [periodTab, setPeriodTab] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setTitle('');
    setCategory('Groceries');
    setAmount('');
    setExpenseDate(today);
    setNotes('');
    setErrors({});
    setIsSubmitting(false);
  };

  useEffect(() => {
    if (!isModalOpen) resetForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isModalOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errs: Record<string, string> = {};
    const amtNum = Number(amount);
    if (!title.trim()) errs.title = 'Enter expense title.';
    if (!Number.isFinite(amtNum) || amtNum <= 0) errs.amount = 'Enter amount greater than 0.';
    if (!expenseDate) errs.expenseDate = 'Select expense date.';

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setIsSubmitting(true);
    try {
      await onAddExpense({
        title: title.trim(),
        category,
        amount: amtNum,
        expenseDate,
        notes: notes.trim(),
      });
      setIsModalOpen(false);
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Failed to log expense.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Period Calculations
  const weekCutoff = new Date();
  weekCutoff.setDate(weekCutoff.getDate() - 7);
  const weekCutoffStr = weekCutoff.toISOString().slice(0, 10);

  const dailySpend = expenses
    .filter((e) => e.expenseDate === today)
    .reduce((sum, e) => sum + e.amount, 0);
  const weeklySpend = expenses
    .filter((e) => e.expenseDate >= weekCutoffStr)
    .reduce((sum, e) => sum + e.amount, 0);
  const monthlyExpenses = expenses.filter((e) => e.expenseDate.startsWith(currentMonth));
  const monthlySpend = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);
  const groceryMonthlySpend = monthlyExpenses
    .filter((e) => e.category.toLowerCase().includes('grocer'))
    .reduce((sum, e) => sum + e.amount, 0);

  const filteredExpenses =
    periodTab === 'daily'
      ? expenses.filter((e) => e.expenseDate === today)
      : periodTab === 'weekly'
      ? expenses.filter((e) => e.expenseDate >= weekCutoffStr)
      : monthlyExpenses;

  const catTotals = new Map<string, number>();
  for (const e of filteredExpenses) {
    catTotals.set(e.category, (catTotals.get(e.category) || 0) + e.amount);
  }
  const categoryBarData = Array.from(catTotals.entries())
    .map(([label, value], idx) => ({
      label,
      value,
      color: ['#15803D', '#0F172A', '#047857', '#334155', '#0D9488'][idx % 5],
    }))
    .sort((a, b) => b.value - a.value);

  // Weekly trend across 4 weeks
  const weeklyTrend: { label: string; value: number }[] = [];
  for (let w = 3; w >= 0; w--) {
    const end = new Date();
    end.setDate(end.getDate() - w * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    const sStr = start.toISOString().slice(0, 10);
    const eStr = end.toISOString().slice(0, 10);
    const sum = expenses
      .filter((ex) => ex.expenseDate >= sStr && ex.expenseDate <= eStr)
      .reduce((acc, ex) => acc + ex.amount, 0);
    weeklyTrend.push({ label: `Wk -${w}`, value: sum });
  }

  const inventoryValue = inventory.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  const totalWasteLoss = wasteLogs.reduce((sum, w) => sum + w.estimatedLoss, 0);
  const shoppingDoneCount = shoppingList.filter((s) => s.purchased).length;
  const shoppingPendingCount = shoppingList.filter((s) => !s.purchased).length;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-300 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">Reports &amp; Expense Analytics</h1>
          <p className="text-sm text-slate-800 mt-1">
            Daily, weekly, and monthly household spending, budget health, inventory summary, and waste analytics.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shrink-0"
        >
          <Plus className="w-4 h-4" />
          Log Expense
        </button>
      </div>

      {/* Spending Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-300 p-5">
          <div className="text-sm font-semibold text-slate-700">Today&apos;s Spending</div>
          <div className="mt-2 text-2xl font-bold text-slate-950 font-mono-tabular">
            {cur}
            {dailySpend.toFixed(2)}
          </div>
          <p className="mt-1 text-sm text-slate-800">Recorded for {today}</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-300 p-5">
          <div className="text-sm font-semibold text-slate-700">7-Day Spending</div>
          <div className="mt-2 text-2xl font-bold text-slate-950 font-mono-tabular">
            {cur}
            {weeklySpend.toFixed(2)}
          </div>
          <p className="mt-1 text-sm text-slate-800">Rolling weekly total</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-300 p-5">
          <div className="text-sm font-semibold text-slate-700">Monthly Grocery &amp; Household</div>
          <div className="mt-2 text-2xl font-bold text-slate-950 font-mono-tabular">
            {cur}
            {monthlySpend.toFixed(2)}
          </div>
          <p className="mt-1 text-sm text-slate-800">
            Groceries: <span className="font-mono-tabular font-semibold">{cur}{groceryMonthlySpend.toFixed(0)}</span> · Budget {cur}{household.monthlyBudget.toLocaleString()}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-300 p-5">
          <div className="text-sm font-semibold text-slate-700">Stock Value &amp; Waste</div>
          <div className="mt-2 text-2xl font-bold text-slate-950 font-mono-tabular">
            {cur}
            {inventoryValue.toFixed(0)}
          </div>
          <p className="mt-1 text-sm text-slate-800">
            Waste loss: <span className="font-mono-tabular font-semibold text-red-800">{cur}{totalWasteLoss.toFixed(0)}</span> · Shopped: {shoppingDoneCount}/{shoppingDoneCount + shoppingPendingCount}
          </p>
        </div>
      </div>

      {/* Period Filter & Charts */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-300 rounded-lg">
          {(
            [
              ['daily', 'Daily'],
              ['weekly', 'Weekly (7d)'],
              ['monthly', 'This Month'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriodTab(key)}
              className={`px-3.5 py-1.5 text-sm font-semibold rounded-md transition-colors ${
                periodTab === key ? 'bg-[#0B110E] text-white' : 'text-slate-800 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="text-sm font-semibold text-slate-800">
          {purchases.length} purchases · {priceComparisons.filter((p) => p.delta !== 0).length} tracked price shifts
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-300 p-6">
          <h2 className="text-lg font-bold text-slate-950 mb-1">Spending by Category</h2>
          <p className="text-sm text-slate-700 mb-4">Filtered by selected period</p>
          <HorizontalBarChart
            data={categoryBarData}
            currencySymbol={cur}
            emptyText="No expenses recorded for this time period."
          />
        </div>

        <div className="bg-white rounded-xl border border-slate-300 p-6">
          <h2 className="text-lg font-bold text-slate-950 mb-1">4-Week Spending Trend</h2>
          <p className="text-sm text-slate-700 mb-4">Weekly totals across groceries and household supplies</p>
          <VerticalTrendChart data={weeklyTrend} currencySymbol={cur} />
        </div>
      </div>

      {/* Expense Ledger */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-950">Expense Ledger ({filteredExpenses.length})</h2>
          <span className="font-mono-tabular text-sm font-bold text-slate-950">
            Total: {cur}
            {filteredExpenses.reduce((s, e) => s + e.amount, 0).toFixed(2)}
          </span>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="p-8 text-center text-sm font-medium text-slate-800">
            No expenses recorded in this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F3F6F4] border-b border-slate-300 font-bold text-slate-900">
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Description</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Amount</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-mono-tabular text-slate-800">{e.expenseDate}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-950">{e.title}</div>
                      {e.notes && <div className="text-xs text-slate-700">{e.notes}</div>}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{e.category}</td>
                    <td className="py-3.5 px-4 font-mono-tabular font-bold text-slate-950">
                      {cur}
                      {e.amount.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(e.id)}
                        aria-label={`Delete expense ${e.title}`}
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

      {/* Add Expense Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Log Household Expense"
        subtitle="Track groceries, utilities, dining, and household supplies."
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {errors.submit && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-sm font-medium text-red-900">
              {errors.submit}
            </div>
          )}

          <div>
            <label htmlFor="exp-title" className="block text-sm font-semibold text-slate-900 mb-1">
              Expense Title *
            </label>
            <input
              id="exp-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Monthly Gas Cylinder, Cleaning Supplies"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
            />
            {errors.title && <p className="mt-1 text-sm font-medium text-red-700">{errors.title}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="exp-cat" className="block text-sm font-semibold text-slate-900 mb-1">
                Category
              </label>
              <select
                id="exp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-amt" className="block text-sm font-semibold text-slate-900 mb-1">
                Amount ({cur}) *
              </label>
              <input
                id="exp-amt"
                type="number"
                step="any"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
              />
              {errors.amount && <p className="mt-1 text-sm font-medium text-red-700">{errors.amount}</p>}
            </div>

            <div>
              <label htmlFor="exp-date" className="block text-sm font-semibold text-slate-900 mb-1">
                Date *
              </label>
              <input
                id="exp-date"
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
              />
            </div>
          </div>

          <div>
            <label htmlFor="exp-notes" className="block text-sm font-semibold text-slate-900 mb-1">
              Notes (optional)
            </label>
            <input
              id="exp-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
              {isSubmitting ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
