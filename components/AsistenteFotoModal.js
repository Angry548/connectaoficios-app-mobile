import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Alert, Animated, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import ClasificadorFoto from './ClasificadorFoto';
import UserAvatar from './UserAvatar';
import EditorCoberturaScreen from '../screens/trabajador/EditorCoberturaScreen';
import apiJava from '../services/apiJava';
import { cargarCatalogosFoto, identificarSugerencia, recomendarProfesionales, PROFESIONALES_POR_PAGINA, UMBRAL_CONFIANZA_FOTO } from '../services/busquedaFoto';
import { describirUbicacion, obtenerDireccionCobertura, obtenerUbicacionBusqueda } from '../services/ubicacionBusquedaFoto';
import { recomendarPorProximidad } from '../services/proximidadProfesionales';
import { alcanceSolicitado, restaurarGrupos, resumenProfesional } from '../services/historialRecomendaciones';
import { zonaCoberturaService } from '../services/zonaCoberturaService';
import { servicioService } from '../services/servicioService';
import { userService } from '../services/userService';
import { useAuth } from '../context/AuthContext';
import {
  borrarConversacionAsistente, cargarConversacionAsistente, copiarFotoAsistente,
  descartarFotoAsistente, guardarConversacionAsistente, revisionAsistente, uriFotoAsistente,
} from '../storage/conversacionAsistente';

const DIAS = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'];
const nombreZona = zonaCoberturaService.obtenerNombreZona;
const MAX_TURNOS = 40;
const MAX_RESULTADOS_GUARDADOS = 100;
let secuenciaTurnos = 0;
const nuevoId = () => Date.now().toString(36) + '-' + (++secuenciaTurnos).toString(36);
const primero = (lista, alcance) => alcance === 'automatico' && lista.filter((item) => item.coberturaDirecta).length === 4
  ? 4 : Math.min(PROFESIONALES_POR_PAGINA, lista.length);

const SUGERENCIAS = ['Tengo una fuga de agua', 'Necesito instalar una lámpara', 'Quiero reparar una puerta'];

function Aparecer({ item, pendientes, animar, demora = 0, children, style }) {
  const [valor] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!pendientes.has(item)) return;
    pendientes.delete(item);
    if (!animar) return;
    valor.setValue(0);
    const entrada = Animated.timing(valor, { toValue: 1, duration: 220, delay: demora, useNativeDriver: true });
    entrada.start();
    return () => { entrada.stop(); valor.setValue(1); };
  }, [item, pendientes, animar, demora, valor]);
  return <Animated.View style={[style, { opacity: valor,
    transform: [{ translateY: valor.interpolate({ inputRange: [0, 1], outputRange: [7, 0] }) }] }]}>{children}</Animated.View>;
}

function FotoMensaje({ uri, ampliar, cliente }) {
  const [fallo, setFallo] = useState(false);
  if (!uri || fallo) return <Text style={cliente ? styles.textoCliente : styles.secundario}>Foto local no disponible.</Text>;
  return <Pressable accessibilityRole="button" accessibilityLabel="Ampliar foto"
    onPress={() => ampliar(uri)} style={styles.fotoMensaje}>
    <Image source={{ uri }} style={styles.imagenMensaje} resizeMode="contain" onError={() => setFallo(true)} />
  </Pressable>;
}

function OpcionMenu({ icono, titulo, detalle, onPress, peligro }) {
  return <Pressable accessibilityRole="button" style={styles.opcionMenu} onPress={onPress}>
    <Ionicons name={icono} size={22} color={peligro ? '#B42318' : '#0F766E'} />
    <View style={styles.flex}>
      <Text style={[styles.fuerte, peligro && styles.error]}>{titulo}</Text>
      {detalle ? <Text style={styles.secundario}>{detalle}</Text> : null}
    </View>
  </Pressable>;
}

function Accion({ titulo, icono, onPress, disabled }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.accion, disabled && styles.inactiva]}>
    {icono && <Ionicons name={icono} size={19} color="#0F766E" />}
    <Text style={styles.accionTexto}>{titulo}</Text>
  </Pressable>;
}

