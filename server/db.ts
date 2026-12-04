import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import {
  convertQuantity,
  namesMatch,
  normalizeItemName,
  normalizeUnit,
  roundQty,
} from '../shared/units.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'wisecart.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS household (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL DEFAULT 'Home Kitchen',
    member_count INTEGER NOT NULL DEFAULT 4,
    monthly_budget REAL NOT NULL DEFAULT 15000,
    currency_symbol TEXT NOT NULL DEFAULT '₹',
    dietary_preferences TEXT NOT NULL DEFAULT '["Balanced Home Cooking"]',
    grocery_requirements TEXT NOT NULL DEFAULT 'Fresh vegetables, staples, dairy, and pantry essentials',
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Pantry',
    quantity REAL NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'pcs',
    min_stock REAL NOT NULL DEFAULT 1,
    storage_location TEXT NOT NULL DEFAULT 'Pantry',
    purchase_date TEXT NOT NULL,
    expiry_date TEXT NOT NULL DEFAULT '',
    unit_price REAL NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Groceries',
    quantity REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'pcs',
    unit_price REAL NOT NULL,
    total_price REAL NOT NULL,
    purchase_date TEXT NOT NULL,
    store_name TEXT NOT NULL DEFAULT 'Local Market',
    notes TEXT NOT NULL DEFAULT '',
    added_to_inventory INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shopping_list (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Groceries',
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'pcs',
    estimated_unit_price REAL NOT NULL DEFAULT 0,
    estimated_total REAL NOT NULL DEFAULT 0,
    purchased INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'manual',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS waste_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inventory_id INTEGER,
    item_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Produce',
    quantity REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'pcs',
    waste_date TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT 'Spoiled / Expired',
    estimated_loss REAL NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Groceries',
    amount REAL NOT NULL,
    expense_date TEXT NOT NULL,
    source_purchase_id INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Savory Meal',
    servings INTEGER NOT NULL DEFAULT 2,
    prep_time TEXT NOT NULL DEFAULT '25 mins',
    difficulty TEXT NOT NULL DEFAULT 'Easy',
    ingredients_json TEXT NOT NULL,
    steps_json TEXT NOT NULL,
    cooked_count INTEGER NOT NULL DEFAULT 0,
    last_cooked_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_type TEXT NOT NULL CHECK (agent_type IN ('assistant', 'cooking')),
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    structured_data TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function formatDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

const DEFAULT_SETTINGS = {
  lowStockThresholdDefault: 2,
  expiryWarningDays: 4,
  autoAddPurchasesToInventory: true,
  autoLogPurchasesAsExpenses: true,
  compactTables: false,
  aiTone: 'practical',
};

export function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function initializeDatabaseSeed(): void {
  const now = new Date().toISOString();

  const existingHousehold = db.prepare('SELECT id FROM household WHERE id = 1').get();
  if (!existingHousehold) {
    db.prepare(`
      INSERT INTO household (id, name, member_count, monthly_budget, currency_symbol, dietary_preferences, grocery_requirements, notes, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Greenwood Family Kitchen',
      4,
      14000,
      '₹',
      JSON.stringify(['Home-Cooked Meals', 'Fresh Produce', 'Minimal Food Waste']),
      'Weekly fresh vegetables, staples (rice, flour, oil), dairy, eggs, and seasonal fruits.',
      'Cooking primarily for 4 family members with balanced breakfast and dinner.',
      now
    );
  }

  const settingsCount = db.prepare('SELECT COUNT(*) as count FROM app_settings').get() as { count: number };
  if (settingsCount.count === 0) {
    const stmt = db.prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      stmt.run(k, JSON.stringify(v));
    }
  }

  const invCount = db.prepare('SELECT COUNT(*) as count FROM inventory').get() as { count: number };
  const purchaseCount = db.prepare('SELECT COUNT(*) as count FROM purchases').get() as { count: number };

  if (invCount.count === 0 && purchaseCount.count === 0) {
    runInTransaction(() => {
      const insertInv = db.prepare(`
        INSERT INTO inventory (name, category, quantity, unit, min_stock, storage_location, purchase_date, expiry_date, unit_price, notes, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const seedInventory = [
        ['Tomato', 'Vegetables', 6, 'pcs', 4, 'Refrigerator', formatDateOffset(-2), formatDateOffset(3), 8, 'Ripe red tomatoes', now],
        ['Onion', 'Vegetables', 8, 'pcs', 4, 'Pantry Basket', formatDateOffset(-4), formatDateOffset(14), 6, 'Medium red onions', now],
        ['Rice', 'Grains & Staples', 2.5, 'kg', 1, 'Dry Pantry', formatDateOffset(-10), formatDateOffset(180), 72, 'Basmati & daily rice', now],
        ['Cooking Oil', 'Oils & Condiments', 850, 'ml', 300, 'Spice Rack', formatDateOffset(-12), formatDateOffset(150), 0.16, 'Cold-pressed sunflower oil', now],
        ['Salt', 'Spices & Seasoning', 500, 'g', 150, 'Spice Rack', formatDateOffset(-25), formatDateOffset(365), 0.03, 'Iodized cooking salt', now],
        ['Sugar', 'Grains & Staples', 750, 'g', 250, 'Dry Pantry', formatDateOffset(-18), formatDateOffset(300), 0.05, 'Fine cane sugar', now],
        ['Pineapple', 'Fruits', 1, 'pcs', 1, 'Refrigerator', formatDateOffset(-1), formatDateOffset(2), 65, 'Sweet ripe pineapple', now],
        ['Banana', 'Fruits', 5, 'pcs', 3, 'Countertop', formatDateOffset(-2), formatDateOffset(2), 7, 'Ripe yellow bananas', now],
        ['Egg', 'Dairy & Protein', 10, 'pcs', 6, 'Refrigerator', formatDateOffset(-3), formatDateOffset(10), 7.5, 'Farm fresh eggs', now],
        ['Spinach', 'Vegetables', 1, 'bunch', 1, 'Refrigerator', formatDateOffset(-3), formatDateOffset(-1), 25, 'Check freshness immediately', now],
        ['Milk', 'Dairy & Protein', 1, 'L', 1, 'Refrigerator', formatDateOffset(-1), formatDateOffset(2), 64, 'Toned fresh milk', now],
        ['Garlic', 'Vegetables', 150, 'g', 80, 'Pantry Basket', formatDateOffset(-7), formatDateOffset(20), 0.22, 'Whole bulbs', now],
      ];
      for (const row of seedInventory) {
        insertInv.run(...row);
      }

      const insertPurchase = db.prepare(`
        INSERT INTO purchases (item_name, category, quantity, unit, unit_price, total_price, purchase_date, store_name, notes, added_to_inventory, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const seedPurchases = [
        ['Tomato', 'Vegetables', 2, 'kg', 30, 60, formatDateOffset(-16), 'FreshMart', 'Previous batch', 0, now],
        ['Tomato', 'Vegetables', 1.5, 'kg', 40, 60, formatDateOffset(-2), 'FreshMart', 'Latest market purchase', 1, now],
        ['Onion', 'Vegetables', 2, 'kg', 28, 56, formatDateOffset(-18), 'GreenBasket', 'Bulk bag', 0, now],
        ['Onion', 'Vegetables', 2, 'kg', 35, 70, formatDateOffset(-4), 'FreshMart', 'Red onions', 1, now],
        ['Rice', 'Grains & Staples', 5, 'kg', 78, 390, formatDateOffset(-38), 'Metro Wholesale', 'Monthly staple', 0, now],
        ['Rice', 'Grains & Staples', 5, 'kg', 72, 360, formatDateOffset(-10), 'FreshMart', 'Discounted bag', 1, now],
        ['Cooking Oil', 'Oils & Condiments', 1, 'L', 155, 155, formatDateOffset(-32), 'GreenBasket', '1L pouch', 0, now],
        ['Cooking Oil', 'Oils & Condiments', 1, 'L', 162, 162, formatDateOffset(-12), 'FreshMart', '1L bottle', 1, now],
        ['Milk', 'Dairy & Protein', 2, 'L', 62, 124, formatDateOffset(-8), 'DailyDairy', 'Morning delivery', 0, now],
        ['Milk', 'Dairy & Protein', 2, 'L', 64, 128, formatDateOffset(-1), 'DailyDairy', 'Morning delivery', 1, now],
        ['Pineapple', 'Fruits', 1, 'pcs', 65, 65, formatDateOffset(-1), 'Local Fruit Stand', 'Fresh cut', 1, now],
        ['Egg', 'Dairy & Protein', 12, 'pcs', 7.5, 90, formatDateOffset(-3), 'DailyDairy', '1 dozen tray', 1, now],
      ];
      for (const row of seedPurchases) {
        insertPurchase.run(...row);
      }

      const insertExpense = db.prepare(`
        INSERT INTO expenses (title, category, amount, expense_date, source_purchase_id, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const seedExpenses = [
        ['Weekly Produce & Staples (FreshMart)', 'Groceries', 420, formatDateOffset(-16), null, 'Bi-weekly restock', now],
        ['Rice & Cooking Oil Stockup', 'Groceries', 552, formatDateOffset(-10), null, 'Monthly pantry staples', now],
        ['Fresh Vegetables & Fruits', 'Groceries', 285, formatDateOffset(-4), null, 'Onions, tomatoes, bananas', now],
        ['Dairy, Eggs & Pineapple', 'Groceries', 283, formatDateOffset(-1), null, 'DailyDairy & Fruit Stand', now],
        ['Dish Soap & Paper Towels', 'Household Supplies', 310, formatDateOffset(-6), null, 'Kitchen cleaning essentials', now],
        ['Weekend Family Lunch', 'Dining', 640, formatDateOffset(-9), null, 'Takeout meal', now],
      ];
      for (const row of seedExpenses) {
        insertExpense.run(...row);
      }

      const insertShopping = db.prepare(`
        INSERT INTO shopping_list (name, category, quantity, unit, estimated_unit_price, estimated_total, purchased, source, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const seedShopping = [
        ['Paneer', 'Dairy & Protein', 400, 'g', 0.45, 180, 0, 'manual', 'For weekend curry', now],
        ['Coriander Leaves', 'Vegetables', 2, 'bunch', 15, 30, 0, 'manual', 'Fresh garnish', now],
        ['Bread', 'Bakery', 1, 'pack', 45, 45, 1, 'manual', 'Picked up yesterday', now],
      ];
      for (const row of seedShopping) {
        insertShopping.run(...row);
      }

      const insertWaste = db.prepare(`
        INSERT INTO waste_logs (inventory_id, item_name, category, quantity, unit, waste_date, reason, estimated_loss, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const seedWaste = [
        [null, 'Spinach', 'Vegetables', 1, 'bunch', formatDateOffset(-11), 'Wilted before cooking', 25, 'Stored without paper towel wrap', now],
        [null, 'Milk', 'Dairy & Protein', 0.5, 'L', formatDateOffset(-5), 'Past expiry date', 32, 'Left at back of fridge', now],
        [null, 'Tomato', 'Vegetables', 0.5, 'kg', formatDateOffset(-9), 'Overripe / bruised', 20, 'Bottom of vegetable drawer', now],
      ];
      for (const row of seedWaste) {
        insertWaste.run(...row);
      }
    });
  }
}

export function getSettings(): Record<string, unknown> {
  const rows = db.prepare('SELECT key, value FROM app_settings').all() as { key: string; value: string }[];
  const result: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    try {
      result[row.key] = JSON.parse(row.value);
    } catch {
      result[row.key] = row.value;
    }
  }
  return result;
}

export function getHousehold() {
  const row = db.prepare('SELECT * FROM household WHERE id = 1').get() as Record<string, unknown> | undefined;
  if (!row) {
    return {
      id: 1,
      name: 'Home Kitchen',
      memberCount: 4,
      monthlyBudget: 14000,
      currencySymbol: '₹',
      dietaryPreferences: [],
      groceryRequirements: '',
      notes: '',
      updatedAt: new Date().toISOString(),
    };
  }
  let prefs: string[] = [];
  try {
    prefs = JSON.parse(String(row.dietary_preferences || '[]'));
  } catch {
    prefs = [];
  }
  return {
    id: Number(row.id),
    name: String(row.name),
    memberCount: Number(row.member_count),
    monthlyBudget: Number(row.monthly_budget),
    currencySymbol: String(row.currency_symbol || '₹'),
    dietaryPreferences: prefs,
    groceryRequirements: String(row.grocery_requirements || ''),
    notes: String(row.notes || ''),
    updatedAt: String(row.updated_at),
  };
}

export function getInventory() {
  const rows = db.prepare('SELECT * FROM inventory ORDER BY updated_at DESC, id DESC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    category: String(r.category),
    quantity: Number(r.quantity),
    unit: String(r.unit),
    minStock: Number(r.min_stock),
    storageLocation: String(r.storage_location),
    purchaseDate: String(r.purchase_date),
    expiryDate: String(r.expiry_date || ''),
    unitPrice: Number(r.unit_price),
    notes: String(r.notes || ''),
    updatedAt: String(r.updated_at),
  }));
}

export function getPurchases() {
  const rows = db
    .prepare('SELECT * FROM purchases ORDER BY purchase_date DESC, id DESC')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    itemName: String(r.item_name),
    category: String(r.category),
    quantity: Number(r.quantity),
    unit: String(r.unit),
    unitPrice: Number(r.unit_price),
    totalPrice: Number(r.total_price),
    purchaseDate: String(r.purchase_date),
    storeName: String(r.store_name),
    notes: String(r.notes || ''),
    addedToInventory: Boolean(r.added_to_inventory),
    createdAt: String(r.created_at),
  }));
}

