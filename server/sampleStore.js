import { randomUUID } from 'node:crypto'
import { shops } from '../src/shops.js'
import { monthlyPackagePlans, services } from '../src/services.js'
import { addDaysToIsoDate, amountPaid, expenseCategories, isEditableOrder, lineTotal, nextOrderStatus, normalizePhone, orderPricing, shopDate, toPaise } from '../src/orderValues.js'

const demoCustomers = [{ phone: '0000000001', name: 'Demo Customer' }]

export function requireValue(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { status: 400 })
}

function field(value, limit, label, required = true) {
  requireValue(typeof value === 'string' && value.trim().length <= limit, `Check ${label}.`)
  const result = value.trim()
  requireValue(!required || result, `Enter ${label}.`)
  return result
}

function phoneNumber(value) {
  const phone = normalizePhone(value)
  requireValue(/^\d{10}$/.test(phone), 'Enter a 10-digit phone number, optionally with +91.')
  return phone
}

function shopId(value) {
  requireValue(shops.some((shop) => shop.id === value), 'Choose a shop.')
  return value
}

function dateField(value, label) {
  requireValue(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), `Enter ${label}.`)
  const date = new Date(value + 'T00:00:00Z')
  requireValue(Number.isFinite(+date) && date.toISOString().slice(0, 10) === value, `Enter a valid ${label}.`)
  return value
}

function money(value, allowZero = false) {
  requireValue(typeof value === 'string' && /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(value), 'Enter a valid amount.')
  const paise = toPaise(value)
  requireValue(Number.isSafeInteger(paise) && paise >= (allowZero ? 0 : 1), 'Enter a valid amount.')
  return paise
}

function orderLines(values) {
  requireValue(Array.isArray(values) && values.length > 0 && values.length <= 100, 'Enter between 1 and 100 lines.')
  return values.map((input) => {
    requireValue(input && typeof input === 'object', 'Check the order lines.')
    const { unit, quantity, price } = input
    requireValue(unit === 'item' || unit === 'kg', 'Choose a billing unit.')
    const pattern = unit === 'kg' ? /^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/ : /^\d+$/
    requireValue(typeof quantity === 'string' && pattern.test(quantity) && Number(quantity) > 0, 'Enter a valid quantity or weight.')
    money(price, true)
    const line = {
      id: randomUUID(), unit, quantity, price,
      description: field(input.description, 120, 'a garment or service'),
      notes: field(input.notes ?? '', 500, 'notes', false),
    }
    requireValue(Number.isSafeInteger(lineTotal(line)), 'Enter smaller quantities or amounts.')
    return line
  })
}

function pricedOrder(input, actor) {
  const { discountBps = 0, roundToRupee = false } = input
  requireValue(typeof roundToRupee === 'boolean', 'Check the round-off option.')
  requireValue(actor === 'Demo Owner' || (discountBps === 0 && !roundToRupee), 'Only the owner can adjust order pricing.')
  const lines = orderLines(input.lines)
  const pricing = orderPricing(lines, discountBps, roundToRupee)
  requireValue(Number.isSafeInteger(pricing.total), 'Check the discount and order total.')
  return {
    customer: field(input.customer, 100, 'a customer name'), phone: phoneNumber(input.phone),
    dueDate: dateField(input.dueDate, 'a due date'),
    returnLocation: field(input.returnLocation ?? '', 200, 'return location', false),
    lines, ...pricing,
  }
}

