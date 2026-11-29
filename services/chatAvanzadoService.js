import apiJava from './apiJava';
import { normalizarMensaje } from './mensajeService';

export const CODIGOS_REACCION = Object.freeze(['LOVE', 'LAUGH', 'WOW', 'SAD', 'THANKS', 'FIRE']);

export const chatAvanzadoService = {
  enviarImagenes: async (conversacionId, archivos, caption = '') => {
    const datos = new FormData();
    datos.append('conversacionId', String(conversacionId));
    if (caption.trim()) datos.append('caption', caption.trim());
    archivos.forEach((archivo, index) => datos.append('archivos', {
      uri: archivo.uri,
      name: archivo.name || archivo.fileName || `imagen-${index + 1}.jpg`,
      type: archivo.mimeType,
    }));
    return normalizarMensaje((await apiJava.post('/api/mensajes/imagenes', datos, { headers: { 'Content-Type': 'multipart/form-data' } })).data);
  },
  reaccionar: async (mensajeId, emojiCodigo) => (await apiJava.put(`/api/mensajes/${mensajeId}/reacciones`, { emojiCodigo })).data,
  eliminarReaccion: async mensajeId => apiJava.delete(`/api/mensajes/${mensajeId}/reacciones`),
  ocultarMensaje: async mensajeId => apiJava.delete(`/api/mensajes/${mensajeId}/para-mi`),
  eliminarParaTodos: async mensajeId => apiJava.delete(`/api/mensajes/${mensajeId}/para-todos`),
  vaciarConversacion: async conversacionId => apiJava.delete(`/api/conversaciones/${conversacionId}/mensajes`),
  reenviar: async (mensajeId, conversacionDestinoId) => normalizarMensaje((await apiJava.post(`/api/mensajes/${mensajeId}/reenvios`, { conversacionDestinoId })).data),
  listarRecursos: async (conversacionId, { tipo = 'TODOS', page = 0, size = 20 } = {}) => (await apiJava.get(`/api/conversaciones/${conversacionId}/recursos`, { params: { tipo, page, size } })).data,
};

export function actualizarReacciones(mensaje, reaccion, usuarioId) {
  const lista = (mensaje?.reacciones || []).filter(item => Number(item.usuarioId) !== Number(usuarioId));
  if (reaccion?.emojiCodigo) lista.push(reaccion);
  return { ...mensaje, reacciones: lista };
}
