# Spec: 手機通知 (web push notifications)

## Status
Approved 2027-01-01. The owner uses Android and accepted the proposed notifications and the 09:00 send time.

## Purpose
Reminders should reach the phone even when Yantage isn't open. The owner opens Yantage through Tailscale Serve (HTTPS, `*.ts.net`), which satisfies Web Push's secure-context requirement. Push messages travel through the browser vendor's push service, so they arrive even off the tailnet. Opening Yantage from a notification still needs Tailscale.

## Domain Model
- **`push_subscriptions`**: `id`, `endpoint` (unique), `p256dh`, `auth`, `created_at`. One row per browser or device that opted in.
- **`notification_log`**: `key` (unique), `sent_at`. It stops the same reminder from being sent twice. Example keys: `card:16:2027-01-25:before`, `recurring:3:2027-01-10`, `review:2027-01-19`, `stale:2027-01-20`.
- **VAPID keys**: generated on first use, and stored in `system_settings` as `vapid_private_key` and `vapid_public_key`. They are never returned by the settings API (masked like secrets). The public key has its own endpoint.

## Rules
- **N1 When.** A job runs every day at **09:00** local time. Its `misfire_grace_time` is 6 hours, so a NAS that boots late in the morning still sends that day's reminders.
- **N2 What.** Each reminder is sent at most once, keyed as above:
  - **卡費**: a credit card whose due date is **3 days** away, or **today**, with a balance above 0, and no 繳卡費 recorded in that bill's window. This is the same rule as `card-due-reminder.md` R1–R3. Body: 「中信卡 1/25 要繳卡費（還有 3 天）」, or 「今天要繳卡費」.
  - **固定扣款**: an active charge of at least NT$300 falling **tomorrow**. Body: 「明天扣款：中華電信 $599」. Several on one day are merged into one notification.
  - **新的一期**: on the first day of a new budget period: 「上一期結算好了，來看看」, linking to `/`.
  - **支出沒更新**: the current period's spending was last updated more than **3 days** ago (`monthly-review.md` R6). Sent at most once per period, on the 4th day, as 「本期支出 4 天沒更新了」.
- **N3 Dead subscriptions.** A push that answers 404 or 410 deletes its subscription.
- **N4 Nothing to send, or nobody subscribed**: the job does nothing.

## API (`/api/notifications`)
- `GET /vapid-public-key`: returns `{key}`, generating the keys if needed.
- `POST /subscriptions`: body `{endpoint, keys: {p256dh, auth}}`. An existing endpoint is updated. Returns 204.
- `DELETE /subscriptions`: body `{endpoint}`. Returns 204.
- `POST /test`: sends 「通知設定完成」 to every subscription. Returns `{sent}`.

## Frontend
- `public/sw.js`: a service worker, registered on load. It shows each push (title 「Yantage」, the body, and the icon), and opens or focuses the linked URL on click.
- **更多 → 設定 → 手機通知**: a switch that asks permission, subscribes with the VAPID key, and POSTs the subscription; turning it off unsubscribes. A 「傳送測試通知」 button sits beside it. If the browser can't push (no service worker or no `PushManager`, or an insecure context), the section explains why instead.
- The manifest is unchanged; Android Chrome can push from a normal tab or from the installed app.

## Dependencies
`pywebpush` is pinned in `backend/requirements.txt`.

## Test plan
- Reminder selection per rule, with the day boundaries.
- Dedup through `notification_log`.
- Subscribe, update and unsubscribe.
- A 410 deletes the subscription.
- The public key is stable across calls and not exposed by `/api/settings`.
- `pywebpush` is mocked in every test.

## Non-Goals
- iOS-specific handling (the owner uses Android).
- Per-reminder on/off switches. All reminders come together, until there's a reason to split them.
- Notification history in the UI.
