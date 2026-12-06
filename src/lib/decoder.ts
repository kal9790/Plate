import readerWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader'

const RETAIL_FORMATS = ['EAN13', 'EAN8', 'UPCA', 'UPCE'] as const
const NATIVE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']

const sharedOptions = {
  formats: [...RETAIL_FORMATS],
  tryHarder: true,
  tryRotate: false,
  tryInvert: true,
  maxNumberOfSymbols: 1,
} satisfies ReaderOptions

const aimOptions: ReaderOptions = { ...sharedOptions, tryDownscale: false }
const fullOptions: ReaderOptions = { ...sharedOptions, tryDownscale: true }

export type FrameReader = {
  read(canvas: HTMLCanvasElement, scope: 'aim' | 'full'): Promise<string[]>
}

type NativeHit = { rawValue?: string }
type NativeDetector = { detect: (source: CanvasImageSource) => Promise<NativeHit[]> }
type NativeDetectorCtor = {
  new (options?: { formats?: string[] }): NativeDetector
  getSupportedFormats?: () => Promise<string[]>
}

let wasmReady: Promise<void> | null = null

function prepareWasm(): Promise<void> {
  if (!wasmReady) {
    wasmReady = Promise.resolve(
      prepareZXingModule({
        overrides: {
          locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? readerWasmUrl : prefix + path),
        },
        fireImmediately: true,
      }),
    )
      .then(() => undefined)
      .catch((error: unknown) => {
        wasmReady = null
        throw error
      })
  }
  return wasmReady
}

function nativeCtor(): NativeDetectorCtor | null {
  const candidate = (globalThis as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector
  return typeof candidate === 'function' ? candidate : null
}

async function tryNativeReader(): Promise<FrameReader | null> {
  const Ctor = nativeCtor()
  if (!Ctor) return null
  try {
    if (Ctor.getSupportedFormats) {
      const supported = await Ctor.getSupportedFormats()
      const usable = NATIVE_FORMATS.filter((format) => supported.includes(format))
      if (usable.length === 0) return null
      const detector = new Ctor({ formats: usable })
      return {
        async read(canvas) {
          const hits = await detector.detect(canvas)
          return hits.map((hit) => hit.rawValue ?? '').filter((value) => value.length >= 6)
        },
      }
    }
    const detector = new Ctor({ formats: [...NATIVE_FORMATS] })
    return {
      async read(canvas) {
        const hits = await detector.detect(canvas)
        return hits.map((hit) => hit.rawValue ?? '').filter((value) => value.length >= 6)
      },
    }
  } catch {
    return null
  }
}

async function wasmReader(): Promise<FrameReader> {
  await prepareWasm()
  return {
    async read(canvas, scope) {
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) throw new Error('Could not read the camera frame.')
      const image = context.getImageData(0, 0, canvas.width, canvas.height)
      const results = await readBarcodes(image, scope === 'aim' ? aimOptions : fullOptions)
      return results.filter((result) => result.isValid && result.text.trim().length >= 6).map((result) => result.text.trim())
    },
  }
}

/** Native BarcodeDetector where the browser has one, otherwise the bundled zxing-cpp WASM reader. */
export async function createFrameReader(): Promise<FrameReader> {
  const native = await tryNativeReader()
  if (native) return native
  return wasmReader()
}
