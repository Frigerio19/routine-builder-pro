-- Tabla para registro de sets reales por ejercicio (peso + reps que hizo el cliente)
CREATE TABLE public.exercise_set_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  client_id uuid NOT NULL,
  program_id uuid NOT NULL,
  block_id uuid NOT NULL,
  item_id uuid NOT NULL,
  session_id uuid,
  set_number int NOT NULL,
  weight_kg numeric,
  reps int,
  notes text,
  logged_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (item_id, set_number, logged_at)
);

CREATE INDEX idx_set_logs_user_client ON public.exercise_set_logs (user_id, client_id, logged_at DESC);
CREATE INDEX idx_set_logs_item ON public.exercise_set_logs (item_id, logged_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exercise_set_logs TO authenticated;
GRANT ALL ON public.exercise_set_logs TO service_role;

ALTER TABLE public.exercise_set_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coach manages own set logs"
ON public.exercise_set_logs
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- RPC: registrar/actualizar un set por token (upsert por item_id + set_number + fecha del día)
CREATE OR REPLACE FUNCTION public.log_set_by_token(
  _token text,
  _item_id uuid,
  _set_number int,
  _weight_kg numeric,
  _reps int,
  _notes text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _tok record;
  _block_id uuid;
  _program_id uuid;
  _existing_id uuid;
  _new_id uuid;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN jsonb_build_object('error', 'invalid_token'); END IF;

  IF _weight_kg IS NOT NULL AND (_weight_kg < 0 OR _weight_kg > 1000) THEN
    RETURN jsonb_build_object('error', 'invalid_weight');
  END IF;
  IF _reps IS NOT NULL AND (_reps < 0 OR _reps > 999) THEN
    RETURN jsonb_build_object('error', 'invalid_reps');
  END IF;
  IF _set_number < 1 OR _set_number > 50 THEN
    RETURN jsonb_build_object('error', 'invalid_set_number');
  END IF;

  -- Validar pertenencia del item al cliente vía latest program
  SELECT pi.block_id, wp.id INTO _block_id, _program_id
  FROM public.program_items pi
  JOIN public.program_blocks pb ON pb.id = pi.block_id
  JOIN public.workout_programs wp ON wp.id = pb.program_id
  WHERE pi.id = _item_id
    AND wp.user_id = _tok.user_id
    AND wp.client_id = _tok.client_id
    AND wp.is_latest = true
  LIMIT 1;
  IF _block_id IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_item');
  END IF;

  -- Buscar log existente del MISMO día para este item+set
  SELECT id INTO _existing_id
  FROM public.exercise_set_logs
  WHERE item_id = _item_id
    AND set_number = _set_number
    AND client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND logged_at::date = CURRENT_DATE
  ORDER BY logged_at DESC LIMIT 1;

  IF _existing_id IS NOT NULL THEN
    UPDATE public.exercise_set_logs
    SET weight_kg = _weight_kg,
        reps = _reps,
        notes = NULLIF(trim(_notes), ''),
        updated_at = now()
    WHERE id = _existing_id;
    RETURN jsonb_build_object('ok', true, 'id', _existing_id, 'updated', true);
  END IF;

  INSERT INTO public.exercise_set_logs
    (user_id, client_id, program_id, block_id, item_id, set_number, weight_kg, reps, notes)
  VALUES
    (_tok.user_id, _tok.client_id, _program_id, _block_id, _item_id, _set_number, _weight_kg, _reps, NULLIF(trim(_notes), ''))
  RETURNING id INTO _new_id;

  RETURN jsonb_build_object('ok', true, 'id', _new_id, 'updated', false);
END $$;

-- RPC: borrar un set del día
CREATE OR REPLACE FUNCTION public.delete_set_by_token(
  _token text,
  _item_id uuid,
  _set_number int
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _tok record; _count int;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN jsonb_build_object('error', 'invalid_token'); END IF;

  DELETE FROM public.exercise_set_logs
  WHERE item_id = _item_id
    AND set_number = _set_number
    AND client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND logged_at::date = CURRENT_DATE;
  GET DIAGNOSTICS _count = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'deleted', _count);
END $$;

-- RPC: leer logs del día actual + "última vez" (último día distinto al de hoy) para una lista de items
CREATE OR REPLACE FUNCTION public.get_set_logs_by_token(
  _token text,
  _item_ids uuid[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _tok record;
  _today jsonb;
  _last jsonb;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN NULL; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id, 'item_id', item_id, 'set_number', set_number,
    'weight_kg', weight_kg, 'reps', reps, 'notes', notes,
    'logged_at', logged_at
  )), '[]'::jsonb) INTO _today
  FROM public.exercise_set_logs
  WHERE client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND item_id = ANY(_item_ids)
    AND logged_at::date = CURRENT_DATE;

  -- Última fecha previa por item
  WITH last_dates AS (
    SELECT item_id, MAX(logged_at::date) AS d
    FROM public.exercise_set_logs
    WHERE client_id = _tok.client_id
      AND user_id = _tok.user_id
      AND item_id = ANY(_item_ids)
      AND logged_at::date < CURRENT_DATE
    GROUP BY item_id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'item_id', l.item_id, 'set_number', l.set_number,
    'weight_kg', l.weight_kg, 'reps', l.reps,
    'date', l.logged_at::date
  )), '[]'::jsonb) INTO _last
  FROM public.exercise_set_logs l
  JOIN last_dates ld ON ld.item_id = l.item_id AND ld.d = l.logged_at::date
  WHERE l.client_id = _tok.client_id AND l.user_id = _tok.user_id;

  RETURN jsonb_build_object('today', _today, 'last', _last);
END $$;

-- RPC: leer logs (para el coach) por cliente, con rango
CREATE OR REPLACE FUNCTION public.get_set_logs_for_coach(
  _client_id uuid,
  _days_back int DEFAULT 60
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RETURN NULL; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', id, 'item_id', item_id, 'block_id', block_id, 'program_id', program_id,
      'set_number', set_number, 'weight_kg', weight_kg, 'reps', reps,
      'notes', notes, 'logged_at', logged_at
    ) ORDER BY logged_at DESC), '[]'::jsonb)
    FROM public.exercise_set_logs
    WHERE user_id = _uid AND client_id = _client_id
      AND logged_at >= now() - (_days_back || ' days')::interval
  );
END $$;