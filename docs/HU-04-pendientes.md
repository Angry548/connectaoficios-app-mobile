# HU-04 mobile: contrato desplegado V005 y alcance de esta iteración

El listado de conversaciones usa `GET /api/conversaciones/paginadas`, con `ultimaActividad`, `ultimoMensaje` y `noLeidos`; STOMP conecta a `/ws` con `Authorization: Bearer <JWT>` en CONNECT y escucha `/topic/conversaciones/{id}`, `/presencia` y `/reacciones`. Los mensajes se deduplican por ID.

`Mensaje.fechaEnvio` es `LocalDateTime`, generado con `LocalDateTime.now()` y serializado sin offset. En Render, su zona observada es UTC; mobile lo interpreta como UTC y presenta usando la zona horaria del dispositivo. El backend debería migrar a `Instant`/`OffsetDateTime` para declarar la zona en el contrato.

Adjuntos: `POST /api/mensajes/adjunto` usa multipart `conversacionId`, `tipo` (`IMAGE` o `DOCUMENT`) y `archivo`; `POST /api/mensajes/imagenes` usa partes múltiples `archivos` y `caption` opcional (máximo 10 imágenes). La descarga es `GET /api/adjuntos/{id}/contenido` con JWT y autorización por participación. Java permite JPEG/JPG, PNG, WEBP y documentos PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV, RTF, ODT/ODS/ODP, validados por MIME, extensión y contenido, máximo 5 MiB cada archivo.

Reacciones: `PUT/GET/DELETE /api/mensajes/{id}/reacciones`, códigos `LOVE`, `LAUGH`, `WOW`, `SAD`, `THANKS`, `FIRE`. Reenvío: `POST /api/mensajes/{id}/reenvios` con `conversacionDestinoId`. Borrado por usuario: `DELETE /api/mensajes/{id}/para-mi`; borrado global del remitente: `DELETE /api/mensajes/{id}/para-todos`; vaciado propio: `DELETE /api/conversaciones/{id}/mensajes`. Recursos paginados: `GET /api/conversaciones/{id}/recursos?tipo=TODOS|IMAGEN|DOCUMENTO|ENLACE&page=0&size=20`.

Expo Go omite el registro y listeners de push remotas; el chat, STOMP, presencia, badges, archivos y notificaciones internas siguen activos. La push real requiere Development Build con SDK 58.

Pendiente de esta iteración: descarga automática configurable de imágenes recibidas, rotar/recortar en el preview, perfil enriquecido con campos del backend, gesto de swipe/zoom en el visor y prueba de push en Development Build. En el visor hay guardado manual con permiso solicitado al pulsar Guardar, y compartir la copia autenticada. Los documentos se descargan con JWT y se pasan al diálogo del sistema para abrir/compartir; la app no incluye un visor ofimático integrado.


El catalogo persistente de reacciones admite LOVE, LAUGH, WOW, SAD, THANKS y FIRE. Ampliarlo requiere actualizar el contrato y la validacion del backend. El endpoint actual no ofrece thumbnails: las miniaturas usan la descarga autenticada y cache local.
