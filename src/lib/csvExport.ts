type Cell = string | number

function csvCell(value: Cell): string {
  // A name starting with = + - @ would run as a formula when the file is opened in Excel.
  const s = typeof value === 'string' && /^[=+\-@]/.test(value) ? `'${value}` : String(value)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function csvRow(cells: Cell[]): string {
  return cells.map(csvCell).join(',')
}

export function downloadCsv(filename: string, csv: string): void {
  // The marker at the front makes Excel read accents and dashes properly.
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
