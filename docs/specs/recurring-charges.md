# Spec: 固定扣款 (recurring charges)

## Status
Approved 2027-01-01.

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
- **R4 Card-paid charges are not added.** They reach spending through the card: derived from its balance (Revision 2), or inside the typed 信用卡 amount while card tracking is off. *(Corrected 2027-01-01: the draft counted them again while tracking was off, which double-counted the typed amount.)*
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

## Decisions (confirmed with the owner, 2027-01-01)
All open questions were accepted as proposed:
1. Pending bills are set aside (R5). This reverses 「不預留」 now that bills have dates.
2. Reminders are only for amounts of at least NT$300 (R6).

---

# Revision 2: 分期 (installments) (Approved, 2027-01-01)

## Why
The owner is paying off a laptop in installments, at NT$1,900 per period, and tracked it as a budget category (「筆電分期」). Two problems show up once card spend is derived from the card's total owed (`monthly-review.md` Revision 2):
- The card's 已用額度 includes the **whole unpaid principal**. So the period where tracking is switched on, or where a new installment purchase is made, counts all of it as spending.
- The monthly installment doesn't raise the balance, so it never counts afterwards, while the budget still reserves 1,900 for it.

**The owner chose to count installments per period (option A).** This reverses `monthly-review.md` Revision 2 Decision 2, which counted the whole purchase in the period it was made.

## Model
`recurring_charges` gains two nullable columns:

| field | type | notes |
|---|---|---|
| installments_total | int ≥ 1, nullable | empty = an ongoing bill |
| first_charge_date | Date, nullable | required with `installments_total` |

Installment k (k = 0 … n−1) falls on `day_of_month`, clamped, in the month of `first_charge_date` plus k. The charge dates use `day_of_month`, not the day of `first_charge_date`.

## Rules
- **I1 Each installment is spending in the period it's charged.**
  - Bank-paid (a loan, say): always, like R3.
  - Card-paid: only while card tracking is on, because then the card balance won't show it. While tracking is off, it's already inside the typed 信用卡 amount (R4).
  - Pending installments are set aside like any bill (R5).
- **I2 The principal is taken out of card spend.** With card tracking on, a card-paid installment subtracts its remaining principal from the derived card spend of one period.
  - **Remaining principal** = amount × the number of installments dated on or after the anchor.
  - **The anchor** is the later of the day the installment was listed and `card_tracking_since`.
  - This cancels the jump when the owner enters total owed: at the switch for an existing installment, at purchase for a new one.
- **I3 Finished.** After the last installment, it counts nothing and is shown as 「已繳完」.
- **I4 Display.** 「筆電分期 $1,900 · 剩 N 期 · 剩餘 $X · 2027/08 繳完」.

## API
- Create and update accept `installments_total` and `first_charge_date`. It's a 422 to give one without the other.
- Responses add `remaining_installments` and `remaining_amount`, computed as of today.

## Known limitations (accepted)
- **List an installment in the same period you enter the purchase on the card.** Otherwise one period looks overspent and the next underspent by the principal. The add form says so.
- **The anchor count assumes installments dated before the anchor are already paid or billed.** An installment that is billed but unpaid at the switch is counted both in the switch diff and as spending (at most one installment).

## Decisions
- Option A (per-period), chosen by the owner, 2027-01-01.
