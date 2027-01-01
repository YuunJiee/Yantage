# Spec: 繳卡費提醒 (card payment due reminder)

## Status
Approved 2027-01-01. The owner picked it as the next improvement. Frontend only: it uses the existing `Asset.payment_due_day` and the 繳卡費 transfers from `monthly-review.md` Revision 2.

## Purpose
`payment_due_day` could already be set on a liability and was shown in the asset list, but nothing used it. The home page now reminds you before a card is due, and one tap opens 繳卡費 with that card selected.

## Rules
- **R1 Which cards.** Liabilities with `sub_category = "Credit Card"`, a `payment_due_day`, and a balance above 0 (sum of transactions).
- **R2 Due dates.** The due date in a month is `payment_due_day`, clamped to the month's last day. So 31 means Feb 28/29, Apr 30.
- **R3 Paid.** A due date D counts as paid if the card has a transfer (`is_transfer`, amount < 0) in D's payment window: after the previous due date + 5 days, up to D + 5 days. The windows don't overlap, so a payment made a few days late counts for the bill it paid, not for the next one. The payment amount is not compared with anything: with total-owed entry, the balance includes unbilled spend, so it can't say whether the bill was fully paid.
- **R4 What shows.** Consider last month's, this month's and next month's due dates. The reminder is for the earliest **unpaid** one that is at most **7 days away**, or at most **5 days overdue**.
- **R5 Display.** One line per card under 「今天還能花」, soonest first:
  - 「中信卡 1/25 繳款 · 還有 3 天」, or 「今天繳款」, or 「已逾期 2 天」 (warning color).
  - Tapping opens 繳卡費 with that card selected.
  - Nothing shows when no card qualifies. Amounts are not shown, because the balance is not the bill.

## Known limitations (accepted)
- Before 繳卡費 existed, payments were recorded as plain balance changes. A due date within the last 5 days can therefore look unpaid once, right after this ships.
- More than 5 days overdue, the reminder drops. A missed bill is the bank's message to send, not a nag to keep forever.

## Test plan
Pure function `cardDueReminders(assets, today)`: the window edges (7 days before, the day itself, 5 days after, 6 days after), month clamping, a payment clearing the reminder (inside and outside the cycle), a zero balance, no due day, non-card liabilities, sort order. Component: the line renders and tapping opens 繳卡費 with the card preselected.
