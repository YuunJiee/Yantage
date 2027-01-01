# Yantage — Developer Guide

## Project Overview

**Yantage** is a self-hosted personal finance dashboard — minimalist, single-page, zh-TW only.
- **Backend**: FastAPI + SQLAlchemy + SQLite (`backend/`)
- **Frontend**: Next.js 19 + TypeScript + Tailwind (`frontend/`)
- **Deployment**: Docker Compose (`docker-compose.yml`)
- **Data stays local**: no cloud dependency

---

## Current Architecture (as-built)

### Backend
```
backend/
├── models.py
├── schemas.py
├── database.py
├── main.py
├── constants.py               # AssetCategory / Provider / GoalType / BudgetGroup enums — single source of truth
├── scheduler.py                # per-provider sync jobs derived from services/providers/*.PROVIDERS
├── repositories/
│   ├── base.py               # CrudRepository[ModelT] generic base
│   ├── asset_repo.py
│   ├── connection_repo.py
│   ├── setting_repo.py
│   ├── system_repo.py
│   ├── net_worth_history_repo.py
│   ├── goal_repo.py          # CrudRepository + set_completed (存錢計畫完成)
│   ├── notification_repo.py  # push subscriptions + sent-reminder log
│   ├── budget_repo.py        # thin CrudRepository subclass
│   ├── income_repo.py        # thin CrudRepository subclass
│   ├── recurring_charge_repo.py  # 固定扣款 / 分期
│   ├── spending_repo.py      # SpendingPeriod: get_containing / latest_ended_before / list_recent
│   └── subscription_repo.py
├── services/
│   ├── price_service.py
│   ├── analytics_service.py
│   ├── dashboard_service.py
│   ├── snapshot_service.py
│   ├── exchange_rate_service.py
│   ├── asset_service.py      # value_twd/unrealized_pl/roi enrichment (sits above asset_repo)
│   ├── subscription_service.py  # cycle creation (auto one payment per member) — moved out of subscription_repo
│   ├── settings_service.py
│   ├── spending_service.py   # current spending period from budget_start_day (docs/specs/monthly-review.md)
│   ├── recurring_service.py  # 固定扣款 / 分期: charged vs pending per period, installment principal (docs/specs/recurring-charges.md)
│   ├── goal_service.py       # goals incl. 存錢計畫 (asset link check, 完成) (docs/specs/savings-plans.md)
│   ├── notification_service.py  # VAPID keys, due reminders, Web Push send (docs/specs/notifications.md)
│   ├── market_service.py     # 大盤: market_indices setting → Yahoo/Binance quotes, 10-min in-memory cache
│   ├── system_service.py     # backup/export-csv/reset/refresh
│   ├── ticker_lookup_service.py
│   └── providers/
│       ├── base.py            # ExchangeProvider ABC
│       ├── common.py          # sync_asset_balance(), shared by binance.py/pionex.py
│       ├── binance.py
│       ├── max.py
│       ├── pionex.py
│       ├── wallet.py
│       └── wallet_config.py   # NETWORKS / POPULAR_TOKENS / ERC20_ABI
├── routers/
│   ├── assets.py
│   ├── dashboard.py
│   ├── stats.py
│   ├── goals.py
│   ├── budgets.py
│   ├── income.py
│   ├── spending.py
│   ├── recurring_charges.py
│   ├── notifications.py
│   ├── market.py              # 大盤指數（docs/specs/home-glance.md R3）
│   ├── settings.py
│   ├── integrations.py
│   ├── subscriptions.py
│   └── system.py
└── utils/
    ├── currency.py
    ├── icons.py
    ├── math.py
    ├── category_rules.py      # is_negative_category() — replaces 3 duplicated Liabilities checks
    ├── provider_rules.py      # is_provider_managed() — single guard for "is this asset provider-synced"
    ├── secrets.py             # API-key / settings-value masking
    ├── budget_period.py       # period_bounds() — spending-period start/end from budget_start_day
    ├── card_bill.py           # 這期帳單應繳：結帳日 → 帳單金額（docs/specs/card-due-reminder.md Revision 2）
    └── hmac_signing.py        # MAX / Pionex request signing
```

