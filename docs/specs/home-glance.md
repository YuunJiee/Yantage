# 總覽一眼看懂 (Approved, 2027-01-02)

What the home screen answers without a tap, beyond 淨值 and 本期支出.

## Rules
1. **今天 (day change).** Each priced asset stores `previous_close` with its price:
   - a stock takes Yahoo's previous close;
   - a coin takes Binance's 24h open.
   - The asset's change in TWD is `value_twd × (1 − previous_close / current_price)`.
   - 今天 is the sum of that change over assets counted in net worth. The % is measured against (net worth − 今天).
   - Assets without a `previous_close` (cash, MAX-priced coins, prices not yet refreshed) contribute 0.
   - The line is hidden when nothing contributes.
2. **表現排行 今日／累計.**
   - 累計 is the old ranking, by unrealized P/L.
   - 今日 ranks by the day change in TWD and shows the day %.
   - 獲利／虧損 filters both.
3. **大盤.**
   - Setting `market_indices` holds a JSON list of symbols. The default is `["^TWII","^GSPC","BTC"]`.
   - `GET /api/market/indices` returns `[{symbol, label, price, change_pct}]` for the symbols.
   - A symbol starting with `^` or containing `.` is fetched from Yahoo; anything else is a coin fetched from Binance (`X/USDT`).
   - Results are cached in memory for 10 minutes.
   - A symbol that fails is left out.
   - Known labels: ^TWII 台股, ^GSPC S&P 500, ^IXIC 那斯達克, ^DJI 道瓊, BTC 比特幣, ETH 以太幣. Any other symbol is shown as itself.
   - Shown as one row of text at the top of 表現排行. The row is hidden when the list is empty.
4. **現金夠撐 N 個月.**
   - Fluid assets (the 緊急預備金 basis) divided by the monthly 必要 total, which is 必要 categories plus the monthly average of 必要 charges.
   - Shown to one decimal under 本期支出.
   - Hidden when 必要 is 0.
5. **本期淨值變化.**
   - `GET /api/stats/period-change` returns `{period_start, start_value, current_value, change, market_change}`.
   - `start_value` is the snapshot on or before the day before the current period starts. When no such snapshot exists, the whole response is null.
   - The hero shows 「本期 +X · 市場 +Y · 存下 +Z」 where 存下 = change − market.
   - `market_change` is the current unrealized P/L minus the `unrealized_pl` stored on that snapshot. It is null when that snapshot predates the column.
   - Known limit, accepted: selling realises gains, which then drop out of the market figure.
   - Snapshots store `unrealized_pl` from now on.
6. **淨值目標** (from goals.md Revision 1): setting `net_worth_target`, where 0 means none.
   - The hero shows 「目標 $X · 還差 $Y · 預計 YYYY年M月」 with a thin progress bar.
   - The forecast is the old goal forecast, using the 6-month average monthly growth.
   - `GET /api/stats/forecast` now returns `{target, current_amount, remaining, avg_monthly_growth, months_to_reach, predicted_date}`, or null when there is no target.
