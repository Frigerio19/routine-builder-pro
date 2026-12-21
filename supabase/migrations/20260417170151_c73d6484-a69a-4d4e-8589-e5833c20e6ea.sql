-- 1. Tabla de progreso
CREATE TABLE public.client_progress (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  client_id UUID NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  weight_kg NUMERIC(5,2),
  notes TEXT,
  photo_paths TEXT[] DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_client_progress_client_date ON public.client_progress(client_id, date DESC);

ALTER TABLE public.client_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coach manages own client progress"
ON public.client_progress
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_client_progress_updated_at
BEFORE UPDATE ON public.client_progress
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Bucket privado de fotos
INSERT INTO storage.buckets (id, name, public)
VALUES ('progress-photos', 'progress-photos', false)
ON CONFLICT (id) DO NOTHING;

-- Coach (autenticado) ve y gestiona archivos de sus clientes
-- La estructura de path será: {user_id}/{client_id}/{filename}
CREATE POLICY "Coach reads own progress photos"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'progress-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Coach uploads own progress photos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'progress-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Coach deletes own progress photos"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'progress-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- 3. RPC: leer progreso por token (alumno)
CREATE OR REPLACE FUNCTION public.get_progress_by_token(_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _token_row record;
  _result jsonb;
BEGIN
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;

  IF _token_row IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', cp.id,
      'date', cp.date,
      'weight_kg', cp.weight_kg,
      'notes', cp.notes,
      'photo_paths', cp.photo_paths,
      'created_at', cp.created_at
    ) ORDER BY cp.date DESC, cp.created_at DESC
  ), '[]'::jsonb)
  INTO _result
  FROM public.client_progress cp
  WHERE cp.client_id = _token_row.client_id
    AND cp.user_id = _token_row.user_id;

  RETURN _result;
END;
$$;

-- 4. RPC: insertar progreso por token (alumno)
CREATE OR REPLACE FUNCTION public.insert_progress_by_token(
  _token TEXT,
  _weight_kg NUMERIC,
  _notes TEXT,
  _photo_paths TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _token_row record;
  _new_id uuid;
BEGIN
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;

  IF _token_row IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_token');
  END IF;

  -- Validaciones básicas
  IF _weight_kg IS NOT NULL AND (_weight_kg <= 0 OR _weight_kg > 500) THEN
    RETURN jsonb_build_object('error', 'invalid_weight');
  END IF;

  INSERT INTO public.client_progress (user_id, client_id, weight_kg, notes, photo_paths)
  VALUES (
    _token_row.user_id,
    _token_row.client_id,
    _weight_kg,
    NULLIF(trim(_notes), ''),
    COALESCE(_photo_paths, ARRAY[]::text[])
  )
  RETURNING id INTO _new_id;

  RETURN jsonb_build_object('id', _new_id);
END;
$$;

-- 5. RPC: obtener URL firmada para upload (alumno)
-- Devuelve el path donde el alumno debe subir; el upload real va por edge function
-- porque storage.objects no permite policy basada en token.
-- (La edge function lo manejará usando service role)