import { businessGstin } from './businessDetails.js'
import { formatKg, formatMoney, formatSlipDate, lineTotal, pricingRows } from './orderValues.js'
import { shopName } from './shops.js'

const FONT_A_WIDTH = 48
const CHUNK_SIZE = 256
const CHUNK_DELAY_MS = 20

const ESC = 0x1b
const GS = 0x1d

const CMD = {
  init: [ESC, 0x40],
  fontA: [ESC, 0x4d, 0x00],
  lineSpacingDefault: [ESC, 0x32],
  lineSpacingTight: [ESC, 0x33, 22],
  alignLeft: [ESC, 0x61, 0x00],
  alignCenter: [ESC, 0x61, 0x01],
  alignRight: [ESC, 0x61, 0x02],
  boldOn: [ESC, 0x45, 0x01, ESC, 0x47, 0x01],
  boldOff: [ESC, 0x45, 0x00, ESC, 0x47, 0x00],
  largeHeightOn: [GS, 0x21, 0x01],
  doubleOn: [GS, 0x21, 0x11],
  normalSize: [GS, 0x21, 0x00],
  partialCut: [GS, 0x56, 0x42, 0x00],
}

function asciiMoney(paise) {
  return formatMoney(paise).replace('₹', 'Rs.')
}

function twoCol(left, right, width) {
  const l = String(left ?? '')
  const r = String(right ?? '')
  if (l.length + r.length + 1 <= width) {
    return l + ' '.repeat(width - l.length - r.length) + r
  }
  const maxLeft = Math.max(1, width - r.length - 1)
  return l.slice(0, maxLeft) + ' ' + r
}

function wrapText(text, width) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const lines = []
  let current = ''
  for (const word of words) {
    if (!current) {
      current = word
    } else if (current.length + 1 + word.length <= width) {
      current += ' ' + word
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

function encodeAscii(text) {
  const bytes = []
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    bytes.push(code <= 0x7f ? code : 0x3f)
  }
  return bytes
}

/**
 * Loads an image URL in the browser and converts it to 1-bit ESC/POS raster bytes (GS v 0).
 */
export async function loadLogoRasterBytes(src = '/laundry-emblem-print.png', targetWidth = 112) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.crossOrigin = 'anonymous'
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = src
    })
    const widthBytes = Math.ceil(targetWidth / 8)
    const width = widthBytes * 8
    const height = Math.max(1, Math.round((img.height / img.width) * width))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)
    const { data } = ctx.getImageData(0, 0, width, height)

    const header = [
      GS, 0x76, 0x30, 0x00,
      widthBytes & 0xff, (widthBytes >> 8) & 0xff,
      height & 0xff, (height >> 8) & 0xff,
    ]
    const bitmap = new Uint8Array(widthBytes * height)
    for (let y = 0; y < height; y++) {
      for (let xb = 0; xb < widthBytes; xb++) {
        let byte = 0
        for (let bit = 0; bit < 8; bit++) {
          const x = xb * 8 + bit
          const idx = (y * width + x) * 4
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
          if (data[idx + 3] > 128 && lum < 165) {
            byte |= 1 << (7 - bit)
          }
        }
        bitmap[y * widthBytes + xb] = byte
      }
    }
    return new Uint8Array([...header, ...bitmap])
  } catch {
    return null
  }
}

/**
 * Builds compact 80mm ESC/POS byte payload for a Laundry Station order.
 * Uses bold Font A and wraps long item lists for readable thermal text.
 */