See `docs/API.md` for the full endpoint reference grouped by domain, and `docs/specs/` for the per-domain business-rule specs written during the spec-first + TDD rewrite (`settings-system.md`, `assets-transactions.md`, `goals.md`, `budgets-income.md`, `subscriptions.md`), plus `monthly-review.md` for the first new feature written the same way (本期支出) and the later feature specs (`card-due-reminder.md`, `recurring-charges.md`, `period-review.md`, `savings-plans.md`, `notifications.md`, `home-glance.md`) — each documents that domain's data model, business rules, and the explicit decisions behind anything non-obvious; check there before re-deriving behavior from code alone.

Tests live in `backend/tests/` (`python -m pytest backend/tests -q`). `backend/requirements-dev.txt`
adds pytest/pytest-mock/httpx on top of `requirements.txt` — the `client` fixture in `conftest.py`
wraps a `TestClient(app)` with `get_db` overridden onto an in-memory SQLite DB (`StaticPool`, since
`TestClient` runs handlers in a worker thread).

### Frontend
```
frontend/
├── app/
│   ├── page.tsx                   # 總覽（分頁）
│   ├── assets/page.tsx            # 資產（分頁）：資產清單、新增、串接
│   ├── budget/page.tsx            # 預算（分頁）
│   ├── more/page.tsx              # 更多（分頁）：所有頁面與設定的總入口，每列顯示目前狀態（docs/specs/navigation.md Revision 1）
│   ├── history/page.tsx           # 歷史紀錄（從資產進入）
│   ├── subscriptions/page.tsx     # 訂閱分帳（從更多進入）
│   └── settings/page.tsx          # 更多 → 資料：匯出、重置
├── components/
│   ├── nav/                       # 導覽（docs/specs/navigation.md）
│   │   ├── navConfig.ts           # TABS / activeTab() / parentOf()
│   │   ├── AppNav.tsx             # 手機底部分頁 + 桌機左側欄 + ＋記一筆
│   │   ├── AppHeader.tsx          # 頁首：返回/分頁名、隱私、重整（總覽）、該頁齒輪
│   │   └── pageSettings.tsx       # 路由 → 該頁齒輪裡的設定元件
│   ├── settings/                  # 各頁齒輪裡的設定
│   │   ├── BudgetSettings.tsx     # 以信用卡欠款計算本期支出、每月結算日、緊急預備金目標
│   │   ├── HomeSettings.tsx       # 總覽齒輪：淨值目標、大盤
│   │   ├── AssetSettings.tsx      # 串接、價格更新頻率、目標配置、資產類別顯示
│   │   └── NotificationSettings.tsx  # 更多 → 設定 → 手機通知（Web Push 開關 + 測試）
│   ├── ClientLayout.tsx
│   ├── DashboardClient.tsx        # 總覽：NetWorthHero + SpendingLine + SortableSections
│   ├── AssetsClient.tsx           # 資產分頁：清單/配置切換、新增帳戶、串接
│   ├── AddAssetDialog.tsx
│   ├── AssetActionDialog.tsx
│   ├── AssetAccordion.tsx
│   ├── AssetAllocationWidget.tsx
│   ├── GoalWidget.tsx
│   ├── GoalDialog.tsx
│   ├── NetWorthTrendChart.tsx
│   ├── TopPerformersWidget.tsx
│   ├── CategoryVisibility.tsx
│   ├── IntegrationManager.tsx
│   ├── IntegrationDialog.tsx
│   ├── TransactionEditDialog.tsx
│   ├── IconPicker.tsx
│   ├── PrivacyProvider.tsx
│   ├── dashboard/                 # DashboardClient 的子元件
│   │   ├── NetWorthHero.tsx
│   │   ├── SpendingLine.tsx       # 「今天還能花 · 本期預算剩 · 還剩 N 天」
│   │   ├── CashRunway.tsx         # 「現金夠撐 N 個月的必要支出」
│   │   ├── glance.ts              # 純函式：今天漲跌、現金夠撐幾個月、目標配置/大盤設定解析（docs/specs/home-glance.md）
│   │   ├── CardDueReminders.tsx   # 「中信卡 1/25 繳款 · 還有 3 天」→ 點了開繳卡費（docs/specs/card-due-reminder.md）
│   │   ├── cardReminders.ts       # 純函式：哪張卡該提醒、這期有哪些手動調低的餘額（可能是繳款）
│   │   ├── MarkPaidSheet.tsx      # 「已經繳過了？」把那筆標成繳卡費
│   │   ├── PeriodReviewCard.tsx   # 上一期結算：已花 vs 預算、存下、淨值變化、各存錢計畫存入 → 確認（docs/specs/period-review.md）
│   │   └── SortableSections.tsx   # 拖拉排序 + localStorage 持久化，跟顯示內容脫鉤
│   ├── budget/                    # app/budget/page.tsx 的子元件（含 Income）
│   │   ├── constants.ts           # COLOR_OPTIONS / MACRO_GROUPS / GROUP_ZH / 差額與緊急預備金門檻常數
│   │   ├── budgetMetrics.ts       # 純函式：差額/緊急預備金/投資佔比計算
│   │   ├── spendingMetrics.ts     # 純函式：支出預算/每日可花/儲蓄率（本期支出）
│   │   ├── savingsMetrics.ts      # 純函式：存錢計畫進度/每期要存多少（含開始日期：還沒開始不算進本月計畫）、扣掉計畫支付的支出、結算卡片何時顯示
│   │   ├── SpendingDialog.tsx     # 更新本期或修改過去一期的支出（追蹤信用卡時改填各卡總欠款）
│   │   ├── CardPaymentDialog.tsx  # ＋ → 繳卡費：卡片與現金帳戶各一筆轉帳，不算支出
│   │   ├── RecurringSection.tsx   # 固定扣款總覽一行 + 放在各預算組卡片裡的扣款列（種類標籤、分期剩幾期）
│   │   ├── RecurringChargeDialog.tsx
│   │   ├── recurringMetrics.ts    # 純函式：本期扣款日、3 天內提醒、每月總額
│   │   ├── IncomeSplitBar.tsx     # 本月計畫頂端的收入分配長條（各組 + 儲蓄 + 存錢計畫 + 自由結餘，50%/80% 參考線）
│   │   ├── BudgetCategoryFormSheet.tsx
│   │   └── IncomeItemDialog.tsx
│   ├── subscriptions/             # app/subscriptions/page.tsx 的子元件
│   │   ├── helpers.ts
│   │   ├── NewSubscriptionDialog.tsx
│   │   ├── NewCycleDialog.tsx
│   │   ├── PaymentRow.tsx
│   │   ├── CycleCard.tsx
│   │   └── SubscriptionCard.tsx
│   ├── AddAssetDialog/            # AddAssetDialog.tsx 的子元件
│   │   ├── formState.ts
│   │   └── InvestmentDetailsFields.tsx
│   ├── AssetAccordion/            # AssetAccordion.tsx 的子元件
│   │   ├── AssetRowIcon.tsx
│   │   └── helpers.ts             # getAssetDisplayValue()
│   ├── views/                     # AssetActionDialog 的子 view 元件
│   │   ├── AssetHistoryView.tsx
│   │   ├── EditAssetView.tsx
│   │   └── QuickAdjustView.tsx
│   └── ui/                        # shadcn/radix 基礎元件（含 confirm-delete.tsx 共用刪除確認、
│                                   #   section-label.tsx 共用區塊標題、skeleton.tsx 內的 PageError）
└── lib/
    ├── hooks.ts                   # SWR hooks，含 SWR_KEYS / useCategoryVisibility()
    ├── api.ts                     # 唯一的 fetch 入口，所有 mutation 都經過這裡
    ├── types.ts
    ├── constants.ts               # 含 SUB_CATEGORIES / SUB_CATEGORY_ZH / POSITIVE_CATEGORIES
    ├── providers.ts               # PROVIDERS 清單 — IntegrationManager 的 icon/預設名稱/select 選項來源
    ├── useFormSubmit.ts           # 共用 loading/error/try-catch，套在語意相同的 dialog submit（非全套）
    ├── usePrivateMoney.ts         # formatMoney() 的隱私模式包裝
    ├── push.ts                    # Web Push：service worker 註冊、訂閱/取消（public/sw.js 收通知）
    ├── useTickerLookup.ts
    ├── iconHelper.ts
    └── utils.ts                   # 含 formatMoney()
```

