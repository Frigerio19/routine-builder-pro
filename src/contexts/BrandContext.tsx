import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { getBrandSettings } from "@/lib/store";
import { setDueSoonDays } from "@/lib/subscriptions";
import { BrandSettings, DEFAULT_MUSCLE_GROUPS, DEFAULT_EXERCISE_CATEGORIES } from "@/types";
import { useAuth } from "@/contexts/AuthContext";

interface BrandContextValue {
  brand: BrandSettings;
  muscleGroups: string[];
  exerciseCategories: string[];
  refresh: () => Promise<void>;
}

const BrandContext = createContext<BrandContextValue | null>(null);

const DEFAULT_BRAND: BrandSettings = {
  brand_name: "Julieta Vigano Studio",
  subtitle: "Coaching OS",
  primary_color: "#B5838D",
  secondary_color: "#C4A0B0",
  footer_text: "Diseñado con ♥ por Julieta Vigano Studio",
  show_logo_pdf: true,
  show_subtitle_pdf: true,
};

function hexToHsl(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return "";
  let r = parseInt(result[1], 16) / 255;
  let g = parseInt(result[2], 16) / 255;
  let b = parseInt(result[3], 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function applyBrandColors(brand: BrandSettings) {
  const root = document.documentElement;
  if (brand.primary_color) {
    const hsl = hexToHsl(brand.primary_color);
    if (hsl) {
      root.style.setProperty("--primary", hsl);
      root.style.setProperty("--ring", hsl);
      root.style.setProperty("--sidebar-primary", hsl);
      root.style.setProperty("--sidebar-ring", hsl);
    }
  }
  if (brand.secondary_color) {
    const hsl = hexToHsl(brand.secondary_color);
    if (hsl) {
      root.style.setProperty("--accent", hsl);
    }
  }
}

export function BrandProvider({ children }: { children: ReactNode }) {
  const [brand, setBrand] = useState<BrandSettings>(DEFAULT_BRAND);
  const { user } = useAuth();

  const refresh = useCallback(async () => {
    const updated = await getBrandSettings();
    setDueSoonDays(updated.due_soon_days);
    setBrand(updated);
    applyBrandColors(updated);
  }, []);

  useEffect(() => {
    if (user) {
      refresh();
    }
  }, [user, refresh]);

  useEffect(() => {
    applyBrandColors(brand);
  }, [brand]);

  const muscleGroups = brand.muscle_groups?.length ? brand.muscle_groups : DEFAULT_MUSCLE_GROUPS;
  const exerciseCategories = brand.exercise_categories?.length ? brand.exercise_categories : DEFAULT_EXERCISE_CATEGORIES;

  return (
    <BrandContext.Provider value={{ brand, muscleGroups, exerciseCategories, refresh }}>
      {children}
    </BrandContext.Provider>
  );
}

export function useBrand() {
  const ctx = useContext(BrandContext);
  if (!ctx) throw new Error("useBrand must be used within BrandProvider");
  return ctx;
}
