import { unzipSync, strFromU8 } from 'fflate'

/** Reads a compressed .mxl file and returns the MusicXML text inside it. */
export function readMxl(data: ArrayBuffer): string {
  const files = unzipSync(new Uint8Array(data))
  const container = files['META-INF/container.xml']
  let path: string | null = null
  if (container) {
    const doc = new DOMParser().parseFromString(strFromU8(container), 'application/xml')
    path = doc.querySelector('rootfile')?.getAttribute('full-path') ?? null
  }
  if (!path || !files[path]) {
    path = Object.keys(files).find((f) => !f.startsWith('META-INF') && /\.(xml|musicxml)$/i.test(f)) ?? null
  }
  if (!path) throw new Error('No MusicXML found inside this .mxl file.')
  return strFromU8(files[path])
}
