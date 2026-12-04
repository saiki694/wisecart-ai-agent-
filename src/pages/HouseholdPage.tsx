import React, { useEffect, useState } from 'react';
import { Check, Plus, Users, X } from 'lucide-react';
import { HouseholdProfile } from '../types';

interface HouseholdPageProps {
  household: HouseholdProfile;
  onSaveHousehold: (payload: Partial<HouseholdProfile>) => Promise<void>;
}

const CURRENCIES = ['₹', '$', '€', '£'];

export function HouseholdPage({ household, onSaveHousehold }: HouseholdPageProps) {
  const [name, setName] = useState(household.name);
  const [memberCount, setMemberCount] = useState(String(household.memberCount));
  const [monthlyBudget, setMonthlyBudget] = useState(String(household.monthlyBudget));
  const [currencySymbol, setCurrencySymbol] = useState(household.currencySymbol);
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>(household.dietaryPreferences);
  const [newPref, setNewPref] = useState('');
  const [groceryRequirements, setGroceryRequirements] = useState(household.groceryRequirements);
  const [notes, setNotes] = useState(household.notes);
  const [isSaving, setIsSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setName(household.name);
    setMemberCount(String(household.memberCount));
    setMonthlyBudget(String(household.monthlyBudget));
    setCurrencySymbol(household.currencySymbol);
    setDietaryPreferences(household.dietaryPreferences);
    setGroceryRequirements(household.groceryRequirements);
    setNotes(household.notes);
  }, [household]);

  const addPreference = () => {
    const clean = newPref.trim();
    if (!clean) return;
    if (!dietaryPreferences.some((p) => p.toLowerCase() === clean.toLowerCase())) {
      setDietaryPreferences((prev) => [...prev, clean]);
    }
    setNewPref('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const membersNum = Math.round(Number(memberCount));
    const budgetNum = Number(monthlyBudget);

    if (!name.trim()) {
      setErrorMsg('Household name is required.');
      return;
    }
    if (!Number.isFinite(membersNum) || membersNum < 1 || membersNum > 30) {
      setErrorMsg('Family member count must be between 1 and 30.');
      return;
    }
    if (!Number.isFinite(budgetNum) || budgetNum < 0) {
      setErrorMsg('Monthly budget must be 0 or greater.');
      return;
    }

    setErrorMsg('');
    setSavedMsg('');
    setIsSaving(true);
    try {
      await onSaveHousehold({
        name: name.trim(),
        memberCount: membersNum,
        monthlyBudget: budgetNum,
        currencySymbol,
        dietaryPreferences,
        groceryRequirements: groceryRequirements.trim(),
        notes: notes.trim(),
      });
      setSavedMsg('Household profile saved. Cooking AI default servings and budget calculations are updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update household profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white rounded-xl border border-slate-300 p-6 flex items-center gap-4">
        <img
          src="/src/assets/images/household_profile_avatar_1795714230473.jpg"
          alt="Household profile emblem"
          referrerPolicy="no-referrer"
          className="w-16 h-16 rounded-xl object-cover border border-slate-300 shrink-0"
        />
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">My Household</h1>
          <p className="text-sm text-slate-800 mt-0.5">
            Family member count integrates directly with Cooking AI quantity scaling and monthly grocery budgeting.
          </p>
        </div>
      </div>

      {savedMsg && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-400 text-sm font-semibold text-emerald-950 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-800" />
          {savedMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-300 text-sm font-semibold text-red-900">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-300 p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="hh-name" className="block text-sm font-semibold text-slate-900 mb-1">
              Household Name *
            </label>
            <input
              id="hh-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="hh-members" className="block text-sm font-semibold text-slate-900 mb-1">
              Number of Family Members *
            </label>
            <div className="relative">
              <Users className="w-4 h-4 text-slate-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="hh-members"
                type="number"
                min="1"
                max="30"
                value={memberCount}
                onChange={(e) => setMemberCount(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950 focus:outline-none focus:border-emerald-700"
              />
            </div>
            <p className="mt-1 text-xs font-medium text-slate-700">
              Used as default serving size in Cooking AI quantity calculator.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="hh-budget" className="block text-sm font-semibold text-slate-900 mb-1">
              Monthly Grocery &amp; Household Budget *
            </label>
            <input
              id="hh-budget"
              type="number"
              min="0"
              step="100"
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="hh-currency" className="block text-sm font-semibold text-slate-900 mb-1">
              Currency Symbol
            </label>
            <select
              id="hh-currency"
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dietary & Cooking Preferences */}
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-2">
            Household Dietary &amp; Cooking Preferences
          </label>
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newPref}
              onChange={(e) => setNewPref(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addPreference();
                }
              }}
              placeholder="e.g. Vegetarian, Low Sugar, Kid-Friendly"
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950"
            />
            <button
              type="button"
              onClick={addPreference}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B110E] rounded-lg hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {dietaryPreferences.map((pref) => (
              <span
                key={pref}
                className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-sm font-semibold text-emerald-950"
              >
                {pref}
                <button
                  type="button"
                  onClick={() => setDietaryPreferences((p) => p.filter((x) => x !== pref))}
                  aria-label={`Remove ${pref}`}
                  className="p-0.5 rounded hover:bg-emerald-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="hh-reqs" className="block text-sm font-semibold text-slate-900 mb-1">
            Weekly Grocery Requirements
          </label>
          <textarea
            id="hh-reqs"
            rows={2}
            value={groceryRequirements}
            onChange={(e) => setGroceryRequirements(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
          />
        </div>

        <div>
          <label htmlFor="hh-notes" className="block text-sm font-semibold text-slate-900 mb-1">
            Household Notes
          </label>
          <textarea
            id="hh-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
          >
            {isSaving ? 'Saving...' : 'Save Household Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
