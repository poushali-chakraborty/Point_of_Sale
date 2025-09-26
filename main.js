'use strict'

// ------------------------ Utilities & Storage ------------------------
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel))
const $ = (sel, root = document) => root.querySelector(sel)

const STORAGE_KEYS = {
  MENU: 'cafe_pos_menu',
  ORDERS: 'cafe_pos_orders',
  TOKEN_COUNTER: 'cafe_pos_token_counter',
  INVENTORY: 'cafe_pos_inventory',
  BOM: 'cafe_pos_bom'
}

const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
const save = (key, val) => localStorage.setItem(key, JSON.stringify(val))

const currency = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(Number(n))
const uid = () => Math.random().toString(36).slice(2, 10)

// ------------------------ App State ------------------------
let menu = load(STORAGE_KEYS.MENU, [])
let orders = load(STORAGE_KEYS.ORDERS, [])
let inventory = load(STORAGE_KEYS.INVENTORY, []) // [{id,name,type:'ingredient'|'finished',stock,unit,reorderLevel}]
let bom = load(STORAGE_KEYS.BOM, {}) // { [menuItemId]: [{ingredientId, qtyPerUnit}] }
let tokenCounter = Number(localStorage.getItem(STORAGE_KEYS.TOKEN_COUNTER) || 1000)

// Active order/cart state (not yet placed)
let cart = []
let orderMeta = { type: 'dinein', table: '', customer: '', phone: '', address: '' }
let promo = { code: '', amount: 0, percent: 0 }
const TAX_RATE = 0.07

// Seed sample data if menu empty
if (menu.length === 0) {
  menu = [
    { id: uid(), name: 'Espresso', category: 'coffee', price: 2.50, image: '', available: true },
    { id: uid(), name: 'Cappuccino', category: 'coffee', price: 3.50, image: '', available: true },
    { id: uid(), name: 'Latte', category: 'coffee', price: 3.75, image: '', available: true },
    { id: uid(), name: 'Muffin', category: 'snacks', price: 2.00, image: '', available: true },
    { id: uid(), name: 'Croissant', category: 'snacks', price: 2.25, image: '', available: true },
    { id: uid(), name: 'Iced Tea', category: 'drinks', price: 2.50, image: '', available: true },
  ]
  save(STORAGE_KEYS.MENU, menu)
}

// ------------------------ Tabs ------------------------
const initTabs = () => {
  const tabs = $$('.tab')
  tabs.forEach(tab => tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('is-active'))
    tab.classList.add('is-active')
    const panel = tab.dataset.tab
    $$('.tab-panel').forEach(p => {
      const active = p.dataset.panel === panel
      p.classList.toggle('is-active', active)
      p.setAttribute('aria-hidden', active ? 'false' : 'true')
    })
  }))
}

// ------------------------ Menu Management ------------------------
const menuListEl = $('#menuList')
const filterCategory = $('#filterCategory')
const searchItem = $('#searchItem')

const menuForm = $('#menuForm')
const itemName = $('#itemName')
const itemCategory = $('#itemCategory')
const itemPrice = $('#itemPrice')
const itemImage = $('#itemImage')
const itemAvailable = $('#itemAvailable')
const editingItemId = $('#editingItemId')
const deleteItemBtn = $('#deleteItemBtn')
const resetFormBtn = $('#resetFormBtn')

const renderMenuList = () => {
  const cat = filterCategory.value
  const q = searchItem.value.trim().toLowerCase()
  const filtered = menu.filter(m => (cat === 'all' || m.category === cat) && (!q || m.name.toLowerCase().includes(q)))
  menuListEl.innerHTML = ''
  filtered.forEach(m => {
    const img = m.image || 'img/placeholder.svg'
    const availableBadge = m.available ? '' : ' (unavailable)'
    const item = document.createElement('div')
    item.className = 'product'
    item.innerHTML = `
      <img class="product__image" src="${img}" alt="${m.name}">
      <h2 class="product__name">${m.name}${availableBadge}</h2>
      <h3 class="product__price">${m.price.toFixed(2)}</h3>
      <div class="actions">
        <button class="btn btn--primary btn--small" data-action="edit">Edit</button>
        <button class="btn btn--small" data-action="toggle">${m.available ? 'Mark Unavailable' : 'Mark Available'}</button>
      </div>
    `
    item.querySelector('[data-action="edit"]').addEventListener('click', () => loadForEdit(m.id))
    item.querySelector('[data-action="toggle"]').addEventListener('click', () => toggleAvailability(m.id))
    menuListEl.appendChild(item)
  })
}

