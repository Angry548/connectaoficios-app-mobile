import * as FileSystem from 'expo-file-system/legacy';
import { secureStorage } from '../storage/secureStorage';
import { API_CONFIG } from '../config/apiConfig';

const descargas = new Map();

function huellaSesion(token) {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i++) hash = Math.imul(hash ^ token.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

function extensionMime(mime, nombre = '') {
  const mimeExt = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[mime?.toLowerCase()];
  return mimeExt || String(nombre).match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase() || 'bin';
}

export async function descargarAdjuntoChat(adjunto, { permitirDocumento = false } = {}) {
  const id = Number(adjunto?.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('El archivo no es válido.');
  const token = await secureStorage.obtenerToken();
  if (!token) throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
  if (!FileSystem.cacheDirectory) throw new Error('No hay espacio temporal disponible.');
  const mime = String(adjunto.mimeType || '').toLowerCase();
  const mimeImagen = ['image/jpeg', 'image/png', 'image/webp'].includes(mime);
  if (!mimeImagen && !permitirDocumento) throw new Error('El formato de imagen no está permitido.');

  const destino = `${FileSystem.cacheDirectory}chat-media-${huellaSesion(token)}-${id}.${extensionMime(mime, adjunto?.nombre)}`;
  const info = await FileSystem.getInfoAsync(destino);
  if (info.exists && info.size > 0) return destino;
  if (descargas.has(destino)) return descargas.get(destino);
  const promesa = (async () => {
    const resultado = await FileSystem.downloadAsync(`${API_CONFIG.JAVA_URL}/api/adjuntos/${id}/contenido`, destino, { headers: { Authorization: `Bearer ${token}` } });
    if (resultado.status !== 200) {
      await FileSystem.deleteAsync(destino, { idempotent: true });
      throw new Error(resultado.status === 401 ? 'Tu sesión expiró. Inicia sesión nuevamente.' : 'No se pudo cargar el archivo. Inténtalo nuevamente.');
    }
    const contentType = resultado.headers?.['Content-Type'] || resultado.headers?.['content-type'];
    if (mimeImagen && contentType && contentType.split(';')[0].trim().toLowerCase() !== mime) {
      await FileSystem.deleteAsync(destino, { idempotent: true });
      throw new Error('El servidor devolvió un formato de imagen inesperado.');
    }
    const descargada = await FileSystem.getInfoAsync(resultado.uri);
    if (!descargada.exists || !descargada.size) {
      await FileSystem.deleteAsync(destino, { idempotent: true });
      throw new Error('El archivo recibido está vacío.');
    }
    return resultado.uri;
  })();
  descargas.set(destino, promesa);
  try { return await promesa; } finally { descargas.delete(destino); }
}

export function limpiarDescargasEnMemoria() { descargas.clear(); }
