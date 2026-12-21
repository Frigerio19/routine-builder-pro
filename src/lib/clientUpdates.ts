import { supabase } from "@/integrations/supabase/client";

// Keep this release aligned with the two token RPCs in Supabase.
export const CLIENT_UPDATE_RELEASE = "guided-workout-2026-12";

async function requestStatus(token: string, accept: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc(
    accept ? "accept_client_update_by_token" : "client_update_status_by_token",
    { _token: token },
  );
  if (error || !data || typeof data !== "object" || !("accepted" in data) || typeof data.accepted !== "boolean") {
    throw new Error("No pudimos guardar o consultar la aceptación. Probá de nuevo con conexión.");
  }
  return data.accepted;
}

export const getClientUpdateAccepted = (token: string) => requestStatus(token, false);
export const acceptClientUpdate = (token: string) => requestStatus(token, true);