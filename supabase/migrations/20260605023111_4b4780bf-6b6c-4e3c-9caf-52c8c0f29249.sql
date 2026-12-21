CREATE OR REPLACE FUNCTION public.get_exercise_history_by_token(
  _token text,
  _item_id uuid,
  _limit integer DEFAULT 30
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tok record;
  _ref_exercise_id uuid;
  _ref_name text;
  _sessions jsonb;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN NULL; END IF;

  IF _limit IS NULL OR _limit < 1 THEN _limit := 30; END IF;
  IF _limit > 200 THEN _limit := 200; END IF;

  SELECT pi.exercise_id,
         COALESCE(NULLIF(trim(pi.exercise_name), ''),
                  (SELECT e.name FROM public.exercises e WHERE e.id = pi.exercise_id))
    INTO _ref_exercise_id, _ref_name
  FROM public.program_items pi
  JOIN public.program_blocks pb ON pb.id = pi.block_id
  JOIN public.workout_programs wp ON wp.id = pb.program_id
  WHERE pi.id = _item_id
    AND wp.user_id = _tok.user_id
    AND wp.client_id = _tok.client_id
  LIMIT 1;

  IF _ref_exercise_id IS NULL AND _ref_name IS NULL THEN
    RETURN jsonb_build_object('sessions', '[]'::jsonb, 'exercise_name', NULL);
  END IF;

  WITH matching_items AS (
    SELECT pi.id
    FROM public.program_items pi
    JOIN public.program_blocks pb ON pb.id = pi.block_id
    JOIN public.workout_programs wp ON wp.id = pb.program_id
    WHERE wp.user_id = _tok.user_id
      AND wp.client_id = _tok.client_id
      AND (
        (_ref_exercise_id IS NOT NULL AND pi.exercise_id = _ref_exercise_id)
        OR (_ref_name IS NOT NULL
            AND lower(trim(COALESCE(
              NULLIF(trim(pi.exercise_name), ''),
              (SELECT e.name FROM public.exercises e WHERE e.id = pi.exercise_id)
            ))) = lower(trim(_ref_name)))
      )
  ),
  logs AS (
    SELECT l.logged_at::date AS day,
           l.set_number,
           l.weight_kg,
           l.reps,
           l.notes,
           l.logged_at,
           ROW_NUMBER() OVER (
             PARTITION BY l.logged_at::date, l.set_number
             ORDER BY l.logged_at DESC, l.id DESC
           ) AS rn
    FROM public.exercise_set_logs l
    WHERE l.user_id = _tok.user_id
      AND l.client_id = _tok.client_id
      AND l.item_id IN (SELECT id FROM matching_items)
  ),
  dedup AS (
    SELECT day, set_number, weight_kg, reps, notes
    FROM logs WHERE rn = 1
  ),
  grouped AS (
    SELECT day,
           jsonb_agg(jsonb_build_object(
             'set_number', set_number,
             'weight_kg', weight_kg,
             'reps', reps,
             'notes', notes
           ) ORDER BY set_number) AS sets,
           MAX(weight_kg) AS top_weight,
           SUM(CASE WHEN weight_kg IS NOT NULL OR reps IS NOT NULL THEN 1 ELSE 0 END) AS filled_count
    FROM dedup
    GROUP BY day
    ORDER BY day DESC
    LIMIT _limit
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'date', day,
    'sets', sets,
    'top_weight', top_weight,
    'filled_count', filled_count
  ) ORDER BY day DESC), '[]'::jsonb)
  INTO _sessions
  FROM grouped;

  RETURN jsonb_build_object(
    'exercise_name', _ref_name,
    'sessions', COALESCE(_sessions, '[]'::jsonb)
  );
END $$;