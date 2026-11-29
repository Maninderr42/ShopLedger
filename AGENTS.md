# AGENTS.md

## Stack
- Node.js (CommonJS), Express 4 (`express`, `body-parser`), native `fs` JSON storage (`data/db.json`)
- Frontend: Vanilla JavaScript, HTML, CSS in `public/` (no bundler)
- Testing: Node.js built-in test runner (`node --test`)

## Module Map
- `routes/customers.js`: Endpoints for listing Khata customers and recording balance settlements.
- `routes/orders.js`: Endpoints for listing, getting, creating, and cancelling orders.
- `routes/products.js`: Endpoints for listing products with stock/tax calculations and active coupons.
- `routes/reports.js`: Endpoints for dashboard summary, GST reconciliation, cart pricing preview, and admin export.
- `lib/coupons.js`: Promo code validation, discount computation, and active coupon retrieval.
- `lib/dates.js`: Date formatting (`DD/MM/YYYY`), date key normalization, and fiscal year calculation.
- `lib/inventory.js`: Stock lookup, sellable stock checks, quantity reservation (deduction), and releases.
- `lib/invoice.js`: Printable HTML tax invoice generation and invoice breakdown computation.
- `lib/ledger.js`: Customer Khata balance tracking, credit limit checks, order debits, and settlements.
- `lib/orders.js`: Order creation, retrieval, cancellation, and filtered query listing.
- `lib/pricing.js`: Subtotal, discount apportionment, and GST totals calculation per line item.
- `lib/reports.js`: Dashboard aggregate KPIs and ledger-vs-invoice GST reconciliation reports.
- `lib/store.js`: Synchronous reading, writing, and audit logging to `data/db.json`.
- `lib/tax.js`: HSN slab tax rate resolution and CGST/SGST 50/50 intra-state splitting.

## Commands
- Start the app: `npm start` (or `node server.js`)
- Run tests: `node --test`

## Rules
1. Write characterization tests before changing behaviour.
2. Change only the module(s) the ticket is about.
3. Tests never read or write `data/db.json`, they use in-memory data.
4. Add no dependencies.
5. Make the smallest fix that works.

## Current Ticket
Cannot sell the last sellable unit in stock, and cancelling an order never restores stock.
- Allowed files: `lib/inventory.js`, and `lib/orders.js` (cancel only).
