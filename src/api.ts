import { BootstrapData, CookingRecipe, HouseholdProfile, InventoryItem, RecipeIngredientStatus, ShoppingListItem, AppSettings } from './types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const errMsg =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null) || `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  bootstrap: () => requestJson<BootstrapData>('/api/bootstrap'),

  saveInventory: (item: Partial<InventoryItem> & { id?: number }) =>
    item.id
      ? requestJson<{ inventory: InventoryItem[] }>(`/api/inventory/${item.id}`, {
          method: 'PUT',
          body: JSON.stringify(item),
        })
      : requestJson<{ inventory: InventoryItem[] }>('/api/inventory', {
          method: 'POST',
          body: JSON.stringify(item),
        }),

  deleteInventory: (id: number) =>
    requestJson<{ inventory: InventoryItem[] }>(`/api/inventory/${id}`, { method: 'DELETE' }),

  createPurchase: (payload: Record<string, unknown>) =>
    requestJson<BootstrapData>('/api/purchases', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deletePurchase: (id: number) =>
    requestJson<BootstrapData>(`/api/purchases/${id}`, { method: 'DELETE' }),

  addShoppingItem: (payload: Record<string, unknown>) =>
    requestJson<{ shoppingList: ShoppingListItem[] }>('/api/shopping-list', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateShoppingItem: (id: number, updates: Partial<ShoppingListItem>) =>
    requestJson<{ shoppingList: ShoppingListItem[] }>(`/api/shopping-list/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),

  deleteShoppingItem: (id: number) =>
    requestJson<{ shoppingList: ShoppingListItem[] }>(`/api/shopping-list/${id}`, { method: 'DELETE' }),

  bulkAddMissingToShoppingList: (
    recipeTitle: string,
    items: { name: string; quantity: number; unit: string }[]
  ) =>
    requestJson<{ shoppingList: ShoppingListItem[]; addedNames: string[]; mergedNames: string[] }>(
      '/api/shopping-list/bulk-missing',
      {
        method: 'POST',
        body: JSON.stringify({ recipeTitle, items }),
      }
    ),

  askAssistant: (message: string) =>
    requestJson<{ reply: string; history: BootstrapData['assistantHistory'] }>('/api/ai/assistant', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  askCookingAI: (payload: {
    message: string;
    ingredients: string[];
    servings: number;
    mealStyle: 'any' | 'sweet' | 'savory';
    useInventoryStock: boolean;
  }) =>
    requestJson<{
      reply: string;
      recipes: CookingRecipe[];
      history: BootstrapData['cookingHistory'];
    }>('/api/ai/cooking', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  clearChatHistory: (agentType: 'assistant' | 'cooking') =>
    requestJson<{ history: [] }>(`/api/ai/history/${agentType}`, { method: 'DELETE' }),

  evaluateCookingIngredients: (
    ingredients: { name: string; requiredQty: number; unit: string; asRequired?: boolean }[]
  ) =>
    requestJson<{ ingredients: RecipeIngredientStatus[] }>('/api/cooking/evaluate', {
      method: 'POST',
      body: JSON.stringify({ ingredients }),
    }),

  confirmCooking: (payload: {
    title: string;
    servings: number;
    ingredients: RecipeIngredientStatus[];
  }) =>
    requestJson<{
      inventory: InventoryItem[];
      savedRecipes: BootstrapData['savedRecipes'];
      message: string;
    }>('/api/cooking/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveRecipe: (recipe: CookingRecipe) =>
    requestJson<{ savedRecipes: BootstrapData['savedRecipes'] }>('/api/recipes/save', {
      method: 'POST',
      body: JSON.stringify(recipe),
    }),

  deleteSavedRecipe: (id: number) =>
    requestJson<{ savedRecipes: BootstrapData['savedRecipes'] }>(`/api/recipes/${id}`, {
      method: 'DELETE',
    }),

  recordWaste: (payload: Record<string, unknown>) =>
    requestJson<BootstrapData>('/api/waste', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteWaste: (id: number) =>
    requestJson<{ wasteLogs: BootstrapData['wasteLogs'] }>(`/api/waste/${id}`, { method: 'DELETE' }),

  addExpense: (payload: Record<string, unknown>) =>
    requestJson<{ expenses: BootstrapData['expenses'] }>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteExpense: (id: number) =>
    requestJson<{ expenses: BootstrapData['expenses'] }>(`/api/expenses/${id}`, { method: 'DELETE' }),

  updateHousehold: (payload: Partial<HouseholdProfile>) =>
    requestJson<{ household: HouseholdProfile }>('/api/household', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateSettings: (updates: Partial<AppSettings>) =>
    requestJson<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),

  exportBackup: () => requestJson<unknown>('/api/backup'),

  restoreBackup: (payload: unknown, mode: 'merge' | 'replace') =>
    requestJson<BootstrapData>('/api/restore', {
      method: 'POST',
      body: JSON.stringify({ data: (payload as { data?: unknown })?.data || payload, mode }),
    }),
};
