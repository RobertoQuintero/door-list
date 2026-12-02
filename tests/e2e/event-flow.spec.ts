import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

const recipient = "delivered@resend.dev";
const supabaseUrl = process.env.E2E_SUPABASE_URL;
const anonKey = process.env.E2E_SUPABASE_ANON_KEY;
const organizerEmail = process.env.E2E_ORGANIZER_EMAIL;
const organizerPassword = process.env.E2E_ORGANIZER_PASSWORD;
const resendKey = process.env.E2E_RESEND_API_KEY;

test("publica, registra, entrega el QR y registra el acceso", async ({ page, request }) => {
  expect(supabaseUrl, "Configura E2E_SUPABASE_URL con Supabase local").toBeTruthy();
  expect(["localhost", "127.0.0.1", "::1"], "La prueba solo admite Supabase local").toContain(new URL(supabaseUrl!).hostname);
  expect(anonKey, "Configura E2E_SUPABASE_ANON_KEY").toBeTruthy();
  expect(organizerEmail, "Configura E2E_ORGANIZER_EMAIL").toBeTruthy();
  expect(organizerPassword, "Configura E2E_ORGANIZER_PASSWORD").toBeTruthy();
  expect(resendKey, "Configura E2E_RESEND_API_KEY con permisos de lectura y envío").toBeTruthy();
  expect(process.env.E2E_RESEND_FROM_EMAIL, "Configura E2E_RESEND_FROM_EMAIL").toBeTruthy();

  const title = `E2E ${randomUUID()}`;
  const eventDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
  await page.goto("/organizador");
  await page.getByLabel("Correo", { exact: true }).fill(organizerEmail!);
  await page.getByLabel("Contraseña").fill(organizerPassword!);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.getByLabel("Nombre del evento").fill(title);
  await page.getByLabel("Fecha y hora").fill(eventDate);
  await page.getByLabel("Lugar").fill("Sala de pruebas");
  await page.getByLabel("Aforo total").fill("3");
  await page.getByRole("button", { name: "Crear evento" }).click();
  await expect(page.getByText("Evento creado. Ahora agrega los tipos de entrada.")).toBeVisible();
  await page.getByLabel("Tipo de entrada", { exact: true }).fill("General E2E");
  await page.getByLabel("Aforo", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Agregar tipo" }).click();
  await expect(page.getByText("General E2E", { exact: true })).toBeVisible();

  await page.goto("/");
  const card = page.locator("article").filter({ hasText: title });
  await expect(card).toBeVisible();
  await card.getByRole("link", { name: /Reservar lugar/ }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Asistente E2E");
  await page.getByLabel("Correo electrónico").fill(recipient);
  await page.getByRole("button", { name: "Confirmar registro" }).click();
  await expect(page.getByRole("heading", { name: "Tu entrada está lista." })).toBeVisible();
  await expect(page.getByText("Te enviamos la entrada y su QR por correo.")).toBeVisible();
  await page.getByRole("link", { name: /Abrir mi entrada y QR/ }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Válida", { exact: true })).toBeVisible();

  // Resend's delivered@resend.dev is a simulated delivery; no real inbox is used.
  const headers = { Authorization: `Bearer ${resendKey}` };
  let emailId = "";
  await expect.poll(async () => {
    const response = await request.get("https://api.resend.com/emails?limit=100", { headers });
    expect(response.ok()).toBeTruthy();
    const list = await response.json() as { data: { id: string; subject: string; to: string[]; last_event: string }[] };
    const email = list.data.find((item) => item.subject === `Tu entrada para ${title}` && item.to.includes(recipient));
    emailId = email?.id ?? "";
    return email?.last_event;
  }, { timeout: 60_000, intervals: [2_000, 5_000] }).toBe("delivered");
  const emailResponse = await request.get(`https://api.resend.com/emails/${emailId}`, { headers });
  expect(emailResponse.ok()).toBeTruthy();
  const email = await emailResponse.json() as { html: string };
  expect(email.html).toContain("cid:ticket-qr");
  expect(email.html).toContain("Asistente E2E");
  const attachmentsResponse = await request.get(`https://api.resend.com/emails/${emailId}/attachments`, { headers });
  expect(attachmentsResponse.ok()).toBeTruthy();
  const attachments = await attachmentsResponse.json() as { data: { filename: string; download_url: string }[] };
  const attachment = attachments.data.find((item) => item.filename === "entrada-qr.png");
  expect(attachment).toBeTruthy();
  const imageResponse = await request.get(attachment!.download_url);
  expect(imageResponse.ok()).toBeTruthy();
  const image = `data:image/png;base64,${(await imageResponse.body()).toString("base64")}`;

  await page.addInitScript((source) => {
    const media = navigator.mediaDevices ?? Object.defineProperty(navigator, "mediaDevices", { value: {} }).mediaDevices;
    media.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 520;
      canvas.height = 520;
      const picture = new Image();
      picture.src = source;
      await picture.decode();
      canvas.getContext("2d")!.drawImage(picture, 0, 0, 520, 520);
      return canvas.captureStream(10);
    };
  }, image);
  await page.goto("/scan");
  await page.getByLabel("Evento en puerta").selectOption({ label: title });
  await expect(page.getByText("Asistente E2E · General E2E")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Marcar check-in" }).click();
  await expect(page.getByText("Acceso registrado")).toBeVisible();
  await page.getByRole("button", { name: "Leer otra entrada" }).click();
  await expect(page.getByText("Usada", { exact: true })).toBeVisible({ timeout: 30_000 });
});
