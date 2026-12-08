const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export const formatMoney = (paise) => Number.isSafeInteger(paise) ? rupees.format(paise / 100) : '—'
export const toPaise = (amount) => Math.round(Number(amount) * 100)

export function lineTotal(line) {
  const quantityInThousandths = Math.round(Number(line.quantity) * 1000)
  const scaledTotal = quantityInThousandths * toPaise(line.price)
  return Number.isSafeInteger(scaledTotal) ? Math.round(scaledTotal / 1000) : NaN
}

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

export const nextOrderStatus = { Received: 'Ready', Processing: 'Ready', Ready: 'Collected' }
export const paymentMethods = ['UPI', 'CASH']
export const expenseCategories = ['Supplies', 'Rent', 'Electricity', 'Delivery', 'Repairs', 'Wages', 'Other']

export function amountPaid(order, payments) {
  return payments.filter((payment) => payment.orderId === order.id)
    .reduce((sum, payment) => sum + payment.amount, 0)
}
