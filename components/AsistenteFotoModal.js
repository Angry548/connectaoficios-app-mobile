import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import ClasificadorFoto from './ClasificadorFoto';
import PaginationControls from './PaginationControls';
import apiJava from '../services/apiJava';
import { cargarCatalogosFoto, identificarSugerencia, recomendarProfesionales, PROFESIONALES_POR_PAGINA } from '../services/busquedaFoto';
import { describirUbicacion, obtenerUbicacionBusqueda } from '../services/ubicacionBusquedaFoto';
import { recomendarPorProximidad } from '../services/proximidadProfesionales';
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
const claveConsulta = (consulta, zona, revisionGps) => consulta
  ? JSON.stringify(['cobertura-servicio', consulta.categoriaId, zona?.id ?? 'gps:' + revisionGps, consulta.dia, consulta.tarifaMaxima, consulta.economico])
  : null;

function FotoMensaje({ uri, adjunto, ampliar }) {
  const [fallo, setFallo] = useState(false);
  if (!uri || fallo) return <Text style={styles.secundario}>Foto local no disponible.</Text>;
  const proporcion = adjunto.ancho > 0 && adjunto.alto > 0
    ? Math.min(2, Math.max(0.8, adjunto.ancho / adjunto.alto)) : 1.4;
  return <Pressable accessibilityRole="button" accessibilityLabel="Ampliar foto"
    onPress={() => ampliar(uri)} style={[styles.fotoMensaje, { aspectRatio: proporcion }]}>
    <Image source={{ uri }} style={styles.imagenMensaje} resizeMode="contain" onError={() => setFallo(true)} />
  </Pressable>;
}

function Accion({ titulo, icono, onPress, disabled, principal }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.accion, principal && styles.principal, disabled && styles.inactiva]}>
    {icono && <Ionicons name={icono} size={19} color={principal ? '#fff' : '#0F766E'} />}
    <Text style={[styles.accionTexto, principal && styles.blanco]}>{titulo}</Text>
  </Pressable>;
}

function Profesional({ servicio, onDetalle }) {
  const [nombre, setNombre] = useState('');
  const id = servicio.perfilTrabajadorId;
  useEffect(() => {
    let vigente = true;
    servicioService.obtenerPerfilTrabajadorPorId(id)
      .then((perfil) => vigente && perfil?.trabajadorId ? userService.obtenerUsuarioPorId(perfil.trabajadorId) : null)
      .then((usuario) => { if (vigente) setNombre(usuario?.nombre ?? ''); })
      .catch(() => {});
    return () => { vigente = false; };
  }, [id]);
  const reseñas = servicio.reputacion?.totalResenas ?? 0;
  return <Pressable accessibilityRole="button" style={styles.tarjeta}
    onPress={() => onDetalle(servicio.id)}>
    <View style={styles.flex}>
      <Text style={styles.fuerte}>{servicio.titulo}</Text>
      {!!nombre && <Text style={styles.secundario}>{nombre}</Text>}
      <Text style={styles.secundario}>
        Desde ${Number(servicio.tarifaMinima).toFixed(2)} USD · {reseñas
          ? servicio.reputacion.promedioCalificacion.toFixed(1) + '/5 (' + reseñas + ' reseñas)' : 'Sin reseñas'}
      </Text>
      {typeof servicio.coberturaDirecta === 'boolean' && <Text style={styles.secundario}>
        {servicio.coberturaDirecta
          ? ['Cobertura en tu ubicación', servicio.porRadio && 'dentro del radio',
            servicio.porZona && 'zona registrada'].filter(Boolean).join(' · ')
          : 'Alternativa cercana · sin cobertura confirmada en tu ubicación'}
      </Text>}
      {Number.isFinite(servicio.distanciaKm) && <Text style={styles.secundario}>
        {['UBICACION_BASE', 'CENTRO_SERVICIO'].includes(servicio.origenDistancia)
          ? 'Distancia aproximada al centro de cobertura: hasta ' + servicio.distanciaKm + ' km'
          : (servicio.distanciaKm < 0.5 ? 'Menos de 1 km' : 'Aprox. ' + Math.round(servicio.distanciaKm) + ' km')
            + ' hasta la zona ' + servicio.zonaReferencia}
      </Text>}
    </View>
    <Ionicons name="chevron-forward" size={20} color="#667085" />
  </Pressable>;
}

