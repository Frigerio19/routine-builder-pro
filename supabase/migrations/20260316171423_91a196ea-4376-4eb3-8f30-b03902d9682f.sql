
ALTER TABLE public.program_items ADD COLUMN IF NOT EXISTS superset_group_id text DEFAULT NULL;
ALTER TABLE public.template_items ADD COLUMN IF NOT EXISTS superset_group_id text DEFAULT NULL;
