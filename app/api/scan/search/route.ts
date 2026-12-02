import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { ApiErrorResponse, ScanResult } from "@/lib/types";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type SearchRow = { outcome: "valid" | "used" | "access_denied"; attendee_name: string | null; ticket_type_name: string | null; ticket_code: string | null };

function failure(error: string, status: number) {
  return NextResponse.json<ApiErrorResponse>({ error }, { status });
}

export async function POST(request: Request) {
  let body: { eventId?: unknown; email?: unknown };
  try { body = await request.json(); } catch { return failure("Solicitud inválida.", 400); }
  if (!body || typeof body.eventId !== "string" || !uuid.test(body.eventId) || typeof body.email !== "string" || body.email.trim().length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
    return failure("Introduce un correo válido.", 400);
  }
  const token = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return failure("Inicia sesión para buscar asistentes.", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return failure("Servicio no disponible.", 503);
  try {
    const supabase = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { autoRefreshToken: false, persistSession: false } });
    const { data: auth, error: authError } = await supabase.auth.getUser(token);
    if (authError || !auth.user) return failure("Inicia sesión para buscar asistentes.", 401);
    const { data, error } = await supabase.rpc("find_door_ticket_by_email", { p_event_id: body.eventId, p_email: body.email.trim() });
    if (error) return failure("No pudimos buscar al asistente. Inténtalo de nuevo.", 500);
    const row = (data?.[0] ?? null) as SearchRow | null;
    if (row?.outcome === "access_denied") return failure("No tienes acceso a este evento.", 403);
    if (!row) return failure("Asistente no encontrado.", 404);
    return NextResponse.json<ScanResult>({ status: row.outcome, attendeeName: row.attendee_name, ticketTypeName: row.ticket_type_name, ticketCode: row.ticket_code });
  } catch {
    return failure("No pudimos buscar al asistente. Inténtalo de nuevo.", 500);
  }
}
