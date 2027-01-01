# Yantage Backend API

Manually-curated reference, grouped by domain. For the full auto-generated schema (try-it-out, exact field types) use the FastAPI Swagger UI at `/docs` (e.g. `http://localhost:8000/docs`) — this file exists to give a fast, readable overview that Swagger doesn't: what each endpoint is *for*, and how the domains relate.

All routes are prefixed `/api`. Request/response bodies reference Pydantic model names from `backend/schemas.py` — look there for exact field types.

---

## Assets — `/api/assets`

The core resource: things with a value that roll up into net worth.

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/` | List assets (enriched with `value_twd`/`unrealized_pl`/`roi`) | — → `Asset[]` |
| POST | `/` | Create an asset | `AssetCreate` → `Asset` (not enriched — see note below) |
| PUT | `/{asset_id}` | Update asset fields | `AssetUpdate` → `Asset` (not enriched) |
| DELETE | `/{asset_id}` | Delete an asset (cascades its transactions) | — → 204 |
| GET | `/lookup/{ticker}` | Look up a name/price for a ticker via yfinance, for the add-asset autofill | — → `TickerLookupResult` |
| POST | `/{asset_id}/transactions/` | Add a transaction (buy/sell/adjustment) to an asset | `TransactionCreate` → `Transaction` |
| PUT | `/transactions/{transaction_id}` | Edit a transaction (blocked for MAX-synced assets) | `TransactionUpdate` → `Transaction` |
| DELETE | `/transactions/{transaction_id}` | Delete a transaction | — → 204 |

**Enrichment note**: `value_twd`/`unrealized_pl`/`roi` are computed at read time (`AssetService`, see `backend/services/asset_service.py`) from `current_price × Σtransactions` plus the live USDT/TWD rate — they aren't stored columns. `POST`/`PUT` return the raw (un-enriched) row since the frontend re-fetches the list afterward. There is no `GET /{asset_id}` single-asset endpoint — the frontend always works off the full list from `GET /api/dashboard/`.

## Dashboard — `/api/dashboard`

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/` | Net worth, total P/L, ROI, FX rate, and the full enriched asset list in one call | — → `DashboardData` |

## Stats — `/api/stats`

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/history?range=30d\|3mo\|6mo\|1y\|ytd\|all` | Net-worth time series. Serves from daily `NetWorthHistory` snapshots when coverage is good, else rebuilds from transactions + Yahoo Finance price history | — → `[{date, value, breakdown}]` |
| GET | `/forecast` | FIRE-goal forecast: 6-month growth rate + predicted date each `NET_WORTH` goal is reached | — → `ForecastResponse` |

## Goals — `/api/goals`

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/` | List goals | — → `Goal[]` |
| POST | `/` | Create a goal (`NET_WORTH` target, `ASSET_ALLOCATION` percentages, or a `SAVINGS` plan with optional `target_date` and `asset_id`; an unknown `asset_id` is a 422) | `GoalCreate` → `Goal` |
| PUT | `/{goal_id}` | Update a goal — `goal_type` is locked after creation (422 if changed; delete + recreate to switch between `NET_WORTH`/`ASSET_ALLOCATION`) | `GoalUpdate` → `Goal` |
| PUT | `/{goal_id}/completed` | 完成 / reopen a savings plan: stamps or clears `completed_at` | `GoalCompletion` → `Goal` |
| DELETE | `/{goal_id}` | Delete a goal | — → 204 |

`SAVINGS` plans (`docs/specs/savings-plans.md`) measure progress by their linked account's value; the frontend computes the per-period amount.

## Budgets — `/api/budgets`

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/categories` | List budget categories | — → `BudgetCategory[]` |
| POST | `/categories` | Create a category | `BudgetCategoryCreate` → `BudgetCategory` |
| PUT | `/categories/{category_id}` | Update a category | `BudgetCategoryUpdate` → `BudgetCategory` |
| DELETE | `/categories/{category_id}` | Delete a category | — → 204 |

## Income — `/api/income`

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/items` | List expected-income items | — → `IncomeItem[]` |
| POST | `/items` | Create an income item | `IncomeItemCreate` → `IncomeItem` |
| PUT | `/items/{item_id}` | Update an income item | `IncomeItemUpdate` → `IncomeItem` |
| DELETE | `/items/{item_id}` | Delete an income item | — → 204 |

## Spending — `/api/spending`

