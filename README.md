# WISECART AI (Version 2.0)

Smart Household Grocery Intelligence and Cooking Assistant.

## Key Capabilities

- **Overview Dashboard**: Real-time monthly budget tracking, category & 7-day spending charts, stock & freshness alerts, and recent grocery price movements.
- **WISECART AI Assistant**: Natural-language household advisor powered by Google Gemini (`gemini-4-hydrogen`) grounded strictly in your saved SQLite inventory, purchases, price history, expenses, shopping list, and waste records.
- **COOKING AI – Smart Recipe Generator**:
  - Enter multiple ingredients, pick items from Kitchen Inventory, or auto-use stocked groceries.
  - Conversational recipe assistant with conversation memory (e.g., sweet vs. regular meals, dietary follow-ups).
  - **Family Members & Quantity Calculator**: Dynamically scales ingredient quantities for 1–6+ or custom family sizes.
  - **Inventory & Shopping List Integration**: Previews remaining stock before cooking, deducts inventory only upon **Confirm Cooking**, and adds missing/short ingredients to the Shopping List without duplicates.
- **Kitchen Inventory**: Search, category/status filtering, storage locations, low-stock alerts, and expiry warnings.
- **Smart Shopping List**: Duplicate-safe checklist, estimated cost calculator, and low-stock replenishment sync.
- **Purchases & Price History**: Store-by-store ledger and historical unit-price comparison (never inventing market prices).
- **Waste Tracker**: Inventory-linked waste logging, financial loss calculation, and actionable reduction tips.
- **Reports & Analytics**: Daily, weekly, and monthly household spending, category breakdown, and inventory/waste summaries.
- **My Household & Settings**: Family size integration, budget preferences, and SQLite JSON backup/restore.

## Architecture & Persistence

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons.
- **Backend**: Express (`server.ts`) with Node 22 built-in SQLite (`node:sqlite`, persisted in `data/wisecart.db`).
- **AI Security**: Gemini API calls run exclusively on the backend (`server/ai.ts`) using `process.env.GEMINI_API_KEY`. No API keys are exposed to the browser.

## Environment Setup

Configure environment variables (see `.env.example`):

```env
GEMINI_API_KEY="your-gemini-api-key"
```

## Running the Application

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server (Express + Vite middleware on port 3000):
   ```bash
   npm run dev
   ```
3. Build for production:
   ```bash
   npm run build
   ```
4. Start production server:
   ```bash
   npm start
   ```
5. Typecheck:
   ```bash
   npm run lint
   ```
