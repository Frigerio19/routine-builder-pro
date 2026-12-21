ALTER TABLE public.client_subscriptions ADD COLUMN IF NOT EXISTS auto_renew_pending boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.client_subscriptions.auto_renew_pending IS 'Generate pending collection alerts only; never extend paid coverage.';
CREATE TABLE public.coach_alerts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, client_id uuid REFERENCES public.clients(id) ON DELETE CASCADE, event_key text NOT NULL, kind text NOT NULL, title text NOT NULL, body text NOT NULL DEFAULT '', occurred_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz, resolved_at timestamptz, UNIQUE(user_id,event_key));
GRANT SELECT, UPDATE ON public.coach_alerts TO authenticated;
GRANT ALL ON public.coach_alerts TO service_role;
ALTER TABLE public.coach_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY coach_alerts_read ON public.coach_alerts FOR SELECT TO authenticated USING (user_id=auth.uid());
CREATE POLICY coach_alerts_update ON public.coach_alerts FOR UPDATE TO authenticated USING (user_id=auth.uid()) WITH CHECK (user_id=auth.uid());
CREATE INDEX coach_alerts_user_recent ON public.coach_alerts(user_id,occurred_at DESC);
CREATE OR REPLACE FUNCTION public.sync_coach_alerts(_owner uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r record; d date; today date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date; threshold integer; k text; t text;
BEGIN
 IF _owner IS NULL THEN RETURN; END IF;
 SELECT due_soon_days INTO threshold FROM public.brand_settings WHERE user_id=_owner LIMIT 1;
 threshold := COALESCE(threshold,7);
 FOR r IN SELECT c.id,c.name,c.status,s.id AS subscription_id,s.auto_renew_pending FROM public.clients c LEFT JOIN public.client_subscriptions s ON s.client_id=c.id AND s.user_id=c.user_id WHERE c.user_id=_owner LOOP
  d := public._client_next_due(_owner,r.id);
  UPDATE public.coach_alerts SET resolved_at=now() WHERE user_id=_owner AND client_id=r.id AND resolved_at IS NULL AND ((kind IN ('due_soon','overdue','renewal_pending') AND (d IS NULL OR event_key NOT LIKE '%:'||d::text OR r.status='inactive')) OR (kind='due_soon' AND d<today) OR (kind='suspended' AND r.status<>'suspended') OR (kind='no_routine' AND (r.status='inactive' OR EXISTS(SELECT 1 FROM public.workout_programs p WHERE p.client_id=r.id AND p.user_id=_owner AND p.is_latest))));
  IF r.status<>'inactive' AND d IS NOT NULL AND d<=today+threshold THEN
   k := CASE WHEN d<today THEN 'overdue' ELSE 'due_soon' END;
   t := CASE WHEN d<today THEN 'Asesoría vencida' ELSE 'Asesoría por vencer' END;
   INSERT INTO public.coach_alerts(user_id,client_id,event_key,kind,title,body) VALUES(_owner,r.id,k||':'||r.id||':'||d,k,t||' · '||r.name,'Vencimiento: '||to_char(d,'DD/MM/YYYY')) ON CONFLICT(user_id,event_key) DO NOTHING;
   IF r.auto_renew_pending AND d<=today THEN
    INSERT INTO public.coach_alerts(user_id,client_id,event_key,kind,title,body) VALUES(_owner,r.id,'renewal_pending:'||r.id||':'||d,'renewal_pending','Renovación pendiente · '||r.name,'Pendiente de cobro desde '||to_char(d,'DD/MM/YYYY')||'. La cobertura no se extiende hasta confirmar el pago.') ON CONFLICT(user_id,event_key) DO NOTHING;
   END IF;
  END IF;
  IF NOT COALESCE(r.auto_renew_pending,false) THEN UPDATE public.coach_alerts SET resolved_at=now() WHERE user_id=_owner AND client_id=r.id AND kind='renewal_pending' AND resolved_at IS NULL; END IF;
  IF r.status='suspended' THEN
   INSERT INTO public.coach_alerts(user_id,client_id,event_key,kind,title,body) VALUES(_owner,r.id,'suspended:'||r.id||':'||COALESCE(d::text,'manual'),'suspended','Asesoría suspendida · '||r.name,'Revisar el pago antes de reactivar el acceso.') ON CONFLICT(user_id,event_key) DO NOTHING;
  END IF;
  IF r.status<>'inactive' AND NOT EXISTS(SELECT 1 FROM public.workout_programs p WHERE p.client_id=r.id AND p.user_id=_owner AND p.is_latest) THEN
   INSERT INTO public.coach_alerts(user_id,client_id,event_key,kind,title,body) VALUES(_owner,r.id,'no_routine:'||r.id,'no_routine','Sin rutina asignada · '||r.name,'No tiene una versión actual de entrenamiento.') ON CONFLICT(user_id,event_key) DO UPDATE SET resolved_at=NULL;
  END IF;
 END LOOP;
 UPDATE public.coach_alerts a SET resolved_at=now() WHERE a.user_id=_owner AND a.kind='payment_pending' AND a.resolved_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.payment_notifications n WHERE n.id::text=split_part(a.event_key,':',2) AND n.status='pending');
 INSERT INTO public.coach_alerts(user_id,client_id,event_key,kind,title,body,occurred_at) SELECT n.user_id,n.client_id,'payment_pending:'||n.id,'payment_pending','Pago notificado · '||c.name,'La alumna informó un pago. Falta tu confirmación.',n.notified_at FROM public.payment_notifications n JOIN public.clients c ON c.id=n.client_id WHERE n.user_id=_owner AND n.status='pending' ON CONFLICT(user_id,event_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.sync_coach_alerts(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sync_coach_alerts(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.refresh_my_coach_alerts() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF; PERFORM public.sync_coach_alerts(auth.uid()); END $$;
REVOKE ALL ON FUNCTION public.refresh_my_coach_alerts() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.refresh_my_coach_alerts() TO authenticated;
CREATE OR REPLACE FUNCTION public.refresh_all_coach_alerts() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE u uuid; BEGIN FOR u IN SELECT DISTINCT user_id FROM public.clients LOOP PERFORM public.sync_coach_alerts(u); END LOOP; END $$;
REVOKE ALL ON FUNCTION public.refresh_all_coach_alerts() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_all_coach_alerts() TO service_role;
CREATE OR REPLACE FUNCTION public.record_coach_payment_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE n text; BEGIN SELECT name INTO n FROM public.clients WHERE id=NEW.client_id; IF TG_TABLE_NAME='client_payments' THEN INSERT INTO public.coach_alerts(user_id,client_id,event_key,kind,title,body) VALUES(NEW.user_id,NEW.client_id,'payment_confirmed:'||NEW.id,'payment_confirmed','Pago registrado · '||COALESCE(n,'Clienta'),'Cubre '||to_char(NEW.period_start,'DD/MM/YYYY')||' → '||to_char(NEW.period_end,'DD/MM/YYYY')) ON CONFLICT(user_id,event_key) DO NOTHING; ELSE PERFORM public.sync_coach_alerts(NEW.user_id); END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.record_coach_payment_event() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER coach_payment_recorded AFTER INSERT ON public.client_payments FOR EACH ROW EXECUTE FUNCTION public.record_coach_payment_event();
CREATE TRIGGER coach_payment_notified AFTER INSERT OR UPDATE ON public.payment_notifications FOR EACH ROW EXECUTE FUNCTION public.record_coach_payment_event();
SELECT cron.schedule('hourly-coach-alerts','5 * * * *','SELECT public.refresh_all_coach_alerts()');