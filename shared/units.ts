export function normalizeUnit(unit: string): string {
  const u = (unit || '').trim().toLowerCase();
  if (['g', 'gm', 'gms', 'gram', 'grams'].includes(u)) return 'g';
  if (['kg', 'kgs', 'kilogram', 'kilograms'].includes(u)) return 'kg';
  if (['ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres'].includes(u)) return 'ml';
  if (['l', 'lt', 'ltr', 'liter', 'liters', 'litre', 'litres'].includes(u)) return 'L';
  if (['pc', 'pcs', 'piece', 'pieces', 'nos', 'unit', 'units', 'whole'].includes(u)) return 'pcs';
  if (['tbsp', 'tablespoon', 'tablespoons'].includes(u)) return 'tbsp';
  if (['tsp', 'teaspoon', 'teaspoons'].includes(u)) return 'tsp';
  if (['cup', 'cups'].includes(u)) return 'cup';
  if (['dozen', 'doz'].includes(u)) return 'dozen';
  if (['pack', 'packs', 'packet', 'packets', 'pkt'].includes(u)) return 'pack';
  if (['bunch', 'bunches'].includes(u)) return 'bunch';
  if (['bottle', 'bottles'].includes(u)) return 'bottle';
  return u || 'pcs';
}

export function normalizeItemName(name: string): string {
  let clean = (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Singularize common grocery plurals carefully
  if (clean.endsWith('oes') && clean.length > 4) {
    clean = clean.slice(0, -2); // tomatoes -> tomato, potatoes -> potato
  } else if (clean.endsWith('ies') && clean.length > 4) {
    clean = clean.slice(0, -3) + 'y'; // berries -> berry
  } else if (clean.endsWith('s') && !clean.endsWith('ss') && clean.length > 3) {
    clean = clean.slice(0, -1); // eggs -> egg, onions -> onion, bananas -> banana
  }
  return clean;
}

export function namesMatch(a: string, b: string): boolean {
  const na = normalizeItemName(a);
  const nb = normalizeItemName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // Handle common oil / salt qualifiers cleanly (e.g. "cooking oil" vs "oil" or "olive oil")
  if (na === 'oil' && nb.endsWith(' oil')) return true;
  if (nb === 'oil' && na.endsWith(' oil')) return true;
  if (na.includes(nb) || nb.includes(na)) {
    const shorter = na.length < nb.length ? na : nb;
    if (shorter.length >= 4) return true;
  }
  return false;
}

const WEIGHT_IN_GRAMS: Record<string, number> = {
  g: 1,
  kg: 1000,
};

const VOLUME_IN_ML: Record<string, number> = {
  ml: 1,
  L: 1000,
  tsp: 5,
  tbsp: 15,
  cup: 240,
};

const COUNT_IN_PCS: Record<string, number> = {
  pcs: 1,
  dozen: 12,
};

export function convertQuantity(
  qty: number,
  fromUnitRaw: string,
  toUnitRaw: string
): { value: number; convertible: boolean } {
  const from = normalizeUnit(fromUnitRaw);
  const to = normalizeUnit(toUnitRaw);
  if (!Number.isFinite(qty)) return { value: 0, convertible: false };
  if (from === to) return { value: qty, convertible: true };

  if (WEIGHT_IN_GRAMS[from] && WEIGHT_IN_GRAMS[to]) {
    return {
      value: (qty * WEIGHT_IN_GRAMS[from]) / WEIGHT_IN_GRAMS[to],
      convertible: true,
    };
  }
  if (VOLUME_IN_ML[from] && VOLUME_IN_ML[to]) {
    return {
      value: (qty * VOLUME_IN_ML[from]) / VOLUME_IN_ML[to],
      convertible: true,
    };
  }
  if (COUNT_IN_PCS[from] && COUNT_IN_PCS[to]) {
    return {
      value: (qty * COUNT_IN_PCS[from]) / COUNT_IN_PCS[to],
      convertible: true,
    };
  }
  return { value: qty, convertible: false };
}

export function roundQty(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}
