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

---

# Revision 2: card spend from credit-card liabilities (Approved, 2027-01-01)

## Why
The owner already tracks two credit cards as `Liabilities` assets (`sub_category = "Credit Card"`) and updates their balances about monthly. Until now the balance entered was the **statement amount**, so a card's balance and 本期支出 recorded different money (billed vs. not yet billed) and nothing could be shared.

The owner agreed to enter the card's **total amount owed** (the bank app's 已用額度) from now on. With that, a card's balance changes for only two reasons: spending (and refunds, fees), which raises it, and payments, which lower it. Once payments are recorded separately, every other balance change is spending, and the card part of 本期支出 can be **computed instead of typed**. Net worth also becomes correct mid-month, because unbilled spending is now a liability.

## Changes to the domain

**Card payments are transfers.** A new 繳卡費 action records a payment as two `Transaction`s with `is_transfer = true`, written atomically: `−X` on the card and `−X` on the paying account. Neither side is spending, and net worth doesn't change.

**Card spend is derived (replaces R5's cash-flow view).** For a period `[start, end]`:

> `card_spent` = sum of `amount` over non-transfer transactions whose `date` falls in the period, on every asset with `category = "Liabilities"` and `sub_category = "Credit Card"`.

Refunds (negative non-transfer changes) reduce it. This is an **accrual** view: a purchase counts in the period you entered it. An installment purchase counts in full when made, because the bank's 已用額度 includes the remaining principal. Converting a bill into installments doesn't change the amount owed, so it counts nothing again. Installment fees and interest count as spending.

**Cut-over, not retroactive.** The old balance history holds statement amounts, so deriving it would misreport past periods. A new setting `card_tracking_since` (a date, unset by default) switches derivation on from that date:
- Periods that **end before** it keep their stored, hand-entered `card_spent`.
- The period that **contains** it counts card changes from that date on, plus its stored `card_spent` from before. In practice that stored value is what was typed before switching.
- Later periods are fully derived. Their stored `card_spent` is ignored.
- It is set when the owner turns on 「以信用卡欠款計算本期支出」 in the 預算 gear. That moment is also when they re-enter each card as total owed; that first diff (the not-yet-billed spend) correctly lands in the current period.

`other_spent` stays hand-entered. It still covers non-card spending: rent by transfer, cash.

## API changes
- `POST /api/spending/card-payments`: body `{card_asset_id, from_asset_id, amount, date?}`. Writes both transfers atomically.
  - 422 unless the card is a `Liabilities`/`Credit Card` asset, the source is a `Fluid` asset that isn't USD-denominated (the amount is TWD), and `amount > 0`.
  - The source side uses the source's `current_price` as `buy_price`, matching how balance adjustments already write cash rows.
- `GET /periods/current` and `GET /periods`: each period gains `card_spent_source: "manual" | "cards"`. When tracking is on, `card_spent` in the response is the derived value, or derived + stored for the cut-over period.
  - `/current` also returns the current period's derived `card_spent` when `entry` is null, as a top-level `card_spent`, so the dashboard line works before `other_spent` has ever been saved.
  - `updated_at` becomes the latest of the row's `updated_at` and the newest card transaction in the period (R6 staleness).
- `PUT /periods/...`: `card_spent` is rejected (422) for periods that are fully derived. `other_spent` stays editable.

## UI changes
- **＋ → 更新本期支出** (when tracking is on): one row per credit card, 「目前總欠款（已用額度）」, prefilled with its current balance, plus 其他支出. Saving a card writes the same set-balance adjustment the asset page's QuickAdjust does (`amount = new − current`, non-transfer). The sheet shows the resulting 本期信用卡 total.
- **＋ → 繳卡費** (new action): card, paying account (TWD `Fluid` only), amount, date (defaults to today). The hint reads 「繳多少填多少；繳卡費不算支出」.
- **預算 gear**: the toggle 「以信用卡欠款計算本期支出」, with a note that explains the habit change: 「信用卡餘額請填總欠款，繳卡費用 ＋ → 繳卡費」. Turning it on stamps `card_tracking_since = today` and opens 更新本期支出 so the cards get re-entered right away. Turning it off clears the setting, and stored values are used again.
- **過去幾期**: derived periods show 「依信用卡計算」 and only let you edit 其他支出.
- **Asset page**: a credit card's detail view shows transfers (payments) marked as such. `AssetHistoryView` already distinguishes `is_transfer`.

## Known limitations (accepted)
- **Updates count on the day they're entered.** Spending from before the period boundary, entered after it, counts in the new period. Updating on or just before the start day avoids this; the 3-day staleness hint already nudges toward frequent updates.
- **Deleting one side of a payment** from an asset's history leaves the other side. This matches how transactions are deleted today; the history marks both as transfers, so the pair can be found.
- **A payment entered as a plain balance change** (instead of 繳卡費) reads as a negative spend. The 預算 gear note and the 繳卡費 hint are the only guard.

## Test plan additions
- Derivation: spending, refunds and fees count; transfers don't; only Credit Card liabilities count; the period boundaries are inclusive; periods before the cut-over use stored values; the cut-over period is split; tracking off uses stored values everywhere.
- Card payment: both rows are written with `is_transfer`; the whole write rolls back if either side fails; each validation returns 422; net worth doesn't change.
- `PUT` rejects `card_spent` on derived periods; staleness uses the newest card transaction.
- UI: the update sheet writes set-balance diffs per card; 繳卡費 validates and saves; toggling tracking stamps or clears the setting.

## Decisions (confirmed with the owner, 2027-01-01)
1. **Every `Credit Card` liability counts**, which today means both of the owner's cards.
2. ~~**Accrual for installments is accepted**: an installment purchase counts in full in the period it's made.~~ Superseded 2027-01-01 by `recurring-charges.md` Revision 2: listed installments count per period, and their principal is taken out of card spend.

---

# Revision 9: add to 其他支出 instead of retyping the total (Approved, 2027-01-02)

## Why
Remembering and retyping a running total to record a 200 元 lunch was the sheet's oddest part.

## Rules
- **Current period with 其他支出 already recorded.** The field takes what was just spent. The sheet shows 「本期已記 $X → $Y」 and saves X + input.
  - 「改總額」 switches to editing the total. 「改成加一筆」 switches back.
- **Past periods, or a current period with nothing recorded yet.** The field edits the total, as before.
- 其中由存錢計畫支付 is behind a 「有些是從存錢計畫出的？」 link. It opens by itself when the period already has an amount.
- The sheet and every button that opens it say 更新本期支出.
