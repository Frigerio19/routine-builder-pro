
-- LOGOS bucket: enforce path ownership and remove broad SELECT listing policy
DROP POLICY IF EXISTS "Logos publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "Auth users upload logos" ON storage.objects;
DROP POLICY IF EXISTS "Auth users update logos" ON storage.objects;
DROP POLICY IF EXISTS "Auth users delete logos" ON storage.objects;

CREATE POLICY "Coach uploads own logos"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'logos'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Coach updates own logos"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'logos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Coach deletes own logos"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'logos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- PDFS bucket: enforce path-based ownership
DROP POLICY IF EXISTS "Auth users manage pdfs" ON storage.objects;

CREATE POLICY "Coach reads own pdfs"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'pdfs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Coach uploads own pdfs"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'pdfs'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Coach updates own pdfs"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'pdfs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Coach deletes own pdfs"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'pdfs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Revoke EXECUTE from public/anon on coach-only SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION public.run_auto_suspend_for_coach() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.suspend_client(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reactivate_client(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.auto_suspend_if_overdue(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._client_overdue_days(uuid, uuid) FROM PUBLIC, anon, authenticated;
