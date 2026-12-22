import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchProgramByToken } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { WifiOff, Loader2 } from "lucide-react";
import { getSessionsByToken, SessionsData } from "@/lib/sessions";
import { getMembershipByToken, MembershipData } from "@/lib/membership";
import ClientPortalView, { PortalProgramData } from "@/components/client-portal/ClientPortalView";
import ClientDashboard from "@/components/client-portal/ClientDashboard";
import ProgressView from "@/components/client-portal/ProgressView";
import MembershipView from "@/components/client-portal/MembershipView";
import BottomNav from "@/components/client-portal/BottomNav";
import DashboardSkeleton from "@/components/client-portal/DashboardSkeleton";
import PullToRefresh from "@/components/client-portal/PullToRefresh";
import EnablePushBanner from "@/components/client-portal/EnablePushBanner";
import ClientUpdateNotice from "@/components/client-portal/ClientUpdateNotice";
import { toast } from "sonner";
import { differenceInCalendarDays, parseISO, addDays } from "date-fns";
import { DUE_SOON_DAYS } from "@/lib/subscriptions";
import { usePortalDarkMode, usePortalColors } from "@/lib/portalTheme";

type View = "home" | "routine" | "progress" | "membership";

const PORTAL_CACHE_VERSION = "v2";
const cacheKey = (token: string) => `portal-cache-${PORTAL_CACHE_VERSION}-${token}`;

function computeMembershipAlert(m: MembershipData | null): boolean {
  if (!m || !m.enabled_for_client) return false;
  if (m.pending_notification?.status === "pending") return true;
  if (!m.subscription) return false;
  let nextDue: Date;
  if (m.next_due) {
    nextDue = parseISO(m.next_due);
  } else if (m.payments && m.payments.length > 0) {
    const sorted = [...m.payments].sort((a, b) => b.period_end.localeCompare(a.period_end));
    nextDue = addDays(parseISO(sorted[0].period_end), 1);
  } else if (m.subscription.cycle_mode === "monthly_day") {
    const st = parseISO(m.subscription.start_date);
    nextDue = new Date(st.getFullYear(), st.getMonth() + 1, st.getDate());
  } else {
    nextDue = addDays(parseISO(m.subscription.start_date), m.subscription.cycle_days);
  }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = differenceInCalendarDays(nextDue, today);
  return days <= DUE_SOON_DAYS;
}

