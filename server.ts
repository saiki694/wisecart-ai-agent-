import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  db,
  evaluateIngredientsAgainstInventory,
  getBootstrapSnapshot,
  getChatMessages,
  getInventory,
  getPriceComparisons,
  getSettings,
  initializeDatabaseSeed,
  runInTransaction,
} from './server/db.ts';
import {
  ACTIVE_GEMINI_MODEL,
  isGeminiConfigured,
  runCookingAIAgent,
  runHouseholdAssistant,
} from './server/ai.ts';
import { convertQuantity, namesMatch, normalizeItemName, normalizeUnit, roundQty } from './shared/units.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initializeDatabaseSeed();

const app = express();
app.use(express.json({ limit: '5mb' }));

function cleanString(val: unknown, maxLen = 300): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanPositiveNumber(val: unknown, allowZero = false): number | null {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  if (allowZero ? num < 0 : num <= 0) return null;
  return roundQty(num);
}

function isValidDateStr(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

// Health & Bootstrap
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: isGeminiConfigured(), model: ACTIVE_GEMINI_MODEL });
});

app.get('/api/bootstrap', (_req, res) => {
  try {
    const snapshot = getBootstrapSnapshot();
    res.json({
      ...snapshot,
      aiStatus: {
        configured: isGeminiConfigured(),
        model: ACTIVE_GEMINI_MODEL,
      },
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Failed to load household data.' });
  }
});

// Inventory CRUD
app.post('/api/inventory', (req, res) => {
  try {
    const name = cleanString(req.body.name, 120);
    const category = cleanString(req.body.category, 80) || 'Pantry';
    const quantity = cleanPositiveNumber(req.body.quantity, true);
    const unit = normalizeUnit(cleanString(req.body.unit, 30) || 'pcs');
    const minStock = cleanPositiveNumber(req.body.minStock, true) ?? 1;
    const storageLocation = cleanString(req.body.storageLocation, 80) || 'Pantry';
    const purchaseDate = isValidDateStr(req.body.purchaseDate)
      ? req.body.purchaseDate
      : new Date().toISOString().slice(0, 10);
    const expiryDate = isValidDateStr(req.body.expiryDate) ? req.body.expiryDate : '';
    const unitPrice = cleanPositiveNumber(req.body.unitPrice, true) ?? 0;
    const notes = cleanString(req.body.notes, 300);

    if (!name) {
      res.status(400).json({ error: 'Item name is required.' });
      return;
    }
    if (quantity === null) {
      res.status(400).json({ error: 'Quantity must be a valid non-negative number.' });
      return;
    }

    const now = new Date().toISOString();
    const existing = getInventory().find(
      (i) => normalizeItemName(i.name) === normalizeItemName(name) && normalizeUnit(i.unit) === unit
    );

    if (existing && !req.body.forceSeparate) {
      const updatedQty = roundQty(existing.quantity + quantity);
      db.prepare(`
        UPDATE inventory
        SET quantity = ?, category = ?, min_stock = ?, storage_location = ?, purchase_date = ?, expiry_date = ?, unit_price = ?, notes = ?, updated_at = ?
        WHERE id = ?
      `).run(
        updatedQty,
        category,
        minStock,
        storageLocation,
        purchaseDate,
        expiryDate || existing.expiryDate,
        unitPrice > 0 ? unitPrice : existing.unitPrice,
        notes || existing.notes,
        now,
        existing.id
      );
    } else {
      db.prepare(`
        INSERT INTO inventory (name, category, quantity, unit, min_stock, storage_location, purchase_date, expiry_date, unit_price, notes, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(name, category, quantity, unit, minStock, storageLocation, purchaseDate, expiryDate, unitPrice, notes, now);
    }

    res.json({ inventory: getInventory() });
  } catch (err) {
    console.error('Add inventory error:', err);
    res.status(500).json({ error: 'Could not save inventory item.' });
  }
});

app.put('/api/inventory/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid inventory ID.' });
      return;
    }
    const name = cleanString(req.body.name, 120);
    const category = cleanString(req.body.category, 80) || 'Pantry';
    const quantity = cleanPositiveNumber(req.body.quantity, true);
    const unit = normalizeUnit(cleanString(req.body.unit, 30) || 'pcs');
    const minStock = cleanPositiveNumber(req.body.minStock, true) ?? 1;
    const storageLocation = cleanString(req.body.storageLocation, 80) || 'Pantry';
    const purchaseDate = isValidDateStr(req.body.purchaseDate)
      ? req.body.purchaseDate
      : new Date().toISOString().slice(0, 10);
    const expiryDate = isValidDateStr(req.body.expiryDate) ? req.body.expiryDate : '';
    const unitPrice = cleanPositiveNumber(req.body.unitPrice, true) ?? 0;
    const notes = cleanString(req.body.notes, 300);

    if (!name || quantity === null) {
      res.status(400).json({ error: 'Valid name and quantity are required.' });
      return;
    }

    const result = db
      .prepare(`
        UPDATE inventory
        SET name = ?, category = ?, quantity = ?, unit = ?, min_stock = ?, storage_location = ?, purchase_date = ?, expiry_date = ?, unit_price = ?, notes = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        name,
        category,
        quantity,
        unit,
        minStock,
        storageLocation,
        purchaseDate,
        expiryDate,
        unitPrice,
        notes,
        new Date().toISOString(),
        id
      );

    if (result.changes === 0) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }
    res.json({ inventory: getInventory() });
  } catch (err) {
    console.error('Update inventory error:', err);
    res.status(500).json({ error: 'Could not update inventory item.' });
  }
});

app.delete('/api/inventory/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid inventory ID.' });
      return;
    }
    db.prepare('DELETE FROM inventory WHERE id = ?').run(id);
    res.json({ inventory: getInventory() });
  } catch (err) {
    console.error('Delete inventory error:', err);
    res.status(500).json({ error: 'Could not delete inventory item.' });
  }
});

