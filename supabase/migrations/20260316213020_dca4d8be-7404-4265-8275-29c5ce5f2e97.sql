ALTER TABLE public.program_blocks ADD COLUMN block_type text NOT NULL DEFAULT 'regular';
ALTER TABLE public.template_blocks ADD COLUMN block_type text NOT NULL DEFAULT 'regular';