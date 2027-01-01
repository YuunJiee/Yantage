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

// In the order money flows on the 本月計畫 card: spending groups first, then 投資.
export const MACRO_GROUPS = ['Fixed', 'Living', 'Growth', 'Investment', 'Unassigned'] as const;

export const GROUP_ZH: Record<string, string> = {
    Fixed: '固定生存',
    Living: '生活支出',
    Investment: '投資',
    Growth: '成長',
    Unassigned: '未分類',
};

/** 差額 status thresholds (docs/specs/budgets-income.md Decision 8). */
export const DEFICIT_WARNING_THRESHOLD = -5000;

/** 投資佔比 considered "healthy" at or above this percentage. */
export const INVESTMENT_RATIO_HEALTHY_THRESHOLD = 20;

/** 緊急預備金 target months when the `emergency_fund_target_months` setting can't be read (docs/specs/monthly-review.md R8). */
export const DEFAULT_EMERGENCY_FUND_TARGET_MONTHS = 6;