資料抓取全走 `lib/hooks.ts` 的 SWR（`mutate(SWR_KEYS.xxx)` 觸發重整），沒有 `router.refresh()` 或手刻
`useState`+`useEffect` 抓資料的地方。測試用 Vitest + React Testing Library：`*.test.ts(x)` 跟被測試的
模組放在同一層（例如 `lib/utils.test.ts`），設定檔在根目錄的 `vitest.config.mts`/`vitest.setup.ts`，
`npm test` 跑一次、`npm run test:watch` 監看模式。

---

## Design Principles

- **手機優先**：底部分頁（總覽／資產／＋／預算／更多），桌機改成左側欄；＋ 放最常做的事（更新本期支出）
- **設定跟著功能走**：各頁右上角齒輪只放該頁的設定；更多 是所有頁面與設定的總入口（同一批設定元件）
- **不常用的頁面收進更多**：歷史紀錄、分帳訂閱、各頁設定、手機通知、資料
- **內容放進卡片**：每個區塊（淨值、本期支出、可拖拉的區塊、預算各組）都是 `rounded-2xl border border-border bg-card` 的卡片，背景留白分隔，不讓內容直接貼在底色上
- **預算 = 類別 + 固定扣款**：固定會扣的只列在固定扣款（平均每月算進預算），類別只放會變動的支出（docs/specs/recurring-charges.md Revision 4）；每筆固定扣款有種類（週期性支出／訂閱／分期）也歸在某個預算組，算進該組金額（Revision 5、6）
- **目標只有存錢計畫**：淨值目標在總覽齒輪、目標配置在資產齒輪，都是設定不是目標（docs/specs/goals.md Revision 1）
- **預算分組看必不必要**：必要／想要／成長／儲蓄（docs/specs/budgets-income.md Revision 2）；固定或變動由「固定扣款 vs 類別」表達，不再用分組重複分一次。類別顏色跟著分組，不讓使用者選
- **儲蓄算預算、不算支出**：本月計畫是一張卡，頂端一條收入分配長條，下面是 收入 − 支出預算 − 儲蓄 − 存錢計畫 = 自由結餘；緊急預備金只看必要支出
- **畫面能表達的就不加說明文字**：長條／圖例已顯示的比例、頁首已有的頁名，不再重複寫
- **zh-TW only**：無多語言切換

