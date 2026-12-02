import { instanteFechaApi } from './fechasChat';

export function actualizarConversacion(lista, mensaje) {
  const anterior = lista.find(item => Number(item.id) === Number(mensaje?.conversacionId));
  if (!anterior || !mensaje?.id || String(anterior.ultimoMensaje?.id) === String(mensaje.id)) return lista;
  const fecha = instanteFechaApi(mensaje.fechaEnvio);
  const fechaAnterior = anterior.ultimoMensaje?.fechaEnvio ? instanteFechaApi(anterior.ultimoMensaje.fechaEnvio) : -Infinity;
  if (!Number.isFinite(fecha) || fecha < fechaAnterior) return lista;
  return lista.map(item => item === anterior ? { ...item, ultimoMensaje: mensaje, ultimaActividad: mensaje.fechaEnvio } : item)
    .sort((a, b) => (instanteFechaApi(b.ultimaActividad || b.fechaCreacion) - instanteFechaApi(a.ultimaActividad || a.fechaCreacion)) || Number(b.id) - Number(a.id));
}
