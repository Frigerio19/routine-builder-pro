
-- 1) Restablecer token faltante para Anahí Grecco
INSERT INTO public.client_access_tokens (client_id, user_id, token)
SELECT cl.client_id, cl.user_id, encode(extensions.gen_random_bytes(24), 'hex')
FROM public.client_logins cl
WHERE cl.email = 'anigrecco16@gmail.com'
  AND NOT EXISTS (
    SELECT 1 FROM public.client_access_tokens cat
    WHERE cat.client_id = cl.client_id AND cat.revoked_at IS NULL
  );

-- 2) Auto-generar token si no existe al hacer login
CREATE OR REPLACE FUNCTION public.verify_client_login(_email text, _password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  _row record;
  _token TEXT;
BEGIN
  IF _email IS NULL OR _password IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_credentials');
  END IF;

  SELECT * INTO _row FROM public.client_logins
  WHERE email = lower(trim(_email)) LIMIT 1;
  IF _row IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_credentials');
  END IF;

  IF _row.password_hash <> extensions.crypt(_password, _row.password_hash) THEN
    RETURN jsonb_build_object('error', 'invalid_credentials');
  END IF;

  SELECT token INTO _token FROM public.client_access_tokens
  WHERE client_id = _row.client_id AND user_id = _row.user_id AND revoked_at IS NULL
  ORDER BY created_at DESC LIMIT 1;

  -- Si no hay token activo, generamos uno automáticamente
  IF _token IS NULL THEN
    _token := encode(extensions.gen_random_bytes(24), 'hex');
    INSERT INTO public.client_access_tokens (client_id, user_id, token)
    VALUES (_row.client_id, _row.user_id, _token);
  END IF;

  RETURN jsonb_build_object('ok', true, 'token', _token);
END;
$function$;
