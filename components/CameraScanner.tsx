'use client'

import { useEffect, useRef, useState } from 'react'
import { Modal } from './Modal'
import { Button, Notice } from './ui'

// Focus is a camera setting that TypeScript's DOM types do not include, so it is cast.
type FocusConstraints = { advanced: Array<{ focusMode: string }> }

function videoTrack(video: HTMLVideoElement | null): MediaStreamTrack | undefined {
  const stream = video?.srcObject
  return stream instanceof MediaStream ? stream.getVideoTracks()[0] : undefined
}

function applyFocus(track: MediaStreamTrack, mode: string) {
  const constraints: FocusConstraints = { advanced: [{ focusMode: mode }] }
  return track.applyConstraints(constraints as MediaTrackConstraints).catch(() => undefined)
}

// Keep the lens adjusting while the code is held in view.
function setContinuousFocus(video: HTMLVideoElement | null) {
  const track = videoTrack(video)
  if (track) void applyFocus(track, 'continuous')
}

// Tap the picture to focus on that spot: one focus pass, then back to continuous.
async function tapToFocus(video: HTMLVideoElement | null) {
  const track = videoTrack(video)
  if (!track) return
  await applyFocus(track, 'single-shot')
  await applyFocus(track, 'continuous')
}

// Scans barcodes with the device camera (phone or laptop). Mounted only while open, so it
// starts the camera on mount and stops it on unmount. The reader library is loaded on demand.
export function CameraScanner({
  onDetected,
  onClose,
}: {
  onDetected: (code: string) => void
  onClose: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const detectedRef = useRef(onDetected)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    detectedRef.current = onDetected
  })

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    let cancelled = false
    let stop: (() => void) | undefined
    let done = false

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('This browser cannot open the camera. Use https and a current browser (Chrome, Safari or Edge).')
        }
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        const reader = new BrowserMultiFormatReader()
        const preview = videoRef.current
        if (!preview) throw new Error('The camera preview is not ready. Close and try again.')
        const controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
              // A sharper picture makes small barcodes readable from a distance.
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          },
          preview,
          (result) => {
            if (!result || done) return
            done = true
            stop?.()
            detectedRef.current(result.getText().trim())
          },
        )
        if (cancelled) {
          controls.stop()
        } else {
          stop = () => controls.stop()
          setContinuousFocus(preview)
        }
      } catch (e) {
        if (!cancelled) {
          const name = e instanceof DOMException ? e.name : ''
          setError(
            name === 'NotAllowedError'
              ? 'Camera permission was refused. Allow the camera for this site in your browser settings, then try again.'
              : name === 'NotFoundError'
                ? 'No camera was found on this device.'
                : e instanceof Error
                  ? e.message
                  : 'The camera could not be started.',
          )
        }
      }
    }

    void start()
    return () => {
      cancelled = true
      stop?.()
    }
  }, [])

  return (
    <Modal
      open
      title="Scan barcode with camera"
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      <div className="space-y-3">
        <video
          ref={videoRef}
          onClick={() => void tapToFocus(videoRef.current)}
          title="Tap the picture to refocus"
          autoPlay
          muted
          playsInline
          className="aspect-video w-full rounded-md bg-zinc-900 object-cover"
        />
        {error ? (
          <Notice tone="bad">{error}</Notice>
        ) : (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Hold the barcode steadily in front of the camera. The item opens as soon as it is read.
          </p>
        )}
      </div>
    </Modal>
  )
}
