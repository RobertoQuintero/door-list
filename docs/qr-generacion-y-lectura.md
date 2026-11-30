# QR de entradas: generación y lectura

## Recomendación

Generar los QR en el servidor con `qrcode` y leerlos en la cámara del navegador con `@zxing/browser`. Esta es una recomendación para una implementación futura; el lector de cámara y la validación de acceso todavía no están implementados.

## Generación en el servidor

| Opción | Ventajas | Consideraciones |
| --- | --- | --- |
| [`qrcode`](https://github.com/soldair/node-qrcode/blob/v1.5.4/README.md) | Genera PNG con `toBuffer` para adjuntar al correo y SVG con `toString` para entregar desde el servidor. Ya está instalado y se usa en `lib/ticket-email.ts`. | Para mostrar el QR en la página habría que servir la imagen o el SVG desde el servidor. |
| [`qrcode.react`](https://github.com/zpao/qrcode.react/blob/v4.2.0/README.md) | `QRCodeSVG` genera un elemento SVG dentro de React. Ya está instalado y se usa en `app/entradas/[code]/page.tsx`. | La página actual es un componente cliente que carga la entrada en el navegador. Para generar el QR en el servidor habría que trasladar allí la carga y el renderizado. No sustituye el PNG adjunto al correo. |

**Elección: `qrcode`.** Aprovecha la generación de PNG existente y permite usar la misma biblioteca para la página web sin depender de la carga del ticket en el cliente. Mantener una zona blanca de cuatro módulos y contraste alto ayuda a la lectura; el código del correo usa actualmente `margin: 3`, mientras la página usa `marginSize={4}`.

## Lectura con cámara

| Opción | Ventajas | Consideraciones |
| --- | --- | --- |
| [`@zxing/browser`](https://github.com/zxing-js/browser/blob/master/README.md) | `BrowserQRCodeReader` lee QR continuamente desde vídeo; `decodeFromVideoDevice` devuelve controles con `stop()`. Permite construir una pantalla de acceso propia. | Hay que implementar los controles y estados de la interfaz. |
| [`html5-qrcode`](https://github.com/mebjas/html5-qrcode/blob/master/README.md) | Ofrece interfaz preparada y API de bajo nivel; permite limitar el formato a QR y configurar FPS y región de lectura. | Su interfaz preparada puede requerir adaptación a la UI del proyecto; la API de bajo nivel también exige gestionar el ciclo de la cámara. |

**Elección: `@zxing/browser`.** La pantalla de acceso puede usar una interfaz propia y limitar el lector a QR. Al desmontar la pantalla o completar una lectura, detener la cámara con los controles devueltos.

## Contrato de implementación pendiente

1. Generar en el servidor el QR del código de entrada; conservar el PNG del correo y servir la imagen de la entrada desde una ruta protegida según la política de acceso que se defina.
2. Cargar el lector de cámara en un componente cliente, porque necesita vídeo y APIs del navegador. Ofrecer entrada manual del código como alternativa cuando la cámara no esté disponible.
3. Enviar el valor leído a una operación de servidor que verifique el evento, el estado de la entrada y los permisos del operador. Leer el QR no debe marcar la entrada como utilizada por sí solo; el registro de acceso debe ser una operación controlada e idempotente.

Fuentes consultadas mediante Context7: documentación de `qrcode` v1.5.4, `qrcode.react` v4.2.0, `@zxing/browser` y `html5-qrcode` (enlaces en las tablas).
