import { useEffect } from "react";
import * as ScreenCapture from "expo-screen-capture";

/**
 * Prevents screenshots and screen recording on the current screen.
 * Uses expo-screen-capture which works on both iOS and Android.
 */
export function usePreventScreenshots() {
  // TEMPORARILY DISABLED for video recording/testing
  // useEffect(() => {
  //   let active = false;
  //
  //   ScreenCapture.preventScreenCaptureAsync()
  //     .then(() => { active = true; })
  //     .catch(() => {
  //       // Silently ignore — e.g. simulator doesn't support this
  //     });
  //
  //   return () => {
  //     if (active) {
  //       ScreenCapture.allowScreenCaptureAsync().catch(() => {});
  //     }
  //   };
  // }, []);
}
