# Spending Periods (本期支出) Spec

## Status
Approved — 2027-01-01. First **new-feature** spec after the five-domain rewrite series (`settings-system.md`, `assets-transactions.md`, `goals.md`, `budgets-income.md`, `subscriptions.md`); it deliberately reverses one of `budgets-income.md`'s Non-Goals (see "Relationship to existing specs").

## Purpose
The budget page only compares plans with plans: expected income vs. budget categories. It never sees what was actually spent, so it can't answer "am I on track this month?"

The owner pays almost everything with one credit card. The card's running unbilled total (未出帳金額, visible in the bank app at any time) is a near-complete record of spending. This feature lets the owner type that one number in whenever they like, optionally plus a second number for non-card spending. From it Yantage derives:

- **本期預算剩多少 / 今天還能花多少 / 還剩幾天**: one line on the dashboard, right under the net-worth hero
- **預算 vs 實際** and **實際儲蓄率**, per period, with a short history, on the budget page

**Explicitly not a ledger.** There are no individual transactions, no categories and no merchants. Each period holds two numbers. The owner decided this (see conversation of 2026-12-22 → 2027-01-01): logging each purchase isn't sustainable, and the card statement / e-invoice carrier already holds the per-purchase detail when it's needed.

## Relationship to existing specs
- **`budgets-income.md` R1 / Non-Goals**: "No actual-spending tracking or budget-vs-actual comparison." This spec lifts that Non-Goal, but only at the period-total level. `BudgetCategory` and `IncomeItem` are unchanged, and no relationship to `Transaction` is introduced.
- **`budgets-income.md` Decision 3 / R6**: `budget_start_day` is stored but never used. This spec makes it the period boundary.
- **`settings-system.md`**: the `emergency_fund_target_months` key, reserved until now, gets its first consumer (R8). `emergency_fund_monthly_expense` and `emergency_fund_cash` stay reserved and unused.
- **`CLAUDE.md` "Backend API 端點不動"**: that rule was scoped to the frontend-rewrite pass. This feature adds new endpoints and one new table through a new migration. No existing endpoint changes shape.

## Domain Model

### SpendingPeriod (new table `spending_periods`)
| Field | Meaning |
|---|---|
| `id` | PK |
| `period_start` | `Date`, unique. First day of the period (inclusive) |
| `period_end` | `Date`. Last day of the period (inclusive) |
| `card_spent` | TWD, `>= 0`. The card's cumulative spend for this period, as last reported. Overwritten on each update, never summed |
| `other_spent` | TWD, `>= 0`, default `0`. Spending that didn't go through the card: rent by bank transfer, cash, a second card. **Excludes** savings and investment transfers |
| `updated_at` | Stamped on every write; drives the staleness hint (R6) |

Both bounds are stored on the row instead of being recomputed from `budget_start_day` on every read. Changing the setting later therefore never moves a past period's dates and never rewrites history (R2).

A period row exists only once the owner has reported something for it. An unreported period is simply "no data", not a `0` row.

## Business Rules

**R1: Period boundaries.** `budget_start_day = D` (1–31) is the **first** day of each period. For today `t` (Asia/Taipei, matching migration 0010):
- `start` = the latest date `≤ t` whose day-of-month is `D`. If the month is shorter than `D`, use the month's last day.
- `end` = the day before the next such date.
- Example: `D = 11` gives periods 12/11–1/10, 1/11–2/10, and so on, matching a card whose 帳單日 is the 10th.

The settings page hint changes from 「每月 N 號重置預算」 to 「每月 N 號開始新一期（信用卡帳單日的隔天）」, so the setting's meaning is obvious when it's aligned with the card.

**R2: Changing `budget_start_day` mid-period.** A period that already has a row keeps its stored bounds until it ends. The next period starts at `max(R1 start, latest_row.period_end + 1)` and ends the day before the next occurrence of the new `D`. This guarantees no overlaps and no gaps after a stored period. The one transitional period may be shorter or longer than a month, and that's accepted.

**R3: Spending budget.** `支出預算` = sum of `budget_amount` over the `Fixed`, `Living`, `Growth` and `Unassigned` groups. **`Investment` is excluded**: money moved into investments is not spending and is not on the card. See Decision 2.