// Purchases & Price History
app.post('/api/purchases', (req, res) => {
  try {
    const itemName = cleanString(req.body.itemName, 120);
    const category = cleanString(req.body.category, 80) || 'Groceries';
    const quantity = cleanPositiveNumber(req.body.quantity, false);
    const unit = normalizeUnit(cleanString(req.body.unit, 30) || 'pcs');
    const unitPrice = cleanPositiveNumber(req.body.unitPrice, true);
    const purchaseDate = isValidDateStr(req.body.purchaseDate)
      ? req.body.purchaseDate
      : new Date().toISOString().slice(0, 10);
    const expiryDate = isValidDateStr(req.body.expiryDate) ? req.body.expiryDate : '';
    const storeName = cleanString(req.body.storeName, 100) || 'Local Store';
    const storageLocation = cleanString(req.body.storageLocation, 80) || 'Pantry';
    const notes = cleanString(req.body.notes, 300);

    const settings = getSettings();
    const addToInventory =
      req.body.addToInventory !== undefined
        ? Boolean(req.body.addToInventory)
        : Boolean(settings.autoAddPurchasesToInventory);
    const logAsExpense =
      req.body.logAsExpense !== undefined
        ? Boolean(req.body.logAsExpense)
        : Boolean(settings.autoLogPurchasesAsExpenses);

    if (!itemName) {
      res.status(400).json({ error: 'Grocery item name is required.' });
      return;
    }
    if (quantity === null) {
      res.status(400).json({ error: 'Quantity must be greater than zero.' });
      return;
    }
    if (unitPrice === null) {
      res.status(400).json({ error: 'Unit price must be zero or greater.' });
      return;
    }

    const totalPrice = roundQty(quantity * unitPrice);
    const now = new Date().toISOString();

    runInTransaction(() => {
      const insertPurchaseRes = db
        .prepare(`
          INSERT INTO purchases (item_name, category, quantity, unit, unit_price, total_price, purchase_date, store_name, notes, added_to_inventory, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          itemName,
          category,
          quantity,
          unit,
          unitPrice,
          totalPrice,
          purchaseDate,
          storeName,
          notes,
          addToInventory ? 1 : 0,
          now
        );

      const purchaseId = Number(insertPurchaseRes.lastInsertRowid);

      if (addToInventory) {
        const existing = getInventory().find((i) => namesMatch(i.name, itemName));
        if (existing) {
          const conv = convertQuantity(quantity, unit, existing.unit);
          const addedQty = conv.convertible ? conv.value : quantity;
          const updatedUnitPrice =
            conv.convertible && addedQty > 0 ? roundQty(totalPrice / addedQty) : unitPrice;
          db.prepare(`
            UPDATE inventory
            SET quantity = ?, unit_price = ?, purchase_date = ?, expiry_date = CASE WHEN ? != '' THEN ? ELSE expiry_date END, updated_at = ?
            WHERE id = ?
          `).run(
            roundQty(existing.quantity + addedQty),
            updatedUnitPrice > 0 ? updatedUnitPrice : existing.unitPrice,
            purchaseDate,
            expiryDate,
            expiryDate,
            now,
            existing.id
          );
        } else {
          const defaultMin = Number(settings.lowStockThresholdDefault || 2);
          db.prepare(`
            INSERT INTO inventory (name, category, quantity, unit, min_stock, storage_location, purchase_date, expiry_date, unit_price, notes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            itemName,
            category,
            quantity,
            unit,
            defaultMin,
            storageLocation,
            purchaseDate,
            expiryDate,
            unitPrice,
            notes,
            now
          );
        }
      }

      if (logAsExpense && totalPrice > 0) {
        db.prepare(`
          INSERT INTO expenses (title, category, amount, expense_date, source_purchase_id, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(`${itemName} (${storeName})`, 'Groceries', totalPrice, purchaseDate, purchaseId, notes, now);
      }
    });

    res.json(getBootstrapSnapshot());
  } catch (err) {
    console.error('Create purchase error:', err);
    res.status(500).json({ error: 'Failed to log purchase.' });
  }
});

app.delete('/api/purchases/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid purchase ID.' });
      return;
    }
    runInTransaction(() => {
      db.prepare('DELETE FROM expenses WHERE source_purchase_id = ?').run(id);
      db.prepare('DELETE FROM purchases WHERE id = ?').run(id);
    });
    res.json(getBootstrapSnapshot());
  } catch (err) {
    console.error('Delete purchase error:', err);
    res.status(500).json({ error: 'Failed to delete purchase.' });
  }
});

// Shopping List
app.post('/api/shopping-list', (req, res) => {
  try {
    const name = cleanString(req.body.name, 120);
    const category = cleanString(req.body.category, 80) || 'Groceries';
    const quantity = cleanPositiveNumber(req.body.quantity, false) ?? 1;
    const unit = normalizeUnit(cleanString(req.body.unit, 30) || 'pcs');
    const estimatedUnitPrice = cleanPositiveNumber(req.body.estimatedUnitPrice, true) ?? 0;
    const source = ['manual', 'cooking_ai', 'low_stock'].includes(req.body.source) ? req.body.source : 'manual';
    const notes = cleanString(req.body.notes, 200);

    if (!name) {
      res.status(400).json({ error: 'Item name is required.' });
      return;
    }

    const now = new Date().toISOString();
    const existingRows = db
      .prepare('SELECT * FROM shopping_list WHERE purchased = 0')
      .all() as Record<string, unknown>[];
    const dup = existingRows.find((r) => namesMatch(String(r.name), name));

    if (dup) {
      const conv = convertQuantity(quantity, unit, String(dup.unit));
      const newQty = roundQty(Number(dup.quantity) + (conv.convertible ? conv.value : quantity));
      const price = estimatedUnitPrice > 0 ? estimatedUnitPrice : Number(dup.estimated_unit_price);
      db.prepare(`
        UPDATE shopping_list
        SET quantity = ?, estimated_unit_price = ?, estimated_total = ?, notes = COALESCE(NULLIF(?, ''), notes)
        WHERE id = ?
      `).run(newQty, price, roundQty(newQty * price), notes, Number(dup.id));
    } else {
      db.prepare(`
        INSERT INTO shopping_list (name, category, quantity, unit, estimated_unit_price, estimated_total, purchased, source, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      `).run(
        name,
        category,
        quantity,
        unit,
        estimatedUnitPrice,
        roundQty(quantity * estimatedUnitPrice),
        source,
        notes,
        now
      );
    }

    res.json({ shoppingList: getBootstrapSnapshot().shoppingList });
  } catch (err) {
    console.error('Add shopping item error:', err);
    res.status(500).json({ error: 'Could not add shopping list item.' });
  }
});

app.post('/api/shopping-list/bulk-missing', (req, res) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const recipeTitle = cleanString(req.body.recipeTitle, 100);
    if (items.length === 0) {
      res.status(400).json({ error: 'No missing ingredients provided.' });
      return;
    }

    const now = new Date().toISOString();
    const addedNames: string[] = [];
    const mergedNames: string[] = [];

    runInTransaction(() => {
      const unpurchased = db
        .prepare('SELECT * FROM shopping_list WHERE purchased = 0')
        .all() as Record<string, unknown>[];

      for (const raw of items) {
        const name = cleanString(raw.name, 120);
        const qty = cleanPositiveNumber(raw.quantity ?? raw.missingQty ?? raw.requiredQty, false) ?? 1;
        const unit = normalizeUnit(cleanString(raw.unit, 30) || 'pcs');
        if (!name) continue;

        const existing = unpurchased.find((r) => namesMatch(String(r.name), name));
        if (existing) {
          const conv = convertQuantity(qty, unit, String(existing.unit));
          const updatedQty = roundQty(Number(existing.quantity) + (conv.convertible ? conv.value : qty));
          const unitPrice = Number(existing.estimated_unit_price || 0);
          db.prepare('UPDATE shopping_list SET quantity = ?, estimated_total = ? WHERE id = ?').run(
            updatedQty,
            roundQty(updatedQty * unitPrice),
            Number(existing.id)
          );
          existing.quantity = updatedQty;
          mergedNames.push(name);
        } else {
          // Estimate unit price from purchase price history if available
          const priceHist = getPriceComparisons().find((p) => namesMatch(p.itemName, name));
          let estUnitPrice = 0;
          if (priceHist) {
            const conv = convertQuantity(1, unit, priceHist.unit);
            estUnitPrice = conv.convertible ? roundQty(priceHist.latestPrice * conv.value) : 0;
          }
          const estTotal = roundQty(qty * estUnitPrice);
          const inserted = db
            .prepare(`
              INSERT INTO shopping_list (name, category, quantity, unit, estimated_unit_price, estimated_total, purchased, source, notes, created_at)
              VALUES (?, ?, ?, ?, ?, ?, 0, 'cooking_ai', ?, ?)
            `)
            .run(
              name,
              'Groceries',
              qty,
              unit,
              estUnitPrice,
              estTotal,
              recipeTitle ? `Needed for ${recipeTitle}` : 'Added from Cooking AI',
              now
            );
          unpurchased.push({
            id: Number(inserted.lastInsertRowid),
            name,
            quantity: qty,
            unit,
            estimated_unit_price: estUnitPrice,
          });
          addedNames.push(name);
        }
      }
    });

    res.json({
      shoppingList: getBootstrapSnapshot().shoppingList,
      addedNames,
      mergedNames,
    });
  } catch (err) {
    console.error('Bulk missing error:', err);
    res.status(500).json({ error: 'Could not add missing ingredients to shopping list.' });
  }
});

app.put('/api/shopping-list/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid shopping item ID.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM shopping_list WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Shopping item not found.' });
      return;
    }

    const name = req.body.name !== undefined ? cleanString(req.body.name, 120) : String(existing.name);
    const category = req.body.category !== undefined ? cleanString(req.body.category, 80) : String(existing.category);
    const quantity =
      req.body.quantity !== undefined
        ? cleanPositiveNumber(req.body.quantity, false) ?? Number(existing.quantity)
        : Number(existing.quantity);
    const unit = req.body.unit !== undefined ? normalizeUnit(cleanString(req.body.unit, 30)) : String(existing.unit);
    const estimatedUnitPrice =
      req.body.estimatedUnitPrice !== undefined
        ? cleanPositiveNumber(req.body.estimatedUnitPrice, true) ?? Number(existing.estimated_unit_price)
        : Number(existing.estimated_unit_price);
    const purchased =
      req.body.purchased !== undefined ? (req.body.purchased ? 1 : 0) : Number(existing.purchased);
    const notes = req.body.notes !== undefined ? cleanString(req.body.notes, 200) : String(existing.notes);

    db.prepare(`
      UPDATE shopping_list
      SET name = ?, category = ?, quantity = ?, unit = ?, estimated_unit_price = ?, estimated_total = ?, purchased = ?, notes = ?
      WHERE id = ?
    `).run(name, category, quantity, unit, estimatedUnitPrice, roundQty(quantity * estimatedUnitPrice), purchased, notes, id);

    res.json({ shoppingList: getBootstrapSnapshot().shoppingList });
  } catch (err) {
    console.error('Update shopping item error:', err);
    res.status(500).json({ error: 'Failed to update shopping list item.' });
  }
});

app.delete('/api/shopping-list/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM shopping_list WHERE id = ?').run(id);
    res.json({ shoppingList: getBootstrapSnapshot().shoppingList });
  } catch (err) {
    console.error('Delete shopping item error:', err);
    res.status(500).json({ error: 'Failed to remove shopping item.' });
  }
});

// Cooking AI evaluation & confirmation
app.post('/api/cooking/evaluate', (req, res) => {
  try {
    const ingredients = Array.isArray(req.body.ingredients) ? req.body.ingredients : [];
    const evaluated = evaluateIngredientsAgainstInventory(ingredients);
    res.json({ ingredients: evaluated });
  } catch (err) {
    console.error('Evaluate cooking error:', err);
    res.status(500).json({ error: 'Failed to evaluate recipe against inventory.' });
  }
});

app.post('/api/cooking/confirm', (req, res) => {
  try {
    const title = cleanString(req.body.title, 140) || 'Home Cooked Dish';
    const servings = cleanPositiveNumber(req.body.servings, false) ?? 2;
    const ingredients = Array.isArray(req.body.ingredients) ? req.body.ingredients : [];

    const deductions: { name: string; deducted: number; unit: string; remaining: number }[] = [];
    const now = new Date().toISOString();

    runInTransaction(() => {
      const currentInv = getInventory();
      for (const ing of ingredients) {
        if (ing.asRequired) continue;
        const reqQty = Number(ing.requiredQty || 0);
        if (!Number.isFinite(reqQty) || reqQty <= 0) continue;

        const match =
          (ing.inventoryId && currentInv.find((i) => i.id === Number(ing.inventoryId))) ||
          currentInv.find((i) => namesMatch(i.name, String(ing.name || '')));
        if (!match) continue;

        const conv = convertQuantity(reqQty, String(ing.unit || match.unit), match.unit);
        const deductAmt = conv.convertible ? conv.value : 0;
        if (deductAmt <= 0) continue;

        const actualDeducted = roundQty(Math.min(match.quantity, deductAmt));
        const remaining = roundQty(Math.max(0, match.quantity - actualDeducted));
        match.quantity = remaining;

        db.prepare('UPDATE inventory SET quantity = ?, updated_at = ? WHERE id = ?').run(remaining, now, match.id);
        deductions.push({
          name: match.name,
          deducted: actualDeducted,
          unit: match.unit,
          remaining,
        });
      }

      // If matching saved recipe exists, increment cooked_count
      const saved = db
        .prepare('SELECT id, cooked_count FROM saved_recipes WHERE LOWER(title) = LOWER(?)')
        .get(title) as { id: number; cooked_count: number } | undefined;
      if (saved) {
        db.prepare('UPDATE saved_recipes SET cooked_count = ?, last_cooked_at = ? WHERE id = ?').run(
          saved.cooked_count + 1,
          now,
          saved.id
        );
      }
    });

    res.json({
      inventory: getInventory(),
      savedRecipes: getBootstrapSnapshot().savedRecipes,
      deductions,
      message: `Confirmed cooking "${title}" for ${servings} people. Kitchen inventory updated.`,
    });
  } catch (err) {
    console.error('Confirm cooking error:', err);
    res.status(500).json({ error: 'Could not deduct cooked ingredients from inventory.' });
  }
});

// Saved Recipes
app.post('/api/recipes/save', (req, res) => {
  try {
    const title = cleanString(req.body.title, 140);
    if (!title) {
      res.status(400).json({ error: 'Recipe title is required.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM saved_recipes WHERE LOWER(title) = LOWER(?)').get(title) as
      | { id: number }
      | undefined;

    const description = cleanString(req.body.description, 400);
    const category = cleanString(req.body.category, 60) || 'Savory Meal';
    const servings = Math.max(1, Math.round(Number(req.body.servings || 2)));
    const prepTime = cleanString(req.body.prepTime, 50) || '25 mins';
    const difficulty = cleanString(req.body.difficulty, 30) || 'Easy';
    const ingredientsJson = JSON.stringify(Array.isArray(req.body.ingredients) ? req.body.ingredients : []);
    const stepsJson = JSON.stringify(Array.isArray(req.body.steps) ? req.body.steps : []);
    const now = new Date().toISOString();

    if (existing) {
      db.prepare(`
        UPDATE saved_recipes
        SET description = ?, category = ?, servings = ?, prep_time = ?, difficulty = ?, ingredients_json = ?, steps_json = ?
        WHERE id = ?
      `).run(description, category, servings, prepTime, difficulty, ingredientsJson, stepsJson, existing.id);
    } else {
      db.prepare(`
        INSERT INTO saved_recipes (title, description, category, servings, prep_time, difficulty, ingredients_json, steps_json, cooked_count, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).run(title, description, category, servings, prepTime, difficulty, ingredientsJson, stepsJson, now);
    }

    res.json({ savedRecipes: getBootstrapSnapshot().savedRecipes });
  } catch (err) {
    console.error('Save recipe error:', err);
    res.status(500).json({ error: 'Could not save recipe.' });
  }
});

app.delete('/api/recipes/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM saved_recipes WHERE id = ?').run(id);
    res.json({ savedRecipes: getBootstrapSnapshot().savedRecipes });
  } catch (err) {
    console.error('Delete recipe error:', err);
    res.status(500).json({ error: 'Could not delete saved recipe.' });
  }
});

