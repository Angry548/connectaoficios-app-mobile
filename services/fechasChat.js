// Mensaje.fechaEnvio es LocalDateTime y Render opera en UTC. Los timestamps con
// offset conservan su instante; la presentación usa la zona configurada en el dispositivo.
export const ZONA_CHAT = 'America/El_Salvador';
export const zonaDispositivo = () => Intl.DateTimeFormat().resolvedOptions().timeZone || ZONA_CHAT;

export function normalizarFechaApi(fecha) {
  if (fecha instanceof Date) return Number.isNaN(fecha.getTime()) ? null : new Date(fecha.getTime());
  if (typeof fecha !== 'string' || !fecha.trim()) return null;
  const valor = fecha.trim();
  const tieneZona = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(valor);
  const parseada = new Date(tieneZona ? valor : `${valor}Z`);
  return Number.isNaN(parseada.getTime()) ? null : parseada;
}

export function instanteFechaApi(fecha) {
  return normalizarFechaApi(fecha)?.getTime() ?? NaN;
}

function partesFecha(fecha, zona = zonaDispositivo()) {
  const valor = normalizarFechaApi(fecha);
  if (!valor) return null;
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(valor);
  return Object.fromEntries(partes.filter(parte => parte.type !== 'literal').map(({ type, value }) => [type, Number(value)]));
}

export function claveFechaLocal(fecha, zona) {
  const partes = partesFecha(fecha, zona);
  return partes ? `${partes.year}-${String(partes.month).padStart(2, '0')}-${String(partes.day).padStart(2, '0')}` : '';
}

function diaSerial(partes) {
  return partes ? Date.UTC(partes.year, partes.month - 1, partes.day) / 86400000 : NaN;
}

export function etiquetaFechaChat(fecha, ahora = new Date(), zona = zonaDispositivo()) {
  const partes = partesFecha(fecha, zona);
  const partesHoy = partesFecha(ahora, zona);
  if (!partes || !partesHoy) return '';
  const diferencia = diaSerial(partesHoy) - diaSerial(partes);
  if (diferencia === 0) return 'Hoy';
  if (diferencia === 1) return 'Ayer';
  return new Intl.DateTimeFormat('es-SV', {
    timeZone: zona, day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(normalizarFechaApi(fecha));
}

export function formatearHoraLocal(fecha, zona = zonaDispositivo()) {
  const valor = normalizarFechaApi(fecha);
  return valor ? new Intl.DateTimeFormat('es-SV', {
    timeZone: zona, hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(valor) : '';
}

export function formatearActividadConversacion(fecha, ahora = new Date(), zona = zonaDispositivo()) {
  const etiqueta = etiquetaFechaChat(fecha, ahora, zona);
  return etiqueta === 'Hoy' ? formatearHoraLocal(fecha, zona) : etiqueta;
}

export function iniciaGrupoFecha(mensaje, anterior, zona) {
  return !anterior || claveFechaLocal(mensaje?.fechaEnvio, zona) !== claveFechaLocal(anterior?.fechaEnvio, zona);
}
