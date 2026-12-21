export interface Client {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  goal: string;
  notes?: string;
  status: 'active' | 'inactive' | 'suspended';
  created_at: string;
  /** Fecha base (YYYY-MM-DD) desde la que se calcula el ciclo de checks (cada 14 días). */
  check_start_date?: string | null;
}

export interface Exercise {
  id: string;
  name: string;
  muscle_group: string;
  category: string;
  description?: string;
  youtube_url?: string;
  thumbnail_url?: string;
  status: 'active' | 'inactive';
}

export type ColumnKey = 'sets' | 'reps' | 'rest' | 'rpe' | 'notes';

export const ALL_COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: 'sets', label: 'Sets' },
  { key: 'reps', label: 'Reps' },
  { key: 'rest', label: 'Pausa' },
  { key: 'rpe', label: 'Intensidad' },
  { key: 'notes', label: 'Notas' },
];

export const DEFAULT_VISIBLE_COLUMNS: ColumnKey[] = ['sets', 'reps', 'rest', 'rpe', 'notes'];

export const INTENSITY_OPTIONS = [
  { value: 'Muy suave', label: 'Muy suave' },
  { value: 'Moderado', label: 'Moderado' },
  { value: 'Difícil', label: 'Difícil' },
  { value: 'Duro', label: 'Duro' },
] as const;

export interface WorkoutProgram {
  id: string;
  client_id: string;
  name: string;
  objective?: string;
  notes?: string;
  cover_text?: string;
  date: string;
  version: number;
  is_latest: boolean;
  created_at: string;
  updated_at?: string;
  blocks: WorkoutBlock[];
  visible_columns?: ColumnKey[];
}

export interface WorkoutBlock {
  id: string;
  program_id: string;
  name: string;
  notes?: string;
  order_index: number;
  block_type?: 'regular' | 'day';
  items: WorkoutItem[];
}

export interface WorkoutItem {
  id: string;
  block_id: string;
  item_type: 'exercise' | 'text';
  exercise_id: string;
  exercise_name?: string;
  youtube_url?: string;
  sets: string;
  reps: string;
  rest: string;
  rir?: string;
  rpe?: string;
  tempo?: string;
  notes?: string;
  text_content?: string;
  order_index: number;
  superset_group_id?: string;
}

export const TEMPLATE_CATEGORIES = [
  'Hipertrofia', 'Fuerza', 'Resistencia', 'Glúteos', 'Full Body', 'Rehabilitación', 'Cardio', 'Movilidad'
] as const;

export interface WorkoutTemplate {
  id: string;
  name: string;
  objective?: string;
  category: string;
  level?: string;
  notes?: string;
  status: 'active' | 'archived';
  created_at: string;
  blocks: WorkoutBlock[];
  visible_columns?: ColumnKey[];
}

export interface BrandSettings {
  logo_url?: string;
  brand_name: string;
  subtitle?: string;
  primary_color: string;
  secondary_color: string;
  background_color?: string;
  text_color?: string;
  footer_text: string;
  show_logo_pdf?: boolean;
  show_subtitle_pdf?: boolean;
  cover_subtitle?: string;
  website_url?: string;
  muscle_groups?: string[];
  exercise_categories?: string[];
  payment_instructions?: string;
  /** Días o menos para "Por vencer". */
  due_soon_days?: number;
  /** Planes/servicios con precio para elegir al configurar una asesoría. */
  service_plans?: { id: string; name: string; cycle_unit: "month" | "day"; cycle_count: number; amount: number | null }[];
  beta_features?: {
    membership_card?: {
      enabled?: boolean;
      beta_client_names?: string[];
    };
    set_logging?: {
      enabled?: boolean;
      beta_client_names?: string[];
    };
  };
}


export const DEFAULT_MUSCLE_GROUPS = [
  'Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps',
  'Cuádriceps', 'Isquiotibiales', 'Glúteos', 'Core', 'Pantorrillas', 'Full Body'
];

export const DEFAULT_EXERCISE_CATEGORIES = [
  'Fuerza', 'Cardio', 'Movilidad', 'Activación', 'Estiramiento', 'Pliometría'
];

export const BLOCK_PRESETS = [
  'Calentamiento', 'Activación', 'Entrenamiento principal',
  'Accesorios', 'Post-entrenamiento', 'Observaciones finales'
] as const;

// ── Superset helpers ──
export function getItemNumbering(items: WorkoutItem[]): Map<string, string> {
  const numbering = new Map<string, string>();
  let exerciseNum = 0;
  const processedGroups = new Set<string>();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.item_type !== 'exercise') continue;

    if (item.superset_group_id && !processedGroups.has(item.superset_group_id)) {
      processedGroups.add(item.superset_group_id);
      exerciseNum++;
      // Find all items in this superset group
      const groupItems = items.filter(it => it.superset_group_id === item.superset_group_id);
      groupItems.forEach((gi, idx) => {
        const letter = String.fromCharCode(65 + idx); // A, B, C...
        numbering.set(gi.id, `${exerciseNum}${letter}`);
      });
    } else if (!item.superset_group_id) {
      exerciseNum++;
      numbering.set(item.id, `${exerciseNum}`);
    }
  }

  return numbering;
}
