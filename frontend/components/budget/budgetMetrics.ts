import type { BudgetCategory, Asset } from '@/lib/types';
import { MACRO_GROUPS } from './constants';
import { getAssetDisplayValue } from '../AssetAccordion/helpers';

export function computeTotalIncome(incomeItems: { amount: number }[]): number {
    return incomeItems.reduce((s, i) => s + i.amount, 0);
}

/** `recurringMonthly` is the 固定扣款 monthly average: part of the budget (recurring-charges.md Revision 4). */
export function computeTotalBudget(categories: BudgetCategory[], recurringMonthly = 0): number {
    return categories.reduce((s, c) => s + c.budget_amount, 0) + recurringMonthly;
}

export function computeInvestmentRatio(categories: BudgetCategory[], totalIncome: number): number {
    const investmentBudgets = categories
        .filter(c => c.group_name === 'Investment')
        .reduce((s, c) => s + c.budget_amount, 0);
    return totalIncome > 0 ? (investmentBudgets / totalIncome) * 100 : 0;
}

export function computeEmergencyFund(categories: BudgetCategory[], assets: Asset[], targetMonths: number, recurringMonthly = 0) {
    const fluidAssetsTotal = assets
        // Crypto is excluded: too volatile to count as an emergency cash buffer (budgets-income.md Decision 14).
        .filter(a => a.category === 'Fluid' && a.include_in_net_worth !== false)
        .reduce((s, a) => s + getAssetDisplayValue(a), 0);
    const survivalMonthlyCost = categories
        .filter(c => c.group_name === 'Fixed' || c.group_name === 'Living')
        .reduce((s, c) => s + c.budget_amount, 0) + recurringMonthly;
    const target = survivalMonthlyCost * targetMonths;
    const progress = target > 0 ? Math.min((fluidAssetsTotal / target) * 100, 100) : 0;
    return { fluidAssetsTotal, survivalMonthlyCost, target, progress };
}

/** Categories whose name matches a listed recurring charge — likely budgeted twice. */
export function duplicateCategoryNames(categories: BudgetCategory[], chargeNames: string[]): string[] {
    const norm = (s: string) => s.trim().toLowerCase();
    const charges = new Set(chargeNames.map(norm));
    return categories.map(c => c.name).filter(n => charges.has(norm(n)));
}

export function groupBudgetsByMacroGroup(categories: BudgetCategory[]): Record<string, BudgetCategory[]> {
    return MACRO_GROUPS.reduce((acc, group) => {
        acc[group] = categories.filter(c => (c.group_name || 'Unassigned') === group);
        return acc;
    }, {} as Record<string, BudgetCategory[]>);
}
