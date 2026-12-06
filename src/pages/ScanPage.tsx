import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { useStore } from '../context/store'
import { resolveBarcode } from '../lib/barcode'
import { cameraErrorMessage } from '../lib/cameraError'
import { isISODate } from '../lib/dates'
import { findSavedMatch } from '../lib/foods'
import { isMeal } from '../lib/meals'
import { addPath, dayPath, foodPath, newFoodPath } from '../lib/routes'
import type { ScannerControls } from '../lib/scanner'
import { cn } from '../lib/utils'

export function ScanPage() {
  const params = useParams()
  const navigate = useNavigate()
  const { foods, activeDate, persistFood } = useStore()
  const date = isISODate(params.date) ? params.date : activeDate
  const meal = isMeal(params.meal) ? params.meal : 'breakfast'
  const videoRef = useRef<HTMLVideoElement>(null)
  const aimRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<ScannerControls | null>(null)
  const startId = useRef(0)
  const [running, setRunning] = useState(false)
  const [found, setFound] = useState(false)
  const [torchSupported, setTorchSupported] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [code, setCode] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const looking = useRef(false)

  useEffect(() => {
    document.title = 'Scan · Plate'
    return () => controlsRef.current?.stop()
  }, [])

  async function startCamera() {
    const video = videoRef.current
    const aim = aimRef.current
    if (!video || !aim) return
    const id = ++startId.current
    setMessage(null)
    setFound(false)
    setRunning(true)
    try {
      const { startBarcodeScanner } = await import('../lib/scanner')
      const controls = await startBarcodeScanner(video, aim, {
        onCode: (value) => {
          setFound(true)
          setCode(value)
          void lookup(value)
        },
        onError: (text) => {
          if (!looking.current) setMessage(text)
        },
      })
      if (startId.current !== id) {
        controls.stop()
        return
      }
      controlsRef.current = controls
      setTorchSupported(controls.torchSupported)
    } catch (error) {
      if (startId.current !== id) return
      controlsRef.current = null
      setRunning(false)
      setTorchSupported(false)
      setMessage(cameraErrorMessage(error))
    }
  }

  function stopCamera() {
    startId.current += 1
    controlsRef.current?.stop()
    controlsRef.current = null
    setRunning(false)
    setTorchOn(false)
    setTorchSupported(false)
  }

  async function toggleTorch() {
    const controls = controlsRef.current
    if (!controls) return
    const next = !torchOn
    try {
      await controls.setTorch(next)
      setTorchOn(next)
    } catch {
      setMessage('The light did not switch.')
    }
  }

  async function lookup(raw: string) {
    if (looking.current) return
    looking.current = true
    setBusy(true)
    setMessage('Looking up that barcode…')
    stopCamera()
    try {
      const hit = await resolveBarcode(raw, foods)
      if (hit.status === 'missing') {
        setMessage(`No product for ${hit.code}. You can create it from the label.`)
        setCode(hit.code)
        setBusy(false)
        looking.current = false
        return
      }
      const existing = findSavedMatch(foods, hit.food)
      const food = existing ?? hit.food
      if (!existing) await persistFood(food)
      navigate(foodPath(food.id, date, meal))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Lookup failed.')
      setBusy(false)
      looking.current = false
    }
  }

  return (
    <div className="px-4">
      <PageHeader title="Scan a barcode" backTo={addPath(date, meal)} backLabel="Log" subtitle="UPC and EAN, using the iPhone camera." />
      <div className="relative mt-4 aspect-[4/3] max-h-[320px] overflow-hidden rounded-3xl bg-[#16352f]">
        <video
          ref={videoRef}
          className={cn(
            'absolute inset-0 h-full w-full object-cover',
            running ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
          muted
          playsInline
          autoPlay
        />
        <div
          ref={aimRef}
          className={cn(
            'pointer-events-none absolute inset-8 rounded-2xl border-2 transition-colors',
            found ? 'border-protein' : 'border-[#b7f3e4]/80',
          )}
        />
        {found ? <div className="pointer-events-none absolute inset-0 bg-protein/25" /> : null}
        {!running ? (
          <div className="absolute inset-0 flex items-end justify-center px-8 pb-6 text-center">
            <p className="text-sm text-[#d7efe8]">The camera stays off until you start it.</p>
          </div>
        ) : null}
      </div>
      <p className="mt-3 text-sm text-muted">Hold the code about 6–8 inches away, inside the frame.</p>
      <div className={cn('mt-3 grid gap-2', running && torchSupported ? 'grid-cols-2' : 'grid-cols-1')}>
        {running ? (
          <Button variant="secondary" onClick={stopCamera}>
            Stop camera
          </Button>
        ) : (
          <Button onClick={() => void startCamera()} disabled={busy}>
            Start camera
          </Button>
        )}
        {running && torchSupported ? (
          <Button variant="secondary" aria-pressed={torchOn} onClick={() => void toggleTorch()}>
            {torchOn ? 'Light off' : 'Light on'}
          </Button>
        ) : null}
      </div>
      <p className="mt-4 text-sm text-muted">
        If the camera does not open, type the barcode. iOS needs camera permission for Safari.
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void lookup(code)
        }}
      >
        <Input
          inputMode="numeric"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Barcode number"
          aria-label="Barcode number"
          autoCapitalize="off"
          autoCorrect="off"
        />
        <Button type="submit" className="shrink-0 whitespace-nowrap px-4" disabled={busy || code.trim() === ''}>
          Look up
        </Button>
      </form>
      {message ? (
        <p className="mt-3 text-sm whitespace-pre-line" role="status">
          {message}
        </p>
      ) : null}
      {message?.startsWith('No product') ? (
        <Button className="mt-3 w-full" onClick={() => navigate(newFoodPath(date, meal, code))}>
          Create this food
        </Button>
      ) : null}
      <Button variant="ghost" className="mt-2 w-full" onClick={() => navigate(dayPath(date))}>
        Cancel
      </Button>
    </div>
  )
}