const loadForEdit = (id) => {
  const m = menu.find(x => x.id === id)
  if (!m) return
  itemName.value = m.name
  itemCategory.value = m.category
  itemPrice.value = m.price
  itemImage.value = m.image || ''
  itemAvailable.checked = !!m.available
  editingItemId.value = m.id
  deleteItemBtn.disabled = false
  itemName.focus()
}

const resetForm = () => {
  menuForm.reset()
  editingItemId.value = ''
  deleteItemBtn.disabled = true
  itemAvailable.checked = true
}

const toggleAvailability = (id) => {
  const m = menu.find(x => x.id === id)
  if (!m) return
  m.available = !m.available
  save(STORAGE_KEYS.MENU, menu)
  renderMenuList(); renderBrowseMenu()
}

menuForm.addEventListener('submit', (e) => {
  e.preventDefault()
  const data = {
    name: itemName.value.trim(),
    category: itemCategory.value,
    price: Number(itemPrice.value || 0),
    image: itemImage.value.trim(),
    available: itemAvailable.checked
  }
  if (!data.name) return
  if (editingItemId.value) {
    const idx = menu.findIndex(x => x.id === editingItemId.value)
    if (idx >= 0) menu[idx] = { ...menu[idx], ...data }
  } else {
    menu.push({ id: uid(), ...data })
  }
  save(STORAGE_KEYS.MENU, menu)
  resetForm()
  renderMenuList(); renderBrowseMenu()
})

deleteItemBtn.addEventListener('click', () => {
  if (!editingItemId.value) return
  menu = menu.filter(m => m.id !== editingItemId.value)
  save(STORAGE_KEYS.MENU, menu)
  resetForm()
  renderMenuList(); renderBrowseMenu()
})

resetFormBtn.addEventListener('click', resetForm)
filterCategory.addEventListener('change', renderMenuList)
searchItem.addEventListener('input', renderMenuList)

// ------------------------ Browse Menu / New Order ------------------------
const browseMenuEl = $('#browseMenu')
const browseCategory = $('#browseCategory')
const browseSearch = $('#browseSearch')
const cartEl = $('#cart')
// Kitchen elements
const kitchenInProgressEl = $('#kitchenInProgress')
const kitchenReadyEl = $('#kitchenReady')
const toastEl = $('#toast')
// Inventory elements
const inventoryListEl = $('#inventoryList')
const inventoryFilterEl = $('#inventoryFilter')
const inventorySearchEl = $('#inventorySearch')
const syncFinishedGoodsBtn = $('#syncFinishedGoodsBtn')

const renderBrowseMenu = () => {
  const cat = browseCategory.value
  const q = browseSearch.value.trim().toLowerCase()
  const list = menu.filter(m => m.available && (cat === 'all' || m.category === cat) && (!q || m.name.toLowerCase().includes(q)))
  browseMenuEl.innerHTML = ''
  list.forEach(m => {
    const img = m.image || 'img/placeholder.svg'
    const el = document.createElement('div')
    el.className = 'product'
    el.innerHTML = `
      <img class="product__image" src="${img}" alt="${m.name}">
      <h2 class="product__name">${m.name}</h2>
      <h3 class="product__price">${m.price.toFixed(2)}</h3>
      <div class="actions">
        <button class="btn btn--primary btn--small">Add</button>
      </div>
    `
    el.querySelector('button').addEventListener('click', () => addToCartWithCustomization(m))
    browseMenuEl.appendChild(el)
  })
}

const addToCartWithCustomization = (item) => {
  // Simple customization via prompts to keep UI lean
  const size = (prompt('Size? small/medium/large (default: medium)') || 'medium').toLowerCase()
  const shots = Number(prompt('Extra espresso shots? (0-5)', '0') || 0)
  const qty = Math.max(1, Number(prompt('Quantity?', '1') || 1))
  let priceMod = 0
  if (size === 'large') priceMod += 1
  else if (size === 'small') priceMod += 0
  else priceMod += 0.5 // medium default add-on for demonstration
  priceMod += (shots * 0.5)
  const unitPrice = Number(item.price) + priceMod
  const cartItem = {
    id: uid(),
    itemId: item.id,
    name: item.name,
    basePrice: Number(item.price),
    unitPrice,
    qty,
    options: { size, shots }
  }
  cart.push(cartItem)
  renderCart()
}

