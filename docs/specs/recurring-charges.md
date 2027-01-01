# Spec: 固定扣款 (recurring charges)

## Status
Draft, 2027-01-01. Awaiting the owner's answers to the Open Questions.

## Purpose
Every month the same bills arrive on known days: internet, phone, Netflix, insurance. Listing them once lets Yantage:
1. remind before each one hits,
2. keep 「今天還能花」 honest by setting aside the bills **not yet charged** this period, and
3. count bills paid straight from a bank account as spending without typing them into 其他支出 every month.

## Relationship to existing specs
- **`monthly-review.md`**: the period, 支出預算 and 今天還能花 come from there. Revision 2 derives card spend from card balances, so a bill charged to a card is already counted once the card is updated. This spec never counts such a bill a second time.
- **`subscriptions.md` (分帳訂閱)**: that domain answers "who owes me for the shared plan". A recurring charge can link to a subscription for display; reimbursements are not netted out of spending (Non-Goals).
- **`card-due-reminder.md`**: reuses its date clamping (R2).

## Domain Model
New table `recurring_charges`:

| field | type | notes |
|---|---|---|
| id | int | |
| name | str | 「中華電信」 |
| amount | float ≥ 0 | TWD per charge |
| day_of_month | int 1–31 | clamped to short months |
| pay_from_asset_id | int FK assets | a `Credit Card` liability, or a `Fluid` account |
| subscription_id | int FK, nullable | optional link to 分帳訂閱 |
| active | bool, default true | paused bills keep their history but do nothing |
| note | str, nullable | |

A new Alembic migration `0012` creates the table, guarded on its existence like `0011`.

## Business Rules
- **R1 Charge date.** In a given month, the charge date is `day_of_month` clamped to the month's last day. Within a period, a charge's date is whichever of its monthly dates falls inside `[period_start, period_end]`. A period spans one month, so there is exactly one.
- **R2 Charged vs pending.** A charge counts as **charged** once its date ≤ today, and **pending** otherwise.
- **R3 Bank-paid charges are spending.** A charged bill whose `pay_from` is a `Fluid` account adds its amount to the period's spending, as a third part beside 信用卡 and 其他支出.
  - No transaction is written. The account's balance still moves only when the owner updates it, as today.
  - The 其他支出 hint changes to 「不含已列在固定扣款裡的帳戶扣款」.
- **R4 Card-paid charges are not added.** They reach spending through the card's balance (Revision 2). When card tracking is **off**, they are counted like R3 instead; otherwise they would never count.
- **R5 Set aside pending bills (reverses the earlier 「不預留」, see Open Question 1).**
  > 今天還能花 = (支出預算 − 已花 − 本期待扣) / 剩餘天數
  - 本期待扣 = the sum of pending active charges in the current period.
  - 本期預算剩 shows the same deduction, labelled 「（已預留待扣 $X）」.
- **R6 Reminder.** The home page lists charges due in the next **3 days** under the card reminders: 「3 天後：中華電信 $599」. Only amounts of at least NT$300 are listed, so small app subscriptions stay quiet (Open Question 2).
- **R7 Budget check.** The 預算 page shows the monthly total of active charges next to the budget of the `Fixed` group: 「固定支出預算 $X · 固定扣款 $Y」.

## API Contract (`/api/recurring-charges`)
- `GET /` lists all charges. `POST /` creates one. `PUT /{id}` and `DELETE /{id}` update and delete. A `pay_from` that is neither a `Credit Card` liability nor a `Fluid` account is a 422.
- `GET /api/spending/periods/current` gains:
  - `recurring_charged`: the bank-paid charges already counted, per R3/R4.
  - `recurring_pending`: the charges not yet charged, per R5.
- The reminder list and the budget check are computed in the frontend from `GET /`.

## UI/UX Contract
- **預算 page**: a new section 「固定扣款」 lists each charge with its day, amount, account, and a ✓ once charged this period. Tapping a row edits it; 「＋ 新增」 adds one.
- **Adding or editing**: name, amount, 每月幾號, 從哪裡扣 (cards and cash accounts), optional link to a 分帳訂閱, 暫停.
- **Home**: the reminder lines (R6), and the set-aside in 今天還能花 (R5).

## Test Plan
- Date clamping, and one date per period.
- Charged vs pending at the boundaries (the charge day itself counts as charged).
- Bank-paid bills add to spending; card-paid bills don't while card tracking is on, and do while it's off; paused bills count nothing.
- The set-aside math; the reminder window and threshold; a `pay_from` validation 422.

## Known Limitations (accepted)
- **A bill whose amount varies** (electricity, the phone bill with extras) uses the listed amount. The owner can edit it when it changes a lot.
- **A card-paid bill whose date has passed** but whose card hasn't been updated yet is neither pending nor in card spend, so for a few days it counts nowhere. The staleness hint (「更新於 N 天前」) covers this.

## Non-Goals
- Netting out what friends pay back for a shared subscription.
- Annual or quarterly bills. Those belong to sinking funds (`savings-plans.md`) or a later revision.
- Writing transactions on accounts automatically.

## Open Questions
1. **Reserving pending bills (R5)** reverses the earlier 「不預留」. That decision was made when nothing knew *when* bills arrive, so it would have set all of them aside on day one. With dates, only the ones still to come are set aside. OK to reverse it?
2. **The NT$300 reminder threshold** (R6): keep it, change the amount, or remind for every bill?
