import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  evaluateIngredientsAgainstInventory,
  getChatMessages,
  getExpenses,
  getHousehold,
  getInventory,
  getPriceComparisons,
  getPurchases,
  getSettings,
  getShoppingList,
  getWasteLogs,
} from './db.ts';

export const ACTIVE_GEMINI_MODEL = 'gemini-4-hydrogen';

export function isGeminiConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildHouseholdContextSummary(): string {
  const household = getHousehold();
  const inventory = getInventory();
  const purchases = getPurchases().slice(0, 25);
  const priceComparisons = getPriceComparisons();
  const shoppingList = getShoppingList();
  const wasteLogs = getWasteLogs().slice(0, 20);
  const expenses = getExpenses().slice(0, 25);
  const settings = getSettings();

  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlySpend = expenses
    .filter((e) => e.expenseDate.startsWith(currentMonth))
    .reduce((sum, e) => sum + e.amount, 0);
  const totalWasteLoss = wasteLogs.reduce((sum, w) => sum + w.estimatedLoss, 0);

  return JSON.stringify(
    {
      currentDate: new Date().toISOString().slice(0, 10),
      household: {
        name: household.name,
        memberCount: household.memberCount,
        monthlyBudget: household.monthlyBudget,
        currencySymbol: household.currencySymbol,
        currentMonthSpending: monthlySpend,
        budgetRemaining: household.monthlyBudget - monthlySpend,
        dietaryPreferences: household.dietaryPreferences,
        groceryRequirements: household.groceryRequirements,
      },
      settings,
      kitchenInventory: inventory.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        quantity: i.quantity,
        unit: i.unit,
        minStock: i.minStock,
        storageLocation: i.storageLocation,
        expiryDate: i.expiryDate,
        unitPrice: i.unitPrice,
      })),
      recentPurchases: purchases.map((p) => ({
        itemName: p.itemName,
        quantity: p.quantity,
        unit: p.unit,
        unitPrice: p.unitPrice,
        totalPrice: p.totalPrice,
        purchaseDate: p.purchaseDate,
        storeName: p.storeName,
      })),
      priceComparisons: priceComparisons.map((c) => ({
        itemName: c.itemName,
        unit: c.unit,
        previousPrice: c.previousPrice,
        latestPrice: c.latestPrice,
        delta: c.delta,
        percentChange: c.percentChange,
      })),
      shoppingList: shoppingList.map((s) => ({
        name: s.name,
        quantity: s.quantity,
        unit: s.unit,
        estimatedTotal: s.estimatedTotal,
        purchased: s.purchased,
        source: s.source,
      })),
      wasteSummary: {
        totalRecordedWasteLoss: totalWasteLoss,
        recentWasteLogs: wasteLogs.map((w) => ({
          itemName: w.itemName,
          quantity: w.quantity,
          unit: w.unit,
          wasteDate: w.wasteDate,
          reason: w.reason,
          estimatedLoss: w.estimatedLoss,
        })),
      },
      recentExpenses: expenses.map((e) => ({
        title: e.title,
        category: e.category,
        amount: e.amount,
        expenseDate: e.expenseDate,
      })),
    },
    null,
    2
  );
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown AI error');
  try {
    const jsonStart = raw.indexOf('{');
    if (jsonStart !== -1) {
      const parsed = JSON.parse(raw.slice(jsonStart)) as { error?: { message?: string; code?: number } };
      if (parsed?.error?.message) {
        return parsed.error.message;
      }
    }
  } catch {
    // ignore JSON parse failure
  }
  return raw;
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const modelsToTry = [params.model, 'gemini-3.1-flash-lite'];
  let lastError: unknown;

  for (const modelName of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const config = { ...(params.config || {}) };
        if (modelName === 'gemini-3.1-flash-lite' && config.thinkingConfig) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
        }
        return await ai.models.generateContent({
          ...params,
          model: modelName,
          config,
        });
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
        if (!isTransient) {
          throw new Error(formatGeminiError(err));
        }
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }

  throw new Error(formatGeminiError(lastError));
}

