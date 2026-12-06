import { openCamera } from './cameraStart'
import { createFrameReader, type FrameReader } from './decoder'
import {
  aimRectFromBoxes,
  attemptsForTick,
  isIgnorableScanError,
  mapAimToSource,
  preferredZoom,
  scanErrorMessage,
  supportsContinuousFocus,
  supportsTorch,
  type PixelRect,
  type ZoomRange,
} from './scanGeometry'

export type ScannerControls = {
  stop: () => void
  torchSupported: boolean
  setTorch: (on: boolean) => Promise<void>
}

export type ScannerHandlers = {
  onCode: (code: string) => void
  onError: (message: string) => void
}

type CameraCapabilities = MediaTrackCapabilities & {
  zoom?: ZoomRange
  torch?: boolean
  focusMode?: string[]
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function startBarcodeScanner(
  video: HTMLVideoElement,
  aim: HTMLElement,
  handlers: ScannerHandlers,
): Promise<ScannerControls> {
  video.muted = true
  video.playsInline = true
  video.setAttribute('muted', '')
  video.setAttribute('playsinline', 'true')
  video.setAttribute('autoplay', 'true')

  const stream = await openCamera((constraints) => navigator.mediaDevices.getUserMedia(constraints))

  let stopped = false
  const track = stream.getVideoTracks()[0]
  if (!track) {
    stream.getTracks().forEach((item) => item.stop())
    throw new Error('No camera is available. Type the barcode instead.')
  }

  const release = () => {
    stopped = true
    stream.getTracks().forEach((item) => item.stop())
    if (video.srcObject === stream) video.srcObject = null
    video.style.opacity = ''
  }

  video.srcObject = stream
  // Opacity 0 makes some iOS builds reject play(). Set it directly so we don't wait on React.
  video.style.opacity = '1'
  try {
    await video.play()
  } catch {
    // The stream is already attached. A rejected play() must not turn the camera back off.
  }

  let torchSupported = false
  try {
    torchSupported = await tuneTrack(track)
  } catch {
    torchSupported = false
  }
  const cropCanvas = document.createElement('canvas')
  const rotateCanvas = document.createElement('canvas')
  let found = false
  let reader: FrameReader | null = null

  void (async () => {
    let tick = 0
    while (!stopped) {
      try {
        if (track.readyState === 'ended') {
          handlers.onError('The camera stopped. Tap start to try again.')
          release()
          return
        }
        if (!reader) {
          try {
            reader = await createFrameReader()
          } catch (error) {
            handlers.onError(`The barcode reader didn't load. You can type the number.\n${scanErrorMessage(error)}`)
            await sleep(1000)
            continue
          }
        }
        if (video.readyState < 2 || video.videoWidth === 0) {
          await sleep(80)
          continue
        }
        const code = await readTick(reader, video, aim, cropCanvas, rotateCanvas, tick)
        tick += 1
        if (code && !found && !stopped) {
          found = true
          buzz()
          handlers.onCode(code)
          release()
          return
        }
        await sleep(40)
      } catch (error) {
        if (stopped) return
        if (!isIgnorableScanError(error)) handlers.onError(scanErrorMessage(error))
        await sleep(350)
      }
    }
  })()

  return {
    stop: release,
    torchSupported,
    async setTorch(on: boolean) {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
    },
  }
}

async function tuneTrack(track: MediaStreamTrack): Promise<boolean> {
  let caps: CameraCapabilities = {}
  try {
    caps = (track.getCapabilities?.() ?? {}) as CameraCapabilities
  } catch {
    return false
  }
  const zoom = preferredZoom(caps.zoom)
  if (zoom != null) {
    try {
      await track.applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] })
    } catch {
      // Zoom is optional. A refusal must not stop the preview.
    }
  }
  if (supportsContinuousFocus(caps.focusMode)) {
    try {
      await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] })
    } catch {
      // Focus mode is optional too.
    }
  }
  return supportsTorch(caps.torch)
}

async function readTick(
  reader: FrameReader,
  video: HTMLVideoElement,
  aim: HTMLElement,
  cropCanvas: HTMLCanvasElement,
  rotateCanvas: HTMLCanvasElement,
  tick: number,
): Promise<string | null> {
  const videoBox = video.getBoundingClientRect()
  const aimBox = aim.getBoundingClientRect()
  const aimInElement = aimRectFromBoxes(
    { x: videoBox.left, y: videoBox.top, width: videoBox.width, height: videoBox.height },
    { x: aimBox.left, y: aimBox.top, width: aimBox.width, height: aimBox.height },
  )
  const sourceAim = mapAimToSource({
    elementWidth: video.clientWidth || videoBox.width,
    elementHeight: video.clientHeight || videoBox.height,
    sourceWidth: video.videoWidth,
    sourceHeight: video.videoHeight,
    aim: aimInElement,
  })

  for (const attempt of attemptsForTick(tick)) {
    const region = attempt.scope === 'aim' ? sourceAim : null
    drawRegion(video, cropCanvas, region)
    const source = attempt.rotate === 90 ? rotateClockwise(cropCanvas, rotateCanvas) : cropCanvas
    const codes = await reader.read(source, attempt.scope)
    const code = codes[0]
    if (code) return code
  }
  return null
}

function drawRegion(video: HTMLVideoElement, canvas: HTMLCanvasElement, region: PixelRect | null) {
  const sx = region ? region.x : 0
  const sy = region ? region.y : 0
  const sw = region ? region.width : video.videoWidth
  const sh = region ? region.height : video.videoHeight
  canvas.width = Math.max(1, Math.round(sw))
  canvas.height = Math.max(1, Math.round(sh))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Could not read the camera frame.')
  context.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
}

function rotateClockwise(source: HTMLCanvasElement, canvas: HTMLCanvasElement): HTMLCanvasElement {
  canvas.width = source.height
  canvas.height = source.width
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Could not rotate the camera frame.')
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.translate(canvas.width, 0)
  context.rotate(Math.PI / 2)
  context.drawImage(source, 0, 0)
  context.setTransform(1, 0, 0, 1, 0, 0)
  return canvas
}

function buzz() {
  const vibrate = navigator.vibrate?.bind(navigator)
  if (!vibrate) return
  try {
    vibrate(40)
  } catch {
    // iOS Safari does not vibrate. The frame flash is the confirmation there.
  }
}
