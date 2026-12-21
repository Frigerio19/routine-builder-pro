ALTER TABLE public.workout_sessions
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS duration_seconds integer,
  ADD COLUMN IF NOT EXISTS feedback text;

CREATE OR REPLACE FUNCTION public.finish_workout_by_token(_token text, _block_id uuid, _duration_seconds integer, _feedback text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _tok record;
  _program_id uuid;
  _block record;
  _current_week int;
  _completed_in_week int;
  _total_days int;
  _session_id uuid;
  _target_week int;
  _already boolean := false;
  _dur int;
  _fb text;
  _client_name text;
  _body text;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN jsonb_build_object('error', 'invalid_token'); END IF;

  SELECT pb.id, pb.name, pb.program_id, pb.block_type INTO _block
  FROM public.program_blocks pb
  JOIN public.workout_programs wp ON wp.id = pb.program_id
  WHERE pb.id = _block_id
    AND wp.user_id = _tok.user_id
    AND wp.client_id = _tok.client_id
    AND wp.is_latest = true
  LIMIT 1;
  IF _block IS NULL THEN RETURN jsonb_build_object('error', 'invalid_block'); END IF;
  IF _block.block_type <> 'day' THEN RETURN jsonb_build_object('error', 'not_a_day_block'); END IF;

  _program_id := _block.program_id;
  -- Duration: between 1 second and 6 hours, otherwise not stored.
  _dur := CASE WHEN _duration_seconds IS NULL OR _duration_seconds <= 0 THEN NULL ELSE LEAST(_duration_seconds, 21600) END;
  _fb := NULLIF(left(btrim(COALESCE(_feedback, '')), 600), '');

  SELECT COALESCE(MAX(week_number), 1) INTO _current_week
  FROM public.workout_sessions
  WHERE program_id = _program_id AND client_id = _tok.client_id AND user_id = _tok.user_id;

  SELECT COUNT(*) INTO _total_days
  FROM public.program_blocks
  WHERE program_id = _program_id AND block_type = 'day';

  SELECT id INTO _session_id
  FROM public.workout_sessions
  WHERE program_id = _program_id
    AND client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND block_id = _block_id
    AND week_number = _current_week
  LIMIT 1;

  IF _session_id IS NOT NULL THEN
    _already := true;
    _target_week := _current_week;
    UPDATE public.workout_sessions
      SET duration_seconds = COALESCE(_dur, duration_seconds),
          feedback = COALESCE(_fb, feedback),
          started_at = CASE WHEN _dur IS NOT NULL THEN now() - make_interval(secs => _dur) ELSE started_at END
      WHERE id = _session_id;
  ELSE
    SELECT COUNT(DISTINCT block_id) INTO _completed_in_week
    FROM public.workout_sessions
    WHERE program_id = _program_id
      AND client_id = _tok.client_id
      AND user_id = _tok.user_id
      AND week_number = _current_week;

    IF _total_days > 0 AND _completed_in_week >= _total_days THEN
      _target_week := _current_week + 1;
    ELSE
      _target_week := _current_week;
    END IF;

    INSERT INTO public.workout_sessions (user_id, client_id, program_id, block_id, day_name, week_number, started_at, duration_seconds, feedback)
    VALUES (_tok.user_id, _tok.client_id, _program_id, _block_id, _block.name, _target_week,
            CASE WHEN _dur IS NOT NULL THEN now() - make_interval(secs => _dur) END, _dur, _fb)
    RETURNING id INTO _session_id;
  END IF;

  -- Tell the coach: informational, so it is stored as already resolved.
  SELECT name INTO _client_name FROM public.clients WHERE id = _tok.client_id;
  _body := _block.name
    || CASE WHEN _dur IS NOT NULL THEN ' · ' || GREATEST(1, round(_dur / 60.0))::int || ' min' ELSE '' END
    || CASE WHEN _fb IS NOT NULL THEN ' · «' || _fb || '»' ELSE '' END;
  INSERT INTO public.coach_alerts (user_id, client_id, event_key, kind, title, body, resolved_at)
  VALUES (_tok.user_id, _tok.client_id, 'workout:' || _session_id, 'routine_completed',
          'Entrenamiento completado · ' || COALESCE(_client_name, 'Alumna'), _body, now())
  ON CONFLICT (user_id, event_key) DO UPDATE SET body = EXCLUDED.body, read_at = NULL, occurred_at = now();

  RETURN jsonb_build_object('ok', true, 'id', _session_id, 'week', _target_week, 'already', _already, 'duration_seconds', _dur);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.finish_workout_by_token(text, uuid, integer, text) TO anon, authenticated;