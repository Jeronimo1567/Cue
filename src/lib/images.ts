// Turns photos and PDF pages into JPEG images sized for Claude's vision input.

export interface PageImage {
  name: string
  base64: string // JPEG, no data: prefix
  previewUrl: string
}

const MAX_SIDE = 2000

function canvasToPage(canvas: HTMLCanvasElement, name: string): PageImage {
  const url = canvas.toDataURL('image/jpeg', 0.88)
  return { name, base64: url.slice(url.indexOf(',') + 1), previewUrl: url }
}

export async function imageFileToPage(file: File): Promise<PageImage> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`Couldn't read ${file.name}. Use a JPEG or PNG photo.`)
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvasToPage(canvas, file.name)
}

export async function pdfFileToPages(file: File, onPage?: (n: number, total: number) => void): Promise<PageImage[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  const pages: PageImage[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    onPage?.(i, doc.numPages)
    const page = await doc.getPage(i)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: Math.min(3, MAX_SIDE / Math.max(base.width, base.height)) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    const g = canvas.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvas, canvasContext: g, viewport }).promise
    pages.push(canvasToPage(canvas, `${file.name} p.${i}`))
  }
  await task.destroy()
  return pages
}
