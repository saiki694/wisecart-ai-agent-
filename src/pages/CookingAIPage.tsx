import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  Check,
  ChefHat,
  Clock,
  Loader2,
  Plus,
  Send,
  ShoppingCart,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AIStatus,
  ChatMessage,
  CookingRecipe,
  HouseholdProfile,
  InventoryItem,
  RecipeIngredientStatus,
  SavedRecipeRecord,
} from '../types';
import { Modal } from '../components/Modal';
import { roundQty } from '../../shared/units';

interface CookingAIPageProps {
  household: HouseholdProfile;
  inventory: InventoryItem[];
  history: ChatMessage[];
  savedRecipes: SavedRecipeRecord[];
  aiStatus: AIStatus;
  onAskCookingAI: (payload: {
    message: string;
    ingredients: string[];
    servings: number;
    mealStyle: 'any' | 'sweet' | 'savory';
    useInventoryStock: boolean;
  }) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onConfirmCooking: (payload: {
    title: string;
    servings: number;
    ingredients: RecipeIngredientStatus[];
  }) => Promise<{ message: string }>;
  onAddMissingToShoppingList: (
    recipeTitle: string,
    missingItems: { name: string; quantity: number; unit: string }[]
  ) => Promise<{ addedNames: string[]; mergedNames: string[] }>;
  onSaveRecipe: (recipe: CookingRecipe) => Promise<void>;
  onDeleteSavedRecipe: (id: number) => Promise<void>;
  onEvaluateIngredients: (
    ingredients: { name: string; requiredQty: number; unit: string; asRequired?: boolean }[]
  ) => Promise<RecipeIngredientStatus[]>;
}