const renderCart = () => {
  cartEl.innerHTML = ''
  cart.forEach(ci => {
    const row = document.createElement('div')
    row.className = 'cart__item'
    // Precompute values for clarity
    const product = menu.find(m => m.id === ci.itemId)
    const imageSrc = product?.image || 'img/placeholder.svg'
    const nameText = ci.name
    const optionsText = `${ci.options.size} • shots: ${ci.options.shots}`
    const unitPriceText = currency(ci.unitPrice)
    const lineTotalText = currency(ci.unitPrice * ci.qty)

    // Professional, accessible markup
    row.innerHTML = `
      <figure class="cart__item__media">
        <img class="cart__item__image" src="${imageSrc}" alt="${nameText}" loading="lazy" />
      </figure>

      <div class="cart__item__details">
        <h3 class="cart__item__name">${nameText}</h3>
        <div class="cart__item__meta">${optionsText}</div>
      </div>

      <div class="cart__item__price" aria-label="Unit price">${unitPriceText}</div>

      <div class="qty-control" role="group" aria-label="Quantity selector">
        <button type="button" class="btn btn--small" data-act="dec" aria-label="Decrease quantity">−</button>
        <output class="qty" aria-live="polite">${ci.qty}</output>
        <button type="button" class="btn btn--small" data-act="inc" aria-label="Increase quantity">+</button>
      </div>

      <div class="line-total" aria-label="Line total">${lineTotalText}</div>

      <button type="button" class="btn btn--danger btn--small" data-act="remove" aria-label="Remove item">Remove</button>
    `
    row.querySelector('[data-act="dec"]').addEventListener('click', () => { ci.qty = Math.max(1, ci.qty - 1); renderCart() })
    row.querySelector('[data-act="inc"]').addEventListener('click', () => { ci.qty += 1; renderCart() })
    row.querySelector('[data-act="remove"]').addEventListener('click', () => { cart = cart.filter(x => x.id !== ci.id); renderCart() })

    cartEl.appendChild(row)
  })
  updateTotals()
}

// ------------------------ Totals & Promo ------------------------
const subtotalEl = $('#subtotal')
const taxEl = $('#tax')
const discountEl = $('#discount')
const totalEl = $('#total')
const applyPromoBtn = $('#applyPromoBtn')
const promoCodeInput = $('#promoCode')
const placeOrderBtn = $('#placeOrderBtn')
const clearCartBtn = $('#clearCartBtn')

const calcSubtotal = () => cart.reduce((s, ci) => s + (ci.unitPrice * ci.qty), 0)

const applyPromo = (code, subtotal) => {
  const c = (code || '').trim().toUpperCase()
  const result = { code: c, amount: 0, percent: 0 }
  if (c === 'WELCOME10') { result.percent = 10 }
  else if (c === 'COFFEE5' && subtotal >= 20) { result.amount = 5 }
  return result
}

const updateTotals = () => {
  const subtotal = calcSubtotal()
  placeOrderBtn.disabled = cart.length === 0
  subtotalEl.textContent = currency(subtotal)
  const discountValue = promo.percent ? subtotal * (promo.percent/100) : promo.amount
  discountEl.textContent = `-${currency(discountValue)}`
  const taxable = Math.max(0, subtotal - discountValue)
  const tax = taxable * TAX_RATE
  taxEl.textContent = currency(tax)
  totalEl.textContent = currency(taxable + tax)
}

applyPromoBtn.addEventListener('click', () => {
  const subtotal = calcSubtotal()
  promo = applyPromo(promoCodeInput.value, subtotal)
  updateTotals()
})

clearCartBtn.addEventListener('click', () => { cart = []; promo = { code:'', amount:0, percent:0 }; promoCodeInput.value=''; renderCart() })

// ------------------------ Order Meta (type & customer/table) ------------------------
$$('input[name="orderType"]').forEach(r => r.addEventListener('change', (e) => {
  orderMeta.type = e.target.value
  updateOrderMetaFields()
}))

