import type { LineItem } from '@/lib/demo-data'

/** A discount is just a line with a negative price, so every total, GST figure and PDF already handles it. */
export const isDiscountLine = (li: LineItem) => li.id.startsWith('discount-') || li.unitPrice < 0

export const newDiscountLine = (): LineItem => ({ id: `discount-${crypto.randomUUID()}`, description: 'Discount', qty: 1, unitPrice: 0 })
