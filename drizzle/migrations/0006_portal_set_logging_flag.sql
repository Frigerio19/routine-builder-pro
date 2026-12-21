CREATE OR REPLACE FUNCTION public.get_program_by_token(_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _token_row record;
  _client_row record;
  _brand_row record;
  _program_row record;
  _result jsonb;
  _suspended bool := false;
BEGIN
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;
  IF _token_row IS NULL THEN RETURN NULL; END IF;

  IF _token_row.last_accessed_at IS NULL
     OR _token_row.last_accessed_at < (now() - interval '1 hour') THEN
    UPDATE public.client_access_tokens
       SET last_accessed_at = now()
     WHERE id = _token_row.id;
  END IF;

  PERFORM public.auto_suspend_if_overdue(_token_row.user_id, _token_row.client_id);

  SELECT id, name, goal, notes, check_start_date, status
  INTO _client_row FROM public.clients WHERE id = _token_row.client_id;
  IF _client_row IS NULL THEN RETURN NULL; END IF;

  _suspended := (_client_row.status = 'suspended');

  -- Only expose brand fields safe for the client portal.
  -- Do NOT include user_id, raw beta_features, or other internal columns:
  -- only the on/off answer for this client is exposed, never the beta name lists.
  SELECT brand_name, subtitle, primary_color, secondary_color,
         background_color, text_color, logo_url, footer_text,
         payment_instructions, show_logo_pdf, show_subtitle_pdf,
         website_url, cover_subtitle,
         jsonb_build_object('set_logging', jsonb_build_object('enabled',
           COALESCE((beta_features->'set_logging'->>'enabled')::boolean, false)
           OR EXISTS (
             SELECT 1
             FROM jsonb_array_elements_text(
               CASE WHEN jsonb_typeof(beta_features->'set_logging'->'beta_client_names') = 'array'
                    THEN beta_features->'set_logging'->'beta_client_names' ELSE '[]'::jsonb END) n
             WHERE lower(trim(n)) = lower(trim(_client_row.name))
           ))) AS beta_features
  INTO _brand_row
  FROM public.brand_settings
  WHERE user_id = _token_row.user_id LIMIT 1;

  IF _suspended THEN
    RETURN jsonb_build_object(
      'client', to_jsonb(_client_row),
      'brand', to_jsonb(_brand_row),
      'program', NULL,
      'suspended', true
    );
  END IF;

  SELECT * INTO _program_row FROM public.workout_programs
  WHERE client_id = _token_row.client_id AND user_id = _token_row.user_id AND is_latest = true
  ORDER BY updated_at DESC LIMIT 1;

  IF _program_row IS NULL THEN
    RETURN jsonb_build_object(
      'client', to_jsonb(_client_row),
      'brand', to_jsonb(_brand_row),
      'program', NULL,
      'suspended', false
    );
  END IF;

  _result := jsonb_build_object(
    'client', to_jsonb(_client_row),
    'brand', to_jsonb(_brand_row),
    'suspended', false,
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
              FROM public.program_items i WHERE i.block_id = b.id
            ), '[]'::jsonb)
          )
          ORDER BY b.order_index
        )
        FROM public.program_blocks b WHERE b.program_id = _program_row.id
      ), '[]'::jsonb)
    )
  );
  RETURN _result;
END;
$function$;