const updateOrderMetaFields = () => {
  const metaWrap = $('#orderMeta')
  // Show/hide fields
  $$('label', metaWrap).forEach(l => l.hidden = true)
  if (orderMeta.type === 'dinein') {
    $$('label[data-for="table"]', metaWrap).forEach(l => l.hidden = false)
  } else {
    $$('label[data-for="customer"], label[data-for="phone"]', metaWrap).forEach(l => l.hidden = false)
    if (orderMeta.type === 'delivery') $$('label[data-for="address"]', metaWrap).forEach(l => l.hidden = false)
  }
}

$('#tableNumber').addEventListener('input', e => orderMeta.table = e.target.value)
$('#customerName').addEventListener('input', e => orderMeta.customer = e.target.value)
$('#customerPhone').addEventListener('input', e => orderMeta.phone = e.target.value)
$('#customerAddress').addEventListener('input', e => orderMeta.address = e.target.value)

updateOrderMetaFields()

// ------------------------ Place Order ------------------------
const ordersListEl = $('#ordersList')
const ordersFilterEl = $('#ordersFilter')
const paymentModal = $('#paymentModal')
const payAmountEl = $('#payAmount')
const confirmPaymentBtn = $('#confirmPaymentBtn')
const closePaymentModal = $('#closePaymentModal')
const printReceiptBtn = $('#printReceiptBtn')

let payingOrderId = null

const renderOrders = () => {
  ordersListEl.innerHTML = ''
  // filter
  const filter = ordersFilterEl ? ordersFilterEl.value : 'all'
  let filtered = orders
  if (filter === 'awaiting') filtered = orders.filter(o => !o.paid)
  else if (filter === 'paid') filtered = orders.filter(o => o.paid)
  else if (filter === 'queued' || filter === 'in_progress' || filter === 'ready' || filter === 'completed') filtered = orders.filter(o => o.status === filter)
  // show newest first
  const sorted = [...filtered].sort((a,b) => b.createdAt - a.createdAt)
  sorted.forEach(o => {
    const card = document.createElement('div')
    card.className = 'order-card'
    const meta = []
    meta.push(`#${o.token} • ${o.type}`)
    if (o.type === 'dinein' && o.table) meta.push(`Table ${o.table}`)
    if (o.type !== 'dinein' && o.customer) meta.push(o.customer)
    // Append local time
    meta.push(new Date(o.createdAt).toLocaleString('en-IN'))
    const kitchenStatusText = ({ queued:'Queued', in_progress:'In Progress', ready:'Ready', completed:'Completed' }[o.status]) || 'Queued'
    const status = o.paid ? 'Paid' : 'Awaiting Payment'
    card.innerHTML = `
      <div>
        <div class="order-meta">${meta.join(' • ')}</div>
        <div>${o.items.length} items • Total ${currency(o.total)}</div>
        <div class="order-status">
          <span class="status-badge status-${o.status}">${kitchenStatusText}</span>
          <span>${status}</span>
        </div>
      </div>
      <div class="actions">
        ${o.paid ? '<button class="btn btn--small" data-act="receipt">Receipt</button>' : '<button class="btn btn--primary btn--small" data-act="pay">Pay</button>'}
      </div>
    `
    if (!o.paid) card.querySelector('[data-act="pay"]').addEventListener('click', () => openPayment(o.id))
    else card.querySelector('[data-act="receipt"]').addEventListener('click', () => openReceipt(o))
    ordersListEl.appendChild(card)
  })
}

