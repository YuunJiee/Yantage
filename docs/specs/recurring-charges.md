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

---

# Revision 3: intervals, self-paid bills, auto-posting (Approved, 2027-01-01)

## Why
- Some bills aren't monthly: the owner's internet is billed every 3 months; insurance and annual fees come once a year.
- The owner's health insurance (健保費) isn't debited from any account. They pay it themselves, at a convenience store.
- Listing a bill didn't touch any account, so a balance stayed wrong until the owner next updated it by hand. The owner asked for bills to post themselves on their due date.

## Model
`recurring_charges` changes as follows (new migration `0013`):

| field | change |
|---|---|
| interval_months | new, int in {1, 2, 3, 6, 12}, default 1 |
| first_charge_date | now also the **anchor** for non-monthly bills: their next (or any past) charge month. Required when `interval_months > 1` or the charge is an installment plan. |
| pay_from_asset_id | may now be **null** = 自己繳（超商／臨櫃）, a bill paid by hand |
| last_posted_date | new, Date, nullable: the newest charge date already auto-posted |

## Rules
- **R1' Charge dates.** The charge dates are `day_of_month`, clamped, in the month of `first_charge_date` plus every multiple of `interval_months`, forwards and backwards. A monthly bill without an anchor falls every month. An installment plan takes `installments_total` of those dates starting from the anchor.
- **R3' Self-paid bills** count as spending on their date, like bank-paid ones (R3).
- **R7' Monthly total.** The budget comparison uses `amount / interval_months`, labelled 「平均每月」.
- **R8 Auto-posting.** A job runs hourly and once at startup. For every active charge, for each charge date that is after `last_posted_date`, on or after the day the charge was listed, and on or before today, it writes one `Transaction` on the paying account, then advances `last_posted_date`:
  - **Cash account** (a `Fluid` asset that isn't USD-denominated): `amount = −charge / current_price`, `buy_price = current_price`.
  - **Credit card**: `+charge`. With card tracking on, this is how the bill reaches card spend (R4), now dated on its charge day rather than on the owner's next update.
  - **Not posted**: card installments (their principal is already in total owed, per Revision 2 I2), self-paid bills (no account), and USD-denominated accounts.
  - Every row is non-transfer, with note `固定扣款・{name}`.
  - The owner's later set-balance update records only the difference, so nothing counts twice.
- **Spending is unchanged by posting.** Bank-paid and self-paid bills count through `recurring_charged` (R3, R3'), not through the cash row. A card row counts through card spend (R4).

## API
- Create and update accept `interval_months`, and a null `pay_from_asset_id`. It's a 422 when `interval_months` isn't one of 1, 2, 3, 6, 12, or when an interval above 1 has no `first_charge_date`.
- `installments_total` still requires `first_charge_date`, but `first_charge_date` no longer requires `installments_total`.

## UI
- The form gains 「多久扣一次」: 每月, 每 2 個月, 每 3 個月, 每半年, 每年. Anything but 每月 asks 「下一次扣款月份」.
- 「從哪裡扣」 gains 「自己繳（超商／臨櫃）」.
- Rows show 「每 3 個月」 where the interval isn't monthly.
- The form notes that the bill 「到期會自動記在帳戶上」, except for card installments and self-paid bills.

## Known limitations (accepted)
- **A wrong amount posts a wrong row.** The owner can delete it in the account's history, or fix the balance with the next set-balance update.
- **Editing a bill's day or interval** doesn't revisit dates already posted.

---

# Revision 4: 固定扣款 are part of the budget (Approved, 2027-01-01)

## Why
R7 assumed the listed bills were already budgeted as categories, and only *compared* the two totals. The owner did the intuitive thing instead: they moved 房租水電, 手機費, 筆電分期 and 娛樂/訂閱 out of the categories and into 固定扣款. As a result:
- 支出預算 and 總預算 no longer contained those bills (about NT$4,000 a month),
- but the bills still counted as spending when charged (R3, R4, I1).

Every period therefore looked about NT$4,000 overspent, and 今天還能花 was too low.

The page also showed two different totals, both labelled 預算, without saying how they differ: 支出預算 excludes investment, 總預算 includes it.

## Rules (R7 is replaced)
- **R7'' The budget is categories plus recurring charges.** `recurringMonthly` is the sum of `amount / interval_months` over active, unfinished charges. It is added to:
  - 總預算, and the 結餘 (income − 總預算);
  - 支出預算: recurring charges are never investment;
  - the Fixed total used by 「固定收支之後剩」;
  - the monthly survival cost behind the 緊急預備金 target.
- **Categories hold only what varies** (food, transport, …). A bill listed in 固定扣款 must not also be a category. The 預算 page says so next to 新增類別, and warns when a category's name matches a recurring charge's name (「可能重複：網路費」).
- **Labels.** 支出預算 is labelled 「支出預算（不含投資）」. 總預算 shows its parts: 「類別 $X + 固定扣款 $Y」.
- **Layout.** The 預算 section lists 固定扣款 first, as one group with its monthly average, then the category groups.
- **Percentages of the budget** include recurring charges in their base.

## Tests
- Each total includes `recurringMonthly` (with the interval average, and without finished or paused charges).
- The duplicate-name warning.
- The labels.

---

# Revision 5: 週期性支出, 訂閱 and 分期 are shown apart (Approved, 2027-01-01)

## Why
The owner: 「分期是分期。固定扣款是固定扣款。固定扣款是不是應該要分成週期性支出 & 訂閱？」 The three are different things to the owner:
- **bills** that keep coming: phone, internet, health insurance;
- **subscriptions** that can be cancelled: Netflix, YouTube, Google One;
- **installments** that end.

## Model
`recurring_charges.kind` is new (migration `0014`), with values `bill` (週期性支出, the default) or `subscription` (訂閱). An installment is still any charge with `installments_total`; its `kind` is ignored. Every money rule in R1–R8 is unchanged. This revision only changes how charges are grouped and presented.

## UI
- The form starts with a three-way choice: 週期性支出 / 訂閱 / 分期. It replaces the 「這是分期」 switch. 分期 shows 總期數 and 第一期; the link to a 分帳訂閱 is offered only for 訂閱.
- The 預算 section lists three groups in this order: **週期性支出**, **訂閱**, **分期**. Each has its own monthly average and its share of the budget, and each has a 新增 button preset to its kind. Empty groups are hidden, except for one 「新增固定扣款」 entry when nothing is listed at all.
- 總預算's breakdown still says 「固定扣款」 for the three together.
- Existing rows default to 週期性支出; the owner re-marks subscriptions once.

---

# Revision 6: each charge belongs to a budget group; 本月計畫 reads as a flow (Approved, 2027-01-02)

## Why
The owner noticed that the budget groups undercount. 「固定生存 $13,399 (29%)」 left out 電信, 網路 and 健保, because 固定扣款 sat outside every group. 「週期性／訂閱／分期」 (*how* a charge is paid) and the budget group (*what* it is for) are different questions, and every charge needs both. The owner also asked whether 投資 is a budget: it is a use of income, but not spending.

## Model
- `recurring_charges.group_name` is new (migration `0015`, nullable). Allowed values are `Fixed`, `Living`, `Growth` and `Unassigned`.
- `Investment` is refused with a 422, because a charge is spending: it counts in 已花 and is auto-posted as an expense.
- `null` means the default for its kind. 週期性支出 defaults to `Fixed`; 訂閱 and 分期 default to `Living`. The frontend resolves the default (`effectiveGroup`); the API returns the stored value.

## Rules
- **G1.** Each budget group's total and share include its categories plus the monthly average of the charges in it. The 總預算 total itself is unchanged (Revision 4).
- **G2.** 緊急預備金's monthly survival cost is the `Fixed` and `Living` categories plus the charges whose group is `Fixed` or `Living`. This replaces "all charges".
- **G3. 本月計畫** reads top-down:
  - 收入
  - − 支出預算 (variable categories + 固定扣款)
  - − 投資 (the `Investment` categories)
  - − 存錢計畫 (the sum of 每期需存 over dated plans, savings-plans.md R5; the line is hidden when 0)
  - = **自由結餘**.

  The 安全／小赤字／大赤字 thresholds (budgets-income.md R2) now apply to 自由結餘. When it goes negative only because of the plans, the card says so.

## UI
- The 預算 section opens with one 固定扣款 summary line, 「平均每月 $X：週期性 $a · 訂閱 $b · 分期 $c」, with the 新增 button.
- Each group card lists its categories first and then its charges. A charge row shows its day, its account, a kind tag (「訂閱」, 「分期·剩 N 期」) and the amount. Tapping the row edits it.
- The charge form gains 「歸在哪一組」. It follows the kind's default until the owner picks a group.

Revision 5's three separate lists are replaced by the tags and the summary line. The kinds still drive reminders, auto-posting and installment counts.