function Profesional({ servicio, onDetalle }) {
  const [profesional, setProfesional] = useState({});
  const id = servicio.perfilTrabajadorId;
  useEffect(() => {
    let vigente = true;
    servicioService.obtenerPerfilTrabajadorPorId(id).then(async (perfil) => {
      if (!vigente || !perfil) return;
      setProfesional({ foto: perfil.fotoUrl });
      if (!perfil.trabajadorId) return;
      const usuario = await userService.obtenerUsuarioPorId(perfil.trabajadorId);
      if (vigente) setProfesional({ nombre: usuario?.nombre, foto: perfil.fotoUrl });
    }).catch(() => {});
    return () => { vigente = false; };
  }, [id]);
  const reputacion = servicio.reputacion;
  const valoracion = reputacion?.totalResenas > 0 && Number.isFinite(reputacion.promedioCalificacion)
    ? reputacion.promedioCalificacion.toFixed(1) + '/5' : 'Sin reseñas';
  const tarifa = servicio.tarifaMinima != null && servicio.tarifaMinima !== '' && Number.isFinite(Number(servicio.tarifaMinima))
    ? 'Desde $' + Number(servicio.tarifaMinima).toFixed(2) + ' USD' : '';
  const distancia = Number.isFinite(servicio.distanciaKm)
    ? (['UBICACION_BASE', 'CENTRO_SERVICIO'].includes(servicio.origenDistancia)
      ? 'Hasta ' + servicio.distanciaKm + ' km al centro'
      : 'Aprox. ' + Math.round(servicio.distanciaKm) + ' km a la zona') : '';
  const cobertura = servicio.coberturaDirecta === true
    ? (servicio.porRadio && servicio.porZona ? 'Radio y zona registrada' : servicio.porRadio ? 'Dentro del radio' : 'Cubre tu zona')
    : servicio.coberturaDirecta === false ? (distancia ? 'Fuera de tu zona' : 'Cobertura por confirmar') : '';
  return <View style={styles.tarjeta}>
    <UserAvatar fotoUrl={profesional.foto} nombre={profesional.nombre} size={42} />
    <View style={styles.flex}>
      {!!profesional.nombre && <Text style={styles.fuerte}>{profesional.nombre}</Text>}
      <Text style={profesional.nombre ? styles.secundario : styles.fuerte}>{servicio.titulo}</Text>
      <Text style={styles.detalleTarjeta}>{[valoracion, tarifa].filter(Boolean).join(' · ')}</Text>
      {(cobertura || distancia) ? <Text style={servicio.coberturaDirecta ? styles.cobertura : styles.detalleTarjeta}>
        {[cobertura, distancia].filter(Boolean).join(' · ')}
      </Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={'Ver servicio: ' + servicio.titulo}
        onPress={() => onDetalle(servicio.id)} style={styles.verServicio}>
        <Text style={styles.accionTexto}>Ver servicio</Text>
        <Ionicons name="chevron-forward" size={15} color="#0F766E" />
      </Pressable>
    </View>
  </View>;
}

function RecomendacionesGrupo({ grupo, buscando, animar, pendientes, onDetalle, onMas, onReintentar }) {
  if (!buscando && !grupo) return null;
  const mostrados = (grupo?.lista ?? []).slice(0, grupo?.mostrados ?? 0);
  const directo = mostrados.filter((item) => item.coberturaDirecta === true);
  const cercanos = mostrados.filter((item) => item.coberturaDirecta === false && item.distanciaKm <= 50 && Number.isFinite(item.distanciaKm));
  const otros = mostrados.filter((item) => item.coberturaDirecta === undefined ||
    (item.coberturaDirecta === false && (!Number.isFinite(item.distanciaKm) || item.distanciaKm > 50)));
  const seccion = (titulo, items, aviso) => items.length ? <View style={styles.grupo}>
    <Text style={styles.fuerte}>{titulo}</Text>
    {aviso ? <Text style={styles.secundario}>{aviso}</Text> : null}
    {items.map((servicio, i) => <Aparecer key={servicio.id} item={servicio} pendientes={pendientes}
      animar={animar} demora={i * 20}><Profesional servicio={servicio} onDetalle={onDetalle} /></Aparecer>)}
  </View> : null;
  return <View style={styles.grupo}>
    {grupo?.categoriaNombre ? <Text style={styles.secundario}>{grupo.categoriaNombre}</Text> : null}
    {seccion('Profesionales en tu zona', directo)}
    {seccion('Alternativas cercanas', cercanos, 'Confirma con el profesional si puede desplazarse a tu ubicación.')}
    {seccion(grupo?.alcance === 'todos' ? 'Profesionales sin filtro geográfico' : 'Otras opciones', otros,
      'Confirma con el profesional si puede atender en tu ubicación.')}
    {buscando ? <ActivityIndicator color="#0F766E" accessibilityLabel="Consultando profesionales" /> : grupo?.error ? <>
      <Text accessibilityRole="alert" style={styles.error}>{grupo.error}</Text>
      <Accion titulo="Reintentar recomendaciones" onPress={onReintentar} />
    </> : !mostrados.length ? <Text style={styles.secundario}>{grupo?.sinReferencia && grupo.alcance === 'automatico'
      ? 'No se pudo comprobar la cercanía de otras opciones. Puedes pedir profesionales sin filtro geográfico.'
      : 'No encontramos más profesionales con estos criterios.'}</Text> : null}
    {!buscando && !grupo?.error && (grupo?.incompleto || mostrados.length < grupo?.lista?.length)
      ? <Accion titulo="Ver más profesionales" onPress={onMas} /> : null}
  </View>;
}

export default function AsistenteFotoModal(props) {
  const { usuario } = useAuth();
  if (!usuario?.id) return null;
  return <ConversacionAsistente key={usuario.id} usuarioId={usuario.id} {...props} />;
}

function ConversacionAsistente({ usuarioId, visible, onCerrar, onDetalle }) {
  const insets = useSafeAreaInsets();
  const [turnos, setTurnos] = useState([]);
  const [texto, setTexto] = useState('');
  const [foto, setFoto] = useState(null);
  const [imagenEnAnalisis, setImagenEnAnalisis] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [seleccionando, setSeleccionando] = useState(false);
  const [error, setError] = useState('');
  const [catalogos, setCatalogos] = useState(null);
  const [catalogoError, setCatalogoError] = useState(false);
  const [reintentoCatalogo, setReintentoCatalogo] = useState(0);
  const [ubicacion, setUbicacion] = useState(null);
  const [origen, setOrigen] = useState(null);
  const [gpsSinDireccion, setGpsSinDireccion] = useState(false);
  const [buscandoZona, setBuscandoZona] = useState(false);
  const [ubicacionError, setUbicacionError] = useState('');
  const [elegirZona, setElegirZona] = useState(false);
  const [preferencias, setPreferencias] = useState(null);
  const [consulta, setConsulta] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [grupos, setGrupos] = useState({});
  const [hidratado, setHidratado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [errorAlmacenamiento, setErrorAlmacenamiento] = useState('');
  const [menu, setMenu] = useState(null);
  const [animar, setAnimar] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState(null);
  const [errorAmpliada, setErrorAmpliada] = useState(false);
  const trabajo = useRef(null);
  const peticion = useRef(null);
  const scroll = useRef(null);
  const entrada = useRef(null);
  const seguirFinal = useRef(true);
  const turnosNuevos = useRef(new WeakSet()).current;
  const recomendacionesNuevas = useRef(new WeakSet()).current;
  const agregarTurno = useCallback((contenido) => {
    const turno = { id: nuevoId(), ...contenido };
    turnosNuevos.add(turno);
    setTurnos((actual) => [...actual, turno].slice(-MAX_TURNOS));
    return turno.id;
  }, [turnosNuevos]);

  useEffect(() => {
    if (!visible) return undefined;
    seguirFinal.current = true;
    let vigente = true;
    let respondioEvento = false;
    const suscripcion = AccessibilityInfo.addEventListener('reduceMotionChanged', (reducido) => {
      respondioEvento = true;
      if (vigente) setAnimar(!reducido);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((reducido) => {
      if (vigente && !respondioEvento) setAnimar(!reducido);
    }).catch(() => {});
    return () => { vigente = false; suscripcion.remove(); };
  }, [visible]);
  const bloqueado = useRef(false);
  const revision = useRef(revisionAsistente(usuarioId));

  useEffect(() => {
    let vigente = true;
    cargarConversacionAsistente(usuarioId, revision.current).then((guardada) => {
      if (!vigente) return;
      if (guardada) {
        const mensajes = (guardada.turnos ?? []).slice(-MAX_TURNOS).map((turno) =>
          turno.id ? turno : { ...turno, id: nuevoId() });
        setTurnos(mensajes);
        setGrupos(restaurarGrupos(guardada, mensajes));
        setPreferencias(guardada.preferencias ?? null);
        const ultimoAsistente = [...mensajes].reverse().find((turno) => turno.rol === 'ASISTENTE');
        setConfirmacion(guardada.confirmacion?.motivo === 'conflicto_no_resuelto'
          ? { ...guardada.confirmacion, turnoId: guardada.confirmacion.turnoId ?? ultimoAsistente?.id } : null);
        setOrigen(guardada.origen ?? (guardada.zona ? { origen: 'manual', zona: guardada.zona, localidad: nombreZona(guardada.zona) } : null));
      }
      setHidratado(true);
    }).catch(() => {
      if (vigente) setErrorAlmacenamiento('No se pudo abrir el historial local. Puedes eliminarlo desde el menú.');
    });
    return () => { vigente = false; };
  }, [usuarioId]);

  useEffect(() => {
    if (!visible) return;
    let vigente = true;
    setCatalogoError(false);
    cargarCatalogosFoto(() => vigente).then((datos) => {
      if (vigente) setCatalogos(datos);
    }).catch(() => { if (vigente) setCatalogoError(true); });
    return () => { vigente = false; };
  }, [visible, reintentoCatalogo]);

  useEffect(() => () => {
    peticion.current?.abort();
    trabajo.current = null;
  }, []);

  const categoria = catalogos?.categorias.find((item) => item.id === consulta?.categoriaId);

  useEffect(() => {
    if (!hidratado || borrando || !turnos.length) return;
    const guardados = {};
    for (const turno of turnos) {
      const grupo = grupos[turno.id];
      if (!grupo?.lista) continue;
      const lista = grupo.lista.slice(0, MAX_RESULTADOS_GUARDADOS).map(resumenProfesional);
      guardados[turno.id] = {
        lista, mostrados: Math.min(grupo.mostrados, lista.length),
        filtros: grupo.filtros, categoriaNombre: grupo.categoriaNombre, alcance: grupo.alcance,
        excluir: grupo.excluir, sinReferencia: grupo.sinReferencia,
        incompleto: Boolean(grupo.incompleto || grupo.lista.length > lista.length) };
    }
    const zona = origen?.zona;
    const origenGuardado = origen?.origen === 'manual' ? {
      origen: 'manual', localidad: origen.localidad, zona: zona ? {
        id: zona.id, departamento: zona.departamento, municipio: zona.municipio, localidad: zona.localidad,
      } : null, requierePunto: Boolean(origen.coordenadas || origen.requierePunto),
    } : null;
    guardarConversacionAsistente(usuarioId, revision.current, { turnos, preferencias, confirmacion, grupos: guardados,
      origen: origenGuardado }).catch(() => setErrorAlmacenamiento('No se pudo guardar el historial en este dispositivo.'));
  }, [usuarioId, hidratado, borrando, turnos, preferencias, confirmacion, origen, grupos]);

  useEffect(() => {
    if (!visible || !hidratado || !consulta || (!catalogos && !catalogoError)) return;
    let vigente = true;
    const { alcance, dia, tarifaMaxima, economico, turnoId, excluir = [], conservar } = consulta;
    const filtros = { categoria, diaSemana: dia, tarifaMaxima, economico };
    setUbicacionError('');
    const buscar = async () => {
      if (!categoria) throw new Error(catalogoError ? 'No se pudo consultar el catálogo.' : 'La categoría ya no está disponible.');
      if (alcance === 'todos') return { lista: await recomendarProfesionales(filtros, () => vigente), sinReferencia: false };
      let destino = origen;
      if (destino?.origen === 'manual' && destino.requierePunto && !destino.coordenadas) {
        throw new Error('Confirma de nuevo el punto en Cambiar ubicación para usar esa ubicación manual.');
      }
      if (!destino?.coordenadas && !destino?.zona) {
        setBuscandoZona(true);
        try { destino = await obtenerUbicacionBusqueda(() => vigente, true); }
        catch (err) { if (vigente) setUbicacionError(err.estado ? err.message : 'No pudimos obtener tu ubicación.'); throw err; }
        finally { if (vigente) setBuscandoZona(false); }
        if (!vigente || !destino) return null;
        setUbicacion(destino.direccion);
        setGpsSinDireccion(!destino.direccion);
      }
      if (destino.coordenadas && !destino.zona && !destino.direccion && origen) {
        const direccion = await obtenerDireccionCobertura(destino.coordenadas).catch(() => null);
        destino = { ...destino, direccion };
      }
      if (!vigente) return null;
      return recomendarPorProximidad(filtros, catalogos.zonas, destino, () => vigente, alcance);
    };
    buscar().then((resultado) => {
      if (!vigente || !resultado) return;
      const omitidos = new Set(excluir.map(Number));
      const nuevos = resultado.lista.filter((item) => !omitidos.has(Number(item.perfilTrabajadorId)));
      nuevos.forEach((item) => recomendacionesNuevas.add(item));
      setGrupos((actual) => {
        const anterior = conservar ? actual[turnoId] : null;
        const lista = [...(anterior?.lista ?? []), ...nuevos];
        return { ...actual, [turnoId]: {
          lista, mostrados: anterior ? Math.min(lista.length, anterior.mostrados + PROFESIONALES_POR_PAGINA) : primero(lista, alcance),
          categoriaNombre: categoria.nombre, filtros: consulta.filtros, alcance, excluir: anterior?.excluir ?? excluir,
          sinReferencia: resultado.sinReferencia, incompleto: false,
        } };
      });
    }).catch((err) => {
      if (!vigente) return;
      setGrupos((actual) => ({ ...actual, [turnoId]: { ...actual[turnoId], solicitud: consulta,
        error: err.estado ? err.message : err.response || err.isAxiosError ? 'No se pudieron consultar los profesionales.'
          : err.message || 'No se pudieron cargar las recomendaciones.' } }));
    }).finally(() => { if (vigente) setConsulta((actual) => actual === consulta ? null : actual); });
    return () => { vigente = false; };
  }, [visible, hidratado, consulta, categoria, catalogos, catalogoError, origen, recomendacionesNuevas]);

  const solicitar = (turnoId, filtros, alcance = 'automatico', excluir = [], conservar = false) => {
    setConsulta({ ...filtros, turnoId, filtros, alcance, excluir, conservar });
  };

  const elegirOrigen = (seleccion) => {
    setOrigen(seleccion);
    setUbicacion(null);
    setUbicacionError('');
    setGpsSinDireccion(false);
    setElegirZona(false);
  };

  const seleccionarFoto = async (camara) => {
    setError('');
    setSeleccionando(true);
    try {
      if (camara) {
        const actual = await ImagePicker.getCameraPermissionsAsync();
        if (!actual.granted && (!actual.canAskAgain || !(await ImagePicker.requestCameraPermissionsAsync()).granted)) {
          setError('Permite el acceso a la cámara o elige una imagen de la galería.');
          return;
        }
      }
      const opciones = { mediaTypes: ['images'], quality: 0.6, base64: true, exif: false };
      const respuesta = await (camara
        ? ImagePicker.launchCameraAsync(opciones) : ImagePicker.launchImageLibraryAsync(opciones));
      if (respuesta.canceled) return;
      if (!respuesta.assets?.[0]?.base64) throw new Error();
      if (respuesta.assets[0].base64.length > 4_000_000) {
        setError('La foto es demasiado grande. Elige una foto más pequeña.');
        return;
      }
      setFoto(respuesta.assets[0]);
    } catch {
      setError('No pudimos abrir la imagen.');
    } finally {
      setSeleccionando(false);
    }
  };

  const finalizar = useCallback(() => {
    trabajo.current = null;
    peticion.current = null;
    bloqueado.current = false;
    setImagenEnAnalisis(null);
    setOcupado(false);
  }, []);

  const consultar = useCallback(async (visual) => {
    const pendiente = trabajo.current;
    if (!pendiente) return;
    setImagenEnAnalisis(null);
    const controller = new AbortController();
    peticion.current = controller;
    try {
      const { data } = await apiJava.post('/api/asistente/consulta', {
        mensaje: pendiente.mensaje, visual, historial: pendiente.historial, preferencias: pendiente.preferencias,
        ...(pendiente.foto && { imagen: { mimeType: 'image/jpeg', datos: pendiente.foto.base64 } }),
      }, { signal: controller.signal, timeout: 23000 });
      if (trabajo.current !== pendiente) return;
      if (typeof data?.mensaje !== 'string' || !data.mensaje.trim()) throw new Error();

      const categoriaId = Number.isSafeInteger(data.categoriaId) && data.categoriaId > 0 ? data.categoriaId : null;
      const dia = DIAS.includes(data.dia) ? data.dia : null;
      const tarifaMaxima = Number.isFinite(data.tarifaMaxima) && data.tarifaMaxima >= 0 && data.tarifaMaxima <= 10000
        ? data.tarifaMaxima : null;
      const interpretados = { categoriaId, dia, tarifaMaxima, economico: data.economico === true };
      const alcance = alcanceSolicitado(pendiente.mensaje);
      const mas = data.intencion === 'MAS_RESULTADOS' || /\b(?:mas profesionales|mas opciones|mas resultados)\b/i.test(
        pendiente.mensaje.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
      const anterior = pendiente.grupo;
      const previos = anterior?.filtros ?? pendiente.preferencias;
      const continuar = (alcance || mas) && previos?.categoriaId && (!categoriaId || categoriaId === previos.categoriaId);
      const filtros = continuar ? {
        categoriaId: previos.categoriaId,
        dia: dia ?? previos.dia,
        tarifaMaxima: tarifaMaxima ?? previos.tarifaMaxima,
        economico: interpretados.economico || previos.economico,
      } : interpretados;
      const accion = !data.requiereConfirmacion && !data.posiblePeligro && filtros?.categoriaId &&
        (!pendiente.foto || (!data.requiereInformacion && data.buscar)) &&
        (alcance || mas || (data.buscar && !data.requiereInformacion));
      const turnoId = agregarTurno({ rol: 'ASISTENTE',
        mensaje: accion && (alcance || mas) ? 'Voy a consultar las opciones disponibles.' : data.mensaje,
        aclaracionDeImagen: data.requiereConfirmacion === true });
      if (data.requiereConfirmacion && categoriaId) {
        setConfirmacion({ filtros: interpretados, nombre: data.categoriaNombre, motivo: 'conflicto_no_resuelto', turnoId });
        return;
      }
      if (!accion) return;
      setPreferencias(filtros);
      const mismosFiltros = anterior && JSON.stringify(filtros) === JSON.stringify(anterior.filtros);
      const vistos = mismosFiltros ? [...new Set([...(anterior.excluir ?? []),
        ...anterior.lista.slice(0, anterior.mostrados).map((item) => item.perfilTrabajadorId)])] : [];
      if (mas && !alcance && mismosFiltros && !anterior.incompleto && anterior.lista.length > anterior.mostrados) {
        const lista = anterior.lista.slice(anterior.mostrados);
        setGrupos((actual) => ({
          ...actual,
          [pendiente.grupoId]: { ...anterior, lista: anterior.lista.slice(0, anterior.mostrados) },
          [turnoId]: { ...anterior, excluir: vistos, lista, mostrados: Math.min(PROFESIONALES_POR_PAGINA, lista.length) },
        }));
        return;
      }
      const siguiente = alcance ?? (mas && mismosFiltros
        ? (anterior.alcance === 'automatico' && !anterior.incompleto ? 'externos' : anterior.alcance) : 'automatico');
      setConsulta({ ...filtros, filtros, turnoId, alcance: siguiente,
        excluir: mas || alcance === 'externos' || alcance === 'cercanos' ? vistos : [] });
    } catch (err) {
      if (trabajo.current !== pendiente || controller.signal.aborted) return;
      const estado = err.response?.status;
      const mensaje = err.response?.data?.mensaje;
      if (pendiente.foto && (!estado || [429, 502, 503].includes(estado))) {
        const sugerencia = visual && identificarSugerencia([
          { className: visual.etiqueta, probability: visual.confianza },
        ], catalogos?.categorias).categoria;
        const turnoId = agregarTurno({ rol: 'ASISTENTE', mensaje: sugerencia
          ? `No se pudo completar el análisis avanzado. El modelo local sugiere ${sugerencia.nombre}. ¿Quieres buscar en esa categoría?`
          : 'No se pudo completar el análisis avanzado. Puedes describir el problema o volver a intentar con la foto.' });
        if (sugerencia) setConfirmacion({ turnoId, nombre: sugerencia.nombre, motivo: 'sugerencia_local',
          filtros: { categoriaId: sugerencia.id, dia: null, tarifaMaxima: null, economico: false } });
        else {
          setTexto((actual) => actual || pendiente.mensaje);
          setFoto((actual) => actual ?? pendiente.foto);
        }
        return;
      }
      setError([400, 413, 429, 502, 503].includes(estado) && typeof mensaje === 'string'
        ? mensaje : 'No pudimos consultar al asistente. Puedes intentarlo de nuevo con texto o una foto.');
      setTexto((actual) => actual || pendiente.mensaje);
      setFoto((actual) => actual ?? pendiente.foto);
    } finally {
      if (trabajo.current === pendiente) finalizar();
    }
  }, [agregarTurno, catalogos, finalizar]);

  const recibirPrediccion = useCallback((predicciones) => {
    try {
      const resultado = identificarSugerencia(predicciones);
      const evidencia = resultado.probability >= UMBRAL_CONFIANZA_FOTO
        ? resultado
        : identificarSugerencia(predicciones.filter(({ className }) => className === 'NoReconocido'));
      const probabilidades = Object.fromEntries(predicciones.filter(({ className, probability }) =>
        ['Plomeria', 'Electricidad', 'Albanileria', 'Carpinteria', 'NoReconocido'].includes(className) &&
        Number.isFinite(probability) && probability >= 0 && probability <= 1,
      ).map(({ className, probability }) => [className, probability]));
      consultar({ etiqueta: evidencia.className, confianza: evidencia.probability, probabilidades });
    } catch {
      consultar(null);
    }
  }, [consultar]);

  const errorFoto = useCallback(() => consultar(null), [consultar]);

  const enviar = async () => {
    const mensaje = texto.trim();
    if (!hidratado || borrando || bloqueado.current || consulta || seleccionando || (!mensaje && !foto)) return;
    bloqueado.current = true;
    setError('');
    setConfirmacion(null);
    setOcupado(true);
    const historial = turnos.slice(-8)
      .map(({ rol, mensaje: anterior }) => ({ rol, mensaje: anterior || 'Foto adjunta' }));
    const aclarando = confirmacion || turnos.at(-1)?.aclaracionDeImagen;
    const filtrosPrevios = aclarando && preferencias ? { ...preferencias, categoriaId: null } : preferencias;
    const anterior = [...turnos].reverse().find((turno) => grupos[turno.id]?.lista);
    const pendiente = { mensaje, foto, historial, preferencias: filtrosPrevios,
      grupo: anterior ? grupos[anterior.id] : null, grupoId: anterior?.id };
    trabajo.current = pendiente;
    setTexto('');
    setFoto(null);
    let adjunto = null;
    if (foto) {
      const version = revision.current;
      adjunto = await copiarFotoAsistente(usuarioId, version, foto).catch(() => null);
      if (trabajo.current !== pendiente || revisionAsistente(usuarioId) !== version) {
        if (adjunto) void descartarFotoAsistente(usuarioId, version, adjunto.nombre).catch(() => {});
        return;
      }
      if (adjunto) pendiente.foto = { ...foto, adjunto };
      else setErrorAlmacenamiento('La foto no se pudo guardar o alcanzó el límite local. El análisis puede continuar.');
    }
    agregarTurno({ rol: 'CLIENTE', mensaje, foto: !!foto, adjunto });
    if (foto) setImagenEnAnalisis(foto.base64);
    else consultar(null);
  };

  const restablecer = async () => {
    if (borrando) return;
    setBorrando(true);
    setMenu(null);
    setFotoAmpliada(null);
    peticion.current?.abort();
    finalizar();
    setTurnos([]);
    setTexto('');
    setFoto(null);
    setPreferencias(null);
    setConsulta(null);
    setConfirmacion(null);
    setGrupos({});
    setUbicacion(null);
    setGpsSinDireccion(false);
    setOrigen(null);
    setBuscandoZona(false);
    setUbicacionError('');
    setElegirZona(false);
    setError('');
    setErrorAlmacenamiento('');
    try {
      const borrado = borrarConversacionAsistente(usuarioId);
      revision.current = revisionAsistente(usuarioId);
      await borrado;
      setHidratado(true);
    } catch {
      setHidratado(false);
      setErrorAlmacenamiento('No se pudo eliminar todo el historial. Vuelve a intentarlo desde el menú.');
    } finally {
      setBorrando(false);
    }
  };

  const confirmarBorrado = (nueva) => {
    setMenu(null);
    Alert.alert(nueva ? '¿Iniciar una nueva conversación?' : '¿Eliminar conversación?',
      'Se eliminarán los mensajes, las fotos y las recomendaciones guardadas en este dispositivo.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: nueva ? 'Iniciar nueva' : 'Eliminar', style: 'destructive', onPress: restablecer },
      ]);
  };

  const cerrar = () => {
    setFotoAmpliada(null);
    setMenu(null);
    setElegirZona(false);
    if (trabajo.current) {
      setTexto(trabajo.current.mensaje);
      setFoto(trabajo.current.foto);
    }
    peticion.current?.abort();
    finalizar();
    setBuscandoZona(false);
    onCerrar();
  };

  const ampliar = (uri) => {
    setErrorAmpliada(false);
    setFotoAmpliada(uri);
  };
  const deshabilitarEntrada = !hidratado || borrando || ocupado || seleccionando || Boolean(consulta);
  const puedeEnviar = !deshabilitarEntrada && Boolean(foto || texto.trim());
  const textoUbicacion = origen?.localidad || (origen?.zona && nombreZona(origen.zona)) ||
    (origen?.origen === 'manual' ? 'Ubicación manual' : buscandoZona ? 'Obteniendo ubicación…'
      : (ubicacion && describirUbicacion(ubicacion)) || (gpsSinDireccion ? 'Ubicación GPS detectada' : 'Ubicación automática'));
  const llevarAlFinal = () => {
    if (seguirFinal.current) scroll.current?.scrollToEnd({ animated: false });
  };

  return <Modal visible={visible} animationType={animar ? 'slide' : 'none'} onRequestClose={() => {
    if (fotoAmpliada) setFotoAmpliada(null);
    else if (menu) setMenu(menu === 'acerca' ? 'opciones' : null);
    else if (elegirZona) setElegirZona(false);
    else cerrar();
  }}>
    <View style={styles.pantalla}>
    <SafeAreaView style={[styles.pantalla, elegirZona && styles.chatOculto]}>
      <View style={styles.cabecera}>
        <Pressable accessibilityLabel="Volver" accessibilityRole="button" onPress={cerrar} style={styles.controlCabecera}>
          <Ionicons name="arrow-back-outline" size={23} color="#101828" />
        </Pressable>
        <View style={styles.tituloGrupo}>
          <Ionicons name="chatbubble-ellipses-outline" size={20} color="#0F766E" />
          <Text accessibilityRole="header" style={styles.titulo}>Asistente inteligente</Text>
        </View>
        <Pressable accessibilityLabel="Opciones de conversación" accessibilityRole="button" style={styles.controlCabecera}
          onPress={() => { Keyboard.dismiss(); setMenu('opciones'); }} disabled={borrando || seleccionando}>
          <Ionicons name="ellipsis-horizontal" size={23} color="#101828" />
        </Pressable>
      </View>
      <View style={styles.ubicacion}>
        <Ionicons name="location-outline" size={17} color="#0F766E" />
        <Text style={styles.localidad} numberOfLines={2}>{textoUbicacion}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Cambiar ubicación" accessibilityState={{ expanded: elegirZona }}
          style={styles.cambiarUbicacion}
          onPress={() => { Keyboard.dismiss(); setElegirZona(true); }}>
          <Text style={styles.accionTexto}>Cambiar</Text>
        </Pressable>
      </View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.contenido}
          onContentSizeChange={llevarAlFinal} onLayout={llevarAlFinal} scrollEventThrottle={32}
          onScroll={({ nativeEvent: { contentSize, layoutMeasurement, contentOffset } }) => {
            seguirFinal.current = contentSize.height - layoutMeasurement.height - contentOffset.y < 80;
          }}>
          {!!ubicacionError && <Text style={styles.secundario}>{ubicacionError}</Text>}
          {catalogoError && <Accion titulo="Volver a cargar zonas y categorías" onPress={() => setReintentoCatalogo((n) => n + 1)} />}
          {hidratado && !borrando && !turnos.length && !ocupado ? <View style={styles.inicio}>
            <View style={styles.iconoInicio}><Ionicons name="chatbubble-ellipses-outline" size={28} color="#0F766E" /></View>
            <Text accessibilityRole="header" style={styles.inicioTitulo}>¿En qué podemos ayudarte?</Text>
            <Text style={styles.inicioTexto}>Describe el problema o adjunta una foto para encontrar profesionales.</Text>
            <View style={styles.sugerencias}>
              {SUGERENCIAS.map((sugerencia) => <Accion key={sugerencia} titulo={sugerencia} onPress={() => {
                setTexto(sugerencia);
                entrada.current?.focus();
              }} />)}
            </View>
          </View> : null}
          {turnos.map((turno) => {
            const cliente = turno.rol === 'CLIENTE';
            const grupo = grupos[turno.id];
            return <React.Fragment key={turno.id}>
              <Aparecer item={turno} pendientes={turnosNuevos} animar={animar}
                style={[styles.filaMensaje, cliente && styles.filaCliente]}>
                {!cliente ? <View style={styles.avatarAsistente}>
                  <Ionicons name="chatbubble-ellipses-outline" size={17} color="#0F766E" />
                </View> : null}
                <View style={[styles.burbuja, cliente && styles.cliente]}>
                  {!!turno.mensaje && <Text style={[styles.mensaje, cliente && styles.textoCliente]}>{turno.mensaje}</Text>}
                  {turno.foto && <FotoMensaje key={turno.adjunto?.nombre ?? 'sin-archivo'}
                    uri={uriFotoAsistente(usuarioId, turno.adjunto)} cliente={cliente} ampliar={ampliar} />}
                </View>
              </Aparecer>
              {confirmacion?.turnoId === turno.id ? <View style={styles.burbuja}>
                <Text style={styles.mensaje}>Confirma la especialidad sugerida o aclara qué necesitas en el chat.</Text>
                <Accion titulo={'Buscar ' + confirmacion.nombre} disabled={Boolean(consulta)} onPress={() => {
                  setPreferencias(confirmacion.filtros);
                  solicitar(turno.id, confirmacion.filtros);
                  setConfirmacion(null);
                }} />
              </View> : null}
              <RecomendacionesGrupo grupo={grupo} buscando={consulta?.turnoId === turno.id} animar={animar}
                pendientes={recomendacionesNuevas} onDetalle={(id) => { cerrar(); onDetalle(id); }}
                onReintentar={() => { if (!consulta) setConsulta(grupo.solicitud); }}
                onMas={() => {
                  if (grupo.mostrados < grupo.lista.length) {
                    setGrupos((actual) => ({ ...actual, [turno.id]: { ...actual[turno.id],
                      mostrados: Math.min(grupo.lista.length, actual[turno.id].mostrados + PROFESIONALES_POR_PAGINA) } }));
                  } else if (!consulta && grupo.incompleto) {
                    solicitar(turno.id, grupo.filtros, grupo.alcance, [...(grupo.excluir ?? []),
                      ...grupo.lista.map((item) => item.perfilTrabajadorId)], true);
                  }
                }} />
            </React.Fragment>;
          })}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {!!errorAlmacenamiento && <Text accessibilityRole="alert" style={styles.error}>{errorAlmacenamiento}</Text>}
          {(!hidratado || borrando) && !errorAlmacenamiento &&
            <ActivityIndicator color="#0F766E" accessibilityLabel="Cargando conversación local" />}
          {ocupado && <View style={styles.filaMensaje} accessible accessibilityLiveRegion="polite"
            accessibilityLabel={imagenEnAnalisis ? 'Analizando fotografía' : 'Interpretando tu consulta'}>
            <View style={styles.avatarAsistente}><Ionicons name="chatbubble-ellipses-outline" size={17} color="#0F766E" /></View>
            <View style={[styles.burbuja, styles.puntos]}>
              <View style={styles.punto} /><View style={styles.punto} /><View style={styles.punto} />
            </View>
          </View>}
        </ScrollView>
        <View style={styles.compositor}>
          <Text style={styles.avisoPrivacidad}>
            {foto ? 'Al enviar, Gemini procesará esta foto para analizar tu consulta.' : 'Evita compartir datos personales.'}
          </Text>
          {foto && <View style={styles.adjuntoPendiente}>
            <Image source={{ uri: foto.uri }} style={styles.foto} resizeMode="cover" accessibilityLabel="Foto adjunta" />
            <Text style={styles.secundario}>Foto adjunta</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Quitar foto" style={styles.quitarFoto}
              onPress={() => setFoto(null)} disabled={deshabilitarEntrada}>
              <Ionicons name="close" size={18} color="#475467" />
            </Pressable>
          </View>}
          <View style={styles.entradaFila}>
            <Pressable accessibilityRole="button" accessibilityLabel="Adjuntar foto" disabled={deshabilitarEntrada}
              style={[styles.adjuntar, deshabilitarEntrada && styles.inactiva]} onPress={() => { Keyboard.dismiss(); setMenu('adjuntar'); }}>
              <Ionicons name="add" size={25} color="#0F766E" />
            </Pressable>
            <TextInput ref={entrada} style={[styles.input, styles.entrada]} multiline maxLength={600} value={texto} onChangeText={setTexto}
              placeholder="Describe qué necesitas" placeholderTextColor="#667085" accessibilityLabel="Descripción del problema" />
            <Pressable accessibilityRole="button" accessibilityLabel="Enviar" disabled={!puedeEnviar}
              style={[styles.enviar, !puedeEnviar && styles.inactiva]} onPress={() => {
                seguirFinal.current = true;
                enviar();
                llevarAlFinal();
              }}>
              <Ionicons name="send" size={19} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
        {visible && imagenEnAnalisis && <ClasificadorFoto imagen={imagenEnAnalisis}
          onResultado={recibirPrediccion} onError={errorFoto} />}
      </KeyboardAvoidingView>
      {menu && <View style={styles.menuCapa} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancelar menú" style={styles.menuFondo}
          onPress={() => setMenu(null)} />
        <ScrollView style={styles.menuPanel} contentContainerStyle={[styles.menuContenido, { paddingBottom: 16 + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={styles.menuTitulo}>
            {menu === 'acerca' ? 'Acerca del asistente' : menu === 'adjuntar' ? 'Adjuntar foto' : 'Conversación'}
          </Text>
          {menu === 'acerca' ? <>
            <Text style={styles.mensaje}>El texto y el contexto de la conversación se procesan con Gemini, un servicio externo de Google.</Text>
            <Text style={styles.mensaje}>Al enviar una consulta con foto, Gemini procesa la imagen, el mensaje y la clasificación preliminar. Las fotos del historial se guardan en este dispositivo.</Text>
            <Text style={styles.mensaje}>Evita incluir nombres, direcciones exactas, teléfonos u otros datos personales.</Text>
            <OpcionMenu icono="arrow-back-outline" titulo="Volver al menú" onPress={() => setMenu('opciones')} />
          </> : menu === 'adjuntar' ? <>
            <OpcionMenu icono="camera-outline" titulo="Cámara" onPress={() => { setMenu(null); seleccionarFoto(true); }} />
            <OpcionMenu icono="images-outline" titulo="Galería" onPress={() => { setMenu(null); seleccionarFoto(false); }} />
          </> : <>
            <OpcionMenu icono="add-circle-outline" titulo="Nueva conversación" detalle="Empieza otra consulta."
              onPress={() => confirmarBorrado(true)} />
            <OpcionMenu icono="information-circle-outline" titulo="Acerca del asistente" detalle="Procesamiento de texto y fotos."
              onPress={() => setMenu('acerca')} />
            <OpcionMenu icono="trash-outline" titulo="Eliminar conversación" detalle="Borra el historial de este dispositivo."
              onPress={() => confirmarBorrado(false)} peligro />
          </>}
          <OpcionMenu icono="close-outline" titulo="Cancelar" onPress={() => setMenu(null)} />
        </ScrollView>
      </View>}
      {!!fotoAmpliada && <View style={styles.ampliada} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar foto ampliada"
          style={[styles.cerrarFoto, { top: 10 + insets.top }]} onPress={() => setFotoAmpliada(null)}>
          <Ionicons name="close" size={28} color="#fff" />
        </Pressable>
        {errorAmpliada ? <Text style={styles.blanco}>Foto local no disponible.</Text>
          : <Image source={{ uri: fotoAmpliada }} resizeMode="contain" style={styles.imagenAmpliada}
            accessibilityLabel="Foto ampliada" onError={() => setErrorAmpliada(true)} />}
      </View>}
    </SafeAreaView>
    {elegirZona ? <EditorCoberturaScreen selectorCliente={{
      inicial: origen, confirmar: elegirOrigen, cerrar: () => setElegirZona(false),
    }} /> : null}
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pantalla: { flex: 1, backgroundColor: '#F8FAFC' },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#EAECF0' },
  controlCabecera: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, backgroundColor: '#F2F4F7' },
  tituloGrupo: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  titulo: { fontSize: 18, fontWeight: '700', color: '#101828', flexShrink: 1 },
  ubicacion: { flexDirection: 'row', gap: 6, alignItems: 'center', marginHorizontal: 16, marginTop: 8,
    marginBottom: 4, paddingLeft: 10, borderRadius: 12, backgroundColor: '#F0FDFA' },
  localidad: { flex: 1, fontSize: 13, fontWeight: '600', color: '#344054' },
  cambiarUbicacion: { minHeight: 40, paddingHorizontal: 10, justifyContent: 'center' },
  contenido: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 12 },
  grupo: { gap: 8 },
  inicio: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 18, gap: 8 },
  iconoInicio: { width: 50, height: 50, borderRadius: 16, backgroundColor: '#CCFBF1',
    justifyContent: 'center', alignItems: 'center' },
  inicioTitulo: { fontSize: 20, fontWeight: '700', color: '#101828', textAlign: 'center' },
  inicioTexto: { fontSize: 14, lineHeight: 20, color: '#475467', textAlign: 'center', maxWidth: 300 },
  sugerencias: { alignItems: 'center', alignSelf: 'stretch', gap: 5, marginTop: 4 },
  filaMensaje: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  filaCliente: { justifyContent: 'flex-end' },
  avatarAsistente: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#CCFBF1',
    alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  burbuja: { maxWidth: '80%', flexShrink: 1, backgroundColor: '#FFFFFF', borderRadius: 16, borderTopLeftRadius: 6,
    borderWidth: 1, borderColor: '#EAECF0', paddingHorizontal: 12, paddingVertical: 9, gap: 6 },
  cliente: { backgroundColor: '#0F766E', borderColor: '#0F766E', borderTopLeftRadius: 16, borderTopRightRadius: 6 },
  mensaje: { color: '#101828', fontSize: 15, lineHeight: 21 },
  textoCliente: { color: '#FFFFFF' },
  fuerte: { color: '#101828', fontWeight: '700', fontSize: 14 },
  secundario: { color: '#475467', fontSize: 13, lineHeight: 18, flexShrink: 1 },
  puntos: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36 },
  punto: { backgroundColor: '#0F766E', width: 5, height: 5, borderRadius: 3 },
  compositor: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderColor: '#EAECF0', padding: 10, gap: 6 },
  avisoPrivacidad: { color: '#475467', fontSize: 11, lineHeight: 15, paddingHorizontal: 4 },
  entradaFila: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  input: { backgroundColor: '#F2F4F7', paddingHorizontal: 12, paddingVertical: 9,
    borderRadius: 12, minHeight: 44, maxHeight: 100, color: '#101828', fontSize: 14 },
  entrada: { flex: 1, borderRadius: 22, textAlignVertical: 'center' },
  adjuntar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F0FDFA',
    alignItems: 'center', justifyContent: 'center' },
  enviar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#0F766E',
    alignItems: 'center', justifyContent: 'center' },
  adjuntoPendiente: { alignSelf: 'flex-start', backgroundColor: '#F2F4F7', padding: 4, borderRadius: 10,
    flexDirection: 'row', alignItems: 'center', gap: 6 },
  quitarFoto: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  accion: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 38,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: '#F0FDFA' },
  accionTexto: { color: '#0F766E', fontSize: 13, fontWeight: '700', flexShrink: 1 },
  blanco: { color: '#FFFFFF' },
  inactiva: { opacity: 0.45 },
  error: { color: '#B42318' },
  foto: { width: 42, height: 34, borderRadius: 7 },
  fotoMensaje: { width: 200, maxWidth: '100%', aspectRatio: 4 / 3, borderRadius: 10, overflow: 'hidden',
    backgroundColor: '#F2F4F7' },
  imagenMensaje: { width: '100%', height: '100%' },
  chatOculto: { display: 'none' },
  menuCapa: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end' },
  menuFondo: { ...StyleSheet.absoluteFillObject, backgroundColor: '#10182866' },
  menuPanel: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '85%', flexGrow: 0 },
  menuContenido: { padding: 16, gap: 8 },
  menuTitulo: { color: '#101828', fontSize: 18, fontWeight: '700', marginBottom: 2 },
  opcionMenu: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 8,
    backgroundColor: '#F8FAFC', minHeight: 44, borderRadius: 11 },
  ampliada: { ...StyleSheet.absoluteFillObject, backgroundColor: '#101828', alignItems: 'center', justifyContent: 'center' },
  cerrarFoto: { position: 'absolute', right: 18, zIndex: 1, padding: 10, borderRadius: 22, backgroundColor: '#344054' },
  imagenAmpliada: { width: '100%', height: '85%' },
  tarjeta: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 10, backgroundColor: '#FFFFFF',
    borderRadius: 12, borderWidth: 1, borderColor: '#EAECF0' },
  detalleTarjeta: { fontSize: 12, color: '#475467', marginTop: 2 },
  cobertura: { fontSize: 12, color: '#0F766E', marginTop: 2 },
  verServicio: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 3,
    minHeight: 38, marginTop: 2 },
});
