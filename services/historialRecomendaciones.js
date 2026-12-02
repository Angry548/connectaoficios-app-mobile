const normalizar = (texto) => texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function alcanceSolicitado(mensaje) {
  const texto = normalizar(mensaje);
  if (/\b(?:sin importar|independientemente de|sin (?:filtr[oa]r?|restriccion)(?: por| de)?) (?:la |mi |su )?(?:ubicacion|zona|cobertura)\b/.test(texto)) return 'todos';
  if (/\b(?:solo|solamente|unicamente|exclusivamente)\b.{0,65}\b(?:mi zona|mi ubicacion|cobertura directa)\b/.test(texto)) return 'directos';
  if (/\b(?:fuera de (?:mi|la) zona|tambien (?:a )?los (?:de fuera|que no cubren)|otras zonas)\b/.test(texto)) return 'externos';
  if (/\b(?:otras|mas) (?:opciones|alternativas|profesionales) cercan[oa]s\b/.test(texto)) return 'cercanos';
  return null;
}

export function resumenProfesional(servicio) {
  return {
    id: servicio.id, perfilTrabajadorId: servicio.perfilTrabajadorId, titulo: servicio.titulo,
    tarifaMinima: servicio.tarifaMinima, coberturaDirecta: servicio.coberturaDirecta,
    porRadio: servicio.porRadio, porZona: servicio.porZona, origenDistancia: servicio.origenDistancia,
    zonaReferencia: servicio.zonaReferencia,
    distanciaKm: Number.isFinite(servicio.distanciaKm) ? Math.round(servicio.distanciaKm) : null,
    reputacion: servicio.reputacion ? {
      promedioCalificacion: servicio.reputacion.promedioCalificacion, totalResenas: servicio.reputacion.totalResenas,
    } : null,
  };
}

export function restaurarGrupos(guardada, turnos) {
  if (guardada.grupos) return guardada.grupos;
  const lista = guardada.resultados?.lista;
  if (!Array.isArray(lista) || !lista.length) return {};
  const ultimoAsistente = [...turnos].reverse().find((turno) => turno.rol === 'ASISTENTE');
  const turno = ultimoAsistente ?? turnos.at(-1);
  if (!turno) return {};
  return { [turno.id]: {
    lista, categoriaNombre: guardada.resultados.categoriaNombre, filtros: guardada.resultados.filtros,
    mostrados: Math.min(lista.length, ((guardada.pagina ?? 0) + 1) * 5),
    incompleto: guardada.resultados.incompleto, sinReferencia: guardada.resultados.sinReferencia,
    alcance: 'automatico',
  } };
}
