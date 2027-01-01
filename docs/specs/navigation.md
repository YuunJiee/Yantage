# Mobile-first Navigation Spec

## Status
Approved — 2027-01-01. Frontend only: no endpoint, schema or migration changes.

## Purpose
Until now every secondary page (budget, history, subscriptions, integrations) was reached through the gear icon, following the old principle 「零導航元件：無 Sidebar / BottomNav」. That suited a dashboard glanced at occasionally. With 本期支出 (`monthly-review.md`), the owner now updates spending about once a week, mostly **on a phone**, and the budget page is a destination rather than a setting.

This spec replaces the gear-hub with app-style navigation and moves each setting next to the feature it configures.

**Chosen by prototype.** Three variants were built on `/prototype/nav` (branch `prototype/mobile-nav`, commit `d699342`, kept off `main` as the primary source): A four bottom tabs, B bottom tabs with a centre ＋, C single page with a floating dock. **The owner picked B** (2027-01-01): the weekly action, updating spending, sits under the thumb; rarely used pages live in 更多 instead of taking a tab each.

## Structure

### Tabs
| Tab | Route | Contents | Also active on |
|---|---|---|---|
| 總覽 | `/` | Net-worth hero, 今天還能花 line, sortable sections (目標 / 淨值趨勢 / 表現最佳最差) | — |
| 資產 | `/assets` (new) | Asset list by category (moved from the home page), 明細／配置 toggle, 新增帳戶, 串接 | `/history` |
| ＋ | (no route) | Opens the 記一筆 sheet | — |
| 預算 | `/budget` | Unchanged page content | — |
| 更多 | `/more` (new) | Links: 分帳訂閱, 設定 | `/subscriptions`, `/settings` |

- **Phone (< md)**: fixed bottom bar of five slots. The ＋ is a raised circular button in the middle. The bar respects `env(safe-area-inset-bottom)`; this requires `viewportFit: 'cover'` in `app/layout.tsx`'s `viewport`, otherwise iOS reports an inset of 0 when the app is installed to the home screen.
- **Desktop (≥ md)**: the same items as a left rail (brand, a 記一筆 button, then 總覽 / 資產 / 預算 / 更多). No bottom bar.
- Tabs are real routes, so the browser back button, reloads and bookmarks work. Active state comes from `usePathname()`, including the "also active on" routes above.

### ＋ 記一筆 sheet
| Action | Does |
|---|---|
| 更新本期支出 (marked 最常用) | Opens the existing `SpendingDialog` for the current period |
| 新增帳戶 | Opens the existing `AddAssetDialog` |
| 新增目標 | Opens the existing `GoalDialog` |

All three reuse existing dialogs; nothing new is written to the backend.

### Page header (replaces `TopBar`)
- **Tab pages**: page title on the left. On the right: the privacy eye (every page, as today), refresh prices (總覽 only, as today), and a **page gear** when the page owns settings.
- **Sub-pages** (`/history`, `/subscriptions`, `/settings`): 「← 返回」 to the parent tab (資產 or 更多), then the title.
- The brand 「Yantage」 appears only in the desktop rail. On phones the page title replaces it.

## Settings move next to their feature
The page gear opens a `Sheet` holding the real controls, moved out of `/settings` as-is (same setting keys, same save behaviour):

| Setting | From | To |
|---|---|---|
| 每月結算日, 緊急預備金目標 | `/settings` 預算週期 | **預算** gear |
| 資產顯示設定 (hidden categories) | `/settings` | **資產** gear |
| 價格更新頻率 | `/settings` 偏好設定 | **資產** gear (prices are an asset concern) |
| 串接整合 | `/settings` link | **資產** page: a 串接 button next to 新增帳戶, plus the same entry in the gear |
| 匯出資產, 系統重置 | `/settings` 資料管理 | stays in **`/settings`**, reached from 更多 |

`/settings` keeps only global items. Its 「頁面」 section of links goes away, because the tabs replace it.

## Home page changes
- The 資產明細 section and the bottom action bar (新增資產 / 目標) leave the home page: the list moves to `/assets`, and both actions move to ＋.
- **Saved section order**: `SortableSections` currently discards a saved order whose length differs from the defaults. Once `assets` is removed from the defaults, every owner's saved order would silently reset. Instead, drop unknown ids, append missing ones, and keep the rest of the owner's order.
- First paint: `/assets` fetches the dashboard on the server like `/` does today, so the list doesn't pop in after hydration. This follows the existing "no load-time jumps" rule.

