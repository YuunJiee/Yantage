// Morandi tones to match the rest of the app. `value` is what's stored on a category, so keep the keys.
// Icon colour on its tile is ≥3.9:1; the swatch is only shown in the picker, beside its name.
export const COLOR_OPTIONS = [
    { value: 'emerald', name: '綠', bg: 'bg-[#E3EBE5]', text: 'text-[#557A63]', swatch: 'bg-[#8FAE9A]' },
    { value: 'blue',    name: '藍', bg: 'bg-[#E1E7EE]', text: 'text-[#55698A]', swatch: 'bg-[#8DA0B8]' },
    { value: 'purple',  name: '紫', bg: 'bg-[#E8E3EC]', text: 'text-[#715F86]', swatch: 'bg-[#A497B1]' },
    { value: 'amber',   name: '黃', bg: 'bg-[#F0E9DC]', text: 'text-[#7F683D]', swatch: 'bg-[#C2A878]' },
    { value: 'pink',    name: '粉', bg: 'bg-[#F1E3E5]', text: 'text-[#8F5D67]', swatch: 'bg-[#CFA3AB]' },
    { value: 'cyan',    name: '青', bg: 'bg-[#DFEAEA]', text: 'text-[#4A7778]', swatch: 'bg-[#8BB0B0]' },
    { value: 'orange',  name: '橘', bg: 'bg-[#F1E5DC]', text: 'text-[#8E6145]', swatch: 'bg-[#C99A7C]' },
    { value: 'rose',    name: '紅', bg: 'bg-[#EFE0DE]', text: 'text-[#8F554F]', swatch: 'bg-[#C48F89]' },
];

export const getColors = (color: string | null) => COLOR_OPTIONS.find(c => c.value === color) ?? COLOR_OPTIONS[0];

// By necessity, 50/30/20-style (budgets-income.md Revision 2), in the order money flows on 本月計畫.
export const MACRO_GROUPS = ['Needs', 'Wants', 'Growth', 'Savings', 'Unassigned'] as const;

/** Guide lines on the income bar: 必要 within half of income, all spending within 80% (so 儲蓄 ≥ 20%). */
export const NEEDS_GUIDE = 0.5;
export const SPENDING_GUIDE = 0.8;

export const GROUP_ZH: Record<string, string> = {
    Needs: '必要',
    Wants: '想要',
    Growth: '成長',
    Savings: '儲蓄',
    Unassigned: '未分類',
};

/** 差額 status thresholds (docs/specs/budgets-income.md Decision 8). */
export const DEFICIT_WARNING_THRESHOLD = -5000;

/** 緊急預備金 target months when the `emergency_fund_target_months` setting can't be read (docs/specs/monthly-review.md R8). */
export const DEFAULT_EMERGENCY_FUND_TARGET_MONTHS = 6;