export function buildEscPosReceipt(order, paid, phoneLabel = '', { logoBytes = null } = {}) {
  const width = FONT_A_WIDTH
  const divider = '='.repeat(width)
  const subDivider = '-'.repeat(width)
  const orderDate = order.date || order.orderDate || ''
  const balance = order.status === 'Cancelled' ? 'CANCELLED' : asciiMoney(order.total - paid)
  const branch = shopName(order.shop)
  const out = []

  const pushBytes = (arr) => {
    for (let i = 0; i < arr.length; i++) out.push(arr[i])
  }
  const pushLine = (text = '') => pushBytes(encodeAscii(text + '\n'))

  pushBytes(CMD.init)
  pushBytes(CMD.lineSpacingTight)
  pushBytes(CMD.fontA)
  pushBytes(CMD.boldOn)
  pushBytes(CMD.alignCenter)

  if (logoBytes && logoBytes.length > 0) {
    pushBytes(logoBytes)
    pushLine('')
  }

  pushBytes(CMD.doubleOn)
  pushLine('LAUNDRY STATION')
  pushLine(`Slip: ${order.receipt}`)
  pushBytes(CMD.normalSize)
  pushBytes(CMD.boldOff)
  pushLine(phoneLabel ? `${branch} | ${phoneLabel}` : branch)
  pushLine(`GSTIN: ${businessGstin}`)

  pushBytes(CMD.alignLeft)
  pushLine(divider)

  pushBytes(CMD.boldOn)
  pushBytes(CMD.largeHeightOn)
  pushLine(`Status: ${order.status}`)
  pushLine(twoCol(`Date: ${formatSlipDate(orderDate)}`, `Due: ${formatSlipDate(order.dueDate)}`, width))
  pushLine(`Cust: ${order.customer} (${order.phone})`)
  pushLine(subDivider)

  pushLine(twoCol('Item / Qty', 'Amount', width))
  pushLine(subDivider)

  for (const line of order.lines) {
    const qty = `${line.quantity} ${line.unit}`
    const amt = asciiMoney(lineTotal(line))
    const label = `${line.description} (${qty})`
    if (label.length + amt.length + 1 <= width) {
      pushLine(twoCol(label, amt, width))
    } else {
      const wrapped = wrapText(line.description, width)
      wrapped.forEach((part) => pushLine(part))
      pushLine(twoCol(`  x ${qty}`, amt, width))
    }
  }

  pushLine(subDivider)
  for (const [label, amount] of pricingRows(order)) pushLine(twoCol(label, asciiMoney(amount), width))
  pushBytes(CMD.alignRight)
  pushLine(`TOTAL  ${asciiMoney(order.total)}`)
  pushLine(`PAID  ${asciiMoney(paid)}`)
  pushLine(`BALANCE DUE  ${balance}`)
  pushBytes(CMD.normalSize)
  pushBytes(CMD.boldOff)
  pushBytes(CMD.alignLeft)
  pushLine(divider)

  pushBytes(CMD.alignCenter)
  pushLine('Thank you! Visit again.')
  pushBytes(CMD.boldOff)
  pushLine('')
  pushLine('')
  pushBytes(CMD.partialCut)

  return new Uint8Array(out)
}

export function buildEscPosMonthlyStatement(account, entries, payments, from, to, paid, balance, { logoBytes = null } = {}) {
  const width = FONT_A_WIDTH
  const out = []
  const pushBytes = (arr) => {
    for (let i = 0; i < arr.length; i++) out.push(arr[i])
  }
  const pushLine = (text = '') => pushBytes(encodeAscii(text + '\n'))

  pushBytes(CMD.init)
  pushBytes(CMD.lineSpacingTight)
  pushBytes(CMD.fontA)
  pushBytes(CMD.boldOn)
  pushBytes(CMD.alignCenter)
  if (logoBytes?.length) {
    pushBytes(logoBytes)
    pushLine('')
  }
  pushBytes(CMD.doubleOn)
  pushLine('LAUNDRY STATION')
  pushLine('MONTHLY STATEMENT')
  pushBytes(CMD.normalSize)
  pushBytes(CMD.boldOff)
  pushBytes(CMD.alignLeft)
  pushLine('='.repeat(width))
  pushLine(`Account: ${account.customer}`)
  pushLine(`Phone: ${account.phone}`)
  pushLine(`Location: ${account.returnLocation || '-'}`)
  pushLine(`Period: ${from || 'Opening'} to ${to || 'Today'}`)
  pushLine('-'.repeat(width))
  for (const entry of entries) {
    for (const line of wrapText(`${entry.category} / ${entry.service}`, width)) pushLine(line)
    pushLine(twoCol(`${entry.date} | ${entry.quantity} ${entry.unit}`, asciiMoney(entry.amount), width))
  }
  pushLine('-'.repeat(width))
  pushLine(twoCol('TOTAL PAID', asciiMoney(paid), width))
  pushLine(twoCol('BALANCE DUE', asciiMoney(balance), width))
  pushLine('='.repeat(width))
  pushBytes(CMD.alignCenter)
  pushLine('Thank you!')
  pushLine('')
  pushLine('')
  pushBytes(CMD.partialCut)
  return new Uint8Array(out)
}

