
CREATE TABLE IF NOT EXISTS public.workout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  client_id uuid NOT NULL,
  program_id uuid NOT NULL,
  block_id uuid NOT NULL,
  day_name text,
  week_number int NOT NULL DEFAULT 1,
  completed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workout_sessions_client_program_idx
  ON public.workout_sessions (client_id, program_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS workout_sessions_program_block_idx
  ON public.workout_sessions (program_id, block_id);

ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coach manages own client sessions" ON public.workout_sessions;
CREATE POLICY "Coach manages own client sessions"
  ON public.workout_sessions
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ─── RPC: get sessions by token ───
CREATE OR REPLACE FUNCTION public.get_sessions_by_token(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tok record;
  _program_id uuid;
  _result jsonb;
  _day_blocks jsonb;
  _current_week int;
  _completed_this_week jsonb;
  _last_session record;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN NULL; END IF;

  SELECT id INTO _program_id FROM public.workout_programs
    WHERE client_id = _tok.client_id AND user_id = _tok.user_id AND is_latest = true
    ORDER BY updated_at DESC LIMIT 1;

  IF _program_id IS NULL THEN
    RETURN jsonb_build_object(
      'program_id', NULL,
      'sessions', '[]'::jsonb,
      'day_blocks', '[]'::jsonb,
      'current_week', 1,
      'completed_block_ids_this_week', '[]'::jsonb,
      'last_session', NULL
    );
  END IF;

  -- All day blocks of the latest program (ordered)
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'order_index', order_index) ORDER BY order_index), '[]'::jsonb)
    INTO _day_blocks
  FROM public.program_blocks
  WHERE program_id = _program_id AND block_type = 'day';

  -- Current week = max week_number for this program (defaults to 1)
  SELECT COALESCE(MAX(week_number), 1) INTO _current_week
  FROM public.workout_sessions
  WHERE program_id = _program_id AND client_id = _tok.client_id AND user_id = _tok.user_id;

  -- Block ids completed this week
  SELECT COALESCE(jsonb_agg(DISTINCT block_id), '[]'::jsonb) INTO _completed_this_week
  FROM public.workout_sessions
  WHERE program_id = _program_id
    AND client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND week_number = _current_week;

  -- Last 60 days of sessions for the calendar strip
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id,
    'block_id', block_id,
    'day_name', day_name,
    'week_number', week_number,
    'completed_at', completed_at
  ) ORDER BY completed_at DESC), '[]'::jsonb)
    INTO _result
  FROM public.workout_sessions
  WHERE program_id = _program_id
    AND client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND completed_at >= now() - interval '60 days';

  -- Last session (most recent overall)
  SELECT * INTO _last_session
  FROM public.workout_sessions
  WHERE program_id = _program_id AND client_id = _tok.client_id AND user_id = _tok.user_id
  ORDER BY completed_at DESC LIMIT 1;

  RETURN jsonb_build_object(
    'program_id', _program_id,
    'sessions', _result,
    'day_blocks', _day_blocks,
    'current_week', _current_week,
    'completed_block_ids_this_week', _completed_this_week,
    'last_session', CASE WHEN _last_session IS NULL THEN NULL ELSE to_jsonb(_last_session) END
  );
END;
$$;

-- ─── RPC: complete a day by token ───
CREATE OR REPLACE FUNCTION public.complete_day_by_token(_token text, _block_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tok record;
  _program_id uuid;
  _block record;
  _current_week int;
  _completed_in_week int;
  _total_days int;
  _existing uuid;
  _new_id uuid;
  _target_week int;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN jsonb_build_object('error', 'invalid_token'); END IF;

  -- Validate block belongs to client's latest program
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

  -- Current week
  SELECT COALESCE(MAX(week_number), 1) INTO _current_week
  FROM public.workout_sessions
  WHERE program_id = _program_id AND client_id = _tok.client_id AND user_id = _tok.user_id;

  -- Total day blocks in program
  SELECT COUNT(*) INTO _total_days
  FROM public.program_blocks
  WHERE program_id = _program_id AND block_type = 'day';

  -- If already completed this week, no-op
  SELECT id INTO _existing
  FROM public.workout_sessions
  WHERE program_id = _program_id
    AND client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND block_id = _block_id
    AND week_number = _current_week
  LIMIT 1;

  IF _existing IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'id', _existing, 'week', _current_week);
  END IF;

  -- Determine target week:
  -- If current week is already fully completed, this completion starts week+1.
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

  INSERT INTO public.workout_sessions (user_id, client_id, program_id, block_id, day_name, week_number)
  VALUES (_tok.user_id, _tok.client_id, _program_id, _block_id, _block.name, _target_week)
  RETURNING id INTO _new_id;

  RETURN jsonb_build_object('ok', true, 'id', _new_id, 'week', _target_week);
END;
$$;

-- ─── RPC: uncomplete (undo) a day for the current week ───
CREATE OR REPLACE FUNCTION public.uncomplete_day_by_token(_token text, _block_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tok record;
  _program_id uuid;
  _current_week int;
  _deleted int;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN jsonb_build_object('error', 'invalid_token'); END IF;

  SELECT id INTO _program_id FROM public.workout_programs
    WHERE client_id = _tok.client_id AND user_id = _tok.user_id AND is_latest = true
    ORDER BY updated_at DESC LIMIT 1;
  IF _program_id IS NULL THEN RETURN jsonb_build_object('error', 'no_program'); END IF;

  SELECT COALESCE(MAX(week_number), 1) INTO _current_week
  FROM public.workout_sessions
  WHERE program_id = _program_id AND client_id = _tok.client_id AND user_id = _tok.user_id;

  DELETE FROM public.workout_sessions
  WHERE program_id = _program_id
    AND client_id = _tok.client_id
    AND user_id = _tok.user_id
    AND block_id = _block_id
    AND week_number = _current_week;

  GET DIAGNOSTICS _deleted = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'deleted', _deleted);
END;
$$;

-- Revoke broad execute and grant precisely
REVOKE EXECUTE ON FUNCTION public.get_sessions_by_token(text) FROM public;
REVOKE EXECUTE ON FUNCTION public.complete_day_by_token(text, uuid) FROM public;
REVOKE EXECUTE ON FUNCTION public.uncomplete_day_by_token(text, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.get_sessions_by_token(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_day_by_token(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uncomplete_day_by_token(text, uuid) TO anon, authenticated;
