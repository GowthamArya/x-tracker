# Hand checks after deploy


Run these checks on the live site after you deploy. Sign in with a real Google account.
Use a phone with a slow network for at least one pass.

Order matters. Do the API checks first. A failed API check makes the screen checks fail too.

---

## 1. API checks (browser or curl)

You need a signed-in session token for these. Open the app, sign in, then read the token
from the network tab of the browser developer tools.

1. **Summary endpoint**

   ```
   GET /api/Transactions/summary
   ```

   Check: status 200. The body has a month summary with income, expense, balance and
   category totals. No error text.

2. **First page**

   ```
   GET /api/Transactions?from=2026-12-01T00:00:00.000Z&to=2026-12-31T23:59:59.000Z&take=50&skip=0
   ```

   Check: status 200. 50 rows or fewer. The list is newest first.

3. **Second page**

   ```
   GET /api/Transactions?from=2026-12-01T00:00:00.000Z&to=2026-12-31T23:59:59.000Z&take=50&skip=50
   ```

   Check: status 200. You get different rows. No row repeats from page one.

4. **Filter on the server**

   ```
   GET /api/Transactions?from=2026-12-01T00:00:00.000Z&to=2026-12-31T23:59:59.000Z&type=expense&take=50&skip=0
   ```

   Check: every row has type `expense`. The count is right for your data.

5. **Big page size is blocked**

   ```
   GET /api/Transactions?take=5000
   ```

   Check: no more than 500 rows come back. The server does not return all rows.

6. **Trip members carry a photo**

   ```
   GET /api/trips/{tripId}/members
   ```

   Check: status 200. A member who signed in with Google has a `photoUrl` value.
   A guest member has `photoUrl: null`.

---

## 2. Transactions page

1. **First load**
   - Open Transactions.
   - Check: the skeleton rows show first, then your rows.
   - Check: the row count text says "Showing N transactions" and N fits the rows you see.
   - Check: rows are grouped by day. The first group says "Today" or "Yesterday" when it should.

2. **Category pictures**
   - Look at the small square at the left of each row.
   - Check: it shows a picture that matches the category or title. For example milk shows a
     drop, a bill or recharge shows a page, food shows a fork and knife.
   - Check: the square keeps its color. Income squares are green.
   - Check: an unknown category shows a receipt for an expense and a cash note for an income.
   - Check: no row shows an up or down arrow any more.

3. **Automatic next page**
   - Pick a month with more than 50 rows.
   - Scroll to the bottom of the list.
   - Check: a spinner shows near the end, then more rows add below.
   - Check: rows already on screen stay. The list does not jump to the top.
   - Check: the day groups stay correct. A day is not split into two groups.
   - Keep scrolling until the end. Check: the spinner stops and no more requests go out.
   - Check: one scroll to the end loads one page. The same row does not show twice.

4. **No needless request**
   - Pick a month with fewer than 50 rows.
   - Scroll to the bottom.
   - Check: no spinner shows and no new request goes out.

5. **Search and filter with paging**
   - Type a search word. Check: the list waits about 0.3 s, then reloads.
   - Switch All / Income / Expenses. Check: the list reloads from page one.
   - Open the filter sheet and set a date range and a category. Check: the list reloads, and "Clear filters" shows.
   - After each change, check that scrolling down still loads more rows once.

6. **Saved filter**
   - Set type "Expenses" and a custom date range.
   - Reload the page (or close and open the app).
   - Check: the same type and the same date range come back.
   - Tap "Clear filters", then reload.
   - Check: you are back to this month, type "All".

7. **Undo delete**
   - Delete a transaction. Check: the confirm box shows.
   - Confirm. Check: the row goes away and a toast says "Transaction deleted" with an "Undo" button.
   - Tap "Undo" within 5 seconds. Check: a toast says "Transaction restored" and the row comes back.
   - Delete again and let the toast go away without tapping. Check: the row stays gone after a reload.
   - Delete again on a slow network and tap Undo. Check: you get an error toast, not a silent fail.

8. **Delete error path**
   - Turn the network off, then delete.
   - Check: a toast says the delete failed. The row stays on screen.

---

## 3. Dashboard

1. Check: the numbers are for the current month, not all time.
2. Change to an earlier month. Check: the numbers, the chart and the category list change with it.
3. Check: the money values use the currency symbol from Settings.
4. Check: gold and silver rates still show `₹`. This is on purpose.
5. Check: one request to `/api/Transactions/summary` loads the page, not one request per number.
6. Check: the recent transactions list shows the same category pictures as the transactions page.

---

## 4. Settings: currency

1. Open Settings and pick `$`. Check: the dashboard, transactions, reports, accounts and
   trip screens show `$` at once, without a reload.
2. Go into a transaction and back. Check: `$` stays.
3. Close the app and open it. Check: `$` is still the symbol.
4. Switch back to `₹`. Check: all open screens change again.
5. Check: the number format is unchanged. Example: `1,234.50` keeps two decimals. `1234` shows `1,234`.

---

## 5. Add and edit a transaction

1. Save a new transaction. Check: it appears in the list after you go back.
2. Save it with a currency symbol set. Check: the chips and the alerts show the same symbol.
3. On a phone, check: a light vibration on save (see section 8).
4. Edit an old transaction. Check: the form fills with the old values and the old currency symbol.

---

