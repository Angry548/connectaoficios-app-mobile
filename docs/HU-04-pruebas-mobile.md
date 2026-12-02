# HU-04: comprobación manual mobile

Usa dos cuentas participantes en Android. Expo Go permite probar el chat, archivos, presencia y notificaciones internas; push remotas requieren Development Build SDK 58.

1. Envía mensajes en días distintos y alrededor de medianoche. Confirma que `Hoy`/`Ayer` aparezcan antes del primer mensaje de cada fecha, con hora local correcta.
2. Envía un texto largo, expande con `Ver más` y vuelve con `Ver menos`. Inserta varios emojis Unicode en medio del texto y confirma que se envían como `TEXT`.
3. Desde una conversación que no sea la primera, manda un mensaje. Debe subir al primer lugar con preview, hora y badge actualizado, sin duplicarse. Comprueba en cliente y trabajador; abre el chat y confirma que se marca leído.
4. En el chat mantén pulsado un mensaje. Prueba las seis reacciones, reenviar a otro chat, eliminar para ti, eliminar para todos como remitente y quitar tu reacción. Comprueba el estado desde ambas cuentas.
5. En el menú de tres puntos prueba el estilo para este chat, para todos y vaciar. Confirma que vaciar solo afecta tu vista y que no deshabilita el chat.
6. Toca el clip, elige Galería, selecciona varias imágenes, quita una, agrega caption y confirma el envío. Debe renderizarse como una galería de un solo mensaje; toca para cambiar de imagen en fullscreen y compartir.
7. Selecciona documento y prueba PDF, DOCX, XLSX, PPTX, TXT y CSV de menos de 5 MiB. Rechaza tipo inválido, MIME incorrecto, archivo vacío y más de 5 MiB. Toca una tarjeta para abrir el diálogo del sistema.
8. En el menú del chat abre Recursos y revisa filtros Todos, Fotos, Documentos y Enlaces; abre una imagen, documento y link.
9. Comprueba presencia: indicador y `En línea` solo con conexión activa. Prueba dos sesiones del mismo usuario.
10. Completa o cancela una contratación, envía mensaje, recontrata el mismo servicio/trabajador y confirma la conversación permanente y su historial.
11. En Expo Go confirma login sin error de notificaciones; push remotas no se prueban ahí. Luego, en Development Build, prueba notificaciones con app abierta, en background y cerrada, y el tap a la conversación.
