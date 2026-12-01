import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { ApiErrorResponse, ScanRequest, ScanResult } from "@/lib/types";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ScanRow = {
  outcome: "valid" | "used" | "not_found" | "access_denied";
  attendee_name: string | null;
  ticket_type_name: string | null;
  ticket_code: string | null;
};

function failure(error: string, status: number) {
  return NextResponse.json<ApiErrorResponse>({ error }, { status });
}

async function handle(request: Request, commit: boolean) {
  let body: ScanRequest;
  try {
    body = await request.json() as ScanRequest;
  } catch {
    return failure("Solicitud inválida.", 400);
  }
  if (!uuid.test(body.eventId ?? "") || typeof body.code !== "string" || body.code.length > 1024) {
    return failure("Solicitud inválida.", 400);
  }

  const token = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return failure("Inicia sesión para validar entradas.", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return failure("Servicio no disponible.", 503);

  try {
    const supabase = createClient(url, key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: auth, error: authError } = await supabase.auth.getUser(token);
    if (authError || !auth.user) return failure("Inicia sesión para validar entradas.", 401);

    const { data, error } = await supabase.rpc("check_in_ticket", {
      p_event_id: body.eventId,
      p_code: body.code,
      p_commit: commit,
    });
    if (error) {
      console.error("Ticket scan failed", error.message);
      return failure("No pudimos comprobar la entrada. Inténtalo de nuevo.", 500);
    }
    const row = (data?.[0] ?? null) as ScanRow | null;
    if (!row) return failure("No pudimos comprobar la entrada.", 500);
    if (row.outcome === "access_denied") return failure("No tienes acceso a este evento.", 403);
    if (row.outcome === "not_found") return failure("Entrada no encontrada.", 404);
    if (commit && row.outcome === "used") return failure("Esta entrada ya fue usada.", 409);

    return NextResponse.json<ScanResult>({
      status: row.outcome,
      attendeeName: row.attendee_name,
      ticketTypeName: row.ticket_type_name,
      ticketCode: row.ticket_code,
    });
  } catch {
    return failure("No pudimos comprobar la entrada. Inténtalo de nuevo.", 500);
  }
}

export async function PUT(request: Request) {
  return handle(request, false);
}

export async function POST(request: Request) {
  return handle(request, true);
}
