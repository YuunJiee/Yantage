# Spec: 存錢計畫 (savings plans)

## Status
Approved 2027-01-01.

## Purpose
Saving toward specific things: a graduation trip to Osaka and Kyoto at the end of June, braces, maybe a PhD abroad. Each plan shows how far along it is and how much still needs to go in each month. Plans with no date yet are kept as a list of things the owner wants to do someday, with a rough cost, so they can be planned later.

**Worked example:** 日本畢旅 (大阪・京都), NT$40,000, by 2027-06-30. It is linked to a cash account 「日本畢旅」. Starting from 0 in January, it needs about NT$6,700 per period.

## Relationship to existing specs
- **`goals.md`**: savings plans are a new `goal_type` of the existing `Goal`, so they sit in the same 目標 section of the home page. The existing types, `NET_WORTH` and `ASSET_ALLOCATION`, are unchanged. This spec amends `goals.md`.
- **`monthly-review.md`**: periods, and the 預算 page.

## Domain Model
- `constants.GoalType` gains `SAVINGS`.
- `goals` gains two nullable columns, added by a new migration:

| field | type | notes |
|---|---|---|
| target_date | Date, nullable | empty = someday |
| asset_id | int FK assets, nullable | the sub-account that holds the money (the owner chose one account per plan) |

- A plan with no linked account has progress 0 and keeps asking to link one.

## Business Rules
- **R1 Progress.** 已存 = the linked asset's `value_twd`; progress = 已存 / `target_amount`, capped at 100% for display.
- **R2 Per-period amount.** For a dated plan: 每期需存 = max(0, target − 已存) / N, where N is the number of budget periods from the current one up to the period that contains `target_date`, inclusive, and at least 1. A plan already past its date shows 「已到期」 with what is still missing.
- **R3 Someday plans** (no `target_date`) have no per-period amount. They appear in a separate list, 「想做的事」, with their target and progress.
- **R4 Not spending.** Moving money into a plan's account is saving, not spending. It never counts in 已花.
- **R5 Budget check.** The 預算 page compares the sum of 每期需存 over dated plans with the expected surplus (預期收入 − 總預算):
  - 「存錢計畫每期需 $X · 預期結餘 $Y」,
  - with a warning when X > Y.
- **R6 Spending the plan (Open Question 1).** When the trip happens, the card spending in Japan would otherwise push June far over budget. A past or current period therefore gets an optional field, **由存錢計畫支付** (`plan_funded`, ≥ 0), typed by the owner. It is subtracted from 已花 when judging the budget, but the period's total spending stays as recorded.
- **R7 Done.** A plan can be marked 完成. It leaves the list and keeps its record.

## API Contract
- The existing `/api/goals` CRUD accepts `goal_type: "SAVINGS"`, `target_date`, and `asset_id`.
  - 422 if `asset_id` doesn't exist.
  - For `SAVINGS`, `allocation_data` is ignored.
- Dashboard goal progress includes the R1 and R2 figures for savings plans.
- R6 adds `plan_funded` to the spending period schemas and to `PUT` (both current and past).

## UI/UX Contract
- **Home 目標 section**, per dated plan: 「日本畢旅 · 6/30 · 已存 $8,000 / $40,000 · 每期還要存 $6,400」, with a progress bar. Someday plans are collapsed under 「想做的事（N）」.
- **＋ → 新增目標** gains the type 存錢計畫: name, 目標金額, 日期 (optional: 「還沒決定」), and 存在哪個帳戶 (cash accounts, or 「新建一個帳戶」 that creates a `Fluid` account with the plan's name).
- **預算 page**: the R5 line.
- **SpendingDialog**: an optional 「其中由存錢計畫支付」 field (R6).

## Test Plan
- Progress with and without a linked account.
- N across period boundaries, at the target period itself, and after the date.
- Someday plans have no per-period amount.
- The R5 sum and its warning.
- `plan_funded` subtracts from the budget judgement only.
- Validation 422s, and the migration round-trip.

## Known Limitations (accepted)
- **The linked account can hold other money too.** Progress is simply its balance.
- **Currency:** plans are in TWD. A yen account works through `value_twd`, but the target stays in TWD.

## Non-Goals
- Cost research or price tracking for the plans themselves.
- Automatic transfers.

## Decisions (confirmed with the owner, 2027-01-01)
All open questions were accepted as proposed:
1. 「由存錢計畫支付」 (R6) is built.
2. The period review card shows each plan's contribution for that period: the linked account's balance change over it.

## Implementation notes (2027-01-01)
- **R7** uses its own endpoint, `PUT /api/goals/{id}/completed` `{completed}`, instead of a field on `GoalUpdate`. This keeps `GoalUpdate` a subset of `GoalBase`, which `test_schemas.py` enforces for every update schema. A completed plan is hidden on the home page; reopen it from its dialog.
- **R1/R2** are computed on the frontend (`components/budget/savingsMetrics.ts`) from the dashboard's assets, the current period and `budget_start_day`. The dashboard API is unchanged.
- **R6** also applies to the 儲蓄率 in 過去幾期 and on the review card. Both use spent − `plan_funded`, so a trip paid from savings doesn't look like a month of not saving.
- The review card's contributions use the balance change in units × the current price, for non-USD accounts only (`spending_service._plan_contributions`).

---

# Revision 2: a start date (Approved, 2027-01-02)

## Why
Some plans are known now but funded later (牙套: save from March). Leaving the target date empty made them "someday" with no amount. Setting a target date made them count against this month's plan too early.

## Rules
- `goals.start_date` is nullable. Empty means 現在.
- A dated plan whose start date falls in a later budget period than the current one is **not started**:
  - its per-period amount is left out of 本月計畫 (R5 total);
  - the widget shows 「M/D 開始 · 每期 $X」. X is what is still missing, spread over the periods from the start period to the target period, inclusive.
- Once the start period arrives, the plan behaves as before.
- A plan without a target date stays in 想做的事. The start date has no effect there.
- Create refuses a start date after the target date (422). The dialog prevents it too.

---

# Revision 3: save a fixed amount per month (Approved, 2027-01-02)

## Why
Sometimes the monthly amount is what's known, not the deadline: 「每月存 3,000，看什麼時候夠」.

## Rules
- `goals.monthly_amount` is nullable. A plan is saved one of two ways:
  - **by date**: `target_date` set. The per-period amount is derived (R2).
  - **by amount**: `monthly_amount` set and `target_date` empty. The per-period amount is `min(monthly_amount, missing)`.
- A plan with neither set stays in 想做的事 (R3).
- For a plan saved by amount, the widget shows 「每期存 $X · 預計 YYYY/M 存到」:
  - the finish is the budget period `ceil(missing / monthly_amount)` periods from now;
  - if the plan hasn't started yet, the count begins at its start period (Revision 2).
- A plan saved by amount counts in 本月計畫 exactly like a dated plan.
- The dialog offers the two ways as a segmented control: 「到某天前存到」 and 「每月存固定金額」. Switching clears the other field. Its preview line shows the finish month as you type.