export function CookingAIPage({
  household,
  inventory,
  history,
  savedRecipes,
  aiStatus,
  onAskCookingAI,
  onClearHistory,
  onConfirmCooking,
  onAddMissingToShoppingList,
  onSaveRecipe,
  onDeleteSavedRecipe,
  onEvaluateIngredients,
}: CookingAIPageProps) {
  const [activeTab, setActiveTab] = useState<'generator' | 'cookbook'>('generator');
  const [ingredients, setIngredients] = useState<string[]>([
    'Tomato',
    'Onion',
    'Rice',
    'Cooking Oil',
    'Salt',
  ]);
  const [ingredientInput, setIngredientInput] = useState('');
  const [useInventoryStock, setUseInventoryStock] = useState(true);
  const [mealStyle, setMealStyle] = useState<'any' | 'sweet' | 'savory'>('any');

  const [servings, setServings] = useState<number>(household.memberCount || 4);
  const [customServingsInput, setCustomServingsInput] = useState<string>('');
  const [isCustomServings, setIsCustomServings] = useState<boolean>(false);

  const [chatInput, setChatInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionBanner, setActionBanner] = useState('');

  // Dynamic scaled recipes view state keyed by recipe.id
  const [scaledRecipesMap, setScaledRecipesMap] = useState<Record<string, CookingRecipe>>({});
  const [confirmModalRecipe, setConfirmModalRecipe] = useState<CookingRecipe | null>(null);
  const [isConfirmingCook, setIsConfirmingCook] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history, isSending]);

  // Keep scaled recipe previews synced when servings or inventory changes
  const scaleRecipeToServings = async (recipe: CookingRecipe, targetServings: number): Promise<CookingRecipe> => {
    const baseServings = Math.max(1, recipe.servings || 1);
    const factor = targetServings / baseServings;
    const scaledRaw = recipe.ingredients.map((ing) => ({
      name: ing.name,
      requiredQty: ing.asRequired ? ing.requiredQty : roundQty(ing.requiredQty * factor),
      unit: ing.unit,
      asRequired: ing.asRequired,
    }));
    const evaluated = await onEvaluateIngredients(scaledRaw);
    return {
      ...recipe,
      servings: targetServings,
      ingredients: evaluated,
    };
  };

  // Extract latest recipes from chat history so user can scale them smoothly
  useEffect(() => {
    const allRecipes: CookingRecipe[] = [];
    for (const msg of history) {
      if (msg.structuredData?.recipes) {
        for (const r of msg.structuredData.recipes) {
          allRecipes.push(r);
        }
      }
    }
    if (allRecipes.length === 0) {
      setScaledRecipesMap({});
      return;
    }

    let cancelled = false;
    (async () => {
      const nextMap: Record<string, CookingRecipe> = {};
      for (const r of allRecipes) {
        nextMap[r.id] = await scaleRecipeToServings(r, servings);
      }
      if (!cancelled) {
        setScaledRecipesMap(nextMap);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, servings, inventory]);

  const addIngredientsFromText = (rawText: string) => {
    const parts = rawText
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setIngredients((prev) => {
      const lowerSet = new Set(prev.map((p) => p.toLowerCase()));
      const next = [...prev];
      for (const p of parts) {
        if (!lowerSet.has(p.toLowerCase())) {
          next.push(p);
          lowerSet.add(p.toLowerCase());
        }
      }
      return next;
    });
    setIngredientInput('');
  };

  const removeIngredient = (name: string) => {
    setIngredients((prev) => prev.filter((item) => item !== name));
  };

  const toggleInventoryIngredient = (invName: string) => {
    setIngredients((prev) => {
      const exists = prev.some((i) => i.toLowerCase() === invName.toLowerCase());
      if (exists) {
        return prev.filter((i) => i.toLowerCase() !== invName.toLowerCase());
      }
      return [...prev, invName];
    });
  };

  const handleLoadAllInStock = () => {
    const stocked = inventory.filter((i) => i.quantity > 0).map((i) => i.name);
    setIngredients((prev) => {
      const lowerSet = new Set(prev.map((p) => p.toLowerCase()));
      const next = [...prev];
      for (const s of stocked) {
        if (!lowerSet.has(s.toLowerCase())) {
          next.push(s);
          lowerSet.add(s.toLowerCase());
        }
      }
      return next;
    });
  };

  const handleSelectServingsPreset = (count: number) => {
    setIsCustomServings(false);
    setCustomServingsInput('');
    setServings(count);
  };

  const handleApplyCustomServings = () => {
    const num = Math.round(Number(customServingsInput));
    if (Number.isFinite(num) && num >= 1 && num <= 30) {
      setServings(num);
    }
  };

  const handleSendCookingPrompt = async (e?: React.FormEvent, overrideMessage?: string) => {
    if (e) e.preventDefault();
    if (isSending) return;

    // Auto-flush any typed ingredient in the ingredient box if user hit Generate
    let activeIngs = ingredients;
    if (ingredientInput.trim()) {
      const pending = ingredientInput
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const lowerSet = new Set(activeIngs.map((p) => p.toLowerCase()));
      const merged = [...activeIngs];
      for (const p of pending) {
        if (!lowerSet.has(p.toLowerCase())) {
          merged.push(p);
          lowerSet.add(p.toLowerCase());
        }
      }
      activeIngs = merged;
      setIngredients(merged);
      setIngredientInput('');
    }

    const messageText = (
      overrideMessage ??
      (chatInput.trim() ||
        `I have ${activeIngs.join(', ')}. Suggest suitable ${
          mealStyle === 'sweet' ? 'sweet ' : mealStyle === 'savory' ? 'regular meal ' : ''
        }recipes for ${servings} people.`)
    ).trim();

    if (!messageText && activeIngs.length === 0) return;

    setErrorMsg('');
    if (!overrideMessage) setChatInput('');
    setIsSending(true);
    try {
      await onAskCookingAI({
        message: messageText,
        ingredients: activeIngs,
        servings,
        mealStyle,
        useInventoryStock,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cooking AI failed to generate recipes.');
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmCookSubmit = async () => {
    if (!confirmModalRecipe || isConfirmingCook) return;
    setIsConfirmingCook(true);
    try {
      const res = await onConfirmCooking({
        title: confirmModalRecipe.title,
        servings: confirmModalRecipe.servings,
        ingredients: confirmModalRecipe.ingredients,
      });
      setActionBanner(res.message);
      setConfirmModalRecipe(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to deduct inventory.');
    } finally {
      setIsConfirmingCook(false);
    }
  };

  const handleAddMissing = async (recipe: CookingRecipe) => {
    const missing = recipe.ingredients
      .filter((i) => i.status === 'missing' || i.status === 'partial')
      .map((i) => ({
        name: i.name,
        quantity: i.missingQty > 0 ? i.missingQty : i.requiredQty,
        unit: i.unit,
      }));
    if (missing.length === 0) return;

    const res = await onAddMissingToShoppingList(recipe.title, missing);
    const totalCount = res.addedNames.length + res.mergedNames.length;
    setActionBanner(
      `Updated Shopping List with ${totalCount} missing ingredient(s) for "${recipe.title}" (duplicates prevented).`
    );
  };

  const renderRecipeCard = (rawRecipe: CookingRecipe) => {
    const recipe = scaledRecipesMap[rawRecipe.id] || rawRecipe;
    const missingItems = recipe.ingredients.filter((i) => i.status === 'missing' || i.status === 'partial');
    const isAlreadySaved = savedRecipes.some(
      (sr) => sr.title.toLowerCase() === recipe.title.toLowerCase()
    );

    return (
      <div key={recipe.id} className="bg-white rounded-xl border border-slate-300 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="text-sm font-semibold text-emerald-800">
              {recipe.category} · {recipe.difficulty} · <span className="font-mono-tabular">{recipe.prepTime}</span>
            </div>
            <h3 className="text-xl font-bold text-slate-950 mt-0.5">{recipe.title}</h3>
            <p className="text-sm text-slate-800 mt-1">{recipe.description}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-3 py-1.5 rounded-lg bg-[#0B110E] text-white text-sm font-bold font-mono-tabular">
              Scaled for {recipe.servings} {recipe.servings === 1 ? 'person' : 'people'}
            </span>
          </div>
        </div>

        {/* Ingredients Table with Live Inventory Comparison */}
        <div>
          <h4 className="text-sm font-bold text-slate-950 mb-2">
            Ingredients & Kitchen Inventory Impact
          </h4>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F3F6F4] border-b border-slate-200 font-bold text-slate-900">
                  <th className="py-2.5 px-3">Ingredient</th>
                  <th className="py-2.5 px-3">Required ({recipe.servings}p)</th>
                  <th className="py-2.5 px-3">In Kitchen</th>
                  <th className="py-2.5 px-3">After Cooking</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recipe.ingredients.map((ing) => (
                  <tr key={ing.name}>
                    <td className="py-2.5 px-3 font-semibold text-slate-950">{ing.name}</td>
                    <td className="py-2.5 px-3 font-mono-tabular font-semibold text-slate-900">
                      {ing.asRequired ? 'As required' : `${ing.requiredQty} ${ing.unit}`}
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-slate-800">
                      {ing.availableQty > 0 ? (
                        <span>
                          {ing.availableQty} {ing.availableUnit}
                        </span>
                      ) : (
                        <span className="text-red-700 font-semibold">Not in stock</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular font-semibold">
                      {ing.status === 'available' ? (
                        <span className="text-emerald-800">
                          {ing.asRequired
                            ? 'Available'
                            : `${ing.remainingAfterCooking} ${ing.availableUnit} left`}
                        </span>
                      ) : ing.status === 'partial' ? (
                        <span className="text-amber-800">
                          Short by {ing.missingQty} {ing.unit}
                        </span>
                      ) : (
                        <span className="text-red-700">
                          Missing {ing.missingQty > 0 ? `${ing.missingQty} ${ing.unit}` : ''}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Simple Numbered Instructions */}
        <div>
          <h4 className="text-sm font-bold text-slate-950 mb-2">Step-by-Step Cooking Instructions</h4>
          <ol className="space-y-2">
            {recipe.steps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3 text-sm text-slate-900 leading-relaxed">
                <span className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-950 font-mono-tabular font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{step.replace(/^Step\s*\d+:\s*/i, '')}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Action Buttons */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmModalRecipe(recipe)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
            >
              <Check className="w-4 h-4" />
              Confirm Cooking
            </button>

            {missingItems.length > 0 && (
              <button
                type="button"
                onClick={() => handleAddMissing(recipe)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-amber-50 border border-amber-400 hover:bg-amber-100 rounded-lg transition-colors"
              >
                <ShoppingCart className="w-4 h-4 text-amber-900" />
                Add Missing Ingredients to Shopping List ({missingItems.length})
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={async () => {
              await onSaveRecipe(recipe);
              setActionBanner(`Saved "${recipe.title}" to your Household Cookbook.`);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <Bookmark className="w-4 h-4 text-emerald-700" />
            {isAlreadySaved ? 'Saved in Cookbook' : 'Save Recipe'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Culinary Hero Banner */}
      <div className="relative rounded-xl overflow-hidden border border-slate-300 bg-[#0B110E] text-white">
        <img
          src="/src/assets/images/culinary_fresh_ingredients_1795714230616.jpg"
          alt="Fresh kitchen ingredients on dark slate counter"
          referrerPolicy="no-referrer"
          className="w-full h-44 sm:h-48 object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B110E]/95 via-[#0B110E]/80 to-[#0B110E]/40 p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-emerald-400 text-sm font-bold">
              <ChefHat className="w-5 h-5" />
              <span>COOKING AI — SMART RECIPE GENERATOR</span>
            </div>
            <div className="flex items-center gap-1 bg-black/60 p-1 rounded-lg border border-white/15">
              <button
                type="button"
                onClick={() => setActiveTab('generator')}
                className={`px-3.5 py-1.5 text-sm font-semibold rounded-md transition-colors ${
                  activeTab === 'generator' ? 'bg-emerald-600 text-white' : 'text-slate-200 hover:text-white'
                }`}
              >
                Cooking AI Studio
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('cookbook')}
                className={`px-3.5 py-1.5 text-sm font-semibold rounded-md transition-colors ${
                  activeTab === 'cookbook' ? 'bg-emerald-600 text-white' : 'text-slate-200 hover:text-white'
                }`}
              >
                Saved Cookbook ({savedRecipes.length})
              </button>
            </div>
          </div>

          <div className="max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Turn Your Kitchen Stock into Scaled Family Recipes
            </h1>
            <p className="text-sm sm:text-base text-slate-200 mt-1">
              Type available groceries, choose how many people you are cooking for, preview stock impact, and add missing items straight to your Shopping List.
            </p>
          </div>
        </div>
      </div>

      {actionBanner && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-400 text-sm font-semibold text-emerald-950 flex items-center justify-between gap-3">
          <span>{actionBanner}</span>
          <button
            type="button"
            onClick={() => setActionBanner('')}
            className="text-xs font-bold underline text-emerald-900"
          >
            Dismiss
          </button>
        </div>
      )}

      {!aiStatus.configured && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 text-amber-950">
          <AlertCircle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold">Cooking AI connection is currently unavailable</p>
            <p className="mt-0.5 text-amber-900">
              No server-side <code className="font-mono-tabular font-semibold">GEMINI_API_KEY</code> is configured. Configure the secret in Settings &gt; Secrets to enable live recipe generation.
            </p>
          </div>
        </div>
      )}

      {activeTab === 'generator' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Ingredients & Serving Size Controls */}
          <div className="xl:col-span-5 space-y-5">
            {/* A. Ingredient Input */}
            <div className="bg-white rounded-xl border border-slate-300 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-950">1. Available Ingredients</h2>
                <button
                  type="button"
                  onClick={handleLoadAllInStock}
                  className="text-xs font-bold text-emerald-800 hover:text-emerald-950 underline"
                >
                  Load All In-Stock
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={ingredientInput}
                  onChange={(e) => setIngredientInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addIngredientsFromText(ingredientInput);
                    }
                  }}
                  placeholder="e.g. Tomato, Pineapple, Salt, Sugar, Banana"
                  className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
                />
                <button
                  type="button"
                  onClick={() => addIngredientsFromText(ingredientInput)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B110E] hover:bg-slate-800 rounded-lg shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>

              {/* Active Ingredient Tags */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-800">
                    Selected ({ingredients.length})
                  </span>
                  {ingredients.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIngredients([])}
                      className="text-xs font-semibold text-red-700 hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {ingredients.length === 0 ? (
                  <p className="text-sm text-slate-700 py-2">
                    No ingredients selected yet. Type above or pick from your Kitchen Inventory below.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {ingredients.map((ing) => (
                      <span
                        key={ing}
                        className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-sm font-semibold text-emerald-950"
                      >
                        {ing}
                        <button
                          type="button"
                          onClick={() => removeIngredient(ing)}
                          aria-label={`Remove ${ing}`}
                          className="p-0.5 rounded hover:bg-emerald-200 text-emerald-900"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Kitchen Inventory Quick Picker */}
              <div className="pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-900">
                    Pick from Kitchen Inventory
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useInventoryStock}
                      onChange={(e) => setUseInventoryStock(e.target.checked)}
                      className="accent-emerald-700 w-4 h-4"
                    />
                    Auto-use saved stock
                  </label>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto py-1">
                  {inventory
                    .filter((i) => i.quantity > 0)
                    .map((inv) => {
                      const active = ingredients.some(
                        (x) => x.toLowerCase() === inv.name.toLowerCase()
                      );
                      return (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => toggleInventoryIngredient(inv.name)}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-[#F7FAF8] text-slate-900 border-slate-300 hover:border-emerald-700'
                          }`}
                        >
                          {inv.name} ({inv.quantity} {inv.unit})
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* C. Family Members & Quantity Calculator */}
            <div className="bg-white rounded-xl border border-slate-300 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-700" />
                <h2 className="text-lg font-bold text-slate-950">2. How many people are you cooking for?</h2>
              </div>
              <p className="text-sm text-slate-800">
                Household default is <strong className="text-slate-950">{household.memberCount} members</strong>. Changing this immediately scales all recipe quantities and inventory projections.
              </p>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {[1, 2, 3, 4, 5, 6].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleSelectServingsPreset(num)}
                    className={`py-2.5 rounded-lg text-sm font-bold font-mono-tabular border transition-colors ${
                      !isCustomServings && servings === num
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-900 border-slate-300 hover:border-emerald-700'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setIsCustomServings(true)}
                  className={`py-2.5 px-2 rounded-lg text-xs font-bold border transition-colors ${
                    isCustomServings
                      ? 'bg-[#0B110E] text-white border-[#0B110E]'
                      : 'bg-white text-slate-900 border-slate-300 hover:border-emerald-700'
                  }`}
                >
                  Custom
                </button>
              </div>

              {isCustomServings && (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={customServingsInput}
                    onChange={(e) => setCustomServingsInput(e.target.value)}
                    placeholder="Enter custom people count"
                    className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular text-slate-950"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCustomServings}
                    className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                  >
                    Apply
                  </button>
                </div>
              )}

              {/* Meal Style Filter */}
              <div className="pt-2 border-t border-slate-200">
                <div className="text-sm font-semibold text-slate-900 mb-2">Recipe Preference</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['any', 'Any Style'],
                      ['savory', 'Regular Meals'],
                      ['sweet', 'Sweet Recipes'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMealStyle(val)}
                      className={`py-2 px-3 rounded-lg text-sm font-semibold border transition-colors ${
                        mealStyle === val
                          ? 'bg-[#0B110E] text-white border-[#0B110E]'
                          : 'bg-white text-slate-900 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={isSending || (ingredients.length === 0 && !useInventoryStock)}
                onClick={() => handleSendCookingPrompt()}
                className="w-full py-3 px-4 rounded-lg text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 transition-colors"
              >
                {isSending ? 'Generating Scaled Recipes...' : `Generate Recipes for ${servings} People`}
              </button>
            </div>
          </div>

          {/* Right Panel: Conversational Cooking AI & Scaled Recipe Results */}
          <div className="xl:col-span-7 space-y-5">
            <div className="bg-white rounded-xl border border-slate-300 flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAF9] flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-950">Cooking AI Conversation</h2>
                  <p className="text-xs font-medium text-slate-700">
                    Serving size active: <span className="font-mono-tabular font-bold">{servings} people</span>
                  </p>
                </div>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearHistory}
                    disabled={isSending}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Reset Chat
                  </button>
                )}
              </div>

              <div className="p-5 space-y-5 max-h-[680px] overflow-y-auto">
                {history.length === 0 ? (
                  <div className="py-8 text-center max-w-lg mx-auto space-y-4">
                    <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-100 text-emerald-900 flex items-center justify-center">
                      <ChefHat className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-950">Ready to cook with your ingredients</h3>
                    <p className="text-sm text-slate-800">
                      Add your available groceries on the left or chat directly below (e.g., &quot;I have tomato, pineapple, salt, sugar, oil and banana&quot; or &quot;Sweet recipes for 4 people&quot;).
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleSendCookingPrompt(
                            undefined,
                            'I have tomato, pineapple, salt, sugar, cooking oil, and banana. What can I make?'
                          )
                        }
                        className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-[#F3F6F4] border border-slate-300 rounded-lg hover:border-emerald-700"
                      >
                        Try: Tomato, Pineapple, Banana mix
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSendCookingPrompt(
                            undefined,
                            `Suggest quick dinner recipes using Tomato, Onion, Rice, Oil, and Salt for ${servings} people.`
                          )
                        }
                        className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-[#F3F6F4] border border-slate-300 rounded-lg hover:border-emerald-700"
                      >
                        Try: Tomato &amp; Onion Rice
                      </button>
                    </div>
                  </div>
                ) : (
                  history.map((msg) => (
                    <div key={msg.id} className="space-y-4">
                      <div className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[88%] rounded-xl px-4 py-3 text-[15px] leading-relaxed ${
                            msg.role === 'user'
                              ? 'bg-[#0B110E] text-white font-medium'
                              : 'bg-[#F3F6F4] border border-slate-300 text-slate-950'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                          {msg.structuredData?.followUpQuestion && (
                            <p className="mt-2 pt-2 border-t border-slate-300 text-sm font-semibold text-emerald-900">
                              {msg.structuredData.followUpQuestion}
                            </p>
                          )}
                        </div>
                      </div>

                      {msg.role === 'assistant' &&
                        msg.structuredData?.recipes &&
                        msg.structuredData.recipes.length > 0 && (
                          <div className="space-y-4">
                            {msg.structuredData.recipes.map((recipe) => renderRecipeCard(recipe))}
                          </div>
                        )}
                    </div>
                  ))
                )}

                {isSending && (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#F3F6F4] border border-slate-300 text-sm font-semibold text-slate-900">
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                      Cooking AI is checking your kitchen stock &amp; scaling recipes for {servings} people...
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-sm font-medium text-red-900">
                    {errorMsg}
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>

              {/* Conversational Chat Bar */}
              <form
                onSubmit={(e) => handleSendCookingPrompt(e)}
                className="p-4 border-t border-slate-200 bg-[#F8FAF9] flex items-center gap-3"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder='Reply to Cooking AI (e.g. "Sweet recipes", "4 people", "Make it vegetarian")...'
                  disabled={isSending}
                  className="flex-1 px-4 py-3 text-[15px] bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700"
                />
                <button
                  type="submit"
                  disabled={isSending || (!chatInput.trim() && ingredients.length === 0)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg shrink-0"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : (
        /* Saved Cookbook Tab */
        <div className="space-y-4">
          {savedRecipes.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-300 p-10 text-center space-y-3">
              <p className="text-base font-bold text-slate-950">Your Household Cookbook is empty</p>
              <p className="text-sm text-slate-700">
                Generate recipes in Cooking AI Studio and click &quot;Save Recipe&quot; to keep family favorites here.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('generator')}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                Open Cooking AI Studio
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {savedRecipes.map((sr) => (
                <div key={sr.id} className="bg-white rounded-xl border border-slate-300 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-emerald-800">
                        {sr.category} · {sr.difficulty} · {sr.prepTime}
                      </div>
                      <h3 className="text-lg font-bold text-slate-950">{sr.title}</h3>
                      <p className="text-sm text-slate-800 mt-1">{sr.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedRecipe(sr.id)}
                      aria-label={`Delete ${sr.title}`}
                      className="p-2 rounded-lg text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-sm font-semibold text-slate-800 font-mono-tabular flex items-center gap-4">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-4 h-4 text-emerald-700" />
                      {sr.servings} servings
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-4 h-4 text-emerald-700" />
                      Cooked {sr.cookedCount} times
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        const baseServings = Math.max(1, sr.servings);
                        const factor = servings / baseServings;
                        const evaluated = await onEvaluateIngredients(
                          sr.ingredients.map((i) => ({
                            name: i.name,
                            requiredQty: i.asRequired ? i.requiredQty : roundQty(i.requiredQty * factor),
                            unit: i.unit,
                            asRequired: i.asRequired,
                          }))
                        );
                        setConfirmModalRecipe({
                          id: `saved_${sr.id}`,
                          title: sr.title,
                          description: sr.description,
                          category: sr.category,
                          prepTime: sr.prepTime,
                          difficulty: (sr.difficulty as 'Easy' | 'Medium' | 'Hard') || 'Easy',
                          servings,
                          ingredients: evaluated,
                          steps: sr.steps,
                        });
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                    >
                      <Check className="w-4 h-4" />
                      Cook for {servings} People
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirm Cooking Modal (Only deducts inventory upon user confirmation!) */}
      <Modal
        isOpen={Boolean(confirmModalRecipe)}
        onClose={() => setConfirmModalRecipe(null)}
        title={confirmModalRecipe ? `Confirm Cooking: ${confirmModalRecipe.title}` : 'Confirm Cooking'}
        subtitle="Review exact quantities that will be deducted from Kitchen Inventory."
      >
        {confirmModalRecipe && (
          <div className="space-y-4">
            <p className="text-sm font-medium text-slate-800">
              Cooking for <strong className="text-slate-950">{confirmModalRecipe.servings} people</strong>. Inventory is updated only when you confirm below.
            </p>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F3F6F4] border-b border-slate-200 font-bold text-slate-900">
                  <tr>
                    <th className="py-2.5 px-3">Ingredient</th>
                    <th className="py-2.5 px-3">Deduct</th>
                    <th className="py-2.5 px-3">Remaining Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {confirmModalRecipe.ingredients.map((ing) => (
                    <tr key={ing.name}>
                      <td className="py-2.5 px-3 font-semibold text-slate-950">{ing.name}</td>
                      <td className="py-2.5 px-3 font-mono-tabular text-slate-900">
                        {ing.asRequired ? 'Pinch (no deduction)' : `${ing.requiredQty} ${ing.unit}`}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular font-semibold">
                        {ing.inventoryId ? (
                          ing.status === 'partial' ? (
                            <span className="text-amber-800 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              0 {ing.availableUnit} (short {ing.missingQty} {ing.unit})
                            </span>
                          ) : (
                            <span className="text-emerald-800">
                              {ing.remainingAfterCooking} {ing.availableUnit}
                            </span>
                          )
                        ) : (
                          <span className="text-slate-700">Not in inventory</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setConfirmModalRecipe(null)}
                className="px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isConfirmingCook}
                onClick={handleConfirmCookSubmit}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
              >
                {isConfirmingCook ? 'Updating Inventory...' : 'Confirm & Deduct Stock'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
