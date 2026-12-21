// Light haptic feedback helper. No-op on devices without vibration API.
export function haptic(pattern: "light" | "medium" | "success" | "warning" = "light") {
  try {
    if (typeof navigator === "undefined" || !navigator.vibrate) return;
    const map: Record<string, number | number[]> = {
      light: 10,
      medium: 20,
      success: [12, 40, 18],
      warning: [25, 60, 25],
    };
    navigator.vibrate(map[pattern]);
  } catch {}
}
