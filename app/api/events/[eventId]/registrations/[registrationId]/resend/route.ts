import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { sendTicketEmail } from "@/lib/ticket-email";
import type { OrganizerEventDashboardRow } from "@/lib/supabase/mappers";
import type { ApiErrorResponse } from "@/lib/types";

export const runtime = "nodejs";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (error: string, status: number) => NextResponse.json<ApiErrorResponse>({ error }, { status });

export async function POST(request: Request, context: { params: Promise<{ eventId: string; registrationId: string }> }) {
  const { eventId, registrationId } = await context.params;
  if (!uuid.test(eventId) || !uuid.test(registrationId)) return fail("Registro no válido.", 400);
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return fail("Inicia sesión para reenviar la entrada.", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return fail("El servicio no está configurado.", 503);

  try {
    const supabase = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: auth, error: authError } = await supabase.auth.getUser(token);
    if (authError || !auth.user) return fail("Tu sesión no es válida.", 401);
    const { data, error } = await supabase.rpc("get_organizer_event_dashboard", { p_event_id: eventId });
    if (error) {
      console.error("Resend ticket lookup failed", error.message);
      return fail("No pudimos reenviar la entrada. Inténtalo de nuevo.", 500);
    }
    const row = ((data ?? []) as OrganizerEventDashboardRow[]).find((item) => item.registration_id === registrationId);
    if (!row) return fail("No encontramos este registro.", 404);
    if (!row.ticket_code || !row.attendee_name || !row.attendee_email || !row.ticket_type_name || !row.ticket_status || row.ticket_status === "revoked") {
      return fail("Esta entrada no está disponible para reenviar.", 409);
    }
    await sendTicketEmail({
      registrationId,
      ticketCode: row.ticket_code,
      attendeeName: row.attendee_name,
      attendeeEmail: row.attendee_email,
      eventTitle: row.event_title,
      eventStartsAt: row.event_starts_at,
      eventPlace: row.event_place,
      ticketTypeName: row.ticket_type_name,
    }, `ticket-resend/${randomUUID()}`);
    return NextResponse.json({ sent: true });
  } catch (error) {
    console.error("Ticket resend failed", error instanceof Error ? error.message : error);
    return fail("No pudimos reenviar la entrada. Inténtalo de nuevo.", 500);
  }
}
