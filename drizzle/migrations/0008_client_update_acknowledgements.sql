CREATE TABLE public.client_update_acknowledgements (
 client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
 release_key text NOT NULL,
 accepted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (client_id, release_key)
);
GRANT SELECT ON public.client_update_acknowledgements TO authenticated;
GRANT ALL ON public.client_update_acknowledgements TO service_role;
ALTER TABLE public.client_update_acknowledgements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach reads own client acknowledgements" ON public.client_update_acknowledgements FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = client_id AND c.user_id = auth.uid()));
CREATE FUNCTION public.client_update_status_by_token(_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _client_id uuid;
BEGIN
 SELECT t.client_id INTO _client_id FROM public.client_access_tokens t JOIN public.clients c ON c.id=t.client_id AND c.user_id=t.user_id WHERE t.token=_token AND t.revoked_at IS NULL LIMIT 1;
 IF _client_id IS NULL THEN RETURN jsonb_build_object('error','invalid_token'); END IF;
 RETURN jsonb_build_object('accepted', EXISTS (SELECT 1 FROM public.client_update_acknowledgements WHERE client_id=_client_id AND release_key='guided-workout-2026-12'));
END; $$;
CREATE FUNCTION public.accept_client_update_by_token(_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _client_id uuid;
BEGIN
 SELECT t.client_id INTO _client_id FROM public.client_access_tokens t JOIN public.clients c ON c.id=t.client_id AND c.user_id=t.user_id WHERE t.token=_token AND t.revoked_at IS NULL LIMIT 1;
 IF _client_id IS NULL THEN RETURN jsonb_build_object('error','invalid_token'); END IF;
 INSERT INTO public.client_update_acknowledgements(client_id,release_key) VALUES (_client_id,'guided-workout-2026-12') ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('accepted',true);
END; $$;
REVOKE ALL ON FUNCTION public.client_update_status_by_token(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_client_update_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.client_update_status_by_token(text), public.accept_client_update_by_token(text) TO anon, authenticated, service_role;