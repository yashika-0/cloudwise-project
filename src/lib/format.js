export const inr = (n) =>
  '\u20B9' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

export const hourLabel = (h) => `${String(h).padStart(2, '0')}:00`

export const yesNo = (v) => (v ? 'Yes' : 'No')