const placeOrderBtnEl = $('#placeOrderBtn')
placeOrderBtnEl.addEventListener('click', () => {
  if (cart.length === 0) return
  const subtotal = calcSubtotal()
  const discountValue = promo.percent ? subtotal * (promo.percent/100) : promo.amount
  const taxable = Math.max(0, subtotal - discountValue)
  const tax = taxable * TAX_RATE
  const total = taxable + tax
  tokenCounter += 1
  localStorage.setItem(STORAGE_KEYS.TOKEN_COUNTER, String(tokenCounter))
  const order = {
    id: uid(),
    token: tokenCounter,
    type: orderMeta.type,
    table: orderMeta.table,
    customer: orderMeta.customer,
    phone: orderMeta.phone,
    address: orderMeta.address,
    items: cart.map(c => ({
      name: c.name,
      qty: c.qty,
      unitPrice: c.unitPrice,
      options: c.options,
      menuItemId: c.itemId
    })),
    subtotal, discount: discountValue, tax, total,
    promo,
    paid: false,
    createdAt: Date.now(),
    // Kitchen tracking
    status: 'queued', // queued -> in_progress -> ready -> completed
    startedAt: null,
    readyAt: null,
    completedAt: null
  }
  orders.push(order)
  save(STORAGE_KEYS.ORDERS, orders)
  // Reset cart
  cart = []; promo = { code:'', amount:0, percent:0 }; $('#promoCode').value = ''
  renderCart(); renderOrders()
  renderKitchen()
  // switch to payments tab
  $$('.tab').find(t=>t.dataset.tab==='payments')?.click()
})

// ------------------------ Payment Modal ------------------------
const openPayment = (orderId) => {
  payingOrderId = orderId
  const o = orders.find(x => x.id === orderId)
  if (!o) return
  payAmountEl.textContent = currency(o.total)
  paymentModal.hidden = false
  paymentModal.setAttribute('aria-hidden', 'false')
}

const closePayment = () => {
  paymentModal.hidden = true
  paymentModal.setAttribute('aria-hidden', 'true')
}

closePaymentModal.addEventListener('click', closePayment)

confirmPaymentBtn.addEventListener('click', () => {
  if (!payingOrderId) return
  const o = orders.find(x => x.id === payingOrderId)
  if (!o) return
  o.paid = true
  o.paidAt = Date.now()
  o.paymentMethod = ($$('input[name="paymentMethod"]').find(r=>r.checked)?.value) || 'cash'
  const email = $('#emailReceipt').checked ? $('#receiptEmail').value : ''
  o.receiptEmail = email
  save(STORAGE_KEYS.ORDERS, orders)
  // Inventory: deduct stock for paid order
  applyInventoryDeductions(o)
  closePayment()
  renderOrders(); renderKitchen()
  renderInventory()
  openReceipt(o, true)
})

printReceiptBtn.addEventListener('click', () => {
  if (!payingOrderId) return
  const o = orders.find(x => x.id === payingOrderId)
  if (!o) return
  openReceipt(o, true)
})

// ------------------------ Receipt ------------------------
const openReceipt = (order, print = false) => {
  const tpl = $('#receiptTemplate').content.cloneNode(true)
  const wrap = document.createElement('div')
  wrap.appendChild(tpl)
  const root = wrap.querySelector('.receipt')
  const meta = root.querySelector('.receipt__meta')
  const items = root.querySelector('.receipt__items')
  const totals = root.querySelector('.receipt__totals')
  const metaParts = []
  metaParts.push(`Token: ${order.token}`)
  metaParts.push(`Type: ${order.type}`)
  if (order.type === 'dinein' && order.table) metaParts.push(`Table ${order.table}`)
  if (order.type !== 'dinein' && order.customer) metaParts.push(`Cust: ${order.customer}`)
  metaParts.push(new Date(order.createdAt).toLocaleString())
  meta.textContent = metaParts.join(' | ')
  const list = document.createElement('div')
  order.items.forEach(i => {
    const line = document.createElement('div')
    line.textContent = `${i.qty} x ${i.name} (${i.options.size}, shots:${i.options.shots}) @ ${currency(i.unitPrice)} = ${currency(i.qty*i.unitPrice)}`
    list.appendChild(line)
  })
  items.appendChild(list)
  totals.innerHTML = `
    <div>Subtotal: <strong>${currency(order.subtotal)}</strong></div>
    <div>Discount: <strong>-${currency(order.discount)}</strong></div>
    <div>Tax: <strong>${currency(order.tax)}</strong></div>
    <div>Total: <strong>${currency(order.total)}</strong></div>
    <div>Status: <strong>${order.paid ? 'Paid' : 'Unpaid'}</strong></div>
  `
  const w = window.open('', '_blank', 'width=480,height=640')
  if (!w) return
  const cssHref = new URL('main.css', location.href).href
  const html = `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Receipt</title>
      <link rel="stylesheet" href="${cssHref}">
    </head>
    <body>${root.outerHTML}</body>
  </html>`
  w.document.open()
  w.document.write(html)
  w.document.close()
  if (print) {
    // ensure content is loaded and styles applied
    w.addEventListener('load', () => { try { w.focus(); w.print(); } catch (_) {} })
  }
}

