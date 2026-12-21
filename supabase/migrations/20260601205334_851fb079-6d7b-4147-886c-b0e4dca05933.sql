-- Extensión para bcrypt
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Tabla de credenciales de clientas
CREATE TABLE public.client_logins (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL UNIQUE,
  user_id UUID NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_logins TO authenticated;
GRANT ALL ON public.client_logins TO service_role;

ALTER TABLE public.client_logins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coach manages own client logins"
ON public.client_logins
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_client_logins_updated_at
BEFORE UPDATE ON public.client_logins
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Función para setear/actualizar credenciales (la coach autenticada)
CREATE OR REPLACE FUNCTION public.set_client_credentials(
  _client_id UUID,
  _email TEXT,
  _password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

  -- Verificar que la clienta pertenece a la coach
  IF NOT EXISTS (
    SELECT 1 FROM public.clients
    WHERE id = _client_id AND user_id = _user_id
  ) THEN
    RETURN jsonb_build_object('error', 'invalid_client');
  END IF;

  _norm_email := lower(trim(_email));
  _hash := crypt(_password, gen_salt('bf', 10));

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

-- Función para verificar login (público) y devolver el token del portal
CREATE OR REPLACE FUNCTION public.verify_client_login(
  _email TEXT,
  _password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _row record;
  _token TEXT;
BEGIN
  IF _email IS NULL OR _password IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_credentials');
  END IF;

  SELECT * INTO _row FROM public.client_logins
  WHERE email = lower(trim(_email))
  LIMIT 1;

  IF _row IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_credentials');
  END IF;

  IF _row.password_hash <> crypt(_password, _row.password_hash) THEN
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

-- Permitir invocar verify_client_login sin estar autenticada (la usa el login del portal)
GRANT EXECUTE ON FUNCTION public.verify_client_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_client_credentials(UUID, TEXT, TEXT) TO authenticated;

-- Función para que la coach vea el email actual (sin el hash)
CREATE OR REPLACE FUNCTION public.get_client_login_email(_client_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT email FROM public.client_logins
  WHERE client_id = _client_id AND user_id = auth.uid()
  LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_client_login_email(UUID) TO authenticated;