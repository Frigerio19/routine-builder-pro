ALTER TABLE public.exercise_set_logs ADD COLUMN IF NOT EXISTS exercise_id uuid;
ALTER TABLE public.exercise_set_logs ADD COLUMN IF NOT EXISTS exercise_name text;

UPDATE public.exercise_set_logs l
SET exercise_id = pi.exercise_id,
    exercise_name = COALESCE(NULLIF(trim(pi.exercise_name), ''), e.name)
FROM public.program_items pi
LEFT JOIN public.exercises e ON e.id = pi.exercise_id
WHERE pi.id = l.item_id AND l.exercise_name IS NULL AND l.exercise_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_exercise_set_logs_client_exercise
  ON public.exercise_set_logs (client_id, exercise_id);

CREATE OR REPLACE FUNCTION public.log_set_by_token(_token text, _item_id uuid, _set_number integer, _weight_kg numeric, _reps integer, _notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _tok record;
  _block_id uuid;
  _program_id uuid;
  _ex_id uuid;
  _ex_name text;
  _existing_id uuid;
  _new_id uuid;
  _d date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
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

  SELECT pi.block_id, wp.id, pi.exercise_id,
         COALESCE(NULLIF(trim(pi.exercise_name), ''),
                  (SELECT e.name FROM public.exercises e WHERE e.id = pi.exercise_id))
    INTO _block_id, _program_id, _ex_id, _ex_name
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

  SELECT id INTO _existing_id
  FROM public.exercise_set_logs
  WHERE item_id = _item_id
    AND set_number = _set_number
    AND client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND (logged_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date = _d
  ORDER BY logged_at DESC LIMIT 1;

  IF _existing_id IS NOT NULL THEN
    UPDATE public.exercise_set_logs
    SET weight_kg = _weight_kg,
        reps = _reps,
        notes = NULLIF(trim(_notes), ''),
        exercise_id = _ex_id,
        exercise_name = _ex_name,
        updated_at = now()
    WHERE id = _existing_id;
    RETURN jsonb_build_object('ok', true, 'id', _existing_id, 'updated', true);
  END IF;

  INSERT INTO public.exercise_set_logs
    (user_id, client_id, program_id, block_id, item_id, set_number, weight_kg, reps, notes, exercise_id, exercise_name)
  VALUES
    (_tok.user_id, _tok.client_id, _program_id, _block_id, _item_id, _set_number, _weight_kg, _reps, NULLIF(trim(_notes), ''), _ex_id, _ex_name)
  RETURNING id INTO _new_id;

  RETURN jsonb_build_object('ok', true, 'id', _new_id, 'updated', false);
END $function$;

CREATE OR REPLACE FUNCTION public.get_set_logs_by_token(_token text, _item_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _tok record;
  _today jsonb;
  _last jsonb;
  _best jsonb;
  _d date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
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
    AND (logged_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date = _d;

  WITH req AS (
    SELECT pi.id AS item_id, pi.exercise_id,
           lower(trim(COALESCE(NULLIF(trim(pi.exercise_name), ''), e.name))) AS ex_name
    FROM public.program_items pi
    JOIN public.program_blocks pb ON pb.id = pi.block_id
    JOIN public.workout_programs wp ON wp.id = pb.program_id
    LEFT JOIN public.exercises e ON e.id = pi.exercise_id
    WHERE pi.id = ANY(_item_ids)
      AND wp.user_id = _tok.user_id
      AND wp.client_id = _tok.client_id
  ),
  hist AS (
    SELECT r.item_id, (l.item_id = r.item_id) AS own,
           l.set_number, l.weight_kg, l.reps, l.logged_at,
           (l.logged_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS day
    FROM req r
    JOIN public.exercise_set_logs l
      ON l.user_id = _tok.user_id
     AND l.client_id = _tok.client_id
     AND (l.item_id = r.item_id
          OR (r.exercise_id IS NOT NULL AND l.exercise_id = r.exercise_id)
          OR (r.ex_name IS NOT NULL AND lower(trim(l.exercise_name)) = r.ex_name))
    WHERE (l.logged_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date < _d
      AND (l.weight_kg IS NOT NULL OR l.reps IS NOT NULL)
  ),
  last_day AS (
    SELECT item_id,
           bool_or(own) AS has_own,
           COALESCE(MAX(day) FILTER (WHERE own), MAX(day)) AS d
    FROM hist GROUP BY item_id
  ),
  last_rows AS (
    SELECT DISTINCT ON (h.item_id, h.set_number)
           h.item_id, h.set_number, h.weight_kg, h.reps, h.day
    FROM hist h
    JOIN last_day ld ON ld.item_id = h.item_id AND ld.d = h.day
    WHERE (NOT ld.has_own OR h.own)
    ORDER BY h.item_id, h.set_number, h.logged_at DESC
  ),
  best_rows AS (
    SELECT DISTINCT ON (item_id) item_id, weight_kg, reps, day
    FROM hist
    WHERE weight_kg IS NOT NULL
    ORDER BY item_id, weight_kg DESC, reps DESC NULLS LAST, day DESC
  )
  SELECT
    (SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'item_id', item_id, 'set_number', set_number,
        'weight_kg', weight_kg, 'reps', reps, 'date', day)), '[]'::jsonb) FROM last_rows),
    (SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'item_id', item_id, 'weight_kg', weight_kg, 'reps', reps, 'date', day)), '[]'::jsonb) FROM best_rows)
  INTO _last, _best;

  RETURN jsonb_build_object('today', _today, 'last', _last, 'best', _best);
