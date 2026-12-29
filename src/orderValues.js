const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export const formatMoney = (paise) => Number.isSafeInteger(paise) ? rupees.format(paise / 100) : '—'
export const toPaise = (amount) => Math.round(Number(amount) * 100)

export function lineTotal(line) {
  const quantityInThousandths = Math.round(Number(line.quantity) * 1000)
  const scaledTotal = quantityInThousandths * lineRate(line)
  return Number.isSafeInteger(scaledTotal) ? Math.round(scaledTotal / 1000) : NaN
}

export function lineRate(line) {
  if (line.price != null) {
    const paise = toPaise(line.price)
    return Number.isSafeInteger(paise) ? paise : 0
  }
  const paise = Number.isFinite(Number(line.unitPrice)) ? Math.round(Number(line.unitPrice)) : 0
  return Number.isSafeInteger(paise) ? paise : 0
}

export function orderPricing(lines, discountBps = 0, roundToRupee = false) {
  const subtotal = lines.reduce((sum, line) => sum + lineTotal(line), 0)
  if (!Number.isSafeInteger(subtotal) || !Number.isInteger(discountBps) || discountBps < 0 || discountBps > 10000) {
    return { subtotal, total: NaN }
  }
  const discount = Number((BigInt(subtotal) * BigInt(discountBps) + 5000n) / 10000n)
  const net = subtotal - discount
  const rounded = roundToRupee ? ((BigInt(net) + 50n) / 100n) * 100n : BigInt(net)
  const total = Number(rounded)
  return { subtotal, discountBps, discount, roundToRupee, roundOff: total - net, total }
}

export function pricingRows(order) {
  if (!order.discountBps && !order.roundToRupee) return []
  return [
    ['Subtotal', order.subtotal],
    ...(order.discountBps ? [[`Discount (${order.discountBps / 100}%)`, -order.discount]] : []),
    ...(order.roundToRupee ? [['Round-off', order.roundOff]] : []),
  ]
}

export const isEditableOrder = (order) => ['Received', 'Processing', 'Ready'].includes(order.status)

export function normalizePhone(phone) {
  return String(phone ?? '').trim().replace(/[\s()-]/g, '').replace(/^\+91/, '')
}

export function shopDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date)
}

export function formatSlipDate(date = '') {
  return date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
}

export function addDaysToShopDate(days, date = new Date()) {
  const next = new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
  return shopDate(next)
}

export function addDaysToIsoDate(date, days) {
  const [year, month, day] = String(date).split('-').map(Number)
  if (!year || !month || !day) return ''
  const next = new Date(Date.UTC(year, month - 1, day))
  next.setUTCDate(next.getUTCDate() + days)
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
}

export function isOpenOrder(order) {
  return !['Cancelled', 'Collected'].includes(order.status)
}

export function matchesOrderFilter(order, payments, filter, today = shopDate()) {
  if (filter === 'Today orders') return order.date === today
  if (filter === 'Reminder') {
    const tomorrow = addDaysToIsoDate(today, 1)
    return isOpenOrder(order) && order.dueDate === tomorrow
  }
  if (filter === 'Due today') return isOpenOrder(order) && order.dueDate === today
  if (filter === 'Overdue') return isOpenOrder(order) && order.dueDate < today
  if (filter === 'Ready for pickup') return order.status === 'Ready'
  if (filter === 'Unpaid') return order.status !== 'Cancelled' && amountPaid(order, payments) < order.total
  return true
}

export const nextOrderStatus = { Received: 'Ready', Processing: 'Ready', Ready: 'Collected' }
export const paymentMethods = ['UPI', 'CASH']
export const paymentMethodLabel = (method) => method === 'CASH' ? 'Cash' : method === 'UPI' ? 'UPI' : method
export const expenseCategories = ['Supplies', 'Rent', 'Electricity', 'Delivery', 'Repairs', 'Wages', 'Other']

export function amountPaid(order, payments) {
  return payments.filter((payment) => payment.orderId === order.id)
    .reduce((sum, payment) => sum + payment.amount, 0)
}

export function diffDaysIso(fromIso, toIso) {
  const [y1, m1, d1] = String(fromIso).split('-').map(Number)
  const [y2, m2, d2] = String(toIso).split('-').map(Number)
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0
  const utc1 = Date.UTC(y1, m1 - 1, d1)
  const utc2 = Date.UTC(y2, m2 - 1, d2)
  return Math.round((utc2 - utc1) / (24 * 60 * 60 * 1000))
}

export function formatKg(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '0'
  return Number(num.toFixed(3)).toString()
}

export function packageSummary(pkg, usages, today = shopDate()) {
  const totalKg = Number(pkg.totalKg) || 0
  const usedGrams = usages
    .filter((u) => u.packageId === pkg.id)
    .reduce((sum, u) => sum + Math.round(Number(u.weightKg) * 1000), 0)
  const totalGrams = Math.round(totalKg * 1000)
  const remainingGrams = Math.max(0, totalGrams - usedGrams)
  const usedKg = usedGrams / 1000
  const remainingKg = remainingGrams / 1000
  const daysLeft = diffDaysIso(today, pkg.endDate)
  const expired = daysLeft < 0
  const exhausted = remainingGrams <= 0
  return { totalKg, usedKg, remainingKg, daysLeft, expired, exhausted }
}

export function buildPackageWhatsAppMessage({ pkg, summary, dropoffKg = null }) {
  const lines = [
    `Hi ${pkg.customer},`,
    `Laundry Station Monthly Package Update (${pkg.planName})`,
  ]
  if (dropoffKg != null && Number(dropoffKg) > 0) {
    lines.push(`Clothes given today: ${formatKg(dropoffKg)} kg`)
  }
  lines.push(`Remaining weight: ${formatKg(summary.remainingKg)} kg left out of ${formatKg(summary.totalKg)} kg`)
  if (summary.expired) {
    lines.push(`Package status: Expired on ${formatSlipDate(pkg.endDate)}`)
  } else {
    lines.push(`Validity left: ${summary.daysLeft} ${summary.daysLeft === 1 ? 'day' : 'days'} left (expires ${formatSlipDate(pkg.endDate)})`)
  }
  lines.push('Thank you for choosing Laundry Station!')
  return lines.join('\n')
}
