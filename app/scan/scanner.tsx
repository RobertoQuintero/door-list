"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { IScannerControls } from "@zxing/browser";
import { BrowserQRCodeReader } from "@zxing/browser";
import { useOrganizerSession } from "@/components/dashboard-session-provider";
import { supabase } from "@/lib/supabase/client";
import { mapOrganizerEvent, type OrganizerEventRow } from "@/lib/supabase/mappers";
import type { OrganizerEvent, ScanResult } from "@/lib/types";

type ViewState = "idle" | "checking" | "valid" | "used" | "not_found" | "admitted" | "error";

export function DoorScanner() {
  const user = useOrganizerSession();
  const [events, setEvents] = useState<OrganizerEvent[]>([]);
  const [eventsState, setEventsState] = useState<"loading" | "ready" | "error">("loading");
  const [eventId, setEventId] = useState("");
  const [cameraState, setCameraState] = useState<"off" | "starting" | "on" | "error">("off");
  const [viewState, setViewState] = useState<ViewState>("idle");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const readingRef = useRef(false);
  const verifyRef = useRef<(code: string) => Promise<void>>(async () => {});

  const loadEvents = useCallback(async () => {
    if (!supabase) return;
    setEventsState("loading");
    const { data, error } = await supabase.rpc("get_door_events");
    if (error) { setEventsState("error"); return; }
    const nextEvents = ((data ?? []) as OrganizerEventRow[]).map(mapOrganizerEvent);
    setEvents(nextEvents);
    setEventId((current) => nextEvents.some((event) => event.id === current) ? current : (nextEvents[0]?.id ?? ""));
    setEventsState("ready");
  }, []);

  useEffect(() => { void Promise.resolve().then(loadEvents); }, [loadEvents, user.id]);

  const stopCamera = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraState("off");
  }, []);

  const verify = useCallback(async (code: string, commit = false) => {
    if (!supabase || !eventId || busy) return;
    setBusy(true);
    setViewState("checking");
    setNotice("");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("session");
      const response = await fetch("/api/scan", {
        method: commit ? "POST" : "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventId, code: code.trim().toLowerCase() }),
      });
      if (response.status === 404) { setResult(null); setViewState("not_found"); return; }
      if (response.status === 409) { setViewState("used"); return; }
      if (!response.ok) throw new Error("request");
      const payload = await response.json() as ScanResult;
      setResult(payload);
      setViewState(commit ? "admitted" : payload.status);
      if (commit) window.dispatchEvent(new Event("door-list:checkin"));
    } catch {
      setNotice("No pudimos comprobar la entrada. Revisa la conexión e inténtalo de nuevo.");
      setViewState("error");
    } finally {
      setBusy(false);
    }
  }, [busy, eventId]);
  useEffect(() => { verifyRef.current = verify; }, [verify]);

  useEffect(() => {
    if (!eventId || viewState !== "idle") return;
    let cancelled = false;
    const video = videoRef.current;
    const start = async () => {
      try {
        setCameraState("starting");
        const reader = new BrowserQRCodeReader();
        const controls = await reader.decodeFromVideoDevice(undefined, video ?? undefined, (decoded, _error, scannerControls) => {
          if (!decoded || readingRef.current) return;
          readingRef.current = true;
          scannerControls.stop();
          controlsRef.current = null;
          setCameraState("off");
          void verifyRef.current(decoded.getText());
        });
        if (cancelled || readingRef.current) controls.stop();
        else { controlsRef.current = controls; setCameraState("on"); }
      } catch {
        if (!cancelled) setCameraState("error");
      }
    };
    void start();
    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
      if (video?.srcObject) {
        (video.srcObject as MediaStream).getTracks().forEach((track) => track.stop());
      }
    };
  }, [eventId, viewState, cameraAttempt]);

  function reset() {
    readingRef.current = false;
    setResult(null);
    setManualCode("");
    setEmail("");
    setNotice("");
    setViewState("idle");
    setCameraState("off");
  }

  function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!manualCode.trim()) return;
    readingRef.current = true;
    stopCamera();
    void verify(manualCode);
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !eventId || busy || !email.trim()) return;
    readingRef.current = true;
    stopCamera();
    setBusy(true);
    setResult(null);
    setNotice("");
    setViewState("checking");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("session");
      const response = await fetch("/api/scan/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventId, email: email.trim() }),
      });
      if (response.status === 404) { setViewState("not_found"); return; }
      if (!response.ok) throw new Error("request");
      const payload = await response.json() as ScanResult;
      setResult(payload);
      setViewState(payload.status);
    } catch {
      setNotice("No pudimos buscar al asistente. Revisa la conexión e inténtalo de nuevo.");
      setViewState("error");
    } finally {
      setBusy(false);
    }
  }

  const selectedEvent = events.find((event) => event.id === eventId);
  const hasResult = viewState === "valid" || viewState === "used" || viewState === "not_found" || viewState === "admitted";

  return <main className="scan-page">
    <header className="scan-header"><Link href="/dashboard">← Panel</Link><h1>Control de acceso</h1></header>
    <section className="scan-workspace" aria-label="Lector de entradas">
      <div className="scan-event-picker">
        <label htmlFor="scan-event">Evento en puerta</label>
        {eventsState === "loading" ? <p role="status">Cargando eventos…</p> : eventsState === "error" ? <div role="alert"><p>No pudimos cargar los eventos.</p><button type="button" onClick={() => void loadEvents()}>Reintentar</button></div> : events.length === 0 ? <p>Aún no hay eventos publicados. Crea uno desde el panel para empezar.</p> : <select id="scan-event" value={eventId} disabled={busy} onChange={(event) => { stopCamera(); readingRef.current = false; setEventId(event.target.value); setViewState("idle"); setResult(null); }}>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>}
      </div>

      <div className="scan-viewport" aria-label="Vista de cámara">
        <video ref={videoRef} autoPlay muted playsInline />
        <div className="scan-frame" aria-hidden="true" />
        {cameraState === "starting" && <p className="scan-camera-note" role="status">Abriendo cámara…</p>}
        {cameraState === "error" && viewState === "idle" && <p className="scan-camera-note" role="alert">No se pudo abrir la cámara. Revisa los permisos o usa el código manual.</p>}
        {cameraState === "on" && viewState === "idle" && <p className="scan-camera-note">Coloca el QR dentro del marco</p>}
      </div>

      <div className={`scan-result scan-result-${viewState}`} role={viewState === "error" || viewState === "not_found" || viewState === "used" ? "alert" : "status"} aria-live="polite">
        {viewState === "idle" && <><strong>Lista para leer</strong><span>Apunta al QR de la entrada.</span></>}
        {viewState === "checking" && <><strong>Comprobando…</strong><span>Espera un momento.</span></>}
        {viewState === "valid" && <><strong>Válida</strong><span>{result?.attendeeName} · {result?.ticketTypeName}</span></>}
        {viewState === "used" && <><strong>Usada</strong><span>{result?.attendeeName ? `${result.attendeeName} · ` : ""}Esta entrada ya registró acceso.</span></>}
        {viewState === "not_found" && <><strong>No encontrada</strong><span>Comprueba el evento y el correo o el código completo.</span></>}
        {viewState === "admitted" && <><strong>Acceso registrado</strong><span>{result?.attendeeName} · El check-in ya aparece en el panel.</span></>}
        {viewState === "error" && <><strong>No se pudo comprobar</strong><span>{notice}</span></>}
      </div>

      <div className="scan-actions">
        {viewState === "valid" && <button className="scan-primary" disabled={busy} type="button" onClick={() => result?.ticketCode && void verify(result.ticketCode, true)}>Marcar check-in</button>}
        {hasResult || viewState === "error" ? <button className="scan-secondary" type="button" onClick={reset}>Leer otra entrada</button> : null}
        {viewState === "idle" && cameraState === "error" && <button className="scan-secondary" type="button" onClick={() => setCameraAttempt((attempt) => attempt + 1)}>Reintentar cámara</button>}
      </div>

      <form className="scan-manual" onSubmit={submitManual}>
        <label htmlFor="scan-code">Código manual</label>
        <div><input id="scan-code" value={manualCode} onChange={(event) => setManualCode(event.target.value)} placeholder="Pega el código completo" autoCapitalize="none" autoComplete="off" spellCheck={false} disabled={!eventId || busy} /><button type="submit" disabled={!eventId || busy || !manualCode.trim()}>Comprobar</button></div>
        <p>Si no se puede leer el QR, pide el código completo de la entrada.</p>
      </form>
      <form className="scan-manual" onSubmit={submitEmail}>
        <label htmlFor="scan-email">Buscar por correo</label>
        <div><input id="scan-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="correo@ejemplo.com" autoCapitalize="none" autoComplete="email" maxLength={320} required disabled={!eventId || busy} /><button type="submit" disabled={!eventId || busy || !email.trim()}>Buscar</button></div>
        <p>Usa el correo del registro si no se puede leer el QR.</p>
      </form>
      {selectedEvent && <Link className="scan-dashboard-link" href={`/dashboard/eventos/${selectedEvent.id}`}>Ver lista del evento →</Link>}
    </section>
  </main>;
}