END $function$;

CREATE OR REPLACE FUNCTION public.get_exercise_history_by_token(_token text, _item_id uuid, _limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _tok record;
  _ref_exercise_id uuid;
  _ref_name text;
  _found boolean := false;
  _sessions jsonb;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN NULL; END IF;

  IF _limit IS NULL OR _limit < 1 THEN _limit := 30; END IF;
  IF _limit > 200 THEN _limit := 200; END IF;

  SELECT true, pi.exercise_id,
         COALESCE(NULLIF(trim(pi.exercise_name), ''),
                  (SELECT e.name FROM public.exercises e WHERE e.id = pi.exercise_id))
    INTO _found, _ref_exercise_id, _ref_name
  FROM public.program_items pi
  JOIN public.program_blocks pb ON pb.id = pi.block_id
  JOIN public.workout_programs wp ON wp.id = pb.program_id
  WHERE pi.id = _item_id
    AND wp.user_id = _tok.user_id
    AND wp.client_id = _tok.client_id
  LIMIT 1;

  IF NOT COALESCE(_found, false) THEN
    RETURN jsonb_build_object('sessions', '[]'::jsonb, 'exercise_name', NULL);
  END IF;

  WITH logs AS (
    SELECT (l.logged_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS day,
           l.set_number, l.weight_kg, l.reps, l.notes,
           ROW_NUMBER() OVER (
             PARTITION BY (l.logged_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, l.set_number
             ORDER BY (l.item_id = _item_id) DESC, l.logged_at DESC, l.id DESC
           ) AS rn
    FROM public.exercise_set_logs l
    WHERE l.user_id = _tok.user_id
      AND l.client_id = _tok.client_id
      AND (l.weight_kg IS NOT NULL OR l.reps IS NOT NULL)
      AND (l.item_id = _item_id
           OR (_ref_exercise_id IS NOT NULL AND l.exercise_id = _ref_exercise_id)
           OR (_ref_name IS NOT NULL AND lower(trim(l.exercise_name)) = lower(trim(_ref_name))))
  ),
  grouped AS (
    SELECT day,
           jsonb_agg(jsonb_build_object(
             'set_number', set_number, 'weight_kg', weight_kg,
             'reps', reps, 'notes', notes) ORDER BY set_number) AS sets,
           MAX(weight_kg) AS top_weight,
           COUNT(*) AS filled_count
    FROM logs WHERE rn = 1
    GROUP BY day
    ORDER BY day DESC
    LIMIT _limit
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'date', day, 'sets', sets, 'top_weight', top_weight, 'filled_count', filled_count
  ) ORDER BY day DESC), '[]'::jsonb)
  INTO _sessions
  FROM grouped;

  RETURN jsonb_build_object('exercise_name', _ref_name, 'sessions', COALESCE(_sessions, '[]'::jsonb));
END $function$;