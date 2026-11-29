// Contrato ValidadorAdjunto del backend HU-04 (V005): 5 MiB por archivo.
export const MAXIMO_ADJUNTO = 5 * 1024 * 1024;
export const MAXIMO_IMAGENES_CHAT = 10;
export const FORMATOS_ADJUNTO = Object.freeze({
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  pdf: 'application/pdf', doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain', csv: 'text/csv', rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', odp: 'application/vnd.oasis.opendocument.presentation',
});

export function validarAdjunto(archivo, { tipo = null } = {}) {
  const nombre = archivo?.name || archivo?.fileName || '';
  const extension = nombre.split('.').pop()?.toLowerCase();
  const mime = archivo?.mimeType?.toLowerCase();
  const esperado = FORMATOS_ADJUNTO[extension];
  const esImagen = ['jpg', 'jpeg', 'png', 'webp'].includes(extension);
  if (!archivo?.uri || !esperado || esperado !== mime || (tipo === 'IMAGE' && !esImagen) || (tipo === 'DOCUMENT' && esImagen)) return 'Este tipo de archivo no está permitido.';
  const bytes = archivo.size ?? archivo.fileSize;
  if (!Number.isFinite(bytes) || bytes <= 0) return 'No se pudo verificar el tamaño del archivo.';
  if (bytes > MAXIMO_ADJUNTO) return 'El archivo supera el tamaño máximo permitido de 5 MB.';
  return null;
}

export function validarImagenesChat(archivos) {
  if (!Array.isArray(archivos) || !archivos.length) return 'Selecciona al menos una imagen.';
  if (archivos.length > MAXIMO_IMAGENES_CHAT) return `Puedes enviar hasta ${MAXIMO_IMAGENES_CHAT} imágenes en un mensaje.`;
  for (const archivo of archivos) {
    const error = validarAdjunto(archivo, { tipo: 'IMAGE' });
    if (error) return error;
  }
  return null;
}
