export function resumenMensaje(mensaje, usuarioId) {
  if (!mensaje) return 'Sin mensajes';
  if (mensaje.eliminadoParaTodos) return 'Mensaje eliminado';
  const prefijo = Number(mensaje.remitenteId) === Number(usuarioId) ? 'Tú: ' : '';
  const cantidadFotos = mensaje.adjuntos?.length || 0;
  const contenido = mensaje.tipo === 'IMAGE' ? (cantidadFotos > 1 ? `${cantidadFotos} fotos` : 'Foto')
    : mensaje.tipo === 'DOCUMENT' ? (mensaje.adjuntos?.[0]?.nombre || 'Documento')
      : mensaje.tipo === 'STICKER' ? 'Sticker' : mensaje.contenido || '';
  return prefijo + contenido;
}