// ------------------------ Init ------------------------
const init = () => {
  initTabs()
  renderMenuList()
  renderBrowseMenu()
  renderCart()
  renderOrders()
  renderKitchen()
  renderInventory()
  bindInventoryEvents()
  ordersFilterEl?.addEventListener('change', renderOrders)
}

document.addEventListener('DOMContentLoaded', init)

// ------------------------ Kitchen Board ------------------------
function renderKitchen() {
  if (!kitchenInProgressEl || !kitchenReadyEl) return
  kitchenInProgressEl.innerHTML = ''
  kitchenReadyEl.innerHTML = ''
  
  const activeOrders = orders.filter(o => o.paid && (o.status === 'in_progress' || o.status === 'ready' || o.status === 'queued'))
  const sorted = activeOrders.sort((a, b) => a.token - b.token)
  
  sorted.forEach(order => {
    const card = document.createElement('div')
    card.className = 'order-card kitchen-card'
    
    // Status badge
    const statusText = {
      queued: 'Queued',
      in_progress: 'In Progress',
      ready: 'Ready for Serving',
      completed: 'Completed'
    }[order.status] || 'Pending'
    
    // Calculate prep time if in progress
    let prepTime = ''
    if (order.status === 'in_progress' && order.startedAt) {
      const duration = Date.now() - order.startedAt
      const mins = Math.floor(duration / 60000)
      const secs = Math.floor((duration % 60000) / 1000)
      prepTime = ` • ${mins}m ${secs}s`
    }
    
    // Order items list
    const itemsList = order.items.map(item => 
      `${item.qty}× ${item.name}${item.options?.size ? ` (${item.options.size})` : ''}`
    ).join(', ')
    
    card.innerHTML = `
      <div class="order-card__header">
        <div>
          <strong>#${order.token}</strong>
          <span class="order-type">${order.type}${order.table ? ' • T' + order.table : ''}</span>
        </div>
        <span class="status-badge status-${order.status}">${statusText}</span>
      </div>
      <div class="order-card__details">
        <div class="order-items">${itemsList}</div>
        <div class="order-meta">
          ${new Date(order.createdAt).toLocaleTimeString('en-IN')}${prepTime}
        </div>
      </div>
      <div class="order-card__actions">
        ${order.status === 'queued' ? `
          <button class="btn btn--primary btn--small" data-act="start">Start Preparing</button>
        ` : ''}
        ${order.status === 'in_progress' ? `
          <button class="btn btn--primary btn--small" data-act="ready">Mark Ready</button>
        ` : ''}
        ${order.status === 'ready' ? `
          <button class="btn btn--small" data-act="complete">Complete</button>
        ` : ''}
      </div>
    `
    
    // Add event listeners
    const addListener = (selector, handler) => {
      const el = card.querySelector(selector)
      if (el) el.addEventListener('click', () => handler(order.id))
    }
    
    addListener('[data-act="start"]', startKitchen)
    addListener('[data-act="ready"]', markReady)
    addListener('[data-act="complete"]', completeOrder)
    
    // Add to appropriate lane
    if (order.status === 'ready') {
      kitchenReadyEl.appendChild(card)
    } else {
      kitchenInProgressEl.appendChild(card)
    }
  })
}

// Status update handlers
function startKitchen(orderId) {
  const order = orders.find(o => o.id === orderId)
  if (!order) return
  
  order.status = 'in_progress'
  order.startedAt = order.startedAt || Date.now()
  save(STORAGE_KEYS.ORDERS, orders)
  renderKitchen()
  renderOrders()
}

function markReady(orderId) {
  const order = orders.find(o => o.id === orderId)
  if (!order) return
  
  order.status = 'ready'
  order.readyAt = Date.now()
  save(STORAGE_KEYS.ORDERS, orders)
  
  // Show notification
  showToast(`Order #${order.token} is Ready for Serving`)
  
  renderKitchen()
  renderOrders()
}

