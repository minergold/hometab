export const DEFAULT_CATEGORIES = ['Groceries', 'Household', 'Utilities', 'Food & Dining', 'Medical', 'Transport', 'Other'];
export const DEFAULT_EXAMPLES = {
  Groceries: 'Vegetables, milk, bread, staples, snacks',
  Household: 'Cleaning supplies, toiletries, kitchen items',
  Utilities: 'Electricity, water, gas, internet bills',
  'Food & Dining': 'Restaurant meals, takeout, food delivery',
  Medical: 'Medicines, doctor visits, health supplies',
  Transport: 'Fuel, cab rides, parking, public transit',
  Other: 'Home expenses that do not fit elsewhere',
};

export function nowIST(date = new Date()) {
  return new Date(date.getTime() + 330 * 60 * 1000).toISOString().slice(0, -1) + '+05:30';
}

export function asIST(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return nowIST(date);
}

export function normalizeExpense(expense, fallbackTime = nowIST()) {
  const createdAt = asIST(expense.createdAt) || fallbackTime;
  return {
    ...expense,
    amount: Number(expense.amount),
    createdAt,
    updatedAt: asIST(expense.updatedAt) || createdAt,
    decisionAt: asIST(expense.decisionAt),
    paidAt: asIST(expense.paidAt),
  };
}

export function emptyData() {
  return { version: 1, categories: [...DEFAULT_CATEGORIES], categoryExamples: { ...DEFAULT_EXAMPLES }, expenses: [] };
}

export function loadData(raw, fallbackTime = nowIST()) {
  let data;
  try { data = JSON.parse(raw || ''); } catch { return emptyData(); }
  if (data?.version !== 1 || !Array.isArray(data.expenses) || !Array.isArray(data.categories)) return emptyData();
  data.categories = [...new Set(data.categories.filter(category => typeof category === 'string' && category.trim()))];
  if (!data.categories.length) data.categories = [...DEFAULT_CATEGORIES];
  data.categoryExamples = { ...data.categoryExamples };
  for (const category of data.categories) {
    if (!data.categoryExamples[category]) data.categoryExamples[category] = DEFAULT_EXAMPLES[category] || '';
  }
  data.expenses = data.expenses.filter(expense => expense && expense.id && Number.isFinite(Number(expense.amount))).map(expense => normalizeExpense(expense, fallbackTime));
  return data;
}

export function sumExpenses(expenses) {
  return expenses.reduce((total, expense) => total + Number(expense.amount || 0), 0);
}

export function isInRange(expense, from = '', to = '') {
  return (!from || expense.date >= from) && (!to || expense.date <= to);
}

export function reviewTotals(expenses, from = '', to = '') {
  const range = expenses.filter(expense => isInRange(expense, from, to));
  const pending = range.filter(expense => expense.status === 'pending');
  const approved = range.filter(expense => expense.status === 'approved');
  return { pending: sumExpenses(pending), approved: sumExpenses(approved), payable: sumExpenses(approved), pendingCount: pending.length };
}

export function approveExpense(expense, at = nowIST()) {
  return { ...expense, status: 'approved', decisionAt: at, updatedAt: at, rejectionReason: '' };
}

export function rejectExpense(expense, reason = '', at = nowIST()) {
  return { ...expense, status: 'rejected', rejectionReason: reason.trim(), decisionAt: at, updatedAt: at };
}

export function markApprovedPaid(expenses, from = '', to = '', at = nowIST()) {
  return expenses.map(expense => expense.status === 'approved' && isInRange(expense, from, to)
    ? { ...expense, status: 'paid', paidAt: at, updatedAt: at }
    : expense);
}

export function makeExpense(input, previous = null, at = nowIST(), makeId = () => crypto.randomUUID()) {
  return {
    id: previous?.id || makeId(),
    amount: Number(input.amount),
    description: input.description.trim(),
    category: input.category,
    date: input.date,
    notes: input.notes.trim(),
    status: previous?.status || 'pending',
    createdAt: previous?.createdAt || at,
    updatedAt: at,
    rejectionReason: previous?.rejectionReason || '',
    decisionAt: previous?.decisionAt || '',
    paidAt: previous?.paidAt || '',
  };
}

export function addCategory(data, name, example = '') {
  const category = name.trim();
  if (!category) throw new Error('Enter a category name.');
  if (data.categories.some(existing => existing.toLowerCase() === category.toLowerCase())) throw new Error('That category already exists.');
  return { ...data, categories: [...data.categories, category], categoryExamples: { ...data.categoryExamples, [category]: example.trim() } };
}

export function removeCategory(data, name) {
  if (!data.categories.includes(name)) return data;
  if (data.categories.length === 1) throw new Error('Keep at least one category.');
  const categoryExamples = { ...data.categoryExamples };
  delete categoryExamples[name];
  // Expenses deliberately retain their original category for history and reports.
  return { ...data, categories: data.categories.filter(category => category !== name), categoryExamples };
}

export function makeBackup(data, at = nowIST()) {
  return { app: 'HomeTab', version: 1, createdAt: at, categories: data.categories, categoryExamples: data.categoryExamples, expenses: data.expenses };
}

export function mergeBackup(current, backup, fallbackTime = nowIST()) {
  if (!backup || !Array.isArray(backup.expenses) || !Array.isArray(backup.categories)) throw new Error('That backup file could not be read.');
  const byId = new Map(current.expenses.map(expense => [expense.id, expense]));
  for (const expense of backup.expenses) {
    if (expense?.id && Number.isFinite(Number(expense.amount))) byId.set(expense.id, normalizeExpense(expense, fallbackTime));
  }
  const categories = [...new Set([...current.categories, ...backup.categories].filter(category => typeof category === 'string' && category.trim()))];
  const categoryExamples = { ...current.categoryExamples, ...backup.categoryExamples };
  for (const category of categories) if (!categoryExamples[category]) categoryExamples[category] = DEFAULT_EXAMPLES[category] || '';
  return { ...current, categories, categoryExamples, expenses: [...byId.values()] };
}

export function formatIST(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) + ' IST';
}
