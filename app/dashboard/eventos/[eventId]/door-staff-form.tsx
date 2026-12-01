"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase/client";

export function DoorStaffForm({ eventId }: { eventId: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function addStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !email.trim()) return;
    setBusy(true);
    setNotice("");
    try {
      const { data, error } = await supabase.rpc("add_door_staff", {
        p_event_id: eventId,
        p_email: email.trim(),
      });
      if (error) throw error;
      if (data === "not_found") setNotice("No hay una cuenta con ese correo. Pide a la persona que cree su acceso primero.");
      else if (data === "access_denied") setNotice("No tienes permiso para asignar personal a este evento.");
      else { setNotice("Acceso de puerta concedido."); setEmail(""); }
    } catch {
      setNotice("No pudimos conceder el acceso. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="door-staff-section" aria-labelledby="door-staff-title">
    <div className="manifest-heading"><div><p className="dashboard-kicker">Equipo de puerta</p><h2 id="door-staff-title">Asignar acceso</h2></div></div>
    <p>La persona necesita una cuenta de Door List. Podrá validar entradas solo para este evento.</p>
    <form onSubmit={addStaff}><label htmlFor="door-staff-email">Correo del personal</label><div><input id="door-staff-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={busy} /><button type="submit" disabled={busy}>{busy ? "Asignando…" : "Dar acceso"}</button></div></form>
    {notice && <p className="door-staff-notice" role="status" aria-live="polite">{notice}</p>}
  </section>;
}
