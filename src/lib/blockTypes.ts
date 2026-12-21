import { Flame, Dumbbell, Zap, NotebookPen, type LucideIcon } from "lucide-react";

export type BlockTone = "warmup" | "activation" | "training" | "notes";

export interface BlockTypeMeta {
  tone: BlockTone;
  Icon: LucideIcon;
  label: string;
  // Hex tokens (for inline styles where Tailwind arbitrary values are awkward)
  bg: string;        // block container background
  accent: string;    // accent color (icon bg, badges, active counter)
  border: string;    // block border color
  // Tailwind classes derived for convenience
  shellBg: string;
  iconBg: string;
  borderClass: string;
}

const PRESETS: { match: RegExp; meta: BlockTypeMeta }[] = [
  {
    match: /(calent|warm|movil|estir|stretch)/i,
    meta: {
      tone: "warmup",
      Icon: Flame,
      label: "Calentamiento",
      bg: "#EFE0D8",
      accent: "#B57E6E",
      border: "#E0CCC2",
      shellBg: "bg-[#EFE0D8]",
      iconBg: "bg-[#B57E6E] text-white",
      borderClass: "border-[#E0CCC2]",
    },
  },
  {
    match: /(activ|pre.?entren)/i,
    meta: {
      tone: "activation",
      Icon: Zap,
      label: "Activación",
      bg: "#DCE3DC",
      accent: "#7A8F7E",
      border: "#C2CCC2",
      shellBg: "bg-[#DCE3DC]",
      iconBg: "bg-[#7A8F7E] text-white",
      borderClass: "border-[#C2CCC2]",
    },
  },
  {
    match: /(observ|nota|coach|final)/i,
    meta: {
      tone: "notes",
      Icon: NotebookPen,
      label: "Notas",
      bg: "#F0EAE5",
      accent: "#7A6E68",
      border: "#DDD3CB",
      shellBg: "bg-[#F0EAE5]",
      iconBg: "bg-[#7A6E68] text-white",
      borderClass: "border-[#DDD3CB]",
    },
  },
];

const DEFAULT_META: BlockTypeMeta = {
  tone: "training",
  Icon: Dumbbell,
  label: "Entrenamiento",
  bg: "#E5CFD2",
  accent: "#B5838D",
  border: "#D4B8BC",
  shellBg: "bg-[#E5CFD2]",
  iconBg: "bg-[#B5838D] text-white",
  borderClass: "border-[#D4B8BC]",
};

export function getBlockMeta(blockName: string): BlockTypeMeta {
  for (const p of PRESETS) {
    if (p.match.test(blockName)) return p.meta;
  }
  return DEFAULT_META;
}
