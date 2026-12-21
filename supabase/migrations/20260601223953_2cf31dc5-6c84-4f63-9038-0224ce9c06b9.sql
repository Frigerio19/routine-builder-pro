
-- Push subscriptions table
CREATE TABLE public.push_subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NULL,
  client_id UUID NULL,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (endpoint)
);

CREATE INDEX idx_push_subs_user ON public.push_subscriptions(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_push_subs_client ON public.push_subscriptions(client_id) WHERE client_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Coach can manage own subscriptions and the ones of their clients
CREATE POLICY "Coach manages own and client subs"
ON public.push_subscriptions FOR ALL TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM public.clients c WHERE c.id = push_subscriptions.client_id AND c.user_id = auth.uid())
)
WITH CHECK (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM public.clients c WHERE c.id = push_subscriptions.client_id AND c.user_id = auth.uid())
);

-- Register/unregister for a client via portal token
CREATE OR REPLACE FUNCTION public.register_push_by_token(
  _token TEXT, _endpoint TEXT, _p256dh TEXT, _auth TEXT, _user_agent TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _tok record;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN jsonb_build_object('error', 'invalid_token'); END IF;

  INSERT INTO public.push_subscriptions (client_id, endpoint, p256dh, auth, user_agent)
  VALUES (_tok.client_id, _endpoint, _p256dh, _auth, _user_agent)
  ON CONFLICT (endpoint) DO UPDATE
    SET p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        client_id = EXCLUDED.client_id,
        user_id = NULL,
        last_used_at = now();

  RETURN jsonb_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION public.unregister_push_by_token(
  _token TEXT, _endpoint TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _tok record;
BEGIN
  SELECT * INTO _tok FROM public.client_access_tokens
    WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _tok IS NULL THEN RETURN jsonb_build_object('error', 'invalid_token'); END IF;
  DELETE FROM public.push_subscriptions
    WHERE endpoint = _endpoint AND client_id = _tok.client_id;
  RETURN jsonb_build_object('ok', true);
END $$;

-- Register for coach (authenticated)
CREATE OR REPLACE FUNCTION public.register_push_for_coach(
  _endpoint TEXT, _p256dh TEXT, _auth TEXT, _user_agent TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid UUID := auth.uid();
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('error', 'unauthenticated'); END IF;
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (_uid, _endpoint, _p256dh, _auth, _user_agent)
  ON CONFLICT (endpoint) DO UPDATE
    SET p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        user_id = EXCLUDED.user_id,
        client_id = NULL,
        last_used_at = now();
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION public.unregister_push_for_coach(_endpoint TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid UUID := auth.uid();
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('error', 'unauthenticated'); END IF;
  DELETE FROM public.push_subscriptions WHERE endpoint = _endpoint AND user_id = _uid;
  RETURN jsonb_build_object('ok', true);
END $$;
