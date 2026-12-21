CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.set_client_credentials(
  _client_id UUID,
  _email TEXT,
  _password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  _user_id UUID := auth.uid();
  _norm_email TEXT;
  _hash TEXT;
BEGIN
  IF _user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthenticated');
  END IF;
  IF _email IS NULL OR length(trim(_email)) < 3 THEN
    RETURN jsonb_build_object('error', 'invalid_email');
  END IF;
  IF _password IS NULL OR length(_password) < 6 THEN
    RETURN jsonb_build_object('error', 'invalid_password');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.clients WHERE id = _client_id AND user_id = _user_id
  ) THEN
    RETURN jsonb_build_object('error', 'invalid_client');
  END IF;

  _norm_email := lower(trim(_email));
  _hash := extensions.crypt(_password, extensions.gen_salt('bf', 10));

  INSERT INTO public.client_logins (client_id, user_id, email, password_hash)
  VALUES (_client_id, _user_id, _norm_email, _hash)
  ON CONFLICT (client_id) DO UPDATE
    SET email = EXCLUDED.email,
        password_hash = EXCLUDED.password_hash,
        updated_at = now();

  RETURN jsonb_build_object('ok', true, 'email', _norm_email);
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('error', 'email_taken');
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_client_login(
  _email TEXT,
  _password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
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

  IF _token IS NULL THEN
    RETURN jsonb_build_object('error', 'no_active_token');
  END IF;

  RETURN jsonb_build_object('ok', true, 'token', _token);
END;
$$;