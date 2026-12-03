import { VENDORS } from '../config.js';

const byId = Object.fromEntries(VENDORS.map((c) => [c.id, c]));

/** Unknown ids (e.g. a vendor removed from config) get a neutral look instead of crashing. */
export const lookupCategory = (id) => byId[id] || { id, label: id, color: '#94a3b8' };

/** Categories shown as filter chips. */
export const activeCategories = VENDORS.filter((v) => !v.ignore);
