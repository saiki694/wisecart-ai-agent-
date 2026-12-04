export type NavSection =
  | 'overview'
  | 'assistant'
  | 'inventory'
  | 'recipes'
  | 'shopping'
  | 'purchases'
  | 'waste'
  | 'reports'
  | 'household'
  | 'settings';

export interface HouseholdProfile {
  id: number;
  name: string;
  memberCount: number;
  monthlyBudget: number;
  currencySymbol: string;
  dietaryPreferences: string[];
  groceryRequirements: string;
  notes: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: number;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minStock: number;
  storageLocation: string;
  purchaseDate: string;
  expiryDate: string;
  unitPrice: number;
  notes: string;
  updatedAt: string;
}

export interface PurchaseRecord {
  id: number;
  itemName: string;
  category: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  purchaseDate: string;
  storeName: string;
  notes: string;
  addedToInventory: boolean;
  createdAt: string;
}

export interface PriceComparisonItem {
  itemName: string;
  unit: string;
  previousPrice: number | null;
  previousDate: string | null;
  latestPrice: number;
  latestDate: string;
  latestStore: string;
  delta: number;
  percentChange: number;
  purchaseCount: number;
  history: { date: string; unitPrice: number; storeName: string; quantity: number }[];
}

export interface ShoppingListItem {
  id: number;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  estimatedUnitPrice: number;
  estimatedTotal: number;
  purchased: boolean;
  source: 'manual' | 'cooking_ai' | 'low_stock';
  notes: string;
  createdAt: string;
}

export interface WasteLogItem {
  id: number;
  inventoryId: number | null;
  itemName: string;
  category: string;
  quantity: number;
  unit: string;
  wasteDate: string;
  reason: string;
  estimatedLoss: number;
  notes: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: number;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  sourcePurchaseId: number | null;
  notes: string;
  createdAt: string;
}

export interface RecipeIngredientStatus {
  name: string;
  requiredQty: number;
  unit: string;
  asRequired?: boolean;
  availableQty: number;
  availableUnit: string;
  status: 'available' | 'partial' | 'missing';
  remainingAfterCooking: number;
  missingQty: number;
  inventoryId: number | null;
}

export interface CookingRecipe {
  id: string;
  title: string;
  description: string;
  category: string;
  prepTime: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  servings: number;
  ingredients: RecipeIngredientStatus[];
  steps: string[];
}

export interface SavedRecipeRecord {
  id: number;
  title: string;
  description: string;
  category: string;
  servings: number;
  prepTime: string;
  difficulty: string;
  ingredients: { name: string; requiredQty: number; unit: string; asRequired?: boolean }[];
  steps: string[];
  cookedCount: number;
  lastCookedAt: string | null;
  createdAt: string;
}

export interface ChatMessage {
  id: number;
  agentType: 'assistant' | 'cooking';
  role: 'user' | 'assistant';
  content: string;
  structuredData: {
    recipes?: CookingRecipe[];
    followUpQuestion?: string;
    needsServingCount?: boolean;
    analyzedIngredients?: string[];
  } | null;
  createdAt: string;
}

export interface AppSettings {
  lowStockThresholdDefault: number;
  expiryWarningDays: number;
  autoAddPurchasesToInventory: boolean;
  autoLogPurchasesAsExpenses: boolean;
  compactTables: boolean;
  aiTone: 'practical' | 'detailed';
}

export interface AIStatus {
  configured: boolean;
  model: string;
}

export interface BootstrapData {
  household: HouseholdProfile;
  inventory: InventoryItem[];
  purchases: PurchaseRecord[];
  priceComparisons: PriceComparisonItem[];
  shoppingList: ShoppingListItem[];
  wasteLogs: WasteLogItem[];
  expenses: ExpenseRecord[];
  savedRecipes: SavedRecipeRecord[];
  assistantHistory: ChatMessage[];
  cookingHistory: ChatMessage[];
  settings: AppSettings;
  aiStatus: AIStatus;
}
