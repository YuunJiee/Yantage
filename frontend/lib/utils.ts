import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** '$' + en-US grouped number, e.g. formatMoney(12345) -> '$12,345'. */
export function formatMoney(value: number, opts?: Intl.NumberFormatOptions): string {
  return `$${new Intl.NumberFormat('en-US', opts).format(value)}`
}

/** Local wall-clock 'YYYY-MM-DDTHH:mm'. The backend stores naive local times, so never send it UTC. */
export function toLocalIso(d: Date = new Date()): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

/** Adds .TW to a Taiwan ticker unless it already carries .TW or .TWO (OTC). */
export function toTwTicker(ticker: string): string {
  return /\.TWO?$/i.test(ticker) ? ticker : `${ticker}.TW`
}