export default function AsistenteFotoModal(props) {
  const { usuario } = useAuth();
  if (!usuario?.id) return null;
  return <ConversacionAsistente key={usuario.id} usuarioId={usuario.id} {...props} />;
}

function ConversacionAsistente({ usuarioId, visible, onCerrar, onVisual, onDetalle }) {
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
  const [zonaManual, setZonaManual] = useState(null);
  const [revisionGps, setRevisionGps] = useState(0);
  const [gpsSinDireccion, setGpsSinDireccion] = useState(false);
  const [buscandoAlternativas, setBuscandoAlternativas] = useState(false);
  const [buscandoZona, setBuscandoZona] = useState(false);
  const [ubicacionError, setUbicacionError] = useState('');
  const [elegirZona, setElegirZona] = useState(false);
  const [filtroZona, setFiltroZona] = useState('');
  const [preferencias, setPreferencias] = useState(null);
  const [consulta, setConsulta] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [resultados, setResultados] = useState(null);
  const [errorResultados, setErrorResultados] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [hidratado, setHidratado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [errorAlmacenamiento, setErrorAlmacenamiento] = useState('');
  const [menu, setMenu] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState(null);
  const [errorAmpliada, setErrorAmpliada] = useState(false);
  const trabajo = useRef(null);
  const peticion = useRef(null);
  const scroll = useRef(null);
  const resultadosActuales = useRef(null);
  const bloqueado = useRef(false);
  const revision = useRef(revisionAsistente(usuarioId));

  useEffect(() => {
    let vigente = true;
    cargarConversacionAsistente(usuarioId, revision.current).then((guardada) => {
      if (!vigente) return;
      if (guardada) {
        setTurnos((guardada.turnos ?? []).slice(-MAX_TURNOS));
        setPreferencias(guardada.preferencias ?? null);
        setConsulta(guardada.consulta ?? null);
        setConfirmacion(guardada.confirmacion?.motivo === 'conflicto_no_resuelto' ? guardada.confirmacion : null);
        const gps = guardada.revisionGps ?? 0;
        const manual = guardada.revisionGps === undefined ? null : guardada.zona ?? null;
        setRevisionGps(gps);
        setZonaManual(manual);
        const actuales = guardada.resultados?.key === claveConsulta(guardada.consulta, manual, gps)
          ? guardada.resultados : null;
        resultadosActuales.current = actuales;
        setResultados(guardada.listaVisible ? actuales?.lista ?? null : null);
        const total = actuales?.lista.length ?? 0;
        setPagina(Math.max(0, Math.min(guardada.pagina ?? 0, Math.ceil(total / PROFESIONALES_POR_PAGINA) - 1)));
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

  const zona = zonaManual;
  const categoria = catalogos?.categorias.find((item) => item.id === consulta?.categoriaId);
  const zonaValida = catalogos?.zonas.find((item) => item.id === zona?.id);
  useEffect(() => {
    if (visible && zona && catalogos && !catalogoError && !zonaValida) setZonaManual(null);
  }, [visible, zona, catalogos, catalogoError, zonaValida]);
  const totalPaginas = Math.ceil((resultados?.length ?? 0) / PROFESIONALES_POR_PAGINA);
  const filtro = filtroZona.trim().toLowerCase();
  const zonas = (catalogos?.zonas ?? [])
    .filter((item) => nombreZona(item).toLowerCase().includes(filtro));

  useEffect(() => {
    if (!hidratado || borrando || !turnos.length) return;
    const actual = resultadosActuales.current;
    const lista = actual?.lista.slice(0, MAX_RESULTADOS_GUARDADOS).map((servicio) => ({
      id: servicio.id, perfilTrabajadorId: servicio.perfilTrabajadorId, titulo: servicio.titulo,
      tarifaMinima: servicio.tarifaMinima,
      coberturaDirecta: servicio.coberturaDirecta, zonaReferencia: servicio.zonaReferencia,
      porRadio: servicio.porRadio, porZona: servicio.porZona, origenDistancia: servicio.origenDistancia,
      distanciaKm: Number.isFinite(servicio.distanciaKm) ? Math.round(servicio.distanciaKm) : null,
      reputacion: servicio.reputacion ? {
        promedioCalificacion: servicio.reputacion.promedioCalificacion, totalResenas: servicio.reputacion.totalResenas,
      } : null,
    }));
    const zonaGuardada = zona ? {
      id: zona.id, departamento: zona.departamento, municipio: zona.municipio, localidad: zona.localidad,
    } : null;
    guardarConversacionAsistente(usuarioId, revision.current, {
      turnos, preferencias, consulta, confirmacion, zona: zonaGuardada, pagina, revisionGps,
      listaVisible: resultados !== null && actual?.key === claveConsulta(consulta, zona, revisionGps),
      resultados: actual ? {
        key: actual.key, filtros: actual.filtros, categoriaNombre: actual.categoriaNombre,
        incompleto: actual.incompleto || actual.lista.length > MAX_RESULTADOS_GUARDADOS, lista,
        sinReferencia: actual.sinReferencia,
      } : null,
    }).catch(() => setErrorAlmacenamiento('No se pudo guardar el historial en este dispositivo.'));
  }, [usuarioId, hidratado, borrando, turnos, preferencias, consulta, confirmacion, zona, pagina, resultados, revisionGps]);

  useEffect(() => {
    if (!visible || !hidratado || !consulta || !categoria || !catalogos || catalogoError || (zona && !zonaValida)) return;
    let vigente = true;
    const { dia, tarifaMaxima, economico } = consulta;
    const key = claveConsulta(consulta, zonaValida, revisionGps);
    const anterior = resultadosActuales.current;
    if (anterior?.key === key && !anterior.incompleto) {
      setResultados(resultadosActuales.current.lista);
      setErrorResultados(false);
      return;
    }
    if (anterior?.key !== key) {
      setResultados(null);
      setPagina(0);
    }
    setErrorResultados(false);
    setUbicacionError('');
    setBuscandoAlternativas(false);
    setBuscandoZona(!zonaValida);
    const filtros = { categoria, zona: zonaValida, diaSemana: dia, tarifaMaxima, economico };
    const buscar = async () => {
      if (zonaValida) {
        const lista = await recomendarProfesionales(filtros, () => vigente);
        return { lista: lista.map((servicio) => ({ ...servicio, coberturaDirecta: true, porZona: true })), sinReferencia: false };
      }
      let gps;
      try {
        gps = await obtenerUbicacionBusqueda(() => vigente, true);
      } catch (error) {
        if (vigente) {
          setBuscandoZona(false);
          setUbicacionError(error.estado ? error.message : 'No pudimos obtener tu ubicación.');
        }
        return null;
      }
      if (!vigente || !gps) return null;
      setUbicacion(gps.direccion);
      setGpsSinDireccion(!gps.direccion);
      setBuscandoZona(false);
      return recomendarPorProximidad(filtros, catalogos.zonas, gps, () => vigente,
        () => setBuscandoAlternativas(true));
    };
    buscar()
      .then((resultado) => {
        if (!vigente || !resultado) return;
        const { lista, sinReferencia } = resultado;
        resultadosActuales.current = { key, filtros: consulta, lista, categoriaNombre: categoria.nombre, sinReferencia };
        setPagina((actual) => Math.max(0, Math.min(actual, Math.ceil(lista.length / PROFESIONALES_POR_PAGINA) - 1)));
        setResultados(lista);
      })
      .catch(() => { if (vigente) setErrorResultados(true); });
    return () => { vigente = false; };
  }, [visible, hidratado, consulta, categoria, zona, zonaValida, catalogos, catalogoError, revisionGps]);

  const detectar = () => {
    setUbicacionError('');
    setZonaManual(null);
    setUbicacion(null);
    setGpsSinDireccion(false);
    setElegirZona(false);
    setRevisionGps((actual) => actual + 1);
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
      }, { signal: controller.signal, timeout: 23000 });
      if (trabajo.current !== pendiente) return;
      if (typeof data?.mensaje !== 'string' || !data.mensaje.trim()) throw new Error();

      setTurnos((actual) => [...actual, { rol: 'ASISTENTE', mensaje: data.mensaje,
        aclaracionDeImagen: data.requiereConfirmacion === true }].slice(-MAX_TURNOS));
      const categoriaId = Number.isSafeInteger(data.categoriaId) && data.categoriaId > 0 ? data.categoriaId : null;
      const dia = DIAS.includes(data.dia) ? data.dia : null;
      const tarifaMaxima = Number.isFinite(data.tarifaMaxima) &&
        data.tarifaMaxima >= 0 && data.tarifaMaxima <= 10000 ? data.tarifaMaxima : null;
      const filtros = { categoriaId, dia, tarifaMaxima, economico: data.economico === true };
      if (data.requiereConfirmacion && categoriaId) {
        setConfirmacion({ filtros, nombre: data.categoriaNombre, motivo: 'conflicto_no_resuelto' });
        setConsulta(null);
        return;
      }
      if (data.posiblePeligro) {
        setConsulta(null);
        return;
      }
      const actual = resultadosActuales.current;
      if (data.intencion === 'MAS_RESULTADOS' && !data.requiereInformacion && actual &&
          (!categoriaId || JSON.stringify(filtros) === JSON.stringify(actual.filtros))) {
        const paginas = Math.ceil(actual.lista.length / PROFESIONALES_POR_PAGINA);
        setConsulta(actual.filtros);
        setPagina((anterior) => Math.min(anterior + 1, Math.max(0, paginas - 1)));
        if (pendiente.pagina + 1 >= paginas) setError('No hay más resultados para estos criterios.');
      } else if (data.buscar && categoriaId && !data.requiereInformacion) {
        setPreferencias(filtros);
        setConsulta(filtros);
        setRevisionGps((anterior) => anterior + 1);
      } else if (data.requiereInformacion || data.intencion === 'FUERA_DE_ALCANCE') {
        setConsulta(null);
      }
    } catch (err) {
      if (trabajo.current !== pendiente || controller.signal.aborted) return;
      const estado = err.response?.status;
      const mensaje = err.response?.data?.mensaje;
      setError([400, 413, 429, 502, 503].includes(estado) && typeof mensaje === 'string'
        ? mensaje : 'No pudimos consultar al asistente. Puedes usar Buscar con foto.');
      setTexto((actual) => actual || pendiente.mensaje);
      setFoto((actual) => actual ?? pendiente.foto);
    } finally {
      if (trabajo.current === pendiente) finalizar();
    }
  }, [finalizar]);

  const recibirPrediccion = useCallback((predicciones) => {
    try {
      const resultado = identificarSugerencia(predicciones);
      consultar({ etiqueta: resultado.className, confianza: resultado.probability });
    } catch {
      setError('No se pudo reconocer la imagen. Prueba otra foto o describe el problema.');
      if (trabajo.current) {
        setTexto(trabajo.current.mensaje);
        setFoto(trabajo.current.foto);
      }
      finalizar();
    }
  }, [consultar, finalizar]);

  const errorFoto = useCallback((mensaje) => {
    if (!trabajo.current) return;
    setError(mensaje);
    setTexto(trabajo.current.mensaje);
    setFoto(trabajo.current.foto);
    finalizar();
  }, [finalizar]);

  const enviar = async () => {
    const mensaje = texto.trim();
    if (!hidratado || borrando || bloqueado.current || seleccionando || (!mensaje && !foto)) return;
    bloqueado.current = true;
    setError('');
    setConfirmacion(null);
    setOcupado(true);
    const historial = turnos.filter((turno) => !turno.aclaracionDeImagen).slice(-8)
      .map(({ rol, mensaje: anterior }) => ({ rol, mensaje: anterior || 'Foto adjunta' }));
    const filtrosPrevios = confirmacion && preferencias ? { ...preferencias, categoriaId: null } : preferencias;
    const pendiente = { mensaje, foto, historial, preferencias: filtrosPrevios, pagina };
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
    setTurnos((actual) => [...actual, { rol: 'CLIENTE', mensaje, foto: !!foto, adjunto }].slice(-MAX_TURNOS));
    if (foto) setImagenEnAnalisis(foto.base64);
    else consultar(null);
  };

  const restablecer = async () => {
    if (borrando) return;
    setBorrando(true);
    setMenu(false);
    setFotoAmpliada(null);
    peticion.current?.abort();
    finalizar();
    resultadosActuales.current = null;
    setTurnos([]);
    setTexto('');
    setFoto(null);
    setPreferencias(null);
    setConsulta(null);
    setConfirmacion(null);
    setResultados(null);
    setErrorResultados(false);
    setPagina(0);
    setUbicacion(null);
    setGpsSinDireccion(false);
    setZonaManual(null);
    setBuscandoZona(false);
    setUbicacionError('');
    setElegirZona(false);
    setFiltroZona('');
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
    setMenu(false);
    Alert.alert(nueva ? '¿Iniciar una nueva conversación?' : '¿Eliminar conversación?',
      'Se eliminarán los mensajes, las fotos y las recomendaciones guardadas en este dispositivo.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: nueva ? 'Iniciar nueva' : 'Eliminar', style: 'destructive', onPress: restablecer },
      ]);
  };

  const cerrar = () => {
    setFotoAmpliada(null);
    setMenu(false);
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
  const cacheVisible = resultados !== null && resultadosActuales.current?.key === claveConsulta(consulta, zona, revisionGps);
  const categoriaVisible = categoria?.nombre ?? (cacheVisible ? resultadosActuales.current?.categoriaNombre : null);
  const mostrarResultados = consulta && categoriaVisible && ((!catalogoError && !ubicacionError && (!zona || zonaValida)) || cacheVisible);

  return <Modal visible={visible} animationType="slide" onRequestClose={() => {
    if (fotoAmpliada) setFotoAmpliada(null);
    else if (menu) setMenu(false);
    else cerrar();
  }}>
    <SafeAreaView style={styles.pantalla}>
      <View style={styles.cabecera}>
        <Text style={styles.titulo}>Asistente ConnectaOficios</Text>
        <View style={styles.fila}>
          <Pressable accessibilityLabel="Opciones de conversación" accessibilityRole="button"
            onPress={() => setMenu((actual) => !actual)} disabled={borrando || seleccionando} hitSlop={5}>
            <Ionicons name="ellipsis-horizontal" size={24} color="#101828" />
          </Pressable>
          <Pressable accessibilityLabel="Cerrar asistente" accessibilityRole="button" onPress={cerrar} hitSlop={5}>
            <Ionicons name="close" size={25} color="#101828" />
          </Pressable>
        </View>
      </View>
      {menu && <View style={styles.menu}>
        <Accion titulo="Nueva conversación" onPress={() => confirmarBorrado(true)} />
        <Accion titulo="Eliminar conversación" onPress={() => confirmarBorrado(false)} />
      </View>}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.contenido}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          <Text style={styles.secundario}>Gemini, un servicio externo de Google, procesa las descripciones.
            Evita incluir nombres, direcciones, teléfonos o datos privados. La foto se analiza en el teléfono.</Text>
          <View style={styles.fila}>
            <Ionicons name="location-outline" size={18} color="#0F766E" />
            <Text style={styles.secundario}>{zona ? nombreZona(zona) :
              (buscandoZona ? 'Obteniendo ubicación…' : ubicacion ? describirUbicacion(ubicacion)
                : gpsSinDireccion ? 'Ubicación GPS detectada' : 'Ubicación automática al buscar')}</Text>
            <Pressable accessibilityRole="button" onPress={() => setElegirZona(!elegirZona)}>
              <Text style={styles.accionTexto}>Cambiar ubicación</Text>
            </Pressable>
          </View>
          {!!ubicacionError && <Text style={styles.secundario}>{ubicacionError}</Text>}
          {catalogoError && <Accion titulo="Volver a cargar zonas y categorías" onPress={() => setReintentoCatalogo((n) => n + 1)} />}
          {elegirZona && <>
            {elegirZona && <TextInput style={styles.input} value={filtroZona}
              onChangeText={setFiltroZona} placeholder="Buscar zona" accessibilityLabel="Buscar zona" />}
            {zonas.map((item) => <Accion key={item.id} titulo={nombreZona(item)} onPress={() => {
              setBuscandoZona(false);
              setUbicacionError('');
              setZonaManual(item);
              setElegirZona(false);
              setFiltroZona('');
            }} />)}
            <Accion titulo={consulta ? 'Usar mi ubicación' : 'Usar GPS al buscar'}
              icono="navigate-outline" onPress={detectar} disabled={buscandoZona} />
          </>}
          {turnos.map((turno, i) => <View key={i}
            style={[styles.burbuja, turno.rol === 'CLIENTE' && styles.cliente]}>
            <Text style={styles.fuerte}>{turno.rol === 'CLIENTE' ? 'Tú' : 'Asistente'}</Text>
            {!!turno.mensaje && <Text style={styles.mensaje}>{turno.mensaje}</Text>}
            {turno.foto && <FotoMensaje key={turno.adjunto?.nombre ?? 'sin-archivo'}
              uri={uriFotoAsistente(usuarioId, turno.adjunto)}
              adjunto={turno.adjunto} ampliar={ampliar} />}
          </View>)}
          {confirmacion && <View style={styles.burbuja}>
            <Text style={styles.mensaje}>Confirma la especialidad sugerida o aclara qué necesitas en el chat.</Text>
            <Accion titulo={'Buscar ' + confirmacion.nombre} onPress={() => {
              setPreferencias(confirmacion.filtros);
              setConsulta(confirmacion.filtros);
              setConfirmacion(null);
            }} />
          </View>}
          {consulta && !mostrarResultados &&
            <Text style={styles.secundario}>{!catalogos || catalogoError
              ? 'La búsqueda necesita el catálogo local.'
              : ubicacionError ? 'Confirma una zona de cobertura para buscar profesionales.'
                : 'La categoría sugerida no está disponible. Puedes aclarar la necesidad o usar la búsqueda visual.'}</Text>}
          {mostrarResultados && <View style={styles.grupo}>
            <Text style={styles.fuerte}>Profesionales · {categoriaVisible}</Text>
            {(!cacheVisible && buscandoAlternativas || cacheVisible && resultados.some((item) => item.coberturaDirecta === false)) &&
              <Text style={styles.secundario}>Sin cobertura directa confirmada. {cacheVisible
                ? 'Estas son alternativas por proximidad.' : 'Buscando alternativas por proximidad…'}</Text>}
            {(consulta.dia || consulta.tarifaMaxima !== null || consulta.economico) && <Text style={styles.secundario}>
              {[consulta.dia && 'Horario habitual: ' + consulta.dia.toLowerCase(),
                consulta.tarifaMaxima !== null && 'Tarifa inicial hasta $' + consulta.tarifaMaxima + ' USD',
                consulta.economico && 'Tarifa inicial más baja primero'].filter(Boolean).join(' · ')}
            </Text>}
            {errorResultados ? <Accion titulo="Reintentar recomendaciones" onPress={() => setConsulta({ ...consulta })} />
              : !cacheVisible ? <ActivityIndicator color="#0F766E" accessibilityLabel="Consultando profesionales" />
                : resultados.length === 0 ? <Text style={styles.secundario}>{resultadosActuales.current?.sinReferencia
                  ? 'No pudimos verificar la proximidad de las zonas disponibles. Puedes seleccionar una zona.'
                  : 'No encontramos profesionales para esa especialidad y esos filtros.'}</Text>
                  : <>
                    {resultados.slice(pagina * PROFESIONALES_POR_PAGINA, (pagina + 1) * PROFESIONALES_POR_PAGINA)
                      .map((servicio) => <Profesional key={servicio.id} servicio={servicio}
                        onDetalle={(id) => { cerrar(); onDetalle(id); }} />)}
                    <PaginationControls currentPage={pagina} totalPages={totalPaginas} totalItems={resultados.length}
                      currentItemCount={Math.min(PROFESIONALES_POR_PAGINA, resultados.length - pagina * PROFESIONALES_POR_PAGINA)}
                      pageSize={PROFESIONALES_POR_PAGINA} onPrevious={() => setPagina(pagina - 1)} onNext={() => setPagina(pagina + 1)} />
                  </>}
          </View>}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {!!errorAlmacenamiento && <Text accessibilityRole="alert" style={styles.error}>{errorAlmacenamiento}</Text>}
          {(!hidratado || borrando) && !errorAlmacenamiento &&
            <ActivityIndicator color="#0F766E" accessibilityLabel="Cargando conversación local" />}
          {ocupado && <View style={styles.fila}><ActivityIndicator color="#0F766E" />
            <Text style={styles.secundario}>{imagenEnAnalisis ? 'Analizando foto…' : 'Consultando al asistente…'}</Text>
          </View>}
        </ScrollView>
        <View style={styles.compositor}>
          {foto && <View style={styles.fila}>
            <Image source={{ uri: foto.uri }} style={styles.foto} accessibilityLabel="Foto adjunta" />
            <Accion titulo="Quitar foto" onPress={() => setFoto(null)} />
          </View>}
          <TextInput style={styles.input} multiline maxLength={600} value={texto} onChangeText={setTexto}
            placeholder="Describe qué necesitas" accessibilityLabel="Descripción del problema" />
          <View style={styles.fila}>
            <Accion titulo="Cámara" icono="camera-outline" disabled={!hidratado || borrando || ocupado || seleccionando} onPress={() => seleccionarFoto(true)} />
            <Accion titulo="Galería" icono="images-outline" disabled={!hidratado || borrando || ocupado || seleccionando} onPress={() => seleccionarFoto(false)} />
            <Accion titulo="Enviar" icono="send-outline" principal onPress={enviar}
              disabled={!hidratado || borrando || ocupado || seleccionando || (!foto && !texto.trim())} />
          </View>
          <Pressable accessibilityRole="button" onPress={() => { cerrar(); onVisual(); }} disabled={ocupado || seleccionando}>
            <Text style={styles.accionTexto}>Usar solo búsqueda visual</Text>
          </Pressable>
        </View>
        {visible && imagenEnAnalisis && <ClasificadorFoto imagen={imagenEnAnalisis}
          onResultado={recibirPrediccion} onError={errorFoto} />}
      </KeyboardAvoidingView>
      {!!fotoAmpliada && <View style={styles.ampliada} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar foto ampliada"
          style={styles.cerrarFoto} onPress={() => setFotoAmpliada(null)}>
          <Ionicons name="close" size={28} color="#fff" />
        </Pressable>
        {errorAmpliada ? <Text style={styles.blanco}>Foto local no disponible.</Text>
          : <Image source={{ uri: fotoAmpliada }} resizeMode="contain" style={styles.imagenAmpliada}
            accessibilityLabel="Foto ampliada" onError={() => setErrorAmpliada(true)} />}
      </View>}
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pantalla: { flex: 1, backgroundColor: '#F8FAFC' },
  cabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  titulo: { fontSize: 19, fontWeight: '700', color: '#101828' },
  contenido: { paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
  fila: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  grupo: { gap: 8 },
  burbuja: { backgroundColor: '#fff', borderRadius: 12, padding: 12, gap: 4 },
  cliente: { backgroundColor: '#F0FDFA', marginLeft: 20 },
  mensaje: { color: '#101828' },
  fuerte: { color: '#101828', fontWeight: '700' },
  secundario: { color: '#475467', flexShrink: 1 },
  compositor: { backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#EAECF0', padding: 12, gap: 8 },
  input: { backgroundColor: '#F2F4F7', padding: 10, borderRadius: 10, minHeight: 44, maxHeight: 96, color: '#101828' },
  accion: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 42,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: '#F0FDFA' },
  principal: { backgroundColor: '#0F766E' },
  accionTexto: { color: '#0F766E', fontWeight: '700', flexShrink: 1 },
  blanco: { color: '#fff' },
  inactiva: { opacity: 0.45 },
  error: { color: '#B42318' },
  foto: { width: 58, height: 58, borderRadius: 8 },
  fotoMensaje: { width: '100%', maxWidth: 285, borderRadius: 12, overflow: 'hidden', backgroundColor: '#E4E7EC' },
  imagenMensaje: { width: '100%', height: '100%' },
  menu: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  ampliada: { ...StyleSheet.absoluteFillObject, backgroundColor: '#101828', alignItems: 'center', justifyContent: 'center' },
  cerrarFoto: { position: 'absolute', top: 42, right: 18, zIndex: 1, padding: 10, borderRadius: 22, backgroundColor: '#344054' },
  imagenAmpliada: { width: '100%', height: '85%' },
  tarjeta: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: '#fff', borderRadius: 12 },
});
