-- ============================================================
-- 1. Tabla de tokens de acceso para clientes
-- ============================================================
CREATE TABLE public.client_access_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  user_id uuid NOT NULL,
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  last_accessed_at timestamptz
);

CREATE INDEX idx_client_access_tokens_token ON public.client_access_tokens(token) WHERE revoked_at IS NULL;
CREATE INDEX idx_client_access_tokens_client ON public.client_access_tokens(client_id);

ALTER TABLE public.client_access_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coach manages own access tokens"
  ON public.client_access_tokens
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- 2. Función pública: get_program_by_token
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_program_by_token(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _token_row record;
  _client_row record;
  _brand_row record;
  _program_row record;
  _result jsonb;
BEGIN
  -- Validar token
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;

  IF _token_row IS NULL THEN
    RETURN NULL;
  END IF;

  -- Actualizar last_accessed_at (best-effort)
  UPDATE public.client_access_tokens
  SET last_accessed_at = now()
  WHERE id = _token_row.id;

  -- Cliente
  SELECT id, name, goal, notes
  INTO _client_row
  FROM public.clients
  WHERE id = _token_row.client_id;

  IF _client_row IS NULL THEN
    RETURN NULL;
  END IF;

  -- Branding del coach
  SELECT *
  INTO _brand_row
  FROM public.brand_settings
  WHERE user_id = _token_row.user_id
  LIMIT 1;

  -- Programa vigente del cliente
  SELECT *
  INTO _program_row
  FROM public.workout_programs
  WHERE client_id = _token_row.client_id
    AND user_id = _token_row.user_id
    AND is_latest = true
  ORDER BY updated_at DESC
  LIMIT 1;

  IF _program_row IS NULL THEN
    RETURN jsonb_build_object(
      'client', to_jsonb(_client_row),
      'brand', to_jsonb(_brand_row),
      'program', NULL
    );
  END IF;

  -- Construir programa con bloques + items
  _result := jsonb_build_object(
    'client', to_jsonb(_client_row),
    'brand', to_jsonb(_brand_row),
    'program', to_jsonb(_program_row) || jsonb_build_object(
      'blocks', COALESCE((
        SELECT jsonb_agg(
          to_jsonb(b) || jsonb_build_object(
            'items', COALESCE((
              SELECT jsonb_agg(
                to_jsonb(i) || jsonb_build_object(
                  'resolved_youtube_url', COALESCE(
                    NULLIF(i.youtube_url, ''),
                    (SELECT e.youtube_url FROM public.exercises e WHERE e.id = i.exercise_id)
                  )
                )
                ORDER BY i.order_index
              )
              FROM public.program_items i
              WHERE i.block_id = b.id
            ), '[]'::jsonb)
          )
          ORDER BY b.order_index
        )
        FROM public.program_blocks b
        WHERE b.program_id = _program_row.id
      ), '[]'::jsonb)
    )
  );

  RETURN _result;
END;
$$;

-- Permitir que cualquiera (anon) llame a la función con un token válido
GRANT EXECUTE ON FUNCTION public.get_program_by_token(text) TO anon, authenticated;

-- ============================================================
-- 3. Realtime: replicación de cambios en programas
-- ============================================================
ALTER TABLE public.workout_programs REPLICA IDENTITY FULL;
ALTER TABLE public.program_blocks REPLICA IDENTITY FULL;
ALTER TABLE public.program_items REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'workout_programs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workout_programs;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'program_blocks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.program_blocks;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'program_items'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.program_items;
  END IF;
END $$;