### 主頁面結構
```
┌─────────────────────────────┐
│  總覽                ↻  👁  │  ← AppHeader
├─────────────────────────────┤
│  淨值 · 今天 · 本期 · 未實現   │
│  淨值目標進度條               │
│  今天還能花 · 現金夠撐 N 個月  │
│  存錢計畫 ┐                  │
│  淨值趨勢 ├ 可拖拉排序         │
│  大盤 + 表現排行(今日/累計) ┘  │
├─────────────────────────────┤
│ 總覽  資產  (＋)  預算  更多  │  ← AppNav（桌機為左側欄）
└─────────────────────────────┘
```

---

## Known Technical Debt

- **`wallet.py` 的「已知代幣更新」跟「自動發現新代幣」兩個迴圈刻意不跟 binance/pionex 共用 `sync_asset_balance()`**：兩者共用的部分（ERC20 `balanceOf()` 呼叫 + 依 decimals 換算）已抽成 `_fetch_erc20_balance()`；但一個只更新既有 asset、另一個只建立新 asset 並設定 name/icon/price，若硬塞進同一個「找或建」函式，會導致自動發現的代幣被使用者手動改名後，下次同步又被覆蓋回去——這是刻意保留的行為差異，不是沒發現的重複。
- **`AssetAccordion.tsx` 的一般資產列跟 web3 群組列沒有合併成單一元件**：兩者共用圖示區塊（`AssetRowIcon`）跟金額計算（`getAssetDisplayValue`），但版面本身（金額+百分比垂直堆疊 vs 金額+展開箭頭水平排列，還有 badge/meta 內容都不同）差異夠大，強行合併會需要一堆條件 prop，判斷不值得，重新評估後維持現狀。
- **`wallet_config.py` 的 `NETWORKS`/`POPULAR_TOKENS` 維持寫死，不搬進 `SystemSetting`**：對單一自架使用者來說這些值幾乎不會變，搬進資料庫只會多一層要維護的間接層，投入產出比不好。
- **Provider（binance/max/pionex/wallet）沒有個別的深度單元測試**：背後都是第三方 SDK/API 呼叫，深度 mock 測試投入產出比低；目前靠 `test_scheduler.py`/`test_dashboard_service.py` 等驗證排程跟資料串接邏輯，個別 provider 的 sync 邏輯靠手動測試 + 生產環境觀察。
- **前端沒有 zod 或其他 runtime API 型別驗證層**：對一人維護、前後端同一個 repo 的專案來說，維護一份 zod schema 跟 `schemas.py` 對齊等於又製造一個要手動同步的來源，投入產出比不好。
- **卡片容器 class 重複（~16 處）跟 `IconPicker.tsx` 的圖示比對邏輯沒有抽成共用元件**：判斷跟上面幾點類似，硬套共用元件會犧牲彈性，維持現狀。
- **DB 層 `nullable=False` 沒有補上**（`CryptoConnection.name`/`Asset.name`/`Goal.target_amount` 等本來就必填但 DB schema 沒擋的欄位）：要補上得對正式資料庫跑 batch-alter migration，對單人自架的既有資料庫來說風險（跑壞既有資料）大於好處（Pydantic 層驗證已經擋住新資料的髒寫入），評估後跳過。
- **通用化 / 多使用者 / i18n**：目前仍是刻意的個人自架單頁工具（zh-TW only、無登入、強制 light mode）。若之後要開放給別人用，需要另外規劃，不是這次重構的目標。

