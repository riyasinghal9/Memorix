import { useEffect, useRef } from "react";
import { Accelerometer } from "expo-sensors";

const SHAKE_THRESHOLD = 1.8; // G-force threshold to count as a shake
const SHAKE_TIMEOUT = 600; // ms – reset if no shake within this window
const SHAKE_COUNT = 2; // number of threshold-crossings required

/**
 * Calls `onShake` when the user shakes their phone.
 * Pass `enabled = false` to pause detection (e.g. when the answer is already shown).
 */
export function useShake(onShake: () => void, enabled = true) {
  const shakeCount = useRef(0);
  const lastShakeTime = useRef(0);
  const onShakeRef = useRef(onShake);
  onShakeRef.current = onShake;

  useEffect(() => {
    if (!enabled) return;

    Accelerometer.setUpdateInterval(100);

    const subscription = Accelerometer.addListener(({ x, y, z }) => {
      const magnitude = Math.sqrt(x * x + y * y + z * z);

      if (magnitude > SHAKE_THRESHOLD) {
        const now = Date.now();

        if (now - lastShakeTime.current > SHAKE_TIMEOUT) {
          // Too long since last shake — reset
          shakeCount.current = 0;
        }

        shakeCount.current += 1;
        lastShakeTime.current = now;

        if (shakeCount.current >= SHAKE_COUNT) {
          shakeCount.current = 0;
          onShakeRef.current();
        }
      }
    });

    return () => subscription.remove();
  }, [enabled]);
}
