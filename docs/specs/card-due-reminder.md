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

---

# Revision 1: 「已經繳過了」 marks an earlier balance change as the payment (Approved, 2027-01-02)

## Why
The owner paid 中信卡's bill (due 1/1) on 12/22, before 繳卡費 existed, by lowering the card balance by hand. That change is an ordinary adjustment (`is_transfer = false`), so R3 didn't count it and the home page showed 「已逾期」.

## Rule
- **R7.** A reminder offers 「已經繳過了？」 when the card has ordinary decreases (`is_transfer = false`, `amount < 0`) inside the R3 window. It lists them (date, amount), and 「是這筆」 sets that row's `is_transfer = true`. The row then counts as the payment under R3, and with card tracking it no longer reads as a refund.
- Nothing else changes: the amount and the date stay as they are, and the cash account is not touched. It was already lowered by hand back then.
- When the window holds no such row, the option is hidden. 繳卡費 itself is the way to record a payment.

## API
None new: `PUT /api/assets/transactions/{id}` `{is_transfer: true}`.

---

# Revision 2: 每月結帳日 and the bill to pay (Approved, 2027-01-02)

## Why
繳卡費's 「全額」 filled the total owed. With card tracking, that total includes spend after the statement date, which is billed next month. So 「全額」 over-paid. It also meant R5 couldn't show an amount.

## Rules
- **New field.** `assets.statement_day` (1–31, nullable) is the card's 每月結帳日. It is asked for credit cards only, next to 每月繳款日.
- **R8: which statement bills a due date.** It is the latest statement day strictly before the due date, clamped like R2.
  - 結帳日 10, 繳款日 25: the 1/25 payment bills the 1/10 statement.
  - 結帳日 16, 繳款日 1: the 2/1 payment bills the 1/16 statement.
- **R9: 應繳 (the bill still to pay).** 應繳 = the card balance at the end of the statement date − 繳卡費 transfers after it. It never goes below 0 and never above today's balance.
- **R9 is only known when all of these hold:**
  - the card has a 結帳日;
  - the statement date is before today;
  - card tracking (`card_tracking_since`) was on by the statement date. Without tracking, the balance the owner types *is* the bill, so today's balance is used as before.
- **Display.** R5 becomes 「中信卡 1/25 繳款 · 應繳 $X · 還有 3 天」 when 應繳 is known.
- **繳卡費.** When 應繳 is known and differs from the total owed, there are two chips: 「這期帳單 $X」 and 「全部欠款 $Y」. Otherwise there is one chip, 「全額 $Y」.
  - Which due date the dialog uses: the earliest one at most 5 days overdue whose statement date has passed.
- **Notifications.** They add the amount: 「中信卡 1/25 要繳卡費 $X（還有 3 天）」.
