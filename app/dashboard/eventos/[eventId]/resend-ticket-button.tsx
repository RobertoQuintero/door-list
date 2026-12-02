"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase/client";
import styles from "./resend-ticket-button.module.css";

export function ResendTicketButton({ eventId, registrationId, attendeeName, available }: { eventId: string; registrationId: string; attendeeName: string; available: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function resend() {
    setState("sending");
    try {
      const { data } = await supabase!.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Missing session");
      const response = await fetch(`/api/events/${eventId}/registrations/${registrationId}/resend`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Resend failed");
      setState("sent");
    } catch {
      setState("error");
    }
  }

  return <div className={styles.action}>
    <button type="button" onClick={() => void resend()} disabled={!available || state === "sending"} aria-label={`Reenviar entrada a ${attendeeName}`}>
      {state === "sending" ? "Reenviando…" : "Reenviar entrada"}
    </button>
    {state === "sent" && <span role="status">Entrada reenviada.</span>}
    {state === "error" && <span role="alert">No pudimos reenviar la entrada. Inténtalo de nuevo.</span>}
    {!available && <span>Entrada no disponible.</span>}
  </div>;
}
