import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import PaginationControls from '../../components/PaginationControls';
import UbicacionCobertura from '../../components/profile/UbicacionCobertura';
import { usePagination, useLocalPagination } from '../../hooks/usePagination';
import { listadosPaginados } from '../../services/listadosPaginados';
import { leerCoberturaServicio, puntoDeCobertura } from '../../services/coberturaTrabajador';
import { zonaCoberturaService } from '../../services/zonaCoberturaService';

const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/(\d)\s*km\b/g, '$1 km').trim();
const nombreZona = zonaCoberturaService.obtenerNombreZona;
const idZona = (zona) => Number(zona.id);
const mensajeError = (error, defecto) => error?.response?.data?.message || error?.response?.data?.mensaje || defecto;

export default function ZonaCoberturaScreen({ route, navigation }) {
  const { servicioId, coberturaGuardada } = route.params ?? {};
  const [consulta, setConsulta] = useState(null);
  const [errorCobertura, setErrorCobertura] = useState(false);
  const [reintento, setReintento] = useState(0);
  const [zonas, setZonas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const bloqueo = useRef(false);

  const [selectorVisible, setSelectorVisible] = useState(false);
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');
  const [resultados, setResultados] = useState([]);
  const [pendientes, setPendientes] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState('');
  const [reintentoCatalogo, setReintentoCatalogo] = useState(0);

  const registro = consulta && consulta.para === coberturaGuardada ? consulta.registro : coberturaGuardada;
  const cargandoCobertura = !consulta && !coberturaGuardada && !errorCobertura;
  const filtro = normalizar(busqueda);
  const coincide = (texto) => filtro.split(/\s+/).every((palabra) => normalizar(texto).includes(palabra));
  const zonasVisibles = zonas.filter((zona) => coincide(nombreZona(zona)));
  const paginacion = useLocalPagination(zonasVisibles, servicioId + ':' + filtro);
  const { pagina, registrar, setPagina, props: controlesCatalogo } = usePagination(busquedaCatalogo.trim());

  useFocusEffect(useCallback(() => {
    if (!servicioId) return undefined;
    let vigente = true;
    setErrorCobertura(false);
    leerCoberturaServicio(servicioId).then((datos) => {
      if (!vigente) return;
      setConsulta({
        para: coberturaGuardada,
        registro: puntoDeCobertura(datos) ? { localidad: datos.localidad, radioKm: datos.ubicacion.radioKm } : null,
      });
    }).catch(() => { if (vigente) setErrorCobertura(true); });
    return () => { vigente = false; };
  }, [servicioId, coberturaGuardada, reintento]));

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      if (!servicioId) {
        setError('No se recibió el identificador del servicio.');
        return;
      }
      const ids = await zonaCoberturaService.obtenerZonasDelServicio(servicioId);
      setZonas(await zonaCoberturaService.obtenerDetalleZonasPorIds(ids));
    } catch (err) {
      setError(mensajeError(err, 'No se pudieron cargar las zonas de cobertura.'));
    } finally {
      setCargando(false);
    }
  }, [servicioId]);

  useEffect(() => { cargarDatos(); }, [cargarDatos]);
  useEffect(() => { if (coberturaGuardada) setBusqueda(''); }, [coberturaGuardada]);

  useEffect(() => {
    if (!selectorVisible) return undefined;
    const controller = new AbortController();
    const texto = busquedaCatalogo.trim();
    setBuscando(true);
    setErrorBusqueda('');
    setResultados([]);
    const timer = setTimeout(async () => {
      try {
        const paginaZonas = await listadosPaginados.zonas(pagina, texto || undefined, { signal: controller.signal });
        if (!controller.signal.aborted) setResultados(registrar(paginaZonas).filter((zona) => zona.activo !== false));
      } catch (err) {
        if (!controller.signal.aborted) setErrorBusqueda(mensajeError(err, 'No se pudo consultar el catálogo.'));
      } finally {
        if (!controller.signal.aborted) setBuscando(false);
      }
    }, texto ? 350 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [selectorVisible, busquedaCatalogo, pagina, registrar, reintentoCatalogo]);

  const editar = () => {
    if (bloqueo.current) return;
    Keyboard.dismiss();
    navigation.navigate('EditorCobertura', { servicioId });
  };
  const accionInferior = () => {
    if (!registro) {
      editar();
      return;
    }
    Keyboard.dismiss();
    setPendientes([]);
    setBusquedaCatalogo('');
    setPagina(0);
    setResultados([]);
    setErrorBusqueda('');
    setBuscando(true);
    setSelectorVisible(true);
  };
  const cerrarCatalogo = () => {
    if (!bloqueo.current) setSelectorVisible(false);
  };

  const persistir = async ({ agregar = [], quitar } = {}) => {
    if (bloqueo.current) return;
    bloqueo.current = true;
    setGuardando(true);
    try {
      const actuales = await zonaCoberturaService.obtenerZonasDelServicio(servicioId);
      const ids = [...new Set([...actuales, ...agregar.map(idZona)])].filter((id) => id !== quitar);
      const detalles = new Map([...zonas, ...agregar].map((zona) => [idZona(zona), zona]));
      const faltantes = ids.filter((id) => !detalles.has(id));
      const recuperadas = await zonaCoberturaService.obtenerDetalleZonasPorIds(faltantes);
      recuperadas.forEach((zona) => detalles.set(idZona(zona), zona));
      await zonaCoberturaService.guardarZonasDelServicio(servicioId, ids);
      setZonas(ids.map((id) => detalles.get(id)).filter(Boolean));
      setError('');
      if (agregar.length) {
        setSelectorVisible(false);
        setBusqueda('');
      }
      Alert.alert(quitar === undefined ? 'Zonas guardadas' : 'Zona eliminada',
        quitar === undefined ? 'Se actualizaron las zonas adicionales del servicio.' : 'La zona se quitó de este servicio.');
    } catch (err) {
      Alert.alert('No se pudieron actualizar las zonas', mensajeError(err, 'Intenta nuevamente.'));
    } finally {
      bloqueo.current = false;
      setGuardando(false);
    }
  };

  const confirmarEliminacion = (zona) => Alert.alert('Eliminar zona adicional', nombreZona(zona), [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: () => persistir({ quitar: idZona(zona) }) },
  ]);

  const encabezado = (titulo, subtitulo, volver) => (
    <View style={styles.encabezado}>
      <Pressable accessibilityRole="button" accessibilityLabel="Volver" style={styles.botonVolver} onPress={volver}>
        <Ionicons name="arrow-back" size={24} color="#101828" />
      </Pressable>
      <View style={styles.encabezadoTexto}>
        <Text style={styles.titulo}>{titulo}</Text>
        <Text style={styles.subtitulo}>{subtitulo}</Text>
      </View>
      <View style={styles.espacio} />
    </View>
  );

  const buscador = (valor, actualizar, placeholder) => (
    <View style={styles.buscadorContenedor}>
      <View style={styles.buscador}>
        <Ionicons name="search-outline" size={20} color="#667085" />
        <TextInput style={styles.inputBusqueda} value={valor} onChangeText={actualizar}
          placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor="#98A2B3" autoCorrect={false} />
        {valor ? <Pressable accessibilityRole="button" accessibilityLabel="Limpiar búsqueda" onPress={() => actualizar('')}>
          <Ionicons name="close-circle" size={20} color="#98A2B3" />
        </Pressable> : null}
      </View>
    </View>
  );

  const contenidoZona = (zona, seleccionada) => <>
    <View style={[styles.iconoZona, seleccionada && styles.iconoZonaSeleccionada]}>
      <Ionicons name="location-outline" size={22} color={seleccionada ? '#FFFFFF' : '#0D9488'} />
    </View>
    <View style={styles.zonaContenido}>
      <Text style={styles.municipio}>{zona.localidad || zona.municipio || 'Zona de cobertura'}</Text>
      <Text style={styles.departamento}>{[zona.localidad ? zona.municipio : null, zona.departamento].filter(Boolean).join(', ')}</Text>
    </View>
  </>;

  const botonInferior = (texto, icono, accion, inactivo) => (
    <View style={styles.pie}>
      <Pressable accessibilityRole="button" style={[styles.botonGuardar, inactivo && styles.botonDeshabilitado]}
        onPress={accion} disabled={inactivo}>
        {guardando ? <ActivityIndicator size="small" color="#FFFFFF" />
          : <Ionicons name={icono} size={21} color="#FFFFFF" />}
        <Text style={styles.botonGuardarTexto}>{guardando ? 'Guardando...' : texto}</Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.contenedor}>
      {encabezado('Zonas de cobertura', 'Define dónde brindas el servicio', () => navigation.goBack())}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {buscador(busqueda, setBusqueda, 'Buscar por localidad o radio')}
        {servicioId ? <UbicacionCobertura registro={registro} cargando={cargandoCobertura} error={errorCobertura}
          reintentar={() => setReintento((valor) => valor + 1)} editar={editar} coincide={coincide} /> : null}
        {error ? <View style={styles.error}>
          <Ionicons name="alert-circle-outline" size={22} color="#B42318" />
          <Text style={styles.errorTexto}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={cargarDatos}><Text style={styles.reintentar}>Reintentar</Text></Pressable>
        </View> : null}
        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Zonas adicionales</Text>
          {cargando ? <ActivityIndicator color="#2563EB" /> : null}
          {!cargando && !zonasVisibles.length && !error ? <Text style={styles.ayuda}>
            {filtro ? 'No hay zonas adicionales que coincidan.' : 'Todavía no hay zonas adicionales.'}
          </Text> : null}
          {paginacion.items.map((zona) => (
            <View key={zona.id} style={[styles.zona, styles.zonaSeleccionada]}>
              {contenidoZona(zona, true)}
              <Pressable accessibilityRole="button" accessibilityLabel={'Eliminar ' + nombreZona(zona)}
                hitSlop={10} disabled={guardando || cargando} onPress={() => confirmarEliminacion(zona)}>
                <Ionicons name="trash-outline" size={22} color="#667085" />
              </Pressable>
            </View>
          ))}
          {!cargando && !error ? <PaginationControls {...paginacion.props} loading={false} /> : null}
        </View>
      </ScrollView>
      {botonInferior(registro ? 'Agregar zona adicional' : 'Registrar cobertura', 'add-outline', accionInferior,
        !servicioId || cargandoCobertura || guardando || (!registro && errorCobertura) || Boolean(registro && cargando))}

      <Modal visible={selectorVisible} animationType="slide" onRequestClose={cerrarCatalogo}>
        <SafeAreaView style={styles.contenedor}>
          {encabezado('Agregar zona adicional', 'Selecciona las zonas del catálogo', cerrarCatalogo)}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
            {buscador(busquedaCatalogo, setBusquedaCatalogo, 'Buscar municipio, departamento o localidad')}
            {buscando ? <ActivityIndicator color="#2563EB" /> : errorBusqueda ? <View style={styles.error}>
              <Text style={styles.errorTexto}>{errorBusqueda}</Text>
              <Pressable accessibilityRole="button" onPress={() => setReintentoCatalogo((valor) => valor + 1)}>
                <Text style={styles.reintentar}>Reintentar</Text>
              </Pressable>
            </View> : resultados.length ? resultados.map((zona) => {
              const id = idZona(zona);
              const registrada = zonas.some((item) => idZona(item) === id);
              const elegida = pendientes.some((item) => idZona(item) === id);
              return <Pressable key={id} accessibilityRole="checkbox"
                accessibilityState={{ checked: registrada || elegida, disabled: registrada || guardando }}
                disabled={registrada || guardando} style={[styles.zona, (registrada || elegida) && styles.zonaSeleccionada]}
                onPress={() => setPendientes((lista) => lista.some((item) => idZona(item) === id)
                  ? lista.filter((item) => idZona(item) !== id) : [...lista, zona])}>
                {contenidoZona(zona, registrada || elegida)}
                <Ionicons name={registrada || elegida ? 'checkmark-circle' : 'ellipse-outline'} size={25}
                  color={registrada || elegida ? '#0D9488' : '#D0D5DD'} />
              </Pressable>;
            }) : <Text style={styles.ayuda}>No hay zonas disponibles para esta búsqueda.</Text>}
            {!buscando && !errorBusqueda ? <PaginationControls {...controlesCatalogo} loading={guardando} /> : null}
          </ScrollView>
          {botonInferior('Guardar zonas', 'save-outline', () => persistir({ agregar: pendientes }), guardando || !pendientes.length)}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: '#F8FAFC' },
  encabezado: {
    minHeight: 76,
    paddingHorizontal: 18,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EAECF0',
    flexDirection: 'row',
    alignItems: 'center',
  },
  botonVolver: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F2F4F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  encabezadoTexto: { flex: 1, alignItems: 'center' },
  titulo: {
    fontSize: 19,
    fontWeight: '700',
    color: '#101828',
  },
  subtitulo: {
    marginTop: 2,
    fontSize: 12,
    color: '#667085',
  },
  espacio: { width: 44 },
  buscadorContenedor: { marginBottom: 18 },
  buscador: {
    minHeight: 50,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 12,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputBusqueda: {
    flex: 1,
    marginHorizontal: 9,
    fontSize: 14,
    color: '#101828',
  },
  scroll: { flex: 1 },
  contenido: {
    padding: 18,
    paddingBottom: 30,
  },
  seccion: { marginBottom: 18 },
  seccionTitulo: {
    marginBottom: 11,
    fontSize: 15,
    fontWeight: '700',
    color: '#344054',
  },
  zona: {
    minHeight: 82,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAECF0',
    borderRadius: 15,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  zonaSeleccionada: {
    borderColor: '#5EEAD4',
    backgroundColor: '#F0FDFA',
  },
  iconoZona: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#E6F4F1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconoZonaSeleccionada: {
    backgroundColor: '#0D9488',
  },
  zonaContenido: { flex: 1 },
  municipio: {
    fontSize: 15,
    fontWeight: '700',
    color: '#101828',
  },
  departamento: {
    marginTop: 4,
    fontSize: 12,
    color: '#667085',
  },
  pie: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EAECF0',
  },
  botonGuardar: {
    minHeight: 52,
    borderRadius: 13,
    backgroundColor: '#0D9488',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonGuardarTexto: {
    marginLeft: 8,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  botonDeshabilitado: { opacity: 0.6 },
  vacio: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  vacioTitulo: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '700',
    color: '#101828',
  },
  vacioTexto: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: '#667085',
    textAlign: 'center',
  },
  ayuda: {
    paddingVertical: 18,
    textAlign: 'center',
    color: '#667085',
    fontSize: 13,
  },
  estadoBusqueda: {
    paddingVertical: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  estadoBusquedaTexto: {
    marginLeft: 8,
    color: '#667085',
    fontSize: 13,
  },
  errorBusqueda: {
    paddingVertical: 18,
    textAlign: 'center',
    color: '#B42318',
    fontSize: 13,
  },
  error: {
    borderRadius: 13,
    backgroundColor: '#FEF3F2',
    padding: 15,
    alignItems: 'center',
    marginBottom: 16,
  },
  errorTexto: {
    marginTop: 8,
    fontSize: 13,
    color: '#B42318',
    textAlign: 'center',
  },
  reintentar: {
    marginTop: 10,
    fontWeight: '700',
    color: '#B42318',
  },
});