Actual spending per budget period: two hand-entered totals per period, with bounds from `budget_start_day` (see `docs/specs/monthly-review.md`).

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/periods/current` | Today's period bounds plus its entry (`null` if nothing reported). Creates nothing | — → `SpendingCurrent` |
| PUT | `/periods/current` | Create or overwrite the current period's totals. `other_spent` omitted = unchanged | `SpendingCurrentUpdate` → `SpendingCurrent` |
| GET | `/periods/last-ended` | The period that just ended, for the home review card: totals, `plan_funded`, `reviewed_at`, net worth at both ends (from snapshots, `null` if missing) and each savings plan's contribution. Creates nothing | — → `PeriodReview` |
| POST | `/periods/last-ended/review` | 確認: stamps `reviewed_at` on that period, creating its row if needed | — → 204 |
| GET | `/periods?limit=6` | Stored periods, newest first | — → `SpendingPeriod[]` |
| PUT | `/periods/{period_id}` | Correct a stored period (e.g. with the final statement amount) | `SpendingPeriodUpdate` → `SpendingPeriod` |
| DELETE | `/periods/{period_id}` | Delete a stored period | — → 204 |
| POST | `/card-payments` | Pay a credit card from a TWD cash account: two `is_transfer` transactions, not spending | `CardPaymentCreate` → 204 |

Both update bodies accept `plan_funded`, the part of the period's spending paid out of a savings plan; the budget judgement uses spent − `plan_funded` (`savings-plans.md` R6). `docs/specs/period-review.md` has the review card's rules.

With `card_tracking_since` set, `card_spent` in every response is derived from non-transfer changes on `Credit Card` liabilities (`card_spent_source: "cards"`), and typing `card_spent` for a fully derived period is a 422 — see `monthly-review.md` Revision 2.

## Subscriptions (split-bill tracking) — `/api/subscriptions`

Tracks shared subscriptions (e.g. a streaming plan) where the user fronts the cost and collects shares back from other members each billing cycle.

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/` | List subscriptions with members + cycles + payments nested | — → `Subscription[]` |
| POST | `/` | Create a subscription (with initial member list) | `SubscriptionCreate` → `Subscription` |
| PUT | `/{subscription_id}` | Update `name`/`total_cost` only — `total_shares`/`my_shares`/`collection_period_months` are locked after creation (422 if changed; delete + recreate to restructure) | `SubscriptionUpdate` → `Subscription` |
| DELETE | `/{subscription_id}` | Delete a subscription (cascades members/cycles/payments) | — → 204 |
| POST | `/{subscription_id}/members` | Add a member to collect payment from | `SubscriptionMemberCreate` → `SubscriptionMember` |
| PUT | `/members/{member_id}` | Rename a member | `SubscriptionMemberUpdate` → `SubscriptionMember` |
| DELETE | `/members/{member_id}` | Remove a member (cascades that member's payments across every cycle) | — → 204 |
| POST | `/{subscription_id}/cycles` | Open a new collection cycle — auto-creates one pending payment per current member, each `amount` computed from the subscription's fields at this moment and then frozen (editing `total_cost` later doesn't retroactively change it) | `CollectionCycleCreate` → `CollectionCycle` |
| DELETE | `/cycles/{cycle_id}` | Delete a cycle (cascades its payments) | — → 204 |
| PATCH | `/payments/{payment_id}` | Mark a payment paid/unpaid (`paid_at: null` = unpaid) | `CyclePaymentUpdate` → `CyclePayment` |

## Settings — `/api/settings`

Generic key-value store for app-wide preferences (visible categories, chart theme, price-update interval, wealth-simulator/emergency-fund inputs, and the cached exchange rate). Secret-looking keys (containing `key`/`secret`/`password`/`token`) are masked in list responses.

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/` | List all settings (masked where secret-like) | — → `SystemSetting[]` |
| GET | `/{key}` | Get one setting, falling back to a built-in default if unset | — → `SystemSetting` |
| PUT | `/{key}` | Upsert a setting. Setting `price_update_interval_minutes` also reschedules the background price-update job | `SystemSettingBase` → `SystemSetting` |

## Integrations — `/api/integrations`

Exchange/wallet connections used to auto-sync crypto asset balances.

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/` | List connections (API keys masked) | — → `ConnectionResponse[]` |
| POST | `/` | Add a connection (`provider`: `pionex`\|`max`\|`binance`\|`wallet`) | `ConnectionCreate` → `ConnectionResponse` |
| DELETE | `/{conn_id}` | Remove a connection (cascades its synced assets) | — → `{"message": str}` |
| POST | `/sync/{provider}` | Trigger an on-demand sync for all active connections of that provider | — → `{"status", "message"}` |