## 6. Reports, accounts, trips

1. Reports: totals and the chart use the picked currency. The format matches the old one.
2. Accounts: balances use the picked currency.
3. Trips list, trip detail and the expense form: money values and alert text use the picked currency.
4. Trip detail: check the debts and balance-sheet blocks. They must look the same as before the style move.
   Check the spacing and the colors on a phone and on a wide screen.

---

## 7. Trip members

1. Open a trip, then the Members tab.
2. Check: each member who signed in with Google shows a round profile photo. The photo is the
   same one as on the dashboard.
3. Check: the photo is round and not stretched. The picture fills the round frame.
4. Check: a guest member shows the first letter of the name, not a broken picture.
5. Check: the Organizer badge, the App user badge and the Guest badge still show.
6. Open the members page for the same trip. Check: the photo shows there too.
7. Sign in on a second account, change the Google photo, then sign in again.
   Check: the member photo updates after the next login.

---

## 8. Offline

1. Open the app online and visit Transactions and the dashboard, so the cache fills.
2. Turn the network off.
3. Open Transactions. Check: the last list shows, or you see the clear error card with "Try again".
   You must not see a blank page.
4. Open the dashboard. Check: the last summary shows, or a clear error.
5. Turn the network on and tap "Try again". Check: the list loads.
6. Check: an offline load does not wait longer than about 3 seconds before it falls back.

---

## 9. Haptics (native app only)

These do nothing in the browser. Test on a real Android or iOS build.

1. Delete a transaction. Check: a light tap when the delete works.
2. Tap Undo. Check: a success pattern.
3. Force a delete error (network off). Check: an error pattern.
4. Save a new transaction. Check: a success pattern.
5. Pull to refresh on a page. Check: a light tap.
6. Check: the browser build shows no error and no vibration.

---

## 10. Boot and look

1. Open the app cold on a phone. Check: the splash shows, then the app.
2. Check: no flash of the old dark or light colors. The page background matches the app.
3. Check: text has enough contrast in light mode and in dark mode. Look at buttons, muted text
   and the transaction meta line.
4. Check: the transactions page no longer shows the summary strip at the top.

---

## 11. Database step for the member photo

The member photo needs one column in the database. Run this script one time before the API starts:

```
Database/Changes/Add-Users-PhotoUrl.sql
```

Check: the script adds the column `PhotoUrl` to `Users`. Running it twice must not fail.

Photos appear only for users who sign in after this step. Old sessions show the letter
until the next Google sign-in.

---

## 12. Still open

- Public pages are not prerendered. The first paint of the home page still needs the
  JavaScript. This is on purpose for now.
- The boot splash element stays in the page with "Loading…" in the accessibility tree.
  This is an old issue. It is not fixed in this change.

---

## 13. Split logos, Shortcut filter, duplicates and email

### 13.1 Joint account and member photos

1. Open Trips, open a trip, go to **Balances**. The debt cards and the balance sheet show
the member photo. A member with no photo shows the first letter.
2. Open the **Stats** tab. The member rows show the photo.
3. Open **Transactions**. A row from a joint account shows a small photo (or the first
letter) before "Added by".

Members without a photo need the step in section 11 (a fresh Google sign-in) first.

### 13.2 Shortcut messages that are not payments

Send these to `POST /api/shortcut/ingest` with your Shortcut token:

1. An X-Tracker email text. Expected reply: `accepted: false`, `reason: xtracker-email`,
and no new transaction.
2. A reminder that contains "due", "loan", "offer", "EMI" or "OTP".
Expected reply: `accepted: false`, `reason: non-transaction-message`, and no new transaction.
3. A word that only contains "due", such as "overdue". Expected: normal handling. The
filter looks for the whole word only.
4. Any `source` value, for example `hdfc`, is accepted and saved on the transaction.

### 13.3 Duplicate window

1. Send the same amount twice within 30 minutes, even from different sources or with
different titles. The second reply has `duplicate: true`. The list shows one transaction.
2. Send a payment with the same amount as a payment from last week. Expected: a new
transaction. The earlier amount does not make it a duplicate.
3. To change the window, set `Shortcut:DuplicateWindowMinutes` in appsettings. The
default is 30. The code constant is `DuplicateDetector.DefaultWindowMinutes`.

### 13.4 Splitwise breakdown

1. In **Balances**, press "Show N expenses in this share" on one person.
2. The open list shows the description, the date, the total amount and that person's share
for each expense.
3. Settlements do not appear in the list.

### 13.5 Adding members to a new trip

1. Open Trips, then **New trip**. The page shows people from your other trips. Each
person appears once.
2. Pick one or two people and type a new guest name. Press **Create trip**.
3. The trip opens with the picked people as app members and the guest as a guest member.
4. The API check: `GET /api/Trips/member-suggestions` returns each person once and does
not include you.

### 13.6 Email unsubscribe

1. Wait for any email (transaction confirmation, trip expense or daily reminder). The
footer has an **Unsubscribe** link. The text part has an "Unsubscribe:" line.
2. Open the link. The page says "You are unsubscribed".
3. The flag `UserNotificationPreferences.EmailEnabled` is false for that user.
4. No more email goes to that address. This includes transaction confirmations, trip
expense notes and daily reminders.
5. The link works without a login.

Report the number of each check that fails. Add the screen name and the time.
