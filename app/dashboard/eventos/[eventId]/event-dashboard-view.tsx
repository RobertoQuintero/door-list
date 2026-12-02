"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useOrganizerSession } from "@/components/dashboard-session-provider";
import { formatEventDateTime, formatRegistrationDateTime } from "@/lib/format";
import { isActiveRegistration } from "@/lib/export/attendees-csv";
import { supabase } from "@/lib/supabase/client";
import { mapEventDashboard, type OrganizerEventDashboardRow } from "@/lib/supabase/mappers";
import type { EventDashboard, RegistrationTrendPoint, RegistrationTrendResponse } from "@/lib/types";
import { AttendeeCsvDownload } from "./attendee-csv-download";
import { DoorStaffForm } from "./door-staff-form";
import { RegistrationTrendChart } from "./registration-trend-chart";
import { ResendTicketButton } from "./resend-ticket-button";

const ticketStatusLabels = { valid: "Vigente", used: "Usada", revoked: "Revocada" } as const;

async function fetchRegistrationTrend(eventId: string) {
  if (!supabase) throw new Error("Supabase is not configured");

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Missing organizer session");

  const response = await fetch(`/api/events/${eventId}/registrations-by-day`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error("Registration trend request failed");

  const payload = await response.json() as RegistrationTrendResponse;
  return payload.data;
}

export function EventDashboardView({ eventId }: { eventId: string }) {
  const user = useOrganizerSession();
  const [dashboard, setDashboard] = useState<EventDashboard | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [registrationTrend, setRegistrationTrend] = useState<RegistrationTrendPoint[]>([]);
  const [trendState, setTrendState] = useState<"loading" | "ready" | "error">("loading");

  async function retryRegistrationTrend() {
    setTrendState("loading");
    try {
      setRegistrationTrend(await fetchRegistrationTrend(eventId));
      setTrendState("ready");
    } catch {
      setTrendState("error");
    }
  }

  useEffect(() => {
    async function loadDashboard() {
      if (!supabase) return;
      try {
        const { data, error } = await supabase.rpc("get_organizer_event_dashboard", { p_event_id: eventId });
        if (error) {
          setState("error");
          return;
        }
        const result = mapEventDashboard((data ?? []) as OrganizerEventDashboardRow[]);
        setDashboard(result);
        setState(result ? "ready" : "missing");
      } catch {
        setState("error");
      }
    }
    async function loadInitialRegistrationTrend() {
      try {
        setRegistrationTrend(await fetchRegistrationTrend(eventId));
        setTrendState("ready");
      } catch {
        setTrendState("error");
      }
    }
    void loadDashboard();
    void loadInitialRegistrationTrend();
    const refreshVisibleDashboard = () => {
      if (document.visibilityState === "visible") void loadDashboard();
    };
    const refreshTimer = window.setInterval(refreshVisibleDashboard, 10000);
    document.addEventListener("visibilitychange", refreshVisibleDashboard);
    window.addEventListener("door-list:checkin", refreshVisibleDashboard);
    return () => {
      window.clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", refreshVisibleDashboard);
      window.removeEventListener("door-list:checkin", refreshVisibleDashboard);
    };
  }, [eventId, user.id]);

  if (state === "loading") return <main className="dashboard-main"><p className="dashboard-message">Preparando el manifiesto…</p></main>;
  if (state === "error") return <main className="dashboard-main"><Link className="dashboard-back" href="/dashboard">← Volver al panel</Link><p className="dashboard-message error" role="alert">No pudimos cargar este evento. Actualiza la página para intentarlo de nuevo.</p></main>;
  if (state === "missing" || !dashboard) return <main className="dashboard-main"><Link className="dashboard-back" href="/dashboard">← Volver al panel</Link><div className="dashboard-empty"><strong>Evento no disponible.</strong><p>No existe o no tienes permiso para consultar sus registros.</p></div></main>;

  const { event, ticketTypes, registrations } = dashboard;
  const activeRegistrations = registrations.filter(isActiveRegistration);
  const hasAttendees = activeRegistrations.length > 0;
  const activeTicketTypes = ticketTypes.map((ticketType) => ({
    ...ticketType,
    registeredCount: activeRegistrations.filter((registration) => registration.ticketTypeId === ticketType.id).length,
  }));

  return <main className="dashboard-main event-dashboard-detail">
    <Link className="dashboard-back" href="/dashboard">← Todos los eventos</Link>
    <Link className="dashboard-scan-link" href="/scan">Abrir lector de entradas →</Link>
    <header className="event-dashboard-header">
      <div><p className="dashboard-kicker">Manifiesto de acceso</p><h1>{event.title}</h1><p>{formatEventDateTime(event.startsAt)} · {event.place}</p></div>
      <div className="event-total"><span>Registros</span><strong>{activeRegistrations.length}</strong><small>de {event.maxCapacity} lugares</small></div>
    </header>

    <DoorStaffForm eventId={eventId} />

    <section className="registration-trend-section" aria-labelledby="registration-trend-title" aria-busy={trendState === "loading"}>
      <div className="manifest-heading"><div><p className="dashboard-kicker">Ritmo de registro</p><h2 id="registration-trend-title">Registros por día</h2></div>{trendState === "ready" && <span>{registrationTrend.length} {registrationTrend.length === 1 ? "día" : "días"}</span>}</div>
      {trendState === "loading" && <div className="registration-chart-skeleton"><span className="registration-chart-status" role="status">Cargando registros por día…</span><div aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((bar) => <i key={bar} />)}</div></div>}
      {trendState === "error" && <div className="dashboard-message error" role="alert"><p>No pudimos cargar los registros por día.</p><button className="registration-chart-retry" type="button" onClick={() => void retryRegistrationTrend()}>Reintentar</button></div>}
      {trendState === "ready" && registrationTrend.every((point) => point.count === 0) && <div className="dashboard-empty compact"><strong>Aún no hay registros</strong><p>La actividad diaria aparecerá aquí cuando llegue la primera persona.</p></div>}
      {trendState === "ready" && registrationTrend.some((point) => point.count > 0) && <RegistrationTrendChart points={registrationTrend} />}
    </section>

    <section className="ticket-capacity-section" aria-labelledby="ticket-capacity-title">
      <div className="manifest-heading"><div><p className="dashboard-kicker">Distribución</p><h2 id="ticket-capacity-title">Tipos de entrada</h2></div><span>{ticketTypes.length} {ticketTypes.length === 1 ? "tipo" : "tipos"}</span></div>
      {ticketTypes.length ? <div className="ticket-capacity-grid">{activeTicketTypes.map((ticketType) => {
        const percentage = ticketType.maxCapacity ? Math.min(100, ticketType.registeredCount / ticketType.maxCapacity * 100) : 0;
        return <article className="ticket-capacity-card" key={ticketType.id}>
          <div><h3>{ticketType.name}</h3><p>{ticketType.maxCapacity === null ? <strong>Sin límite</strong> : <><strong>{ticketType.registeredCount}</strong> / {ticketType.maxCapacity}</>}</p></div>
          {ticketType.maxCapacity === null ? <small>Sin límite de entradas</small> : <><div className="admission-strip" aria-label={`${ticketType.registeredCount} de ${ticketType.maxCapacity} lugares vendidos`}><span style={{ width: `${percentage}%` }} /></div><small>{Math.max(0, ticketType.maxCapacity - ticketType.registeredCount)} lugares disponibles</small></>}
        </article>;
      })}</div> : <p className="dashboard-message">Este evento todavía no tiene tipos de entrada.</p>}
    </section>

    <section className="attendee-section" aria-labelledby="attendee-title">
      <div className="manifest-heading"><div><p className="dashboard-kicker">Lista nominal</p><h2 id="attendee-title">Asistentes registrados</h2></div><div><span>{activeRegistrations.length} {activeRegistrations.length === 1 ? "persona" : "personas"}</span>{hasAttendees && <AttendeeCsvDownload eventTitle={event.title} registrations={activeRegistrations} />}</div></div>
      <div className="attendee-table-wrap"><table className="attendee-table">
        <thead><tr><th>Asistente</th><th>Tipo de entrada</th><th>Registro</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>{hasAttendees ? activeRegistrations.map((registration) => <tr key={registration.id}>
          <td data-label="Asistente"><strong>{registration.attendeeName}</strong><a href={`mailto:${registration.attendeeEmail}`}>{registration.attendeeEmail}</a></td>
          <td data-label="Tipo de entrada">{registration.ticketTypeName}</td>
          <td data-label="Registro">{formatRegistrationDateTime(registration.createdAt)}</td>
          <td data-label="Estado"><span className={`ticket-state ${registration.ticketStatus ?? "pending"}`}>{registration.ticketStatus ? ticketStatusLabels[registration.ticketStatus] : "Pendiente"}</span></td>
          <td data-label="Acciones"><ResendTicketButton eventId={eventId} registrationId={registration.id} attendeeName={registration.attendeeName} available={!!registration.ticketCode && !!registration.ticketStatus} /></td>
        </tr>) : <tr><td className="attendee-empty-cell" colSpan={5}><strong>Aún no hay asistentes.</strong><p>Los registros confirmados aparecerán aquí cuando alguien se registre.</p></td></tr>}</tbody>
      </table></div>
    </section>
  </main>;
}