**R4: Derived figures** (pure functions, frontend `components/budget/spendingMetrics.ts`, computed on render, never persisted):
- `已花` = `card_spent + other_spent`
- `剩餘` = `支出預算 − 已花`. Can go negative.
- `剩餘天數` = `period_end − today + 1`, counting today.
- `今天還能花` = `max(剩餘, 0) / 剩餘天數`. When `剩餘 < 0`, the line reads 「已超支 $X」 instead.
- `已用比例` = `已花 / 支出預算`, for the progress bar. Hidden when `支出預算 = 0`.
- `固定收支之後剩` = `總收入 − Fixed 群組預算`. This is the monthly amount left after fixed commitments.
- Per **closed** period: `實際儲蓄` = `總收入 − 已花` and `實際儲蓄率` = `實際儲蓄 / 總收入`. Income is the current planned `IncomeItem` total; see Known Limitations.

**R5: What the card number means.** Use whatever the bank shows as the period's spend: the unbilled total during the period, the statement amount once it arrives. Installment portions (分期) included in the bank's number are **not** special-cased. This is a cash-flow view ("what left my pocket this period"), consistent with how the bank bills it.

**R6: Staleness.** The number is entered by hand, so the dashboard line shows when it was last updated when that's more than 3 days ago (「更新於 5 天前」). A stale allowance is then never presented as current.

**R7: Editing past periods.** The statement for a period arrives after the period ends. A past period's row can therefore be updated (to replace the running total with the final bill) or deleted. Creating a row for an arbitrary past period is not supported; only the current period can be created (see API).

**R8: Emergency fund months.** `EMERGENCY_FUND_TARGET_MONTHS = 3` in `components/budget/constants.ts` is replaced by the `emergency_fund_target_months` setting, which gets an input on the settings page under 預算週期. **Visible behavior change:** the server-side default is already `6`, so on an install that never stored the key, the emergency-fund target doubles and its progress halves. See Decision 3.

## API Contract
New router `routers/spending.py`, mounted at `/api/spending`:

| Method / Path | Behavior |
|---|---|
| `GET /periods/current` | `{period_start, period_end, entry}` for today's period (R1/R2). `entry` is `{id, card_spent, other_spent, updated_at}` or `null` when nothing has been reported. Creates nothing |
| `PUT /periods/current` | Body `{card_spent, other_spent?}`. Upserts the current period's row, creating it with R1/R2 bounds if absent. `other_spent` omitted means unchanged (or `0` on create). 422 if either is `< 0` |
| `GET /periods?limit=6` | Stored periods, newest first (explicit `order_by(period_start desc)`, avoiding the project-wide unordered-`list_all` gap noted in `goals.md` Decision 10) |
| `PUT /periods/{id}` | Body `{card_spent?, other_spent?}`. Corrects a stored period (R7). 404 if missing, 422 if negative |
| `DELETE /periods/{id}` | Hard delete. 404 if missing |

Layering per `CLAUDE.md`:
- `utils/budget_period.py`: pure `period_bounds(today, start_day, latest_end=None) -> (start, end)`
- `repositories/spending_repo.py`: `CrudRepository[SpendingPeriod]` subclass plus `get_containing(date)` and `latest()`
- `services/spending_service.py`: reads `budget_start_day` through `settings_service` and applies R1/R2. The stored period R2 considers is the newest one that **ended before today**, so a row dated in the future (clock skew, a restored backup) can't push the current period forward
- `schemas.py`: `SpendingPeriodRead`, `SpendingCurrentRead`, `SpendingUpdate`. The `>= 0` constraint lives **only** on the write schema (`SpendingUpdate`), never on `*Read`: see the response-schema-validation incident that produced a prod 500
- Migration `0011_add_spending_periods.py` (new file; existing migrations untouched)
- `docs/API.md`: new 「Spending」 section

## UI/UX Contract

### Dashboard: one line under `NetWorthHero` (not a sortable section)
```
今天還能花 $928 · 本期預算剩 $33,832 · 還剩 31 天      [▬▬▬──────────]
```
- Tapping it goes to `/budget`.
- No entry for the current period: 「本期還沒記錄支出 · 記錄」, opening the update dialog in place.
- `支出預算 = 0`: the line is hidden entirely. The owner hasn't set a budget, so there's nothing to compare against.
- Overspent: 「本期已超支 $X · 還剩 N 天」.
- Stale (R6): 「· 更新於 N 天前」 appended in muted text.
- Privacy mode masks every amount, following the existing `usePrivateMoney` pattern.