## Accessibility
- Bottom bar and rail are a `<nav aria-label="主要導覽">`. The active item has `aria-current="page"`.
- The ＋ button has an accessible name (`記一筆`). The sheet traps focus and returns it to ＋ on close; the existing `Sheet`/Radix behaviour already does this.
- Tap targets are at least 44×44 px. Every item shows a text label, not an icon alone.

## Test Plan
- **Nav**: the active tab for each route (`/`, `/assets`, `/history` → 資產, `/budget`, `/more`, `/subscriptions` → 更多, `/settings` → 更多); the links point at the right routes; ＋ opens the sheet and each action opens its dialog.
- **Header**: the back target on sub-pages; the page gear only appears on pages that own settings; refresh only on 總覽.
- **Settings sheets**: the budget gear saves `budget_start_day` and `emergency_fund_target_months`; the assets gear saves `price_update_interval_minutes` (價格更新頻率) and the category visibility. Existing tests for those controls move with them.
- **`SortableSections`**: a saved order with a removed id keeps the remaining order; a saved order missing an id appends it.
- **`/settings`**: only the global sections remain.

## Changes to `CLAUDE.md`
- Design principles: 「零導航元件」 becomes 「手機優先：底部分頁（總覽／資產／＋／預算／更多），桌機左側欄」. 「次要功能收起在齒輪」 becomes 「設定跟著功能走：各頁齒輪只放該頁設定，全域設定在 更多 → 設定」.
- The 主頁面結構 diagram: drop 底部操作列, add the bottom tab bar.
- Frontend tree: new `app/assets/`, `app/more/`, `components/nav/`.

## Non-Goals
- Changing what the budget, history or subscriptions pages show (beyond where their settings live).
- Gestures (swipe between tabs), badges, or a PWA install prompt.
- A dark mode or any visual restyle. The prototype's styling isn't the spec; existing tokens and components are used.
- Folding the prototype code in directly. It is rewritten properly under the project's conventions, with tests.

## Decisions (confirmed with the owner, 2027-01-01)
1. **The asset allocation pie moves to 資產**, as the 配置 toggle beside the list, so 總覽 stays short.
2. **History lives under 資產**, as a link at the bottom of the asset page; `/history` keeps 資產 active.

## Open Questions
None.

---

# Revision 1: 更多 is the hub for every page and setting (Approved, 2027-01-02)

## Why
The owner felt things were 「藏在裡面」:
- 預算設定 and 資產設定 opened only from each page's gear.
- 歷史紀錄 opened only from 資產.
- 手機通知 sat inside 設定.
- 更多 itself held just two links.

## Structure
- **紀錄**: 歷史紀錄 (`/history`) and 分帳訂閱 (`/subscriptions`).
- **設定**: every row shows its current state and opens in a sheet right there.
  - 預算: 「每月 N 號結算 · 信用卡追蹤開/關 · 緊急預備金 N 個月」.
  - 資產: 「N 個串接 · 價格每 N 分鐘更新 · 類別顯示」.
  - 手機通知: on or off, read from this browser's push subscription.
  - 資料: links to `/settings`, now titled 資料 and holding export and reset only.

The gears on 預算 and 資產 stay. Both places open the same settings components.

---

# Revision 2: 資產 shows allocation and list together (Approved, 2027-01-02)

The 明細／配置 toggle is gone. A compact allocation card sits above the list:
- a 132px donut with 總資產 in the centre;
- each category's share and amount beside it, with the 類別／子類別 switch kept.

In 類別 view, tapping a category scrolls to its list (`#category-{Category}`). The old full-height chart (420–700px) is replaced by the compact card.
- 新增帳戶 and 串接 move below the asset list (same day): the page opens on what you own, and adding is the rarer action.
- Sheets (2027-01-02):
  - No backdrop blur; a plain 25% dim instead.
  - Slide only: 260ms to open, 180ms to close, on a fast-out curve.
  - Each page's gear settings are preloaded with the page, so the sheet opens already filled.
  - Reason: on phones the blur made sheets stutter, and the late fetch made the sheet's height jump after it opened.
- Forms (2027-01-02):
  - Action row pinned to the sheet bottom (`SheetFooter`).
  - Labels at 14px.
  - 新增 to create, 儲存 to edit, a verb for a one-off action (記錄繳款).
  - Every form submits on the keyboard's 前往 key.
  - Where iOS number keypads lack a minus key, the sign is a 增加/減少 button.
