import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, ShieldCheck, Upload } from 'lucide-react';
import { AIStatus, AppSettings } from '../types';

interface SettingsPageProps {
  settings: AppSettings;
  aiStatus: AIStatus;
  onSaveSettings: (updates: Partial<AppSettings>) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onRestoreBackup: (payload: unknown, mode: 'merge' | 'replace') => Promise<void>;
}

export function SettingsPage({
  settings,
  aiStatus,
  onSaveSettings,
  onExportBackup,
  onRestoreBackup,
}: SettingsPageProps) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [isSaving, setIsSaving] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [banner, setBanner] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setBanner('');
    setErrorMsg('');
    try {
      await onSaveSettings(form);
      setBanner('Application preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBanner('');
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onRestoreBackup(parsed, restoreMode);
      setBanner(
        `Backup restored successfully (${restoreMode === 'merge' ? 'merged with existing records' : 'replaced records'}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white rounded-xl border border-slate-300 p-6">
        <h1 className="text-2xl font-bold text-slate-950 tracking-tight">Settings &amp; Data Management</h1>
        <p className="text-sm text-slate-800 mt-1">
          Configure automation preferences, verify server-side AI status, and export or restore your local SQLite database.
        </p>
      </div>

      {banner && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-400 text-sm font-semibold text-emerald-950 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-800" />
          {banner}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-300 text-sm font-semibold text-red-900">
          {errorMsg}
        </div>
      )}

      {/* Application Preferences */}
      <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-300 p-6 space-y-5">
        <h2 className="text-lg font-bold text-slate-950">Automation &amp; Alert Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="set-low-stock" className="block text-sm font-semibold text-slate-900 mb-1">
              Default Low-Stock Threshold
            </label>
            <input
              id="set-low-stock"
              type="number"
              min="0"
              step="any"
              value={form.lowStockThresholdDefault}
              onChange={(e) =>
                setForm((f) => ({ ...f, lowStockThresholdDefault: Math.max(0, Number(e.target.value || 0)) }))
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
            />
          </div>

          <div>
            <label htmlFor="set-exp-days" className="block text-sm font-semibold text-slate-900 mb-1">
              Expiry Warning Window (days ahead)
            </label>
            <input
              id="set-exp-days"
              type="number"
              min="1"
              max="30"
              value={form.expiryWarningDays}
              onChange={(e) =>
                setForm((f) => ({ ...f, expiryWarningDays: Math.max(1, Number(e.target.value || 4)) }))
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
            />
          </div>
        </div>

        <div className="space-y-3">
          <label className="flex items-center gap-3 text-sm font-medium text-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoAddPurchasesToInventory}
              onChange={(e) => setForm((f) => ({ ...f, autoAddPurchasesToInventory: e.target.checked }))}
              className="w-4 h-4 accent-emerald-700"
            />
            Default to automatically adding logged purchases into Kitchen Inventory
          </label>

          <label className="flex items-center gap-3 text-sm font-medium text-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoLogPurchasesAsExpenses}
              onChange={(e) => setForm((f) => ({ ...f, autoLogPurchasesAsExpenses: e.target.checked }))}
              className="w-4 h-4 accent-emerald-700"
            />
            Default to recording logged purchases in Household Expenses
          </label>
        </div>

        <div>
          <label htmlFor="set-ai-tone" className="block text-sm font-semibold text-slate-900 mb-1">
            AI Response Detail Level
          </label>
          <select
            id="set-ai-tone"
            value={form.aiTone}
            onChange={(e) => setForm((f) => ({ ...f, aiTone: e.target.value as 'practical' | 'detailed' }))}
            className="w-full sm:w-64 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
          >
            <option value="practical">Practical &amp; Concise</option>
            <option value="detailed">Detailed Breakdown</option>
          </select>
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
          >
            {isSaving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* AI & Privacy Architecture Info */}
      <div className="bg-white rounded-xl border border-slate-300 p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-700" />
          <h2 className="text-lg font-bold text-slate-950">AI Configuration &amp; Privacy</h2>
        </div>
        <p className="text-sm text-slate-800 leading-relaxed">
          All AI requests are processed securely on the backend server using environment-managed credentials. API keys are never stored in browser storage or exposed to frontend code.
        </p>
        <div className="p-3.5 rounded-lg bg-[#F3F6F4] border border-slate-200 text-sm font-semibold text-slate-900">
          Server AI Status:{' '}
          {aiStatus.configured ? (
            <span className="text-emerald-800">Connected ({aiStatus.model})</span>
          ) : (
            <span className="text-red-800">
              Unavailable (configure GEMINI_API_KEY in server environment secrets)
            </span>
          )}
        </div>
      </div>

      {/* Database Backup & Restore */}
      <div className="bg-white rounded-xl border border-slate-300 p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Database Backup &amp; Restore</h2>
          <p className="text-sm text-slate-800 mt-1">
            Household records are persisted on the backend SQLite database (<code className="font-mono-tabular">data/wisecart.db</code>). Download a full JSON backup anytime or restore from a saved file.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B110E] hover:bg-slate-800 rounded-lg"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            Download Backup JSON
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Restore mode"
              value={restoreMode}
              onChange={(e) => setRestoreMode(e.target.value as 'merge' | 'replace')}
              className="px-3 py-2.5 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-950"
            >
              <option value="merge">Merge with existing records</option>
              <option value="replace">Replace existing records</option>
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileImport}
              className="hidden"
              id="restore-file-input"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
            >
              <Upload className="w-4 h-4 text-emerald-700" />
              Restore from JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
