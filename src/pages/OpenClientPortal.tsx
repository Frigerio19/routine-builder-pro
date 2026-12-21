import { useEffect } from "react";
import { Navigate, useParams } from "react-router-dom";

/**
 * Entry route used by the PWA manifest (start_url = /open/:token).
 * Persists the path so future standalone launches restore it, then
 * redirects to the actual client portal.
 */
export default function OpenClientPortal() {
  const { token } = useParams<{ token: string }>();
  const target = token ? `/c/${token}` : "/";

  useEffect(() => {
    if (!token) return;
    try {
      window.localStorage.setItem("client-portal-start-path", `/c/${token}`);
    } catch {}
  }, [token]);

  return <Navigate to={target} replace />;
}