export function getPriceComparisons() {
  const purchases = getPurchases();
  const grouped = new Map<string, typeof purchases>();

  for (const p of purchases) {
    const key = `${normalizeItemName(p.itemName)}__${normalizeUnit(p.unit)}`;
    const list = grouped.get(key) || [];
    list.push(p);
    grouped.set(key, list);
  }

  const comparisons = [];
  for (const [, list] of grouped.entries()) {
    // Sort chronological oldest -> newest
    const sorted = [...list].sort((a, b) => {
      const cmp = a.purchaseDate.localeCompare(b.purchaseDate);
      return cmp !== 0 ? cmp : a.id - b.id;
    });
    const latest = sorted[sorted.length - 1];
    const previous = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
    const delta = previous ? roundQty(latest.unitPrice - previous.unitPrice) : 0;
    const percentChange =
      previous && previous.unitPrice > 0
        ? Math.round(((latest.unitPrice - previous.unitPrice) / previous.unitPrice) * 1000) / 10
        : 0;

    comparisons.push({
      itemName: latest.itemName,
      unit: latest.unit,
      previousPrice: previous ? previous.unitPrice : null,
      previousDate: previous ? previous.purchaseDate : null,
      latestPrice: latest.unitPrice,
      latestDate: latest.purchaseDate,
      latestStore: latest.storeName,
      delta,
      percentChange,
      purchaseCount: sorted.length,
      history: sorted.map((s) => ({
        date: s.purchaseDate,
        unitPrice: s.unitPrice,
        storeName: s.storeName,
        quantity: s.quantity,
      })),
    });
  }

  comparisons.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || b.latestDate.localeCompare(a.latestDate));
  return comparisons;
}

