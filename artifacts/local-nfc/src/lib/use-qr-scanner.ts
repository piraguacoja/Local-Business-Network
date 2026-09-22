import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

/* =============================================================================
   Camera QR scanning.

   Chrome on Android has a native BarcodeDetector and uses it — it is faster and
   costs no main-thread time. Safari on iOS does not, so jsQR decodes a
   downscaled frame instead. The till device decides which path runs; both
   return the same string.
   ========================================================================== */

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

const nativeDetector = (): BarcodeDetectorLike | null => {
  const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
};

export type CameraState = 'idle' | 'starting' | 'scanning' | 'denied' | 'unavailable';

interface Options {
  /** Called once per decoded code. Re-arms only after `resume()`. */
  onCode: (value: string) => void;
  /** Frames per second to attempt a decode at. */
  fps?: number;
}

export function useQrScanner({ onCode, fps = 8 }: Options) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const armedRef = useRef(true);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  const [state, setState] = useState<CameraState>('idle');
  const [usingNative, setUsingNative] = useState(false);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setState('idle');
  }, []);

  /** Re-arm after a result has been dealt with. */
  const resume = useCallback(() => {
    armedRef.current = true;
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('unavailable');
      return;
    }
    setState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      await video.play();

      const detector = nativeDetector();
      setUsingNative(!!detector);
      setState('scanning');

      const interval = 1000 / fps;
      let last = 0;

      const tick = async (now: number) => {
        rafRef.current = requestAnimationFrame(tick);
        if (now - last < interval || !armedRef.current) return;
        last = now;

        const v = videoRef.current;
        if (!v || v.readyState < 2 || !v.videoWidth) return;

        let value: string | null = null;

        if (detector) {
          try {
            const [hit] = await detector.detect(v);
            value = hit?.rawValue ?? null;
          } catch {
            /* a transient decode failure is normal; keep going */
          }
        } else {
          // Downscale before decoding — jsQR on a full 1280px frame is slow
          // enough to stutter the preview on a mid-range phone.
          const canvas = (canvasRef.current ??= document.createElement('canvas'));
          const scale = Math.min(1, 480 / v.videoWidth);
          canvas.width = Math.round(v.videoWidth * scale);
          canvas.height = Math.round(v.videoHeight * scale);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          value = jsQR(frame.data, frame.width, frame.height, {
            inversionAttempts: 'dontInvert',
          })?.data ?? null;
        }

        if (value) {
          armedRef.current = false;
          onCodeRef.current(value);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      const name = (err as { name?: string }).name;
      setState(name === 'NotAllowedError' ? 'denied' : 'unavailable');
    }
  }, [fps]);

  useEffect(() => stop, [stop]);

  return { videoRef, state, usingNative, start, stop, resume };
}

/** The QR carries `localnfc:<token>`; older or hand-typed input may not. */
export function parseIdentity(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const withoutScheme = value.startsWith('localnfc:') ? value.slice('localnfc:'.length) : value;
  return /^[0-9a-f-]{32,}$/i.test(withoutScheme) ? withoutScheme : null;
}
