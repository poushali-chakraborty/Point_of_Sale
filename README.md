# Café POS (HTML/CSS/JS)

A lightweight, client‑side Point of Sale (POS) for cafés and small F&B outlets. Built with vanilla HTML, CSS, and JavaScript. Data persists in the browser using localStorage (no backend required).


## Quick Start

- Open `index.html` in a modern browser (Chrome/Edge).
- Start with the Menu or New Order tab.
- All data (menu, orders, inventory, kitchen state) is stored in localStorage.


## Features

- **Menu Management**
  - Create, edit, delete menu items.
  - Fields: name, category (coffee/snacks/drinks), price, image URL, availability.
  - Filter by category and search by name.

- **New Order**
  - Order types: Dine‑in, Takeaway, Delivery.
  - Meta fields (table/customer/phone/address) adapt by type.
  - Browse menu with filters/search and add items to cart.
  - Simple customizations (size, extra shots) captured per line.
  - Cart controls: increment/decrement quantity, remove line, clear.
  - Totals with tax and promo codes (example codes: `WELCOME10`, `COFFEE5`).

- **Orders & Payment**
  - Orders are listed newest first.
  - Each order is shown as a boxed card with:
    - Token, type, table/customer, time.
    - Items count and total amount.
    - Payment status and a kitchen status badge (Queued/In Progress/Ready/Completed).
  - Filter control to view:
    - All, Awaiting Payment, Paid
    - Kitchen: Queued, In Progress, Ready, Completed
  - Payment modal: choose method (Cash/Card/UPI/Wallet) and optional email field.
  - One‑click receipt printing and post‑payment auto‑print.

- **Kitchen & Order Tracking**
  - Dedicated Kitchen tab with two lanes:
    - In Progress (includes Queued and In Progress)
    - Ready for Serving
  - Status flow per order:
    - Queued → Start Preparing → In Progress → Mark Ready → Ready → Complete
  - Prep time shown while In Progress; toast notification when Ready.
  - Kitchen board shows only Paid orders.

- **Inventory (MVP)**
  - Inventory tab lists items with filters: All / Ingredients / Finished Goods.
  - Search by name.
  - Inline restock via a simple prompt.
  - Sync “Finished Goods from Menu” to auto‑create inventory entries for each menu item.
  - Stock deduction on sale:
    - If a Bill of Materials (BOM) exists for a menu item, deduct ingredient stock accordingly.
    - Otherwise, deduct stock from the matching finished good.
  - Low‑stock toast notifications when `stock <= reorderLevel`.

- **Localization**
  - Currency is fully localized to Indian Rupees (₹) with `Intl.NumberFormat('en-IN', { currency: 'INR' })`.
  - All totals and receipts display INR; order timestamps shown in local format.


## Project Structure

```
pos_v1/
├─ index.html          # App layout: tabs, sections, modals, templates
├─ main.css            # Theme, layout, cards, kitchen, inventory styles
├─ main.js             # Business logic: state, UI, orders, kitchen, inventory
└─ img/
   └─ placeholder.svg  # Default image for menu items
```


## How It Works

- **Storage**
  - `localStorage` keys:
    - `cafe_pos_menu`: menu items
    - `cafe_pos_orders`: orders
    - `cafe_pos_token_counter`: token sequence
    - `cafe_pos_inventory`: inventory list
    - `cafe_pos_bom`: bill of materials (optional mapping for ingredients)

- **Core Helpers (`main.js`)**
  - `currency(n)`: formats INR using `Intl.NumberFormat`.
  - `load/save(key)`: JSON wrappers for localStorage.
  - `uid()`: simple unique id for records.

- **Order Lifecycle**
  1. Create order from cart and meta (dine‑in/takeaway/delivery).
  2. Place order → appears in Orders list as Awaiting Payment.
  3. Pay order → inventory deducts → order becomes visible on Kitchen board (Queued).
  4. Kitchen: Start Preparing → In Progress (prep timer visible).
  5. Mark Ready → Ready lane with toast notification.
  6. Complete → removed from active kitchen lanes (status retained on order).

- **Inventory Deductions**
  - On payment, each order item deducts stock:
    - BOM present: subtract `qtyPerUnit * orderedQty` from the mapped ingredient.
    - No BOM: subtract orderedQty from a matching finished good (by name).

- **Receipts**
  - Receipt opens in a new window as a full HTML document and auto‑prints when applicable.
  - Totals displayed: Subtotal, Discount, Tax, Total, Payment Status.


## Customization & Extensibility

- **Tax & Promos**
  - Adjust `TAX_RATE` and update/extend `applyPromo()` rules in `main.js`.

- **Kitchen**
  - Modify status lanes or add timers/metrics as needed in `renderKitchen()`.

- **Inventory**
  - Use the Sync button to seed finished goods.
  - Extend with a BOM editor UI to map menu items → ingredients via `cafe_pos_bom`.
  - Add restock logs and supplier details (data shape already compatible: `name`, `unit`, `reorderLevel`).

- **Currency/Locale**
  - Change locale/currency in `currency()` if operating outside India.


## Known Limitations (MVP)

- No server or multi‑user sync. Designed for single‑machine usage.
- Simple prompt UI for some actions (customization, restock) to keep footprint small.
- No authentication/roles yet (planned: Admin/Cashier/Kitchen roles and permissions).
- Reports/Analytics not yet implemented (planned: sales, payment breakdown, top items, exports).


## Roadmap

- **User & Role Management**
  - PIN login; roles: Admin/Manager, Cashier, Kitchen.
  - Permissions gates for sensitive actions (voids, menu edits).
  - Shift tracking with opening/closing cash.

- **Reports & Analytics**
  - Sales (daily/weekly/monthly), payment methods, top items/categories.
  - Inventory (current stock, low‑stock, wastage).
  - Staff performance (orders processed, prep speed).
  - Tax/GST summaries with CSV export.

- **Inventory Enhancements**
  - Full BOM editor, supplier management, restock logs, wastage reasons.
  - Tab badges for low‑stock counts.


## Development Notes

- Keep all imports inline (no bundlers required).
- Use consistent CSS class names already defined (e.g., `order-card`, `status-badge`, `lane`, `kitchen-card`).
- When editing `main.js`, prefer updating centralized functions:
  - `renderMenuList()`, `renderBrowseMenu()`, `renderCart()`, `renderOrders()`
  - `openPayment()`, `confirmPaymentBtn` handler, `openReceipt()`
  - `renderKitchen()`, `startKitchen()`, `markReady()`, `completeOrder()`
  - `renderInventory()`, `applyInventoryDeductions()`, `syncFinishedGoodsFromMenu()`


## Troubleshooting

- **Blank receipt window**: Fixed by writing a full HTML document with absolute CSS URL and printing after window `load`.
- **Currency duplication**: CSS `:before` currency removed for cart line/price elements; JS `currency()` handles formatting.
- **Kitchen not showing orders**: Only Paid orders appear on the Kitchen board. Ensure the order is marked paid.


## License

MIT. Use at your own risk. Ideal for prototypes, kiosks, and small cafés.

---

Crafted by Poushali Chakraborty © 2025