export function getShoppingList() {
  const rows = db
    .prepare('SELECT * FROM shopping_list ORDER BY purchased ASC, id DESC')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    category: String(r.category),
    quantity: Number(r.quantity),
    unit: String(r.unit),
    estimatedUnitPrice: Number(r.estimated_unit_price),
    estimatedTotal: Number(r.estimated_total),
    purchased: Boolean(r.purchased),
    source: (String(r.source) as 'manual' | 'cooking_ai' | 'low_stock') || 'manual',
    notes: String(r.notes || ''),
    createdAt: String(r.created_at),
  }));
}

export function getWasteLogs() {
  const rows = db
    .prepare('SELECT * FROM waste_logs ORDER BY waste_date DESC, id DESC')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    inventoryId: r.inventory_id !== null && r.inventory_id !== undefined ? Number(r.inventory_id) : null,
    itemName: String(r.item_name),
    category: String(r.category),
    quantity: Number(r.quantity),
    unit: String(r.unit),
    wasteDate: String(r.waste_date),
    reason: String(r.reason),
    estimatedLoss: Number(r.estimated_loss),
    notes: String(r.notes || ''),
    createdAt: String(r.created_at),
  }));
}

export function getExpenses() {
  const rows = db
    .prepare('SELECT * FROM expenses ORDER BY expense_date DESC, id DESC')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    title: String(r.title),
    category: String(r.category),
    amount: Number(r.amount),
    expenseDate: String(r.expense_date),
    sourcePurchaseId:
      r.source_purchase_id !== null && r.source_purchase_id !== undefined ? Number(r.source_purchase_id) : null,
    notes: String(r.notes || ''),
    createdAt: String(r.created_at),
  }));
}

