
-- Tabla pública para solicitudes de registro de nuevas clientas
CREATE TABLE public.client_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_user_id uuid NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  status text NOT NULL DEFAULT 'pending', -- pending | accepted | rejected
  accepted_client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  notes text,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- GRANTs: anon puede INSERTAR (vía RPC); coach autenticado lee/actualiza los suyos
GRANT INSERT ON public.client_signups TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_signups TO authenticated;
GRANT ALL ON public.client_signups TO service_role;

ALTER TABLE public.client_signups ENABLE ROW LEVEL SECURITY;

-- Solo el coach destinatario ve/modifica sus solicitudes
CREATE POLICY "Coach sees own signups"
  ON public.client_signups FOR SELECT
  TO authenticated
  USING (coach_user_id = auth.uid());

CREATE POLICY "Coach updates own signups"
  ON public.client_signups FOR UPDATE
  TO authenticated
  USING (coach_user_id = auth.uid())
  WITH CHECK (coach_user_id = auth.uid());

CREATE POLICY "Coach deletes own signups"
  ON public.client_signups FOR DELETE
  TO authenticated
  USING (coach_user_id = auth.uid());

-- NO hay policy de INSERT directa: el INSERT se hace solo vía RPC SECURITY DEFINER

CREATE TRIGGER update_client_signups_updated_at
  BEFORE UPDATE ON public.client_signups
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_client_signups_coach_status ON public.client_signups(coach_user_id, status, created_at DESC);

-- RPC pública para enviar el formulario (validación server-side + anti-duplicado)
CREATE OR REPLACE FUNCTION public.submit_signup(
  _name text,
  _email text,
  _phone text,
  _notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _coach uuid;
  _norm_email text;
  _norm_name text;
  _norm_phone text;
  _norm_notes text;
  _new_id uuid;
  _recent_count int;
BEGIN
  _norm_name := trim(coalesce(_name, ''));
  _norm_email := lower(trim(coalesce(_email, '')));
  _norm_phone := trim(coalesce(_phone, ''));
  _norm_notes := nullif(trim(coalesce(_notes, '')), '');

  IF length(_norm_name) < 2 OR length(_norm_name) > 80 THEN
    RETURN jsonb_build_object('error', 'invalid_name');
  END IF;
  IF _norm_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(_norm_email) > 200 THEN
    RETURN jsonb_build_object('error', 'invalid_email');
  END IF;
  IF length(_norm_phone) < 6 OR length(_norm_phone) > 30 THEN
    RETURN jsonb_build_object('error', 'invalid_phone');
  END IF;
  IF _norm_notes IS NOT NULL AND length(_norm_notes) > 500 THEN
    RETURN jsonb_build_object('error', 'notes_too_long');
  END IF;

  -- Coach destinatario: en esta app es single-admin, tomamos el primer coach con brand_settings
  SELECT user_id INTO _coach FROM public.brand_settings ORDER BY created_at ASC LIMIT 1;
  IF _coach IS NULL THEN
    RETURN jsonb_build_object('error', 'no_coach_configured');
  END IF;

  -- Anti-duplicado: misma email con solicitud pending en las últimas 24h
  SELECT count(*) INTO _recent_count
  FROM public.client_signups
  WHERE coach_user_id = _coach
    AND email = _norm_email
    AND status = 'pending'
    AND created_at > now() - interval '24 hours';

  IF _recent_count > 0 THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true);
  END IF;

  INSERT INTO public.client_signups (coach_user_id, name, email, phone, notes)
  VALUES (_coach, _norm_name, _norm_email, _norm_phone, _norm_notes)
  RETURNING id INTO _new_id;

  RETURN jsonb_build_object('ok', true, 'id', _new_id);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_signup(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_signup(text, text, text, text) TO anon, authenticated;

-- RPC para que el coach acepte una solicitud y la convierta en cliente
CREATE OR REPLACE FUNCTION public.accept_signup(_signup_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _row record;
  _client_id uuid;
BEGIN
  IF _uid IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthenticated');
  END IF;

  SELECT * INTO _row FROM public.client_signups
  WHERE id = _signup_id AND coach_user_id = _uid;
  IF _row IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF _row.status <> 'pending' THEN
    RETURN jsonb_build_object('error', 'already_processed', 'status', _row.status, 'client_id', _row.accepted_client_id);
  END IF;

  INSERT INTO public.clients (user_id, name, status)
  VALUES (_uid, _row.name, 'active')
  RETURNING id INTO _client_id;

  UPDATE public.client_signups
  SET status = 'accepted',
      accepted_client_id = _client_id,
      updated_at = now()
  WHERE id = _signup_id;

  RETURN jsonb_build_object('ok', true, 'client_id', _client_id);
END;
$$;

REVOKE ALL ON FUNCTION public.accept_signup(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_signup(uuid) TO authenticated;

-- RPC para rechazar
CREATE OR REPLACE FUNCTION public.reject_signup(_signup_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('error', 'unauthenticated'); END IF;
  UPDATE public.client_signups
  SET status = 'rejected', updated_at = now()
  WHERE id = _signup_id AND coach_user_id = _uid AND status = 'pending';
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.reject_signup(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_signup(uuid) TO authenticated;
