
-- TIMESTAMP TRIGGER FUNCTION
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- BRAND SETTINGS
CREATE TABLE public.brand_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_name TEXT NOT NULL DEFAULT 'Julieta Vigano Studio',
  subtitle TEXT DEFAULT 'Coaching OS',
  logo_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#b5735a',
  secondary_color TEXT NOT NULL DEFAULT '#c5cda5',
  background_color TEXT,
  text_color TEXT,
  footer_text TEXT NOT NULL DEFAULT 'Diseñado con ♥ por Julieta Vigano Studio',
  show_logo_pdf BOOLEAN DEFAULT true,
  show_subtitle_pdf BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);
ALTER TABLE public.brand_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own brand" ON public.brand_settings FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_brand_settings_ts BEFORE UPDATE ON public.brand_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- CLIENTS
CREATE TABLE public.clients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  goal TEXT NOT NULL DEFAULT '',
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own clients" ON public.clients FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_clients_ts BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- EXERCISES
CREATE TABLE public.exercises (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  muscle_group TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  description TEXT,
  youtube_url TEXT,
  thumbnail_url TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own exercises" ON public.exercises FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_exercises_ts BEFORE UPDATE ON public.exercises FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- WORKOUT TEMPLATES
CREATE TABLE public.workout_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  objective TEXT,
  category TEXT NOT NULL DEFAULT '',
  level TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  visible_columns TEXT[] DEFAULT ARRAY['sets','reps','rest','rpe','rir','notes'],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.workout_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own templates" ON public.workout_templates FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_templates_ts BEFORE UPDATE ON public.workout_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- TEMPLATE BLOCKS
CREATE TABLE public.template_blocks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID NOT NULL REFERENCES public.workout_templates(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.template_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own template blocks" ON public.template_blocks FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workout_templates t WHERE t.id = template_id AND t.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workout_templates t WHERE t.id = template_id AND t.user_id = auth.uid()));

-- TEMPLATE ITEMS
CREATE TABLE public.template_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  block_id UUID NOT NULL REFERENCES public.template_blocks(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL DEFAULT 'exercise' CHECK (item_type IN ('exercise', 'text')),
  exercise_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
  exercise_name TEXT,
  youtube_url TEXT,
  sets TEXT DEFAULT '',
  reps TEXT DEFAULT '',
  rest TEXT DEFAULT '',
  rir TEXT,
  rpe TEXT,
  tempo TEXT,
  notes TEXT,
  text_content TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.template_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own template items" ON public.template_items FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.template_blocks b
    JOIN public.workout_templates t ON t.id = b.template_id
    WHERE b.id = block_id AND t.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.template_blocks b
    JOIN public.workout_templates t ON t.id = b.template_id
    WHERE b.id = block_id AND t.user_id = auth.uid()
  ));

-- WORKOUT PROGRAMS (routines)
CREATE TABLE public.workout_programs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.workout_templates(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  objective TEXT,
  notes TEXT,
  date TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  is_latest BOOLEAN NOT NULL DEFAULT true,
  visible_columns TEXT[] DEFAULT ARRAY['sets','reps','rest','rpe','rir','notes'],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.workout_programs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own programs" ON public.workout_programs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_programs_ts BEFORE UPDATE ON public.workout_programs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- PROGRAM BLOCKS
CREATE TABLE public.program_blocks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  program_id UUID NOT NULL REFERENCES public.workout_programs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.program_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own program blocks" ON public.program_blocks FOR ALL
  USING (EXISTS (SELECT 1 FROM public.workout_programs p WHERE p.id = program_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.workout_programs p WHERE p.id = program_id AND p.user_id = auth.uid()));

-- PROGRAM ITEMS
CREATE TABLE public.program_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  block_id UUID NOT NULL REFERENCES public.program_blocks(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL DEFAULT 'exercise' CHECK (item_type IN ('exercise', 'text')),
  exercise_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
  exercise_name TEXT,
  youtube_url TEXT,
  sets TEXT DEFAULT '',
  reps TEXT DEFAULT '',
  rest TEXT DEFAULT '',
  rir TEXT,
  rpe TEXT,
  tempo TEXT,
  notes TEXT,
  text_content TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.program_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own program items" ON public.program_items FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.program_blocks b
    JOIN public.workout_programs p ON p.id = b.program_id
    WHERE b.id = block_id AND p.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.program_blocks b
    JOIN public.workout_programs p ON p.id = b.program_id
    WHERE b.id = block_id AND p.user_id = auth.uid()
  ));

-- PDF EXPORTS LOG
CREATE TABLE public.pdf_exports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  program_id UUID REFERENCES public.workout_programs(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  file_url TEXT,
  file_name TEXT NOT NULL,
  exported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.pdf_exports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own pdf exports" ON public.pdf_exports FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- STORAGE BUCKETS
INSERT INTO storage.buckets (id, name, public) VALUES ('logos', 'logos', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('pdfs', 'pdfs', false);

CREATE POLICY "Logos publicly readable" ON storage.objects FOR SELECT USING (bucket_id = 'logos');
CREATE POLICY "Auth users upload logos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'logos' AND auth.uid() IS NOT NULL);
CREATE POLICY "Auth users update logos" ON storage.objects FOR UPDATE USING (bucket_id = 'logos' AND auth.uid() IS NOT NULL);
CREATE POLICY "Auth users delete logos" ON storage.objects FOR DELETE USING (bucket_id = 'logos' AND auth.uid() IS NOT NULL);
CREATE POLICY "Auth users manage pdfs" ON storage.objects FOR ALL USING (bucket_id = 'pdfs' AND auth.uid() IS NOT NULL) WITH CHECK (bucket_id = 'pdfs' AND auth.uid() IS NOT NULL);