export function getSavedRecipes() {
  const rows = db.prepare('SELECT * FROM saved_recipes ORDER BY id DESC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    title: String(r.title),
    description: String(r.description || ''),
    category: String(r.category || 'Savory Meal'),
    servings: Number(r.servings),
    prepTime: String(r.prep_time),
    difficulty: String(r.difficulty),
    ingredients: JSON.parse(String(r.ingredients_json || '[]')),
    steps: JSON.parse(String(r.steps_json || '[]')),
    cookedCount: Number(r.cooked_count),
    lastCookedAt: r.last_cooked_at ? String(r.last_cooked_at) : null,
    createdAt: String(r.created_at),
  }));
}

export function getChatMessages(agentType: 'assistant' | 'cooking') {
  const rows = db
    .prepare('SELECT * FROM chat_messages WHERE agent_type = ? ORDER BY id ASC')
    .all(agentType) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    agentType: String(r.agent_type) as 'assistant' | 'cooking',
    role: String(r.role) as 'user' | 'assistant',
    content: String(r.content),
    structuredData: r.structured_data ? JSON.parse(String(r.structured_data)) : null,
    createdAt: String(r.created_at),
  }));
}

export function evaluateIngredientsAgainstInventory(
  ingredients: { name: string; requiredQty: number; unit: string; asRequired?: boolean }[]
) {
  const inventory = getInventory();
  return ingredients.map((ing) => {
    const match = inventory.find((inv) => namesMatch(inv.name, ing.name));
    if (!match) {
      return {
        name: ing.name,
        requiredQty: roundQty(ing.requiredQty),
        unit: ing.unit,
        asRequired: Boolean(ing.asRequired),
        availableQty: 0,
        availableUnit: ing.unit,
        status: 'missing' as const,
        remainingAfterCooking: 0,
        missingQty: ing.asRequired ? 0 : roundQty(ing.requiredQty),
        inventoryId: null,
      };
    }

    if (ing.asRequired) {
      return {
        name: ing.name,
        requiredQty: roundQty(ing.requiredQty),
        unit: ing.unit,
        asRequired: true,
        availableQty: roundQty(match.quantity),
        availableUnit: match.unit,
        status: match.quantity > 0 ? ('available' as const) : ('missing' as const),
        remainingAfterCooking: roundQty(match.quantity),
        missingQty: match.quantity > 0 ? 0 : 1,
        inventoryId: match.id,
      };
    }

    const convertedReq = convertQuantity(ing.requiredQty, ing.unit, match.unit);
    if (!convertedReq.convertible) {
      // Incompatible units (e.g., bunch vs g): treat as available if stock > 0, warn gently via availableUnit
      const hasStock = match.quantity > 0;
      return {
        name: ing.name,
        requiredQty: roundQty(ing.requiredQty),
        unit: ing.unit,
        asRequired: false,
        availableQty: roundQty(match.quantity),
        availableUnit: match.unit,
        status: hasStock ? ('available' as const) : ('missing' as const),
        remainingAfterCooking: roundQty(match.quantity),
        missingQty: hasStock ? 0 : roundQty(ing.requiredQty),
        inventoryId: match.id,
      };
    }

    const reqInInvUnit = convertedReq.value;
    const availInInvUnit = match.quantity;
    const remaining = roundQty(Math.max(0, availInInvUnit - reqInInvUnit));
    const deficitInInvUnit = Math.max(0, reqInInvUnit - availInInvUnit);
    const deficitInReqUnit = convertQuantity(deficitInInvUnit, match.unit, ing.unit).value;

    let status: 'available' | 'partial' | 'missing' = 'available';
    if (availInInvUnit <= 0) status = 'missing';
    else if (availInInvUnit + 0.0001 < reqInInvUnit) status = 'partial';

    return {
      name: ing.name,
      requiredQty: roundQty(ing.requiredQty),
      unit: ing.unit,
      asRequired: false,
      availableQty: roundQty(availInInvUnit),
      availableUnit: match.unit,
      status,
      remainingAfterCooking: remaining,
      missingQty: roundQty(deficitInReqUnit),
      inventoryId: match.id,
    };
  });
}

export function getBootstrapSnapshot() {
  return {
    household: getHousehold(),
    inventory: getInventory(),
    purchases: getPurchases(),
    priceComparisons: getPriceComparisons(),
    shoppingList: getShoppingList(),
    wasteLogs: getWasteLogs(),
    expenses: getExpenses(),
    savedRecipes: getSavedRecipes(),
    assistantHistory: getChatMessages('assistant'),
    cookingHistory: getChatMessages('cooking'),
    settings: getSettings(),
  };
}