export function buildEscPosMonthlyVisit(account, visitEntries, balance, { logoBytes = null } = {}) {
  const width = FONT_A_WIDTH
  const divider = '='.repeat(width)
  const subDivider = '-'.repeat(width)
  const visitTotal = visitEntries.reduce((sum, entry) => sum + (entry.amount || 0), 0)
  const out = []

  const pushBytes = (arr) => {
    for (let i = 0; i < arr.length; i++) out.push(arr[i])
  }
  const pushLine = (text = '') => pushBytes(encodeAscii(text + '\n'))

  pushBytes(CMD.init)
  pushBytes(CMD.lineSpacingTight)
  pushBytes(CMD.fontA)
  pushBytes(CMD.boldOn)
  pushBytes(CMD.alignCenter)

  if (logoBytes && logoBytes.length > 0) {
    pushBytes(logoBytes)
    pushLine('')
  }

  pushBytes(CMD.doubleOn)
  pushLine('LAUNDRY STATION')
  pushLine('MONTHLY VISIT SLIP')
  pushBytes(CMD.normalSize)
  pushBytes(CMD.boldOff)
  pushLine(shopName(account.shop || ''))
  pushLine(`GSTIN: ${businessGstin}`)

  pushBytes(CMD.alignLeft)
  pushLine(divider)
  pushBytes(CMD.boldOn)
  pushLine(`Cust: ${account.customer} (${account.phone})`)
  pushBytes(CMD.boldOff)
  pushLine(`Date: ${formatSlipDate(visitEntries[0]?.date || '')}`)
  pushLine(subDivider)
  pushLine(twoCol('Item / Qty', 'Amount', width))
  pushLine(subDivider)

  for (const entry of visitEntries) {
    const qty = `${entry.quantity} ${entry.unit}`
    const amt = asciiMoney(entry.amount || 0)
    const label = `${entry.service} (${qty})`
    if (label.length + amt.length + 1 <= width) {
      pushLine(twoCol(label, amt, width))
    } else {
      wrapText(entry.service, width).forEach((part) => pushLine(part))
      pushLine(twoCol(`  x ${qty}`, amt, width))
    }
  }

  pushLine(subDivider)
  pushBytes(CMD.alignRight)
  pushLine(`VISIT TOTAL  ${asciiMoney(visitTotal)}`)
  pushLine(`CURRENT BALANCE  ${asciiMoney(balance)}`)
  pushBytes(CMD.normalSize)
  pushBytes(CMD.boldOff)
  pushBytes(CMD.alignLeft)
  pushLine(divider)
  pushBytes(CMD.alignCenter)
  pushLine('Thank you!')
  pushLine('')
  pushLine('')
  pushBytes(CMD.partialCut)

  return new Uint8Array(out)
}

export function buildEscPosMonthlyPackage(pkg, summary, latestUsage = null, { logoBytes = null } = {}) {
  const width = FONT_A_WIDTH
  const divider = '='.repeat(width)
  const subDivider = '-'.repeat(width)
  const out = []

  const pushBytes = (arr) => {
    for (let i = 0; i < arr.length; i++) out.push(arr[i])
  }
  const pushLine = (text = '') => pushBytes(encodeAscii(text + '\n'))

  pushBytes(CMD.init)
  pushBytes(CMD.lineSpacingTight)
  pushBytes(CMD.fontA)
  pushBytes(CMD.boldOn)
  pushBytes(CMD.alignCenter)

  if (logoBytes && logoBytes.length > 0) {
    pushBytes(logoBytes)
    pushLine('')
  }

  pushBytes(CMD.doubleOn)
  pushLine('LAUNDRY STATION')
  pushLine('MONTHLY PACKAGE SLIP')
  pushBytes(CMD.normalSize)
  pushBytes(CMD.boldOff)
  pushLine(shopName(pkg.shop || ''))
  pushLine(`GSTIN: ${businessGstin}`)

  pushBytes(CMD.alignLeft)
  pushLine(divider)
  pushBytes(CMD.boldOn)
  pushLine(`Cust: ${pkg.customer} (${pkg.phone})`)
  pushBytes(CMD.boldOff)
  pushLine(`Plan: ${pkg.planName} (${asciiMoney(pkg.amount || 0)})`)
  pushLine(`Valid: ${formatSlipDate(pkg.startDate)} to ${formatSlipDate(pkg.endDate)}`)

  if (latestUsage) {
    pushLine(subDivider)
    pushLine(twoCol(`Drop-off (${formatSlipDate(latestUsage.date)})`, `${formatKg(latestUsage.weightKg)} kg`, width))
    if (latestUsage.notes) {
      wrapText(`Note: ${latestUsage.notes}`, width).forEach((part) => pushLine(part))
    }
  }

  pushLine(subDivider)
  pushLine(twoCol('Total Plan', `${formatKg(summary.totalKg)} kg`, width))
  pushLine(twoCol('Used Weight', `${formatKg(summary.usedKg)} kg`, width))
  pushBytes(CMD.boldOn)
  pushLine(twoCol('REMAINING WEIGHT', `${formatKg(summary.remainingKg)} kg`, width))
  pushLine(twoCol('VALIDITY LEFT', summary.expired ? 'EXPIRED' : `${summary.daysLeft} ${summary.daysLeft === 1 ? 'day' : 'days'}`, width))
  pushBytes(CMD.boldOff)
  pushLine(divider)
  pushBytes(CMD.alignCenter)
  pushLine('Thank you!')
  pushLine('')
  pushLine('')
  pushBytes(CMD.partialCut)

  return new Uint8Array(out)
}

