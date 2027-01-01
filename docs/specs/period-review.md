# Spec: 每期結算回顧 (end-of-period review)

## Status
Draft, 2027-01-01. Awaiting the owner's answers to the Open Questions.

## Purpose
When a budget period ends, the home page shows one card that closes it: what was spent against the budget, how much was saved, and how net worth moved. The owner confirms the numbers (or fixes them) and the card goes away. This makes the monthly rhythm visible without opening the 預算 page.

## Relationship to existing specs
- **`monthly-review.md`**: periods, spent, 支出預算, and savings rate. R4 there defines the savings-rate formula, reused here.
- **`recurring-charges.md`**: bank-paid charges count in spent, once that spec ships.
- **`savings-plans.md`**: contributions made this period appear on the card, once that spec ships.

## Domain Model
- `spending_periods` gains `reviewed_at: DateTime, nullable`. A new Alembic migration adds the column.
- Confirming a period that has **no stored row** creates the row with its bounds. With card tracking on, a past period can have spending without ever having been saved. Its card part is derived from card balances and its other part is 0.

## Business Rules
- **R1 Which period.** The period that ended most recently before today. Its bounds come from its stored row. Without a row, they come from the same rule that starts the current period (`period_bounds` on the day before the current period's start).
- **R2 When the card shows.** From the first day of the new period until one of these:
  - the owner confirms it (`reviewed_at` is set), or
  - **7 days** pass (it then stays unreviewed, and 過去幾期 still lists it).
- **R3 Figures.**
  - **已花**: that period's spending, resolved as everywhere else (stored, derived, plus recurring).
  - **支出預算** and **差額**, with the same over/under wording as the 預算 page.
  - **存下**: 預期收入 − 已花, and the savings rate, as in `monthly-review.md` R4.
  - **淨值變化**: net worth on `period_end`, minus net worth on the day before `period_start`, both from `net_worth_history`, using the nearest earlier snapshot when a day is missing. It is labelled 「含市值變動」, because it includes market moves, not only saving.
- **R4 Actions.**
  - **確認** stamps `reviewed_at`.
  - **修改** opens the past-period SpendingDialog; with card tracking on, only 其他支出 can be edited there. Saving does not confirm; the card stays until 確認.

## API Contract
- `GET /api/spending/periods/last-ended`: the resolved period from R1, plus `reviewed_at` and the two net-worth figures. It returns `null` when no period has ended yet.
- `POST /api/spending/periods/last-ended/review`: upserts the row and stamps `reviewed_at`; returns 204.

## UI/UX Contract
- **Home**, above the sortable sections: a card 「上一期結算 · 12/20–1/19」.
  - 已花 / 支出預算 with its bar, 存下 and the savings rate, 淨值變化.
  - Buttons 修改 and 確認.
- **Privacy mode** masks every amount.
- In **過去幾期** on the 預算 page, a confirmed period shows a small ✓.

## Test Plan
- The R1 bounds, with and without a stored row.
- The R2 window: day 1 shows, day 8 doesn't, confirming hides it.
- The net-worth lookup with missing days.
- Confirming creates a row when there was none.
- The card's figures, and the flow of both buttons.

## Known Limitations (accepted)
- **Past periods use today's budget and income**, as `monthly-review.md` already notes for 過去幾期.

## Non-Goals
- Category breakdowns of spending. There are no categories for actual spending; that would be a ledger.
- Push notifications.

## Open Questions
1. **Card placement**: at the top of the home page, above 目標 and the other sortable sections (proposed), or as one of the sortable sections?
