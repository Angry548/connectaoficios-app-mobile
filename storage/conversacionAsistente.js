import { Directory, File, Paths } from 'expo-file-system';
import { localStorage } from './localStorage';

const MAX_FOTOS = 16;
const MAX_FOTO_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const nombreValido = (nombre) => typeof nombre === 'string' &&
  /^foto-\d+-\d+\.(?:jpe?g|png|heic|heif|webp|gif|avif)$/.test(nombre);
const clave = (id) => 'asistente:conversacion:v1:' + id;
const carpeta = (id) => new Directory(Paths.document, 'asistente-fotos', String(id));
const colas = new Map();
const revisiones = new Map();
let secuenciaFoto = 0;

function encolar(id, operacion) {
  const usuario = String(id);
  if (!/^[1-9]\d*$/.test(usuario)) return Promise.reject(new Error('Identidad inválida.'));
  const tarea = (colas.get(usuario) ?? Promise.resolve()).catch(() => {}).then(operacion);
  colas.set(usuario, tarea);
  const liberar = () => { if (colas.get(usuario) === tarea) colas.delete(usuario); };
  tarea.then(liberar, liberar);
  return tarea;
}

export const revisionAsistente = (id) => revisiones.get(String(id)) ?? 0;
const vigente = (id, revision) => revision === revisionAsistente(id);

function referencias(conversacion) {
  return new Set((conversacion?.turnos ?? []).map(({ adjunto }) => adjunto?.nombre).filter(nombreValido));
}

function eliminarFoto(id, nombre) {
  if (!nombreValido(nombre)) return;
  const archivo = new File(carpeta(id), nombre);
  if (archivo.exists) archivo.delete();
}

export function uriFotoAsistente(id, adjunto) {
  if (!/^[1-9]\d*$/.test(String(id)) || !nombreValido(adjunto?.nombre)) return null;
  return new File(carpeta(id), adjunto.nombre).uri;
}

export function cargarConversacionAsistente(id, revision) {
  return encolar(id, async () => {
    if (!vigente(id, revision)) return null;
    const conversacion = await localStorage.obtenerJSON(clave(id));
    const directorio = carpeta(id);
    const usadas = referencias(conversacion);
    if (directorio.exists) {
      for (const archivo of directorio.list()) {
        if (!usadas.has(archivo.name)) eliminarFoto(id, archivo.name);
      }
    }
    return conversacion;
  });
}

export function guardarConversacionAsistente(id, revision, conversacion) {
  return encolar(id, async () => {
    if (!vigente(id, revision)) return;
    const anterior = await localStorage.obtenerJSON(clave(id));
    if (!vigente(id, revision)) return;
    await localStorage.guardar(clave(id), conversacion);
    const usadas = referencias(conversacion);
    for (const nombre of referencias(anterior)) {
      if (!usadas.has(nombre)) eliminarFoto(id, nombre);
    }
  });
}

export function copiarFotoAsistente(id, revision, foto) {
  return encolar(id, async () => {
    if (!vigente(id, revision)) return null;
    if (nombreValido(foto.adjunto?.nombre) && new File(carpeta(id), foto.adjunto.nombre).exists) {
      return foto.adjunto;
    }
    const origen = new File(foto.uri);
    const bytes = origen.size;
    if (!origen.exists || !(bytes > 0) || bytes > MAX_FOTO_BYTES) return null;
    const directorio = carpeta(id);
    directorio.create({ intermediates: true, idempotent: true });
    const fotos = directorio.list().filter((archivo) => nombreValido(archivo.name));
    if (fotos.length >= MAX_FOTOS || fotos.reduce((total, archivo) => total + archivo.size, bytes) > MAX_TOTAL_BYTES) return null;
    const extension = foto.uri.match(/\.(jpe?g|png|heic|heif|webp|gif|avif)(?:[?#]|$)/i)?.[1].toLowerCase() ?? 'jpg';
    const nombre = 'foto-' + Date.now() + '-' + (++secuenciaFoto) + '.' + extension;
    const destino = new File(directorio, nombre);
    try {
      await origen.copy(destino);
      if (!vigente(id, revision)) {
        eliminarFoto(id, nombre);
        return null;
      }
      return { nombre, ancho: foto.width, alto: foto.height };
    } catch (error) {
      eliminarFoto(id, nombre);
      throw error;
    }
  });
}

export function descartarFotoAsistente(id, revision, nombre) {
  return encolar(id, async () => {
    if (!vigente(id, revision)) return;
    const conversacion = await localStorage.obtenerJSON(clave(id));
    if (!referencias(conversacion).has(nombre)) eliminarFoto(id, nombre);
  });
}

export function borrarConversacionAsistente(id) {
  revisiones.set(String(id), revisionAsistente(id) + 1);
  return encolar(id, async () => {
    try {
      await localStorage.eliminar(clave(id));
    } finally {
      const directorio = carpeta(id);
      if (directorio.exists) directorio.delete();
    }
  });
}