async function writeEscPosOverSerial(payload, { forceSelect = false } = {}) {
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    throw new Error('Web Serial is not supported in this browser. Open the dashboard in Chrome or Edge.')
  }
  let port = null
  if (!forceSelect) {
    const granted = await navigator.serial.getPorts()
    if (granted.length > 0) port = granted[0]
  }
  if (!port) port = await navigator.serial.requestPort()
  if (!port.writable) await port.open({ baudRate: 115200 })
  const writer = port.writable.getWriter()
  try {
    for (let offset = 0; offset < payload.length; offset += CHUNK_SIZE) {
      await writer.write(payload.slice(offset, offset + CHUNK_SIZE))
      if (offset + CHUNK_SIZE < payload.length) {
        await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS))
      }
    }
  } finally {
    writer.releaseLock()
    await port.close()
  }
}

export async function printMonthlyPackageOverBluetooth(pkg, summary, latestUsage = null, { forceSelect = false } = {}) {
  const logoBytes = await loadLogoRasterBytes('/laundry-emblem-print.png')
  const payload = buildEscPosMonthlyPackage(pkg, summary, latestUsage, { logoBytes })
  await writeEscPosOverSerial(payload, { forceSelect })
}

export async function printMonthlyVisitOverBluetooth(account, visitEntries, balance, { forceSelect = false } = {}) {
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    throw new Error('Web Serial is not supported in this browser. Open the dashboard in Chrome or Edge.')
  }
  let port = null
  if (!forceSelect) {
    const granted = await navigator.serial.getPorts()
    if (granted.length > 0) port = granted[0]
  }
  if (!port) port = await navigator.serial.requestPort()
  const logoBytes = await loadLogoRasterBytes('/laundry-emblem-print.png')
  const payload = buildEscPosMonthlyVisit(account, visitEntries, balance, { logoBytes })
  if (!port.writable) await port.open({ baudRate: 115200 })
  const writer = port.writable.getWriter()
  try {
    for (let offset = 0; offset < payload.length; offset += CHUNK_SIZE) {
      await writer.write(payload.slice(offset, offset + CHUNK_SIZE))
      if (offset + CHUNK_SIZE < payload.length) {
        await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS))
      }
    }
  } finally {
    writer.releaseLock()
    await port.close()
  }
}

/**
 * Sends an order slip directly to a Bluetooth serial printer (e.g. COM15) via Web Serial API.
 */
export async function printReceiptOverBluetooth(order, paid, phoneLabel = '', { forceSelect = false } = {}) {
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    throw new Error('Web Serial is not supported in this browser. Open the dashboard in Chrome or Edge.')
  }
  let port = null
  if (!forceSelect) {
    const granted = await navigator.serial.getPorts()
    if (granted.length > 0) port = granted[0]
  }
  if (!port) port = await navigator.serial.requestPort()
  const logoBytes = await loadLogoRasterBytes('/laundry-emblem-print.png')
  const payload = buildEscPosReceipt(order, paid, phoneLabel, { logoBytes })
  if (!port.writable) await port.open({ baudRate: 115200 })
  const writer = port.writable.getWriter()
  try {
    for (let offset = 0; offset < payload.length; offset += CHUNK_SIZE) {
      await writer.write(payload.slice(offset, offset + CHUNK_SIZE))
      if (offset + CHUNK_SIZE < payload.length) {
        await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS))
      }
    }
  } finally {
    writer.releaseLock()
    await port.close()
  }
}

export async function printMonthlyStatementOverBluetooth(account, entries, payments, from, to, paid, balance, { forceSelect = false } = {}) {
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    throw new Error('Web Serial is not supported in this browser. Open the dashboard in Chrome or Edge.')
  }
  let port = null
  if (!forceSelect) {
    const granted = await navigator.serial.getPorts()
    if (granted.length > 0) port = granted[0]
  }
  if (!port) port = await navigator.serial.requestPort()
  const logoBytes = await loadLogoRasterBytes('/laundry-emblem-print.png')
  const payload = buildEscPosMonthlyStatement(account, entries, payments, from, to, paid, balance, { logoBytes })
  if (!port.writable) await port.open({ baudRate: 115200 })
  const writer = port.writable.getWriter()
  try {
    for (let offset = 0; offset < payload.length; offset += CHUNK_SIZE) {
      await writer.write(payload.slice(offset, offset + CHUNK_SIZE))
      if (offset + CHUNK_SIZE < payload.length) {
        await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS))
      }
    }
  } finally {
    writer.releaseLock()
    await port.close()
  }
}
