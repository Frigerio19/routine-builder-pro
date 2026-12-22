import { useEffect, useState } from "react";

const KEY = "jv-portal-dark";

export function usePortalDarkMode() {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add("portal-dark", "dark");
    } else {
      root.classList.remove("portal-dark", "dark");
    }
    try {
      localStorage.setItem(KEY, dark ? "1" : "0");
    } catch {}
    return () => root.classList.remove("portal-dark", "dark");
  }, [dark]);

  return { dark, toggle: () => setDark((v) => !v) };
}

export const PORTAL_LIGHT = {
  bg: "#F5F0EC",
  bgCard: "#FAFAF9",
  bgCardAlt: "#FFFCF5",
  text: "#1A1410",
  textMuted: "#7A6E68",
  label: "#A89E98",
  border: "#EDE8E3",
  borderCard: "#EDE8E3",
  navBg: "rgba(255,255,255,0.85)",
  navBorder: "rgba(214,207,200,0.7)",
  headerBg: "rgba(245,240,236,0.94)",
};

export const PORTAL_DARK = {
  bg: "#1A1614",
  bgCard: "#242020",
  bgCardAlt: "#2A2522",
  text: "#EDE8E3",
  textMuted: "#A89E98",
  label: "#7A6E68",
  border: "#3A3432",
  borderCard: "#3A3432",
  navBg: "rgba(30,26,24,0.92)",
  navBorder: "rgba(58,52,50,0.7)",
  headerBg: "rgba(26,22,20,0.94)",
};

export function usePortalColors(dark: boolean) {
  return dark ? PORTAL_DARK : PORTAL_LIGHT;
}
