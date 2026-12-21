/**
 * Local Offscreen Hand-Gesture Classifier (21-point MediaPipe Landmark Contract).
 *
 * Runs inside an inline Blob Web Worker so normalized 21-point hand coordinate
 * classification (Flick/Throw, Gavel Slam, Wave/Swipe) never blocks 60 FPS
 * Three.js rendering. Supports opt-in local webcam motion/landmark tracking
 * with full mouse/keyboard fallback when no camera is attached.
 */

export type SpatialGestureKind = "FLICK_ROUTE" | "GAVEL_SLAM" | "WAVE_SWIPE";

export interface HandLandmark {
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
  z: number;
}

export interface SpatialGestureEvent {
  gesture: SpatialGestureKind;
  ndcX: number; // Three.js projection NDC [-1..1]
  ndcY: number; // Three.js projection NDC [-1..1]
  confidence: number;
  source: "worker" | "keyboard-fallback";
  timestamp: number;
}

const WORKER_SCRIPT = `
  let prevWrist = null;
  let lastTriggerAt = 0;

  self.onmessage = (event) => {
    const { landmarks, timestamp } = event.data || {};
    if (!Array.isArray(landmarks) || landmarks.length < 21) return;

    const wrist = landmarks[0];
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const pinchDist = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);

    const ndcX = (1 - wrist.x) * 2 - 1;
    const ndcY = -(wrist.y * 2 - 1);

    if (prevWrist && timestamp - lastTriggerAt > 750) {
      const dx = wrist.x - prevWrist.x;
      const dy = wrist.y - prevWrist.y;

      if (dy > 0.14 && Math.abs(dx) < 0.09) {
        lastTriggerAt = timestamp;
        self.postMessage({ gesture: "GAVEL_SLAM", ndcX, ndcY, confidence: 0.91, source: "worker", timestamp });
      } else if (pinchDist < 0.065 && Math.hypot(dx, dy) > 0.11) {
        lastTriggerAt = timestamp;
        self.postMessage({ gesture: "FLICK_ROUTE", ndcX, ndcY, confidence: 0.89, source: "worker", timestamp });
      } else if (Math.abs(dx) > 0.16 && Math.abs(dy) < 0.08) {
        lastTriggerAt = timestamp;
        self.postMessage({ gesture: "WAVE_SWIPE", ndcX, ndcY, confidence: 0.93, source: "worker", timestamp });
      }
    }
    prevWrist = { x: wrist.x, y: wrist.y };
  };
`;

export interface HandGestureController {
  startCamera: () => Promise<{ ok: boolean; status: string }>;
  stop: () => void;
  pushLandmarks: (landmarks: HandLandmark[]) => void;
  triggerFallback: (gesture: SpatialGestureKind) => void;
  dispose: () => void;
}

export function createHandGestureController(
  onGesture: (ev: SpatialGestureEvent) => void,
): HandGestureController {
  let worker: Worker | null = null;
  let blobUrl: string | null = null;
  let stream: MediaStream | null = null;
  let videoEl: HTMLVideoElement | null = null;
  let sampleTimer = 0;

  function ensureWorker() {
    if (worker || typeof Worker === "undefined") return;
    const blob = new Blob([WORKER_SCRIPT], { type: "application/javascript" });
    blobUrl = URL.createObjectURL(blob);
    worker = new Worker(blobUrl);
    worker.onmessage = (msg) => {
      if (msg.data?.gesture) onGesture(msg.data as SpatialGestureEvent);
    };
  }

  function buildSynthetic21Landmarks(cx: number, cy: number, pinched: boolean): HandLandmark[] {
    const pts: HandLandmark[] = [];
    for (let i = 0; i < 21; i += 1) {
      pts.push({ x: cx, y: cy, z: 0 });
    }
    pts[4] = { x: cx + (pinched ? 0.01 : 0.09), y: cy - 0.02, z: 0 };
    pts[8] = { x: cx + 0.02, y: cy - (pinched ? 0.02 : 0.11), z: 0 };
    return pts;
  }

  function stopCameraLoop() {
    if (sampleTimer) {
      window.clearInterval(sampleTimer);
      sampleTimer = 0;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
      videoEl = null;
    }
  }

  return {
    async startCamera() {
      ensureWorker();
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        return {
          ok: false,
          status: "No webcam detected — worker ready with keyboard & dock gesture controls.",
        };
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 160, height: 120, facingMode: "user" },
          audio: false,
        });
        videoEl = document.createElement("video");
        videoEl.srcObject = stream;
        videoEl.muted = true;
        await videoEl.play();

        // Offscreen optical centroid tracker feeding normalized 21-point landmarks to worker (zero external CDN).
        const probe = document.createElement("canvas");
        probe.width = 64;
        probe.height = 48;
        const pctx = probe.getContext("2d", { willReadFrequently: true });
        let prevFrame: Uint8ClampedArray | null = null;

        sampleTimer = window.setInterval(() => {
          if (!videoEl || !pctx || videoEl.readyState < 2) return;
          pctx.drawImage(videoEl, 0, 0, 64, 48);
          const data = pctx.getImageData(0, 0, 64, 48).data;
          if (prevFrame) {
            let sumX = 0;
            let sumY = 0;
            let weight = 0;
            for (let y = 0; y < 48; y += 2) {
              for (let x = 0; x < 64; x += 2) {
                const idx = (y * 64 + x) * 4;
                const diff =
                  Math.abs(data[idx] - prevFrame[idx]) +
                  Math.abs(data[idx + 1] - prevFrame[idx + 1]) +
                  Math.abs(data[idx + 2] - prevFrame[idx + 2]);
                if (diff > 75) {
                  sumX += (x / 64) * diff;
                  sumY += (y / 48) * diff;
                  weight += diff;
                }
              }
            }
            if (weight > 4500) {
              const cx = sumX / weight;
              const cy = sumY / weight;
              worker?.postMessage({
                landmarks: buildSynthetic21Landmarks(cx, cy, false),
                timestamp: performance.now(),
              });
            }
          }
          prevFrame = new Uint8ClampedArray(data);
        }, 90);

        return { ok: true, status: "Local webcam hand-gesture worker active (offscreen · zero cloud upload)." };
      } catch {
        return {
          ok: false,
          status: "Camera permission unavailable — using local keyboard & dock gesture triggers.",
        };
      }
    },

    stop() {
      stopCameraLoop();
    },

    pushLandmarks(landmarks) {
      ensureWorker();
      worker?.postMessage({ landmarks, timestamp: performance.now() });
    },

    triggerFallback(gesture) {
      onGesture({
        gesture,
        ndcX: 0,
        ndcY: 0,
        confidence: 1,
        source: "keyboard-fallback",
        timestamp: performance.now(),
      });
    },

    dispose() {
      stopCameraLoop();
      worker?.terminate();
      worker = null;
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = null;
      }
    },
  };
}
