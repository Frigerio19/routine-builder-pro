CREATE OR REPLACE FUNCTION public.update_progress_by_token(
  _token TEXT,
  _entry_id UUID,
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
  _updated_count int;
BEGIN
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;

  IF _token_row IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_token');
  END IF;

  IF _weight_kg IS NOT NULL AND (_weight_kg <= 0 OR _weight_kg > 500) THEN
    RETURN jsonb_build_object('error', 'invalid_weight');
  END IF;

  UPDATE public.client_progress
  SET weight_kg = _weight_kg,
      notes = NULLIF(trim(_notes), ''),
      photo_paths = COALESCE(_photo_paths, ARRAY[]::text[]),
      updated_at = now()
  WHERE id = _entry_id
    AND client_id = _token_row.client_id
    AND user_id = _token_row.user_id;

  GET DIAGNOSTICS _updated_count = ROW_COUNT;
  IF _updated_count = 0 THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_progress_by_token(
  _token TEXT,
  _entry_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _token_row record;
  _photo_paths TEXT[];
  _deleted_count int;
BEGIN
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;

  IF _token_row IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_token');
  END IF;

  SELECT photo_paths INTO _photo_paths
  FROM public.client_progress
  WHERE id = _entry_id
    AND client_id = _token_row.client_id
    AND user_id = _token_row.user_id;

  DELETE FROM public.client_progress
  WHERE id = _entry_id
    AND client_id = _token_row.client_id
    AND user_id = _token_row.user_id;

  GET DIAGNOSTICS _deleted_count = ROW_COUNT;
  IF _deleted_count = 0 THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  RETURN jsonb_build_object('ok', true, 'photo_paths', COALESCE(_photo_paths, ARRAY[]::text[]));
END;
$$;