import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import departamentos from '../assets/territorios/departamentos.geo.json';
import puntos from '../assets/territorios/puntos-distritos.json';
import { servicioService } from '../services/servicioService';
import { mensajeError } from '../services/mensajesError';

const nombresDepartamento = new Map(departamentos.features.map(({ properties }) => [properties.codigo, properties.nombre]));
const sinRespuesta = { datos: null, error: '', cargando: true };
const sinProfesionales = { grupos: [], conteos: {} };

function agruparProfesionales(servicios) {
  if (!servicios?.length) return sinProfesionales;
  const { features } = require('../assets/territorios/distritos.geo.json');
  const nombresDistrito = new Map(features.map(({ properties }) => [properties.codigo, properties.nombre]));
  const porDistrito = new Map();
  for (const servicio of servicios) {
    if (!servicio.trabajadorId) continue;
    for (const codigo of servicio.distritos ?? []) {
      if (!nombresDistrito.has(codigo) || !puntos[codigo]) continue;
      if (!porDistrito.has(codigo)) porDistrito.set(codigo, new Map());
      const integrantes = porDistrito.get(codigo);
      if (!integrantes.has(servicio.trabajadorId)) integrantes.set(servicio.trabajadorId, new Map());
      integrantes.get(servicio.trabajadorId).set(servicio.servicioId, servicio);
    }
  }
  const conteos = {};
  const porDepartamento = new Map();
  const grupos = [...porDistrito.entries()].map(([codigo, integrantes]) => {
    const departamento = codigo.slice(0, 2);
    conteos[codigo] = integrantes.size;
    if (!porDepartamento.has(departamento)) porDepartamento.set(departamento, new Set());
    const trabajadores = porDepartamento.get(departamento);
    for (const trabajadorId of integrantes.keys()) trabajadores.add(trabajadorId);
    return {
      codigo,
      localidad: `${nombresDistrito.get(codigo)}, ${nombresDepartamento.get(departamento)}`,
      punto: puntos[codigo],
      profesionales: [...integrantes.values()].map((serviciosDelTrabajador) => [...serviciosDelTrabajador.values()]),
    };
  });
  for (const [departamento, trabajadores] of porDepartamento) conteos[departamento] = trabajadores.size;
  return { grupos, conteos };
}

export function useMarcadoresServicios(activo, filtros) {
  const [consulta, setConsulta] = useState(null);
  const [intento, setIntento] = useState(0);
  const respuestas = useRef(new Map());
  useFocusEffect(useCallback(() => {
    if (!activo) return undefined;
    return () => respuestas.current.clear();
  }, [activo]));

  useFocusEffect(useCallback(() => {
    if (!activo) return undefined;
    // Reutiliza la consulta nacional y la última consulta acotada durante la visita al mapa.
    const alcance = filtros.departamento || filtros.distrito ? 'acotado' : 'nacional';
    const guardada = respuestas.current.get(alcance);
    if (guardada?.filtros === filtros) {
      setConsulta(guardada);
      return undefined;
    }
    const solicitud = new AbortController();
    setConsulta((anterior) => ({ filtros, datos: anterior?.filtros === filtros ? anterior.datos : null, error: '', cargando: true }));
    const espera = setTimeout(async () => {
      try {
        const datos = await servicioService.listarParaMapa(filtros, { signal: solicitud.signal });
        if (!solicitud.signal.aborted) {
          const respuesta = { filtros, datos, error: '', cargando: false };
          respuestas.current.set(alcance, respuesta);
          setConsulta(respuesta);
        }
      } catch (error) {
        if (!solicitud.signal.aborted) {
          setConsulta((anterior) => ({ filtros, datos: anterior.datos, cargando: false,
            error: mensajeError(error, 'No se pudieron cargar los profesionales en el mapa.') }));
        }
      }
    }, 350);
    return () => { clearTimeout(espera); solicitud.abort(); };
  }, [activo, filtros, intento]));

  const estado = consulta?.filtros === filtros ? consulta : sinRespuesta;
  const { grupos, conteos } = useMemo(() => agruparProfesionales(estado.datos?.servicios), [estado.datos]);
  const totalMarcables = useMemo(() => new Set(grupos.flatMap(({ profesionales }) =>
    profesionales.flatMap((servicios) => servicios.map(({ servicioId }) => servicioId)))).size, [grupos]);
  const reintentar = () => {
    respuestas.current.clear();
    setIntento((valor) => valor + 1);
  };
  return { grupos, conteos: estado.datos && conteos, cargando: estado.cargando, error: estado.error,
    totalServicios: estado.datos?.totalServicios, totalMarcables, reintentar };
}