export default function ClientPortalPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PortalProgramData | null>(() => {
    if (!token) return null;
    try {
      const raw = sessionStorage.getItem(cacheKey(token));
      return raw ? (JSON.parse(raw) as PortalProgramData) : null;
    } catch {
      return null;
    }
  });
  const [sessionsData, setSessionsData] = useState<SessionsData | null>(null);
  const [membership, setMembership] = useState<MembershipData | null>(null);
  const [loading, setLoading] = useState(!data);
  const [errorKind, setErrorKind] = useState<"network" | "not_found" | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [offline, setOffline] = useState(false);
  const [view, setView] = useState<View>("home");
  const [inWorkout, setInWorkout] = useState(false);

  // Persist path so installed PWAs (whose start_url may be cached as "/")
  // can be redirected back into the client portal on launch.
  useEffect(() => {
    if (!token) return;
    try {
      window.localStorage.setItem("client-portal-start-path", `/c/${token}`);
      window.localStorage.setItem("client-portal-token", token);
    } catch {}
  }, [token]);

  const reloadSessions = useCallback(async () => {
    if (!token) return;
    const sessions = await getSessionsByToken(token);
    setSessionsData(sessions);
  }, [token]);

  const reload = useCallback(async () => {
    if (!token) return;
    const [result, sessions, mem] = await Promise.all([
      fetchProgramByToken(token),
      getSessionsByToken(token),
      getMembershipByToken(token),
    ]);
    if ("data" in result) {
      setData(result.data as PortalProgramData);
      setErrorKind(null);
      setOffline(false);
      try {
        sessionStorage.setItem(cacheKey(token), JSON.stringify(result.data));
      } catch {}
      setSessionsData(sessions);
      setMembership(mem);
    } else if (result.error === "network") {
      // Si ya hay datos en caché, seguimos mostrándolos con aviso de "sin conexión".
      setOffline(true);
      setErrorKind((prev) => prev ?? null);
      if (!data) setErrorKind("network");
    } else {
      setErrorKind("not_found");
    }
    setLoading(false);
  }, [token, data]);

  const handleRetry = useCallback(async () => {
    setRetrying(true);
    setErrorKind(null);
    setLoading(true);
    await reload();
    setRetrying(false);
  }, [reload]);

  useEffect(() => {
    reload();
  }, [token]);

  // Refresh sessions every time the user returns to home (covers the case where
  // realtime on workout_sessions doesn't deliver to anonymous portal subscribers).
  useEffect(() => {
    if (view === "home") {
      reloadSessions();
    }
  }, [view, reloadSessions]);

  // Realtime — defer subscription until after first paint
  useEffect(() => {
    if (!data?.program?.id) return;
    const programId = data.program.id;
    const clientId = data.client.id;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const t = setTimeout(() => {
      channel = supabase
        .channel(`portal-${programId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "workout_programs", filter: `id=eq.${programId}` }, () => {
          reload();
          toast.success("Tu coach actualizó la rutina ✨");
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "program_blocks" }, (payload: any) => {
          if (payload.new?.program_id === programId || payload.old?.program_id === programId) {
            reload();
          }
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "program_items" }, () => {
          reload();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "workout_sessions", filter: `client_id=eq.${clientId}` }, () => {
          getSessionsByToken(token!).then(setSessionsData);
        })
        .subscribe();
    }, 800);
    return () => {
      clearTimeout(t);
      if (channel) supabase.removeChannel(channel);
    };
  }, [data?.program?.id, data?.client.id, token, reload]);

  // Scroll to top when switching views
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [view]);

  // Set page title to brand name
  useEffect(() => {
    if (!data?.brand?.brand_name) return;
    const prev = document.title;
    document.title = data.brand.brand_name;
    return () => {
      document.title = prev;
    };
  }, [data?.brand?.brand_name]);

  const membershipEnabled = true;


  const membershipAlert = useMemo(() => computeMembershipAlert(membership), [membership]);
  const { dark, toggle: toggleDark } = usePortalDarkMode();
  const colors = usePortalColors(dark);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (!data && errorKind === "network") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-6">
        <div className="text-center max-w-sm">
          <WifiOff className="h-8 w-8 mx-auto mb-4 text-primary" />
          <h1 className="font-display text-2xl mb-2">No pudimos conectar</h1>
          <p className="text-muted-foreground text-sm mb-6">
            Tu acceso está bien. Es un problema momentáneo de conexión: probá de nuevo en unos
            segundos.
          </p>
          <Button onClick={handleRetry} disabled={retrying} className="h-11 rounded-xl px-6">
            {retrying ? <Loader2 className="h-4 w-4 animate-spin" /> : "Reintentar"}
          </Button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-6">
        <div className="text-center max-w-sm">
          <h1 className="font-display text-2xl mb-2">Link no válido</h1>
          <p className="text-muted-foreground text-sm">
            Este enlace expiró o fue revocado. Pedile a tu coach uno nuevo.
          </p>
        </div>
      </div>
    );
  }

  const routineDisabled = !data.program || !!data.suspended;

  let content: JSX.Element;
  if (view === "routine" && data.program) {
    content = <ClientPortalView data={data} showDownloadPdf={false} onBack={() => setView("home")} onWorkoutActiveChange={setInWorkout} onDayCompleted={reloadSessions} completedDayBlockIds={sessionsData?.completed_block_ids_this_week ?? []} />;
  } else if (view === "progress" && token) {
    content = (
      <ProgressView
        token={token}
        clientName={data.client.name}
        brandName={data.brand?.brand_name}
        onBack={() => setView("home")}
      />
    );
  } else if (view === "membership" && token) {
    content = (
      <MembershipView
        token={token}
        clientId={data.client.id}
        brandName={data.brand?.brand_name}
        onBack={() => setView("home")}
      />
    );
  } else {
    content = (
      <ClientDashboard
        data={data}
        sessionsData={sessionsData}
        onOpenRoutine={() => setView("routine")}
        onOpenProgress={() => setView("progress")}
      />
    );
  }

  return (
    <div className="min-h-screen transition-colors duration-300" style={{ backgroundColor: colors.bg, color: colors.text }}>
      {token && <ClientUpdateNotice key={token} token={token} />}
      {offline && (
        <button
          type="button"
          onClick={handleRetry}
          className="w-full flex items-center justify-center gap-2 py-2 text-[11px] font-medium"
          style={{ backgroundColor: colors.bgCard, color: colors.textMuted }}
        >
          {retrying ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <WifiOff className="h-3 w-3" />
          )}
          Sin conexión · tocá para reintentar
        </button>
      )}
      {view === "home" ? (
        <PullToRefresh onRefresh={reload}>
          {token && <EnablePushBanner token={token} />}
          {content}
        </PullToRefresh>
      ) : (
        content
      )}
      {!(view === "routine" && inWorkout) && <BottomNav
        active={view}
        onChange={(v) => {
          if (v === "routine" && routineDisabled) {
            toast.error("Tu plan no está activo todavía");
            return;
          }
          setView(v);
        }}
        routineDisabled={routineDisabled}
        showMembership={membershipEnabled}
        membershipAlert={membershipAlert}
        dark={dark}
        onToggleDark={toggleDark}
      />}
    </div>
  );
}
