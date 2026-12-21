-- Ficha correcta (con rutina): 72aa8da6-8f07-473e-8a13-b339cbb98cc9
-- Ficha duplicada (con pago):  94242bd6-3843-4923-8f44-8f58f4a46ac6
-- Ficha borrada (login viejo): cdc05f5d-b8b3-4d36-b680-fd8fab2879a5

-- 1) Mover suscripción y pago a la ficha con rutina
UPDATE public.client_subscriptions
   SET client_id = '72aa8da6-8f07-473e-8a13-b339cbb98cc9', updated_at = now()
 WHERE client_id = '94242bd6-3843-4923-8f44-8f58f4a46ac6';

UPDATE public.client_payments
   SET client_id = '72aa8da6-8f07-473e-8a13-b339cbb98cc9', updated_at = now()
 WHERE client_id = '94242bd6-3843-4923-8f44-8f58f4a46ac6';

-- 2) Mover la suscripción push que había quedado en la ficha borrada
UPDATE public.push_subscriptions
   SET client_id = '72aa8da6-8f07-473e-8a13-b339cbb98cc9'
 WHERE client_id = 'cdc05f5d-b8b3-4d36-b680-fd8fab2879a5';

-- 3) Revincular el login del email a la ficha correcta
DELETE FROM public.client_logins
 WHERE email = 'candelagallegos63@gmail.com'
   AND client_id <> 'cdc05f5d-b8b3-4d36-b680-fd8fab2879a5';

UPDATE public.client_logins
   SET client_id = '72aa8da6-8f07-473e-8a13-b339cbb98cc9', updated_at = now()
 WHERE email = 'candelagallegos63@gmail.com';

-- 4) Borrar accesos huérfanos (ficha borrada y ficha duplicada)
DELETE FROM public.client_access_tokens
 WHERE client_id IN (
   'cdc05f5d-b8b3-4d36-b680-fd8fab2879a5',
   '94242bd6-3843-4923-8f44-8f58f4a46ac6'
 );

-- 5) Eliminar la ficha duplicada vacía
DELETE FROM public.clients
 WHERE id = '94242bd6-3843-4923-8f44-8f58f4a46ac6';

-- 6) Limpieza automática de credenciales y accesos al borrar una clienta
CREATE OR REPLACE FUNCTION public.cleanup_client_access_on_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.client_logins WHERE client_id = OLD.id;
  DELETE FROM public.client_access_tokens WHERE client_id = OLD.id;
  DELETE FROM public.push_subscriptions WHERE client_id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_cleanup_client_access ON public.clients;
CREATE TRIGGER trg_cleanup_client_access
AFTER DELETE ON public.clients
FOR EACH ROW EXECUTE FUNCTION public.cleanup_client_access_on_delete();

-- 7) Limpiar logins y accesos que ya no tienen clienta
DELETE FROM public.client_logins cl
 WHERE NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = cl.client_id);

DELETE FROM public.client_access_tokens cat
 WHERE NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = cat.client_id);