---

## Coding Conventions

- **Routers**: 只處理 HTTP。依賴 services，回傳 Pydantic schemas，不含業務邏輯。
- **Services**: 不寫 SQLAlchemy queries。呼叫 repositories。
- **Repositories**: 只有 SQLAlchemy。不呼叫 services。
- **`utils/`**: 純函式，無 models/db/services 依賴。
- **Schemas**: 所有 Pydantic schema 放在 `schemas.py`，不在 router 內定義。
- **Comments**: 只寫非顯而易見的 WHY，不寫 WHAT。
- **語言**: 所有 UI 文字直接用繁體中文字串，無 i18n 抽象層。
- **主題**: 只有 light mode，無深色模式切換。

---

## What NOT to Change

- Alembic migrations — 既有的 migration 檔不動；新 migration 一律新增檔案（見 `0005_add_fk_indexes.py`）。
- `scheduler.py` 的 APScheduler 設定（`coalesce`/`misfire_grace_time` 等）——維持現狀；per-provider 的 job 註冊已改成資料驅動（見 `constants.py`/`services/providers/*.PROVIDERS`），加新 provider 不用再動這支檔案。
- `database.py` — 穩定，無需改動。
- Docker / docker-compose — 已乾淨。
- Backend API 端點 — 重寫是前端改版，後端不動。