function completeOrder(orderId) {
  const order = orders.find(o => o.id === orderId)
  if (!order) return
  
  order.status = 'completed'
  order.completedAt = Date.now()
  save(STORAGE_KEYS.ORDERS, orders)
  
  renderKitchen()
  renderOrders()
}

function showToast(message) {
  if (!toastEl) return
  toastEl.textContent = message
  toastEl.hidden = false
  toastEl.classList.add('show')
  clearTimeout(showToast._t)
  showToast._t = setTimeout(() => { 
    toastEl.classList.remove('show')
    toastEl.hidden = true 
  }, 3000)
}

// ------------------------ Inventory (MVP) ------------------------
function renderInventory() {
  if (!inventoryListEl) return
  const type = inventoryFilterEl?.value || 'all'
  const q = (inventorySearchEl?.value || '').trim().toLowerCase()
  const list = inventory.filter(it => (type==='all'||it.type===type) && (!q || it.name.toLowerCase().includes(q)))
  inventoryListEl.innerHTML = ''
  if (list.length === 0) {
    inventoryListEl.innerHTML = '<p>No inventory items yet.</p>'
    return
  }
  list.forEach(it => {
    const low = typeof it.reorderLevel === 'number' && it.stock <= it.reorderLevel
    const row = document.createElement('div')
    row.className = 'inv-row'
    row.innerHTML = `
      <div class="inv-name">
        <strong>${it.name}</strong>
        <span class="badge badge-${it.type}">${it.type}</span>
        ${low ? '<span class="badge badge-low">Low</span>' : ''}
      </div>
      <div class="inv-stock">${it.stock} ${it.unit||''}</div>
      <div class="inv-actions">
        <button class="btn btn--small" data-act="restock">Restock</button>
      </div>
    `
    row.querySelector('[data-act="restock"]').addEventListener('click', () => {
      const val = prompt(`Add quantity to ${it.name}:`, '10')
      const qty = Math.max(0, Number(val||0))
      if (!qty) return
      it.stock = Number(it.stock||0) + qty
      save(STORAGE_KEYS.INVENTORY, inventory)
      renderInventory()
    })
    inventoryListEl.appendChild(row)
  })
}

function bindInventoryEvents() {
  inventoryFilterEl?.addEventListener('change', renderInventory)
  inventorySearchEl?.addEventListener('input', renderInventory)
  syncFinishedGoodsBtn?.addEventListener('click', syncFinishedGoodsFromMenu)
}

function syncFinishedGoodsFromMenu() {
  // Ensure each menu item exists as a finished good
  let changed = false
  menu.forEach(m => {
    let item = inventory.find(i => i.type==='finished' && i.name === m.name)
    if (!item) {
      inventory.push({ id: uid(), name: m.name, type: 'finished', stock: 0, unit: 'pcs', reorderLevel: 10 })
      changed = true
    }
  })
  if (changed) {
    save(STORAGE_KEYS.INVENTORY, inventory)
    renderInventory()
    showToast('Finished goods synced from menu')
  } else {
    showToast('Finished goods already up to date')
  }
}

function applyInventoryDeductions(order) {
  // For each order item: deduct ingredients via BOM if present, else deduct finished good stock
  let lowTriggered = []
  order.items.forEach(oi => {
    const bomLines = bom[oi.menuItemId] || bom[oi.name] // optional mapping by name for simplicity
    if (Array.isArray(bomLines) && bomLines.length) {
      bomLines.forEach(line => {
        const ing = inventory.find(x => x.id === line.ingredientId)
        if (!ing) return
        ing.stock = Number(ing.stock||0) - (line.qtyPerUnit * oi.qty)
        if (typeof ing.reorderLevel==='number' && ing.stock <= ing.reorderLevel) lowTriggered.push(ing.name)
      })
    } else {
      const fin = inventory.find(x => x.type==='finished' && x.name === oi.name)
      if (fin) {
        fin.stock = Number(fin.stock||0) - oi.qty
        if (typeof fin.reorderLevel==='number' && fin.stock <= fin.reorderLevel) lowTriggered.push(fin.name)
      }
    }
  })
  save(STORAGE_KEYS.INVENTORY, inventory)
  if (lowTriggered.length) showToast(`Low stock: ${[...new Set(lowTriggered)].join(', ')}`)
}