export async function runHouseholdAssistant(userMessage: string): Promise<string> {
  const ai = createGeminiClient();
  const contextJson = buildHouseholdContextSummary();
  const history = getChatMessages('assistant').slice(-12);
  const household = getHousehold();
  const settings = getSettings();

  const systemInstruction = `You are WISECART AI, an intelligent household grocery and kitchen management assistant.
You MUST answer using ONLY the real saved household database provided below.
CRITICAL RULES:
1. Never invent or guess inventory items, quantities, purchase prices, stores, waste entries, or expenses that are not present in the JSON data.
2. If an item is not in the database, state clearly that it is not currently recorded in the household data.
3. Use the household currency symbol (${household.currencySymbol}) when citing money, prices, budgets, or losses.
4. Keep responses concise, structured, accurate, and actionable (${settings.aiTone === 'detailed' ? 'with helpful breakdown' : 'concise and practical'}).
5. Do not output raw JSON or markdown code fences; use clean plain text with clear bullet points and exact numbers.

LIVE HOUSEHOLD DATABASE SNAPSHOT:
${contextJson}`;

  const contents = [
    ...history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    {
      role: 'user',
      parts: [{ text: userMessage }],
    },
  ];

  const response = await generateContentWithRetry(ai, {
    model: ACTIVE_GEMINI_MODEL,
    contents,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const replyText = (response.text || '').trim();
  if (!replyText) {
    throw new Error('Empty response returned by Gemini API.');
  }
  return replyText;
}

export interface CookingRequestInput {
  message: string;
  ingredients: string[];
  servings: number;
  mealStyle?: 'any' | 'sweet' | 'savory';
  useInventoryStock?: boolean;
}

export async function runCookingAIAgent(input: CookingRequestInput) {
  const ai = createGeminiClient();
  const household = getHousehold();
  const inventory = getInventory();
  const history = getChatMessages('cooking').slice(-12);

  const inventorySummary = inventory.map((i) => ({
    name: i.name,
    quantity: i.quantity,
    unit: i.unit,
    expiryDate: i.expiryDate,
  }));

  const effectiveServings = Number.isFinite(input.servings) && input.servings > 0 ? Math.round(input.servings) : household.memberCount;

  const systemInstruction = `You are COOKING AI, the Smart Recipe Generator inside WISECART AI.
Your job is to converse naturally with the user, suggest realistic recipes based on their provided ingredients and saved kitchen inventory, scale exact ingredient quantities for the requested number of people, and provide simple step-by-step instructions.

HOUSEHOLD PROFILE:
- Default household size: ${household.memberCount} people
- Requested serving count right now: ${effectiveServings} people
- Dietary preferences: ${JSON.stringify(household.dietaryPreferences)}
- Meal style filter: ${input.mealStyle || 'any'}
- User selected/typed ingredients: ${JSON.stringify(input.ingredients)}
- Use saved kitchen inventory automatically: ${Boolean(input.useInventoryStock)}

ACTUAL SAVED KITCHEN INVENTORY:
${JSON.stringify(inventorySummary)}

CRITICAL RULES:
1. Only recommend recipes that are genuinely realistic and tasty using the user's available ingredients (allowing minor common staples like water, salt, or minimal missing items clearly marked).
2. If the user provided a mix of sweet & savory ingredients (for example tomato, pineapple, salt, sugar, oil, banana) and hasn't specified sweet vs regular meal yet AND hasn't explicitly asked for recipes right now, you may suggest 2-3 recipes across options OR ask whether they prefer sweet recipes or regular meal recipes while still offering helpful starter ideas.
3. Always ask or confirm "How many people are you cooking for?" if they haven't confirmed a serving count in conversation yet, AND scale all returned recipe ingredient quantities precisely to ${effectiveServings} people!
4. Every ingredient in each recipe MUST have numeric \`requiredQty\` and clean standard \`unit\` (such as \`g\`, \`kg\`, \`ml\`, \`L\`, \`pcs\`, \`tbsp\`, \`tsp\`, \`cup\`, \`bunch\`). For "as required" seasonings like Salt, set \`requiredQty: 1\`, \`unit: "tsp"\`, \`asRequired: true\`.
5. Keep cooking instructions simple, numbered-ready strings (e.g. "Wash the rice thoroughly.", "Chop the tomatoes and onions.").
6. Remember the ongoing conversation history (e.g. if user says "Sweet recipes" or "4 people", apply it to the ingredients discussed earlier in the conversation!).`;

  const contents = [
    ...history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    {
      role: 'user',
      parts: [
        {
          text: `User message: ${input.message}\nActive ingredients list: ${input.ingredients.join(', ') || 'Use kitchen inventory'}\nTarget servings: ${effectiveServings} people\nStyle preference: ${input.mealStyle || 'any'}`,
        },
      ],
    },
  ];

  const response = await generateContentWithRetry(ai, {
    model: ACTIVE_GEMINI_MODEL,
    contents,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: 'Conversational reply to the user in plain friendly text.',
          },
          followUpQuestion: {
            type: Type.STRING,
            description: 'Optional helpful follow-up question such as sweet vs regular meals or asking how many people they are cooking for.',
          },
          needsServingCount: {
            type: Type.BOOLEAN,
            description: 'True if asking the user to confirm serving size.',
          },
          analyzedIngredients: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'List of ingredients considered for this response.',
          },
          recipes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                category: { type: Type.STRING },
                prepTime: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                servings: { type: Type.INTEGER },
                ingredients: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      requiredQty: { type: Type.NUMBER },
                      unit: { type: Type.STRING },
                      asRequired: { type: Type.BOOLEAN },
                    },
                    required: ['name', 'requiredQty', 'unit'],
                  },
                },
                steps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['title', 'description', 'category', 'prepTime', 'difficulty', 'servings', 'ingredients', 'steps'],
            },
          },
        },
        required: ['reply', 'recipes'],
      },
    },
  });

  const rawJson = (response.text || '{}').trim();
  const parsed = JSON.parse(rawJson) as {
    reply: string;
    followUpQuestion?: string;
    needsServingCount?: boolean;
    analyzedIngredients?: string[];
    recipes?: {
      title: string;
      description: string;
      category: string;
      prepTime: string;
      difficulty: string;
      servings: number;
      ingredients: { name: string; requiredQty: number; unit: string; asRequired?: boolean }[];
      steps: string[];
    }[];
  };

  const enrichedRecipes = (parsed.recipes || []).map((recipe, idx) => {
    const diff = recipe.difficulty === 'Hard' || recipe.difficulty === 'Medium' ? recipe.difficulty : 'Easy';
    return {
      id: `recipe_${Date.now()}_${idx}`,
      title: recipe.title,
      description: recipe.description,
      category: recipe.category || 'Savory Meal',
      prepTime: recipe.prepTime || '25 mins',
      difficulty: diff as 'Easy' | 'Medium' | 'Hard',
      servings: recipe.servings || effectiveServings,
      ingredients: evaluateIngredientsAgainstInventory(recipe.ingredients || []),
      steps: recipe.steps || [],
    };
  });

  return {
    reply: parsed.reply || 'Here are recipe ideas tailored to your ingredients.',
    followUpQuestion: parsed.followUpQuestion || '',
    needsServingCount: Boolean(parsed.needsServingCount),
    analyzedIngredients: parsed.analyzedIngredients || input.ingredients,
    recipes: enrichedRecipes,
  };
}