## System — `/api/system`

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/export/csv` | Export all assets as CSV (id/name/ticker/category/quantity/price/value) | — → CSV file |
| DELETE | `/reset` | **Wipe all data** — every user-data table (assets, transactions, goals, budgets, income, subscriptions/cycles/payments, net-worth history, connections, settings) — and reseed `budget_start_day` | — → `{"message": str}` |
| POST | `/refresh` | Manually trigger a price update + net-worth snapshot (same job the scheduler runs nightly) | — → `{"message": str}` |

---

## Domain notes

- **Layering** (see `CLAUDE.md`): routers only do HTTP concerns and delegate to services or repositories directly for simple CRUD; services own business logic and I/O (yfinance, exchange APIs, exchange-rate caching); repositories own all SQLAlchemy queries. `AssetService` sits above `AssetRepository` specifically to compute `value_twd`/`roi` without the repository depending on `exchange_rate_service`.
- **Providers** (`backend/services/providers/`): `binance`/`max`/`pionex`/`wallet` each implement `ExchangeProvider.sync(db) -> bool`, invoked via `POST /api/integrations/sync/{provider}` or the nightly scheduler job. Binance/Pionex share their "find-or-create asset + diff transaction" logic via `services/providers/common.py::sync_asset_balance`; MAX and the wallet provider have different-enough update rules that they call `AssetRepository` directly instead.
- **Scheduler** (`backend/scheduler.py`, not modified by the refactor): runs price updates + a net-worth snapshot + all provider syncs on an interval controlled by the `price_update_interval_minutes` setting.


## Recurring charges (`/api/recurring-charges`) — `docs/specs/recurring-charges.md`

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/` | All charges, ordered by day; installments carry `remaining_installments` / `remaining_amount` | → `RecurringCharge[]` |
| POST | `/` | Create; `pay_from_asset_id` is a Credit Card liability, a Fluid account, or null for 自己繳 (else 422); `interval_months` ∈ {1,2,3,6,12}; installments and non-monthly bills need `first_charge_date` | `RecurringChargeCreate` → `RecurringCharge` |
| PUT | `/{id}` | Partial update, same rules | `RecurringChargeUpdate` → `RecurringCharge` |
| DELETE | `/{id}` | Delete | — → 204 |

`/api/spending/periods/current` also returns `recurring_charged` (bank-paid bills and, with card tracking, card installments already charged) and `recurring_pending` (still to come, set aside from 今天還能花); `/periods` rows carry `recurring_charged`.

Each charge has `kind`: `bill` (週期性支出, the default) or `subscription` (訂閱). Installments are the charges with `installments_total`. `kind` only labels the charge on the page (Revision 5). `group_name` is the budget group it counts in: `Fixed`, `Living`, `Growth` or `Unassigned`. `Investment` is a 422, and `null` means the kind's default, resolved by the frontend (Revision 6).

Due charges are auto-posted onto their paying account by an hourly scheduler job (`recurring_postings_job`, also at startup) — see Revision 3 R8.

## Notifications (`/api/notifications`) — `docs/specs/notifications.md`

Web Push to the owner's phone. It needs the HTTPS (Tailscale Serve) URL.

| Method | Path | Purpose | Body → Response |
|---|---|---|---|
| GET | `/vapid-public-key` | The VAPID public key for `pushManager.subscribe` (the key pair is generated on first use and stored in settings) | — → `{key}` |
| POST | `/subscriptions` | Save or refresh a device's push subscription | `PushSubscriptionCreate` → 204 |
| DELETE | `/subscriptions` | Forget a device | `PushSubscriptionDelete` → 204 |
| POST | `/test` | Send a test notification to every device | — → `{sent}` |

A daily 09:00 scheduler job (`notifications_job`) sends the due reminders:
- card due dates;
- tomorrow's recurring charges;
- a new period to review;
- 本期支出 not updated for more than 3 days.

Each reminder is sent once; this is tracked in `notification_log`. Subscriptions the push service reports as gone (404/410) are deleted.