export function createSampleStore() {
  const orders = []
  const payments = []
  const expenses = []
  const requests = []
  const monthlyAccounts = []
  const monthlyEntries = []
  const monthlyPayments = []
  const monthlyPackages = []
  const monthlyPackageUsages = []
  const operations = new Map()
  let nextReceipt = 1

  function addPayment(order, { amount, method, shop, actor, at }) {
    const record = { id: randomUUID(), orderId: order.id, receipt: order.receipt, amount, method, shop, actor, at, date: shopDate(new Date(at)) }
    payments.push(record)
    return record
  }

  function createOrder(input, actor, at) {
    const request = input.requestId && requests.find((record) => record.id === input.requestId)
    requireValue(!input.requestId || (request && !request.orderId), 'This request is no longer awaiting confirmation.')
    const source = request ? 'Website' : input.source
    requireValue(['Walk-in', 'Website', 'WhatsApp'].includes(source) && (source !== 'Website' || request), 'Choose a valid order source.')
    const shop = shopId(input.shop)
    const details = pricedOrder(input, actor)
    requireValue(details.dueDate >= shopDate(new Date(at)), 'Choose today or a later due date.')
    const advance = money(input.advance || '0', true)
    requireValue(advance <= details.total, 'The advance cannot exceed the order total.')
    const method = advance ? field(input.method, 60, 'an advance method') : ''
    const paymentShop = advance ? shopId(input.paymentShop) : null
    const order = {
      id: randomUUID(), receipt: `DEMO-${String(nextReceipt++).padStart(5, '0')}`,
      source, shop, ...details, actor, at, date: shopDate(new Date(at)), version: 0,
      status: 'Received', history: [{ action: 'Received', actor, at }],
    }
    orders.push(order)
    if (advance) addPayment(order, { amount: advance, method, shop: paymentShop, actor, at })
    if (request) request.orderId = order.id
    return order
  }

  function editOrder(input, actor, at) {
    requireValue(actor === 'Demo Owner', 'Only the owner can edit orders.')
    const order = orders.find((record) => record.id === input.orderId)
    requireValue(order && order.status === input.expectedStatus && order.version === input.expectedVersion,
      'The order has changed. Refresh and try again.')
    requireValue(isEditableOrder(order), 'This order can no longer be edited.')
    const details = pricedOrder(input, actor)
    requireValue(details.dueDate >= order.date, 'The due date cannot be before the order date.')
    requireValue(details.total >= amountPaid(order, payments), 'The total cannot be below the amount already paid.')
    const before = Object.fromEntries(Object.keys(details).map((key) => [key, order[key]]))
    order.history.push({ action: 'Edited', actor, at, before, after: details })
    Object.assign(order, details, { version: order.version + 1 })
    return order
  }

  function createRequest(input, at) {
    requireValue(!input.website, 'Unable to accept the request.')
    requireValue(services.includes(input.service), 'Choose a service.')
    requireValue(['Drop-off', 'Pickup'].includes(input.handoff), 'Choose drop-off or pickup.')
    const request = {
      id: randomUUID(), source: 'Website', at,
      customer: field(input.customer, 100, 'a customer name'),
      phone: phoneNumber(input.phone), shop: shopId(input.shop), service: input.service,
      handoff: input.handoff, area: field(input.area ?? '', 200, 'a pickup address or area', input.handoff === 'Pickup'),
      time: field(input.time ?? '', 100, 'a preferred time', false),
      notes: field(input.notes ?? '', 500, 'notes', false),
    }
    requests.push(request)
    return { id: request.id }
  }

  function changeStatus(input, actor, at) {
    const order = orders.find((record) => record.id === input.orderId)
    requireValue(order && order.status === input.expectedStatus, 'The order has changed. Refresh and try again.')
    const next = nextOrderStatus[order.status]
    requireValue(next && (input.status === next || input.status === 'Cancelled'), 'This status change is unavailable.')
    const note = input.status === 'Cancelled' ? field(input.note, 500, 'a cancellation reason') : ''
    order.status = input.status
    order.history.push({ action: input.status, actor, at, note })
    return order
  }

  function deleteOrder(input, actor, at) {
    requireValue(actor === 'Demo Owner', 'Only the owner can delete orders.')
    const order = orders.find((record) => record.id === input.orderId)
    requireValue(order && order.status === input.expectedStatus && order.version === input.expectedVersion,
      'The order has changed. Refresh and try again.')
    for (let index = payments.length - 1; index >= 0; index--) {
      if (payments[index].orderId === order.id) payments.splice(index, 1)
    }
    for (const request of requests) {
      if (request.orderId === order.id) request.orderId = null
    }
    orders.splice(orders.indexOf(order), 1)
    return { id: order.id, receipt: order.receipt }
  }

  function recordPayment(input, actor, at) {
    const order = orders.find((record) => record.id === input.orderId)
    requireValue(order && order.status !== 'Cancelled', 'This order cannot accept a payment.')
    const amount = money(input.amount)
    requireValue(amount <= order.total - amountPaid(order, payments), 'The payment exceeds the outstanding balance.')
    return addPayment(order, { amount, method: field(input.method, 60, 'a payment method'), shop: shopId(input.shop), actor, at })
  }

  function recordExpense(input, actor, at) {
    requireValue(expenseCategories.includes(input.category), 'Choose an expense category.')
    const date = dateField(input.date, 'an expense date')
    requireValue(date <= shopDate(new Date(at)), 'An expense paid date cannot be in the future.')
    const record = {
      id: randomUUID(), amount: money(input.amount), category: input.category, date, at, actor,
      shop: shopId(input.shop), method: field(input.method, 60, 'a payment method'),
      note: field(input.note ?? '', 500, 'an expense note', false),
    }
    expenses.push(record)
    return record
  }

  function createMonthlyAccount(input, actor, at) {
    const customer = field(input.customer, 100, 'a customer name')
    const phone = phoneNumber(input.phone)
    requireValue(!monthlyAccounts.some((account) => account.phone === phone), 'This phone already has a monthly account.')
    const account = {
      id: randomUUID(), customer, phone,
      returnLocation: field(input.returnLocation ?? '', 200, 'return location', false),
      active: true, openingBalance: 0, actorId: 'demo-owner', actor, createdAt: at, updatedAt: at,
      history: [{ action: 'Created', actor, at }],
    }
    monthlyAccounts.push(account)
    return { id: account.id }
  }

  function addMonthlyEntry(input, actor, at) {
    const account = monthlyAccounts.find((item) => item.id === input.accountId && item.active)
    requireValue(account, 'Choose an active monthly account.')
    const date = dateField(input.date, 'a visit date')
    requireValue(date <= shopDate(new Date(at)), 'A visit date cannot be in the future.')
    const dueDate = input.dueDate ? dateField(input.dueDate, 'a due date') : ''
    requireValue(!dueDate || dueDate >= date, 'The due date cannot be before the visit date.')
    const unit = input.unit
    requireValue(unit === 'item' || unit === 'kg', 'Choose a billing unit.')
    const quantity = input.quantity
    const pattern = unit === 'kg' ? /^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/ : /^\d+$/
    requireValue(typeof quantity === 'string' && pattern.test(quantity) && Number(quantity) > 0, 'Enter a valid quantity or weight.')
    const entry = {
      id: randomUUID(), accountId: account.id, date, dueDate: dueDate || null,
      shop: shopId(input.shop), category: field(input.category, 80, 'a category'),
      service: field(input.service, 120, 'a garment or service'), quantity, unit,
      amount: money(input.amount), status: 'Received',
      notes: field(input.notes ?? '', 500, 'notes', false),
      actorId: 'demo-staff', actor, at, version: 0,
    }
    monthlyEntries.push(entry)
    account.updatedAt = at
    return { id: entry.id }
  }

  function editMonthlyEntry(input, actor, at) {
    requireValue(actor === 'Demo Owner', 'Only the owner can edit monthly entries.')
    const entry = monthlyEntries.find((item) => item.id === input.entryId)
    requireValue(entry && entry.version === (input.expectedVersion ?? 0), 'The entry has changed. Refresh and try again.')
    entry.category = field(input.category, 80, 'a category')
    entry.service = field(input.service, 120, 'a garment or service')
    requireValue(input.unit === 'item' || input.unit === 'kg', 'Choose a billing unit.')
    const pattern = input.unit === 'kg' ? /^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/ : /^\d+$/
    requireValue(typeof input.quantity === 'string' && pattern.test(input.quantity) && Number(input.quantity) > 0, 'Enter a valid quantity or weight.')
    entry.quantity = input.quantity
    entry.unit = input.unit
    entry.amount = money(input.amount)
    entry.dueDate = input.dueDate ? dateField(input.dueDate, 'a due date') : null
    entry.notes = field(input.notes ?? '', 500, 'notes', false)
    entry.version += 1
    entry.actor = actor
    entry.at = at
    return { id: entry.id }
  }

  function deleteMonthlyEntry(input, actor, at) {
    requireValue(actor === 'Demo Owner', 'Only the owner can delete monthly entries.')
    const entry = monthlyEntries.find((item) => item.id === input.entryId)
    requireValue(entry && entry.version === (input.expectedVersion ?? 0), 'The entry has changed. Refresh and try again.')
    monthlyEntries.splice(monthlyEntries.indexOf(entry), 1)
    return { id: entry.id }
  }

  function recordMonthlyPayment(input, actor, at) {
    const account = monthlyAccounts.find((item) => item.id === input.accountId && item.active)
    requireValue(account, 'Choose an active monthly account.')
    const charged = monthlyEntries
      .filter((entry) => entry.accountId === account.id && entry.status !== 'Cancelled')
      .reduce((sum, entry) => sum + entry.amount, 0)
    const paid = monthlyPayments
      .filter((payment) => payment.accountId === account.id)
      .reduce((sum, payment) => sum + payment.amount, 0)
    const amount = money(input.amount)
    requireValue(amount <= account.openingBalance + charged - paid, 'Check the payment amount against the account balance.')
    const date = dateField(input.date, 'a payment date')
    requireValue(date <= shopDate(new Date(at)), 'A payment date cannot be in the future.')
    const payment = {
      id: randomUUID(), accountId: account.id, amount, date,
      shop: shopId(input.shop), method: field(input.method, 60, 'a payment method'),
      actorId: 'demo-staff', actor, at,
    }
    monthlyPayments.push(payment)
    account.updatedAt = at
    return { id: payment.id }
  }

  function setMonthlyAccountActive(input, actor, at) {
    requireValue(actor === 'Demo Owner', 'Only the owner can archive monthly accounts.')
    const account = monthlyAccounts.find((item) => item.id === input.accountId)
    requireValue(account, 'Monthly account not found.')
    requireValue(typeof input.active === 'boolean', 'Choose active or archived.')
    account.active = input.active
    account.updatedAt = at
    account.history.push({ action: input.active ? 'Continued' : 'Archived', actor, at })
    return { id: account.id }
  }

  function resolvePlan(planId) {
    const plan = monthlyPackagePlans.find((item) => item.id === planId)
    requireValue(plan, 'Choose a valid monthly package.')
    return plan
  }

  function createPackageMember(input, actor, at) {
    const customer = field(input.customer, 100, 'a customer name')
    const phone = phoneNumber(input.phone)
    const plan = resolvePlan(input.planId)
    const shop = shopId(input.shop)
    const method = field(input.method, 60, 'a payment method')
    const today = shopDate(new Date(at))
    const startDate = input.startDate ? dateField(input.startDate, 'a start date') : today
    requireValue(startDate <= today, 'Start date cannot be in the future.')
    const validityDays = input.validityDays == null || input.validityDays === '' ? plan.defaultDays : Number(input.validityDays)
    requireValue(Number.isInteger(validityDays) && validityDays >= 1 && validityDays <= 365, 'Validity days must be between 1 and 365.')
    requireValue(!monthlyPackages.some((item) => item.phone === phone && item.active), 'This phone already has an active monthly package.')
    const pkg = {
      id: randomUUID(),
      customer,
      phone,
      planId: plan.id,
      planName: plan.name,
      totalKg: plan.kg,
      amount: plan.pricePaise,
      method,
      shop,
      startDate,
      endDate: addDaysToIsoDate(startDate, validityDays),
      validityDays,
      active: true,
      actorId: 'demo-staff',
      actor,
      createdAt: at,
      updatedAt: at,
    }
    monthlyPackages.push(pkg)
    return { id: pkg.id }
  }

  function addPackageUsage(input, actor, at) {
    const pkg = monthlyPackages.find((item) => item.id === input.packageId && item.active)
    requireValue(pkg, 'Choose an active monthly package.')
    const today = shopDate(new Date(at))
    const date = input.date ? dateField(input.date, 'a drop-off date') : today
    requireValue(date <= today && date >= pkg.startDate, 'Check the drop-off date.')
    requireValue(date <= pkg.endDate && today <= pkg.endDate, 'This monthly package has expired. Renew the package to continue.')
    const shop = shopId(input.shop)
    requireValue(typeof input.weightKg === 'string' && /^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(input.weightKg) && Number(input.weightKg) > 0, 'Enter a valid weight in kg.')
    const weightGrams = Math.round(Number(input.weightKg) * 1000)
    const usedGrams = monthlyPackageUsages
      .filter((u) => u.packageId === pkg.id)
      .reduce((sum, u) => sum + Math.round(Number(u.weightKg) * 1000), 0)
    const totalGrams = Math.round(Number(pkg.totalKg) * 1000)
    requireValue(usedGrams + weightGrams <= totalGrams, `Only ${(totalGrams - usedGrams) / 1000} kg remaining in this package.`)
    const notes = field(input.notes ?? '', 500, 'notes', false)
    const usage = {
      id: randomUUID(),
      packageId: pkg.id,
      date,
      shop,
      weightKg: Number(input.weightKg),
      notes,
      actorId: 'demo-staff',
      actor,
      at,
    }
    monthlyPackageUsages.push(usage)
    pkg.updatedAt = at
    return { id: usage.id }
  }

  function deletePackageUsage(input, actor, at) {
    requireValue(actor === 'Demo Owner', 'Only the owner can delete package entries.')
    const index = monthlyPackageUsages.findIndex((item) => item.id === input.usageId)
    requireValue(index >= 0, 'Package drop-off entry not found.')
    const [usage] = monthlyPackageUsages.splice(index, 1)
    const pkg = monthlyPackages.find((item) => item.id === usage.packageId)
    if (pkg) pkg.updatedAt = at
    return { id: usage.id }
  }

  function renewPackageMember(input, actor, at) {
    const existing = monthlyPackages.find((item) => item.id === input.packageId)
    requireValue(existing, 'Package member not found.')
    const plan = resolvePlan(input.planId)
    const shop = shopId(input.shop)
    const method = field(input.method, 60, 'a payment method')
    const today = shopDate(new Date(at))
    const startDate = input.startDate ? dateField(input.startDate, 'a start date') : today
    requireValue(startDate <= today, 'Start date cannot be in the future.')
    const validityDays = input.validityDays == null || input.validityDays === '' ? plan.defaultDays : Number(input.validityDays)
    requireValue(Number.isInteger(validityDays) && validityDays >= 1 && validityDays <= 365, 'Validity days must be between 1 and 365.')
    for (const item of monthlyPackages) {
      if (item.phone === existing.phone && item.active) {
        item.active = false
        item.updatedAt = at
      }
    }
    const pkg = {
      id: randomUUID(),
      customer: existing.customer,
      phone: existing.phone,
      planId: plan.id,
      planName: plan.name,
      totalKg: plan.kg,
      amount: plan.pricePaise,
      method,
      shop,
      startDate,
      endDate: addDaysToIsoDate(startDate, validityDays),
      validityDays,
      active: true,
      actorId: 'demo-staff',
      actor,
      createdAt: at,
      updatedAt: at,
    }
    monthlyPackages.push(pkg)
    return { id: pkg.id }
  }

  function deletePackageMember(input, actor) {
    requireValue(actor === 'Demo Owner', 'Only the owner can delete package members.')
    const index = monthlyPackages.findIndex((item) => item.id === input.packageId)
    requireValue(index >= 0, 'Package member not found.')
    const [pkg] = monthlyPackages.splice(index, 1)
    for (let i = monthlyPackageUsages.length - 1; i >= 0; i--) {
      if (monthlyPackageUsages[i].packageId === pkg.id) monthlyPackageUsages.splice(i, 1)
    }
    return { id: pkg.id }
  }

  const actions = {
    createOrder, editOrder, changeStatus, deleteOrder, recordPayment, recordExpense,
    createMonthlyAccount, addMonthlyEntry, editMonthlyEntry, deleteMonthlyEntry,
    recordMonthlyPayment, setMonthlyAccountActive,
    createPackageMember, addPackageUsage, deletePackageUsage,
    renewPackageMember, deletePackageMember,
  }

  return {
    snapshot() {
      const customers = new Map(demoCustomers.map((customer) => [customer.phone, customer]))
      for (const order of orders) customers.set(order.phone, { phone: order.phone, name: order.customer })
      return {
        orders, payments, expenses, requests, customers: [...customers.values()],
        monthlyAccounts, monthlyEntries, monthlyPayments,
        monthlyPackages, monthlyPackageUsages,
      }
    },

    run(action, input, actor) {
      const { operationId, ...payload } = input
      requireValue(typeof operationId === 'string' && /^[0-9a-f-]{36}$/i.test(operationId), 'Try this operation again.')
      const key = JSON.stringify([actor, action, operationId])
      const signature = JSON.stringify(payload)
      const existing = operations.get(key)
      requireValue(!existing || existing.signature === signature, 'This operation has already been used.')
      if (existing) return existing.result
      const at = new Date().toISOString()
      const result = action === 'createRequest' ? createRequest(payload, at) : actions[action](payload, actor, at)
      const snapshot = structuredClone(result)
      operations.set(key, { signature, result: snapshot })
      return snapshot
    },
  }
}