### Budget page: new 「本期支出」 section at the top, above 本月差額
- Period range (「12/11 – 1/10 · 還剩 N 天」), 已花 / 支出預算 with a progress bar, 今天還能花.
- 「更新」 button: a dialog with two `MoneyInput`s (信用卡本期已刷, 其他支出 with the helper text 「轉帳房租、現金等；不含存錢與投資」), prefilled with the current values. Uses `useFormSubmit`; errors surface through the toast pattern, as in every other domain.
- 固定收支之後剩 is shown alongside the existing 本月差額.
- History: the last 6 closed periods, each showing 已花 vs 支出預算 and 實際儲蓄率. Tapping one opens the same dialog for correction or delete (using the shared `confirm-delete`).
- Loading and error gating covers the new SWR keys, in line with `budgets-income.md` Decision 9.

### Settings page
- The 每月結算日 hint text changes (R1).
- New row: 緊急預備金目標（月） (R8).

### Data fetching
New SWR keys `SWR_KEYS.spendingCurrent` and `SWR_KEYS.spendingPeriods` in `lib/hooks.ts`, with mutations through `lib/api.ts`, as everywhere else.

## Test Plan (TDD, red first)
**Backend (`backend/tests/test_spending.py`, `test_budget_period.py`)**
- `period_bounds`: D=1; D=11 across a year boundary (12/11–1/10); D=31 in February (clamp to 2/28, and 2/29 in a leap year); D=30 in a 31-day month; `today == start`; `today == end`.
- R2: changing D mid-period keeps the stored row's bounds; the next period starts the day after it with no gap or overlap; with a long gap of unreported periods the start falls back to plain R1.
- `PUT /current` creates a row, then overwrites (not sums) on a second call; `other_spent` omitted leaves it unchanged.
- 422 on negative values for both PUTs; 404 on unknown id; `GET /periods` is ordered newest first.
- Reading a row whose stored value is negative (seeded directly into the DB) still serializes. This is a regression guard for the read-schema rule.

**Frontend (`components/budget/spendingMetrics.test.ts`, plus component tests)**
- R3 excludes `Investment`; R4 allowance counts today; the overspent branch; a zero budget hides the line; savings rate with zero income does not divide by zero.
- The dashboard line renders each of its states (no entry / normal / overspent / stale / hidden) and respects privacy mode.
- The emergency fund reads the setting's months instead of the constant.

## Known Limitations (accepted)
- **Income is planned, not actual.** `實際儲蓄率` uses the `IncomeItem` total. A bonus month or an unpaid month skews it. Tracking actual income is out of scope.
- **Fixed bills paid late in the period inflate early allowance.** If rent by transfer isn't in `other_spent` yet, 今天還能花 is too generous until it is. Accepted in Decision 1.
- **Accuracy depends on the owner updating the number.** R6 makes staleness visible rather than hiding it.
- **Installments are counted in the period they're billed, not when the item was bought** (R5).
- **Past periods are judged against today's budget and income.** Budgets and income items aren't versioned, so the 過去幾期 list compares each period with the current 支出預算 and income total; the page says so under the list.

## Non-Goals
- Individual transactions, categories, merchants, receipts, or e-invoice/CSV import.
- Per-category budget vs. actual. Only the period total is compared.
- Multiple cards as separate fields. A second card's spend goes into `other_spent`.
- A `SAVINGS_RATE` goal type, or savings goals earmarked to an asset. Both were discussed and deferred until the basic loop has been used for a couple of periods.
- Reminders or notifications to update the number.

## Decisions (confirmed with the owner, 2027-01-01)
1. **Fixed costs are not reserved up front.** 今天還能花 = remaining budget ÷ days left (R4). It stays generous until late-paid fixed bills are reported; revisit after a month of use.
2. **`Growth` counts as spending.** Only `Investment` is excluded from 支出預算 (R3).
3. **Emergency fund uses 6 months.** The existing server default of `6` stands; the halved progress on first load is expected (R8).

## Open Questions
None.