// Waste Tracker
app.post('/api/waste', (req, res) => {
  try {
    const itemName = cleanString(req.body.itemName, 120);
    const category = cleanString(req.body.category, 80) || 'Produce';
    const quantity = cleanPositiveNumber(req.body.quantity, false);
    const unit = normalizeUnit(cleanString(req.body.unit, 30) || 'pcs');
    const wasteDate = isValidDateStr(req.body.wasteDate)
      ? req.body.wasteDate
      : new Date().toISOString().slice(0, 10);
    const reason = cleanString(req.body.reason, 140) || 'Spoiled / Expired';
    const notes = cleanString(req.body.notes, 300);
    const deductFromInventory = req.body.deductFromInventory !== false;
    const requestedInvId = req.body.inventoryId ? Number(req.body.inventoryId) : null;

    if (!itemName) {
      res.status(400).json({ error: 'Wasted item name is required.' });
      return;
    }
    if (quantity === null) {
      res.status(400).json({ error: 'Wasted quantity must be greater than zero.' });
      return;
    }

    let estimatedLoss = cleanPositiveNumber(req.body.estimatedLoss, true);
    const now = new Date().toISOString();

    runInTransaction(() => {
      const inv = getInventory();
      const matchedInv =
        (requestedInvId && inv.find((i) => i.id === requestedInvId)) || inv.find((i) => namesMatch(i.name, itemName));

      if (estimatedLoss === null || estimatedLoss === 0) {
        if (matchedInv && matchedInv.unitPrice > 0) {
          const conv = convertQuantity(quantity, unit, matchedInv.unit);
          const qtyInInvUnit = conv.convertible ? conv.value : quantity;
          estimatedLoss = roundQty(qtyInInvUnit * matchedInv.unitPrice);
        } else {
          estimatedLoss = 0;
        }
      }

      db.prepare(`
        INSERT INTO waste_logs (inventory_id, item_name, category, quantity, unit, waste_date, reason, estimated_loss, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        matchedInv ? matchedInv.id : null,
        itemName,
        category,
        quantity,
        unit,
        wasteDate,
        reason,
        estimatedLoss,
        notes,
        now
      );

      if (deductFromInventory && matchedInv) {
        const conv = convertQuantity(quantity, unit, matchedInv.unit);
        const deductAmt = conv.convertible ? conv.value : quantity;
        const remaining = roundQty(Math.max(0, matchedInv.quantity - deductAmt));
        db.prepare('UPDATE inventory SET quantity = ?, updated_at = ? WHERE id = ?').run(remaining, now, matchedInv.id);
      }
    });

    res.json(getBootstrapSnapshot());
  } catch (err) {
    console.error('Create waste log error:', err);
    res.status(500).json({ error: 'Could not record waste entry.' });
  }
});

app.delete('/api/waste/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM waste_logs WHERE id = ?').run(id);
    res.json({ wasteLogs: getBootstrapSnapshot().wasteLogs });
  } catch (err) {
    console.error('Delete waste log error:', err);
    res.status(500).json({ error: 'Could not delete waste log.' });
  }
});

// Expenses
app.post('/api/expenses', (req, res) => {
  try {
    const title = cleanString(req.body.title, 140);
    const category = cleanString(req.body.category, 80) || 'Groceries';
    const amount = cleanPositiveNumber(req.body.amount, false);
    const expenseDate = isValidDateStr(req.body.expenseDate)
      ? req.body.expenseDate
      : new Date().toISOString().slice(0, 10);
    const notes = cleanString(req.body.notes, 300);

    if (!title) {
      res.status(400).json({ error: 'Expense title is required.' });
      return;
    }
    if (amount === null) {
      res.status(400).json({ error: 'Expense amount must be greater than zero.' });
      return;
    }

    db.prepare(`
      INSERT INTO expenses (title, category, amount, expense_date, source_purchase_id, notes, created_at)
      VALUES (?, ?, ?, ?, NULL, ?, ?)
    `).run(title, category, amount, expenseDate, notes, new Date().toISOString());

    res.json({ expenses: getBootstrapSnapshot().expenses });
  } catch (err) {
    console.error('Create expense error:', err);
    res.status(500).json({ error: 'Could not log expense.' });
  }
});

app.delete('/api/expenses/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    res.json({ expenses: getBootstrapSnapshot().expenses });
  } catch (err) {
    console.error('Delete expense error:', err);
    res.status(500).json({ error: 'Could not delete expense.' });
  }
});

// Household & Settings
app.put('/api/household', (req, res) => {
  try {
    const name = cleanString(req.body.name, 120) || 'Home Kitchen';
    const memberCount = Math.max(1, Math.min(30, Math.round(Number(req.body.memberCount || 4))));
    const monthlyBudget = cleanPositiveNumber(req.body.monthlyBudget, true) ?? 10000;
    const currencySymbol = cleanString(req.body.currencySymbol, 6) || '₹';
    const dietaryPreferences = Array.isArray(req.body.dietaryPreferences)
      ? req.body.dietaryPreferences.map((p: unknown) => cleanString(p, 60)).filter(Boolean)
      : [];
    const groceryRequirements = cleanString(req.body.groceryRequirements, 500);
    const notes = cleanString(req.body.notes, 500);

    db.prepare(`
      UPDATE household
      SET name = ?, member_count = ?, monthly_budget = ?, currency_symbol = ?, dietary_preferences = ?, grocery_requirements = ?, notes = ?, updated_at = ?
      WHERE id = 1
    `).run(
      name,
      memberCount,
      monthlyBudget,
      currencySymbol,
      JSON.stringify(dietaryPreferences),
      groceryRequirements,
      notes,
      new Date().toISOString()
    );

    res.json({ household: getBootstrapSnapshot().household });
  } catch (err) {
    console.error('Update household error:', err);
    res.status(500).json({ error: 'Could not update household profile.' });
  }
});

app.put('/api/settings', (req, res) => {
  try {
    const updates = req.body || {};
    const stmt = db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)');
    runInTransaction(() => {
      for (const [k, v] of Object.entries(updates)) {
        if (/^[a-zA-Z0-9_]{1,64}$/.test(k)) {
          stmt.run(k, JSON.stringify(v));
        }
      }
    });
    res.json({ settings: getSettings() });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Could not update settings.' });
  }
});

// AI Endpoints (Real Gemini AI on backend)
app.post('/api/ai/assistant', async (req, res) => {
  const message = cleanString(req.body.message, 2000);
  if (!message) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      error:
        'AI connection is unavailable because GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable WISECART AI Assistant.',
    });
    return;
  }

  try {
    const now = new Date().toISOString();
    const reply = await runHouseholdAssistant(message);
    runInTransaction(() => {
      db.prepare(
        'INSERT INTO chat_messages (agent_type, role, content, structured_data, created_at) VALUES (?, ?, ?, NULL, ?)'
      ).run('assistant', 'user', message, now);
      db.prepare(
        'INSERT INTO chat_messages (agent_type, role, content, structured_data, created_at) VALUES (?, ?, ?, NULL, ?)'
      ).run('assistant', 'assistant', reply, new Date().toISOString());
    });
    res.json({
      reply,
      history: getChatMessages('assistant'),
    });
  } catch (err: unknown) {
    console.error('AI Assistant error:', err);
    const msg = err instanceof Error ? err.message : 'Failed to communicate with Gemini API.';
    res.status(502).json({ error: `AI request failed: ${msg}` });
  }
});

app.post('/api/ai/cooking', async (req, res) => {
  const message = cleanString(req.body.message, 2000);
  const ingredients = Array.isArray(req.body.ingredients)
    ? req.body.ingredients.map((i: unknown) => cleanString(i, 80)).filter(Boolean)
    : [];
  const servings = Math.max(1, Math.min(30, Math.round(Number(req.body.servings || 2))));
  const mealStyle = ['any', 'sweet', 'savory'].includes(req.body.mealStyle) ? req.body.mealStyle : 'any';
  const useInventoryStock = Boolean(req.body.useInventoryStock);

  if (!message && ingredients.length === 0) {
    res.status(400).json({ error: 'Please enter ingredients or a cooking question.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      error:
        'Cooking AI connection is unavailable because GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable Cooking AI.',
    });
    return;
  }

  const promptMessage = message || `Suggest recipes I can cook with: ${ingredients.join(', ')}`;

  try {
    const now = new Date().toISOString();
    const result = await runCookingAIAgent({
      message: promptMessage,
      ingredients,
      servings,
      mealStyle,
      useInventoryStock,
    });

    const structuredData = {
      recipes: result.recipes,
      followUpQuestion: result.followUpQuestion,
      needsServingCount: result.needsServingCount,
      analyzedIngredients: result.analyzedIngredients,
    };

    runInTransaction(() => {
      db.prepare(
        'INSERT INTO chat_messages (agent_type, role, content, structured_data, created_at) VALUES (?, ?, ?, NULL, ?)'
      ).run('cooking', 'user', promptMessage, now);
      db.prepare(
        'INSERT INTO chat_messages (agent_type, role, content, structured_data, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run('cooking', 'assistant', result.reply, JSON.stringify(structuredData), new Date().toISOString());
    });

    res.json({
      ...result,
      history: getChatMessages('cooking'),
    });
  } catch (err: unknown) {
    console.error('Cooking AI error:', err);
    const msg = err instanceof Error ? err.message : 'Failed to generate recipes with Gemini API.';
    res.status(502).json({ error: `Cooking AI request failed: ${msg}` });
  }
});

app.delete('/api/ai/history/:agentType', (req, res) => {
  const agentType = req.params.agentType;
  if (agentType !== 'assistant' && agentType !== 'cooking') {
    res.status(400).json({ error: 'Invalid agent type.' });
    return;
  }
  db.prepare('DELETE FROM chat_messages WHERE agent_type = ?').run(agentType);
  res.json({ history: [] });
});

// Backup, Restore & v1 LocalStorage Migration (Preserving existing data safely)
app.get('/api/backup', (_req, res) => {
  try {
    const snapshot = getBootstrapSnapshot();
    res.json({
      version: '2.0',
      exportedAt: new Date().toISOString(),
      data: snapshot,
    });
  } catch (err) {
    console.error('Backup error:', err);
    res.status(500).json({ error: 'Failed to export backup.' });
  }
});

app.post('/api/restore', (req, res) => {
  try {
    const payload = req.body?.data || req.body;
    const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
    if (!payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Invalid backup JSON payload.' });
      return;
    }

    const now = new Date().toISOString();
    runInTransaction(() => {
      if (mode === 'replace') {
        db.prepare('DELETE FROM inventory').run();
        db.prepare('DELETE FROM purchases').run();
        db.prepare('DELETE FROM shopping_list').run();
        db.prepare('DELETE FROM waste_logs').run();
        db.prepare('DELETE FROM expenses').run();
        db.prepare('DELETE FROM saved_recipes').run();
      }

      if (payload.household && typeof payload.household === 'object') {
        const h = payload.household;
        db.prepare(`
          UPDATE household
          SET name = ?, member_count = ?, monthly_budget = ?, currency_symbol = ?, dietary_preferences = ?, grocery_requirements = ?, notes = ?, updated_at = ?
          WHERE id = 1
        `).run(
          cleanString(h.name, 120) || 'Home Kitchen',
          Math.max(1, Math.round(Number(h.memberCount || 4))),
          Number(h.monthlyBudget || 14000),
          cleanString(h.currencySymbol, 6) || '₹',
          JSON.stringify(Array.isArray(h.dietaryPreferences) ? h.dietaryPreferences : []),
          cleanString(h.groceryRequirements, 500),
          cleanString(h.notes, 500),
          now
        );
      }

      if (Array.isArray(payload.inventory)) {
        const existingInv = getInventory();
        const stmt = db.prepare(`
          INSERT INTO inventory (name, category, quantity, unit, min_stock, storage_location, purchase_date, expiry_date, unit_price, notes, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const item of payload.inventory) {
          const name = cleanString(item.name, 120);
          if (!name) continue;
          if (mode === 'merge' && existingInv.some((e) => normalizeItemName(e.name) === normalizeItemName(name))) {
            continue;
          }
          stmt.run(
            name,
            cleanString(item.category, 80) || 'Pantry',
            Number(item.quantity || 0),
            normalizeUnit(String(item.unit || 'pcs')),
            Number(item.minStock || 1),
            cleanString(item.storageLocation, 80) || 'Pantry',
            isValidDateStr(item.purchaseDate) ? item.purchaseDate : now.slice(0, 10),
            isValidDateStr(item.expiryDate) ? item.expiryDate : '',
            Number(item.unitPrice || 0),
            cleanString(item.notes, 300),
            now
          );
        }
      }

      if (Array.isArray(payload.purchases)) {
        const stmt = db.prepare(`
          INSERT INTO purchases (item_name, category, quantity, unit, unit_price, total_price, purchase_date, store_name, notes, added_to_inventory, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const p of payload.purchases) {
          const itemName = cleanString(p.itemName, 120);
          if (!itemName) continue;
          const qty = Number(p.quantity || 1);
          const up = Number(p.unitPrice || 0);
          stmt.run(
            itemName,
            cleanString(p.category, 80) || 'Groceries',
            qty,
            normalizeUnit(String(p.unit || 'pcs')),
            up,
            Number(p.totalPrice ?? roundQty(qty * up)),
            isValidDateStr(p.purchaseDate) ? p.purchaseDate : now.slice(0, 10),
            cleanString(p.storeName, 100) || 'Store',
            cleanString(p.notes, 300),
            p.addedToInventory ? 1 : 0,
            now
          );
        }
      }

      if (Array.isArray(payload.shoppingList)) {
        const stmt = db.prepare(`
          INSERT INTO shopping_list (name, category, quantity, unit, estimated_unit_price, estimated_total, purchased, source, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const s of payload.shoppingList) {
          const name = cleanString(s.name, 120);
          if (!name) continue;
          const qty = Number(s.quantity || 1);
          const up = Number(s.estimatedUnitPrice || 0);
          stmt.run(
            name,
            cleanString(s.category, 80) || 'Groceries',
            qty,
            normalizeUnit(String(s.unit || 'pcs')),
            up,
            Number(s.estimatedTotal ?? roundQty(qty * up)),
            s.purchased ? 1 : 0,
            cleanString(s.source, 30) || 'manual',
            cleanString(s.notes, 200),
            now
          );
        }
      }

      if (Array.isArray(payload.wasteLogs)) {
        const stmt = db.prepare(`
          INSERT INTO waste_logs (inventory_id, item_name, category, quantity, unit, waste_date, reason, estimated_loss, notes, created_at)
          VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const w of payload.wasteLogs) {
          const itemName = cleanString(w.itemName, 120);
          if (!itemName) continue;
          stmt.run(
            itemName,
            cleanString(w.category, 80) || 'Produce',
            Number(w.quantity || 1),
            normalizeUnit(String(w.unit || 'pcs')),
            isValidDateStr(w.wasteDate) ? w.wasteDate : now.slice(0, 10),
            cleanString(w.reason, 140) || 'Spoiled',
            Number(w.estimatedLoss || 0),
            cleanString(w.notes, 300),
            now
          );
        }
      }

      if (Array.isArray(payload.expenses)) {
        const stmt = db.prepare(`
          INSERT INTO expenses (title, category, amount, expense_date, source_purchase_id, notes, created_at)
          VALUES (?, ?, ?, ?, NULL, ?, ?)
        `);
        for (const e of payload.expenses) {
          const title = cleanString(e.title, 140);
          if (!title) continue;
          stmt.run(
            title,
            cleanString(e.category, 80) || 'Groceries',
            Number(e.amount || 0),
            isValidDateStr(e.expenseDate) ? e.expenseDate : now.slice(0, 10),
            cleanString(e.notes, 300),
            now
          );
        }
      }
    });

    res.json(getBootstrapSnapshot());
  } catch (err) {
    console.error('Restore error:', err);
    res.status(500).json({ error: 'Failed to restore backup.' });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WISECART AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
