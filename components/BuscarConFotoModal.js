import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import ClasificadorFoto from './ClasificadorFoto';
import { cargarCatalogosFoto, identificarSugerencia, UMBRAL_CONFIANZA_FOTO } from '../services/busquedaFoto';
import { zonaCoberturaService } from '../services/zonaCoberturaService';
import { compararZonasUbicacion, describirUbicacion, obtenerUbicacionBusqueda } from '../services/ubicacionBusquedaFoto';

function Boton({ titulo, onPress, icono, principal = false, disabled = false }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={[styles.boton, principal && styles.principal, disabled && styles.deshabilitado]}>
      {icono && <Ionicons name={icono} size={19} color={principal ? '#FFFFFF' : '#0F766E'} />}
      <Text style={[styles.etiqueta, principal && styles.textoPrincipal]}>{titulo}</Text>
    </Pressable>
  );
}

function Selector({ titulo, items, valor, etiqueta, onSelect, abierto, onAbrir, buscar, mensajeVacio }) {
  const [texto, setTexto] = useState('');
  const filtro = texto.trim().toLowerCase();
  const opciones = filtro ? items.filter((item) => etiqueta(item).toLowerCase().includes(filtro)) : items;
  return (
    <View style={styles.grupo}>
      <Text style={styles.tituloCampo}>{titulo}</Text>
      <Boton titulo={valor ? etiqueta(valor) : 'Seleccionar ' + titulo.toLowerCase()}
        icono={abierto ? 'chevron-up' : 'chevron-down'} onPress={onAbrir} />
      {abierto && (
        <View style={styles.lista}>
          {buscar && <TextInput accessibilityLabel={'Buscar ' + titulo.toLowerCase()}
            placeholder={'Buscar ' + titulo.toLowerCase()} style={styles.input}
            value={texto} onChangeText={setTexto} />}
          {opciones.length === 0 && <Text style={styles.secundario}>{mensajeVacio}</Text>}
          {opciones.map((item) => (
            <Pressable key={item.id} accessibilityRole="button"
              style={styles.opcion} onPress={() => { onSelect(item); setTexto(''); }}>
              <Text style={styles.tituloCampo}>{etiqueta(item)}</Text>
              {valor?.id === item.id && <Ionicons name="checkmark" size={18} color="#0F766E" />}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export default function BuscarConFotoModal({ visible, onCerrar, onBuscar, dias, diaInicial }) {
  const [foto, setFoto] = useState(null);
  const [prediccion, setPrediccion] = useState(null);
  const [categoriaManual, setCategoriaManual] = useState(null);
  const [zonaManual, setZonaManual] = useState(null);
  const [ubicacion, setUbicacion] = useState(null);
  const [estadoUbicacion, setEstadoUbicacion] = useState('inicial');
  const [errorUbicacion, setErrorUbicacion] = useState('');
  const solicitudUbicacion = useRef(0);
  const buscarAutomaticamente = useRef(false);
  const [dia, setDia] = useState(null);
  const [catalogos, setCatalogos] = useState(null);
  const [cargandoCatalogos, setCargandoCatalogos] = useState(false);
  const [errorCatalogos, setErrorCatalogos] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const [seleccionando, setSeleccionando] = useState(false);
  const [analizando, setAnalizando] = useState(false);
  const [analisisIntentado, setAnalisisIntentado] = useState(false);
  const [error, setError] = useState('');
  const [selector, setSelector] = useState(null);

  useEffect(() => {
    if (!visible) return;
    let vigente = true;
    setCargandoCatalogos(true);
    setErrorCatalogos(false);
    cargarCatalogosFoto(() => vigente).then((datos) => {
      if (!vigente) return;
      setCatalogos(datos);
      console.info('[Buscar con foto] catálogo: ' + datos.zonas.length + ' zonas, ' + datos.categorias.length + ' categorías');
    }).catch((error) => {
      if (!vigente) return;
      const estado = error.response?.status;
      console.warn('[Buscar con foto] catálogo: ' + (Number.isInteger(estado) ? 'HTTP ' + estado : 'sin respuesta HTTP'));
      setErrorCatalogos(true);
    }).finally(() => {
      if (vigente) setCargandoCatalogos(false);
    });
    return () => { vigente = false; };
  }, [visible, recarga]);

  useEffect(() => {
    if (!visible) return;
    setDia((actual) => actual ?? dias.find(({ valor }) => valor === diaInicial));
  }, [visible, dias, diaInicial]);
  useEffect(() => {
    if (!visible) return;
    return () => { solicitudUbicacion.current++; };
  }, [visible]);

  const detectarUbicacion = async () => {
    if (estadoUbicacion === 'buscando') return;
    buscarAutomaticamente.current = true;
    const solicitud = ++solicitudUbicacion.current;
    const vigente = () => solicitud === solicitudUbicacion.current;
    setEstadoUbicacion('buscando');
    setErrorUbicacion('');
    setZonaManual(null);
    setUbicacion(null);
    setSelector(null);
    try {
      const detectada = await obtenerUbicacionBusqueda(vigente);
      if (!vigente()) return;
      setUbicacion(detectada);
      setEstadoUbicacion('detectada');
    } catch (error) {
      if (!vigente()) return;
      setErrorUbicacion(error.message || 'No se pudo obtener la ubicación.');
      const estado = error.estado ?? 'error';
      console.warn('[Buscar con foto] ubicación: ' + estado);
      setEstadoUbicacion(estado);
    }
  };

  const cambiarUbicacion = () => {
    buscarAutomaticamente.current = false;
    if (estadoUbicacion === 'buscando') {
      solicitudUbicacion.current++;
      setEstadoUbicacion('manual');
    }
    setSelector((actual) => actual === 'zona' ? null : 'zona');
  };

  const seleccionar = async (camara) => {
    setSeleccionando(true);
    setError('');
    try {
      if (camara && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setError('Permite el acceso a la cámara o elige una foto de la galería.');
        return;
      }
      const opciones = { mediaTypes: ['images'], quality: 0.6, base64: true, exif: false };
      const resultado = await (camara
        ? ImagePicker.launchCameraAsync(opciones)
        : ImagePicker.launchImageLibraryAsync(opciones));
      if (resultado.canceled) return;
      const imagen = resultado.assets?.[0];
      if (!imagen?.base64) throw new Error();
      setFoto(imagen);
      setPrediccion(null);
      setCategoriaManual(null);
      setSelector(null);
      setAnalisisIntentado(false);
    } catch {
      setError('No se pudo abrir la imagen. Intenta con otra foto.');
    } finally {
      setSeleccionando(false);
    }
  };

  const cancelar = () => {
    solicitudUbicacion.current++;
    buscarAutomaticamente.current = false;
    setAnalizando(false);
    setFoto(null);
    setPrediccion(null);
    setCategoriaManual(null);
    setZonaManual(null);
    setUbicacion(null);
    setEstadoUbicacion('inicial');
    setErrorUbicacion('');
    setDia(null);
    setSelector(null);
    setAnalisisIntentado(false);
    setError('');
    onCerrar();
  };

  const analizar = () => {
    buscarAutomaticamente.current = true;
    if (estadoUbicacion === 'inicial') detectarUbicacion();
    setError('');
    setPrediccion(null);
    setCategoriaManual(null);
    setSelector(null);
    setAnalisisIntentado(true);
    setAnalizando(true);
  };

  const manejarError = useCallback((mensaje) => {
    setError(mensaje);
    setAnalizando(false);
  }, []);

  const manejarPrediccion = useCallback((predicciones) => {
    try {
      setPrediccion(identificarSugerencia(predicciones));
    } catch {
      console.warn('[Buscar con foto] predicción: las clases recibidas no coinciden con el modelo.');
      setError('El modelo no devolvió una clasificación válida.');
    } finally {
      setAnalizando(false);
    }
  }, []);

  const categoriaSugerida = prediccion && catalogos
    ? identificarSugerencia([prediccion], catalogos.categorias).categoria
    : null;
  const abrirSelector = (nombre) => setSelector((actual) => actual === nombre ? null : nombre);
  const sinConfianza = prediccion && prediccion.probability < UMBRAL_CONFIANZA_FOTO;
  const categoriaAutomatica = prediccion && !sinConfianza ? categoriaSugerida : null;
  const categoria = categoriaManual ?? categoriaAutomatica;
  const ocupado = seleccionando || analizando;
  const categoriaValida = catalogos?.categorias.some((item) => item.id === categoria?.id);
  const coincidencia = useMemo(() => ubicacion && catalogos && !cargandoCatalogos && !errorCatalogos
    ? compararZonasUbicacion(ubicacion, catalogos.zonas)
    : null, [ubicacion, catalogos, cargandoCatalogos, errorCatalogos]);
  useEffect(() => {
    if (!visible || !coincidencia) return;
    const resultado = coincidencia.zona ? 'zona confirmada automáticamente'
      : coincidencia.candidatas.length ? 'requiere confirmación' : 'sin cobertura registrada';
    console.info('[Buscar con foto] correspondencia: ' + resultado + ' (' + coincidencia.candidatas.length + ' candidatas)');
  }, [visible, coincidencia]);
  const zona = zonaManual ?? coincidencia?.zona;
  const zonaValida = catalogos?.zonas.some((item) => item.id === zona?.id);
  const puedeBuscar = !ocupado && !cargandoCatalogos && !errorCatalogos && categoriaValida && zonaValida;
  const ubicacionTexto = ubicacion ? describirUbicacion(ubicacion) : '';
  const mostrarCategoria = selector === 'categoria' ||
    (!categoria && (!prediccion || sinConfianza || (catalogos && !categoriaSugerida)));
  const enviarBusqueda = useCallback(() => {
    buscarAutomaticamente.current = false;
    setSelector(null);
    onBuscar({ categoria, zona, diaSemana: dia?.valor ?? null,
      ubicacionDetectada: !zonaManual ? ubicacionTexto : '' });
  }, [onBuscar, categoria, zona, dia, zonaManual, ubicacionTexto]);
  useEffect(() => {
    if (visible && buscarAutomaticamente.current && puedeBuscar &&
        coincidencia?.zona && !zonaManual) {
      enviarBusqueda();
    }
  }, [visible, puedeBuscar, coincidencia, zonaManual, enviarBusqueda]);
  const opcionesDia = [{ id: 'cualquiera', etiqueta: 'Cualquier día' },
    ...dias.map((item) => ({ ...item, id: item.valor }))];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={cancelar}>
      <SafeAreaView style={styles.pantalla}>
        <View style={styles.cabecera}>
          <Text style={styles.titulo}>Buscar con foto</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancelar" onPress={cancelar} hitSlop={10}>
            <Ionicons name="close" size={25} color="#101828" />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.contenido}>
          {foto && <Image source={{ uri: foto.uri }} style={styles.foto} resizeMode="contain"
            accessibilityLabel="Foto del problema" />}
          <View style={styles.acciones}>
            <Boton titulo={foto ? 'Tomar otra foto' : 'Tomar foto'} icono="camera-outline"
              disabled={ocupado} onPress={() => seleccionar(true)} />
            <Boton titulo="Galería" icono="images-outline" disabled={ocupado} onPress={() => seleccionar(false)} />
          </View>
          {foto && <Boton titulo="Analizar foto" principal disabled={ocupado}
            onPress={analizar} />}
          {(analizando || cargandoCatalogos) && (
            <View style={styles.acciones}>
              <ActivityIndicator color="#0D9488" />
              <Text style={styles.secundario}>{analizando ? 'Analizando foto…' : 'Cargando categorías y zonas…'}</Text>
            </View>
          )}
          {errorCatalogos && <Boton titulo="Reintentar carga de categorías y zonas" onPress={() => setRecarga(recarga + 1)} />}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {analisisIntentado && (
            <View style={styles.grupo}>
              <View style={styles.acciones}>
                <Ionicons name="location-outline" size={18} color="#0F766E" />
                <Text style={styles.secundario}>
                  {zonaManual ? zonaCoberturaService.obtenerNombreZona(zonaManual) :
                    estadoUbicacion === 'buscando' ? 'Obteniendo ubicación…' :
                      ubicacionTexto ? 'Ubicación detectada: ' + ubicacionTexto : 'Ubicación sin seleccionar'}
                </Text>
              </View>
              {!!errorUbicacion && <Text style={styles.secundario}>{errorUbicacion}</Text>}
              {coincidencia && !zona && <Text style={styles.secundario}>
                {coincidencia.candidatas.length ? 'Confirma una zona de cobertura.' :
                  'Ubicación detectada sin cobertura registrada.'}
              </Text>}
              {estadoUbicacion !== 'buscando' && estadoUbicacion !== 'permiso-denegado' &&
                (!coincidencia?.zona || zonaManual) && (
                <Boton titulo="Usar mi ubicación" icono="navigate-outline" onPress={detectarUbicacion} />
              )}
            </View>
          )}
          {prediccion && (
            <View style={styles.aviso}>
              <Text style={styles.tituloCampo}>
                {categoriaSugerida?.nombre ?? prediccion.className} · {(prediccion.probability * 100).toFixed(1)}%
              </Text>
              {((catalogos && !categoriaSugerida) || sinConfianza) && <Text style={styles.secundario}>
                {prediccion.className.toLowerCase() === 'noreconocido' ? 'El modelo no reconoció el problema.' :
                  catalogos && !categoriaSugerida ? 'La clase detectada no tiene una categoría en el catálogo.' : 'La confianza es baja.'}
              </Text>}
              <Pressable accessibilityRole="button" onPress={() => {
                buscarAutomaticamente.current = false;
                abrirSelector('categoria');
              }}>
                <Text style={styles.etiqueta}>Corregir reconocimiento</Text>
              </Pressable>
            </View>
          )}
          {analisisIntentado && !analizando && (
            <>
              {mostrarCategoria && <Selector titulo="Categoría" items={catalogos?.categorias ?? []} valor={categoria}
                etiqueta={(item) => item.nombre} onSelect={(item) => {
                  buscarAutomaticamente.current = false;
                  setCategoriaManual(item);
                  setSelector(null);
                }}
                abierto={selector === 'categoria'} onAbrir={() => abrirSelector('categoria')} buscar
                mensajeVacio="No hay categorías disponibles." />}
              {coincidencia?.candidatas.length > 0 && !zona && (
                <View style={styles.acciones}>
                  {coincidencia.candidatas.map((item) => <Boton key={item.id}
                    titulo={zonaCoberturaService.obtenerNombreZona(item)}
                    onPress={() => { buscarAutomaticamente.current = false; setZonaManual(item); }} />)}
                </View>
              )}
              <Pressable accessibilityRole="button" onPress={cambiarUbicacion}>
                <Text style={styles.etiqueta}>Cambiar ubicación</Text>
              </Pressable>
              {selector === 'zona' && <Selector titulo="Zona" items={catalogos?.zonas ?? []} valor={zona}
                etiqueta={zonaCoberturaService.obtenerNombreZona} onSelect={(item) => { setZonaManual(item); setSelector(null); }}
                abierto onAbrir={cambiarUbicacion} buscar mensajeVacio="No hay zonas disponibles." />}
              <Selector titulo="Día (opcional)" items={opcionesDia} valor={dia ?? opcionesDia[0]}
                etiqueta={(item) => item.etiqueta} onSelect={(item) => { setDia(item); setSelector(null); }}
                abierto={selector === 'dia'} onAbrir={() => abrirSelector('dia')} mensajeVacio="No hay días." />
              <Boton titulo="Buscar profesionales" principal disabled={!puedeBuscar}
                onPress={enviarBusqueda} />
            </>
          )}
          <Boton titulo="Cancelar" onPress={cancelar} />
        </ScrollView>
        {visible && analizando && <ClasificadorFoto imagen={foto.base64}
          onResultado={manejarPrediccion} onError={manejarError} />}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: '#F8FAFC' },
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  titulo: { color: '#101828', fontSize: 20, fontWeight: '700' },
  contenido: { padding: 16, gap: 12 },
  acciones: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  foto: { width: '100%', height: 220, borderRadius: 14, backgroundColor: '#F2F4F7' },
  boton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: '#F0FDFA' },
  principal: { backgroundColor: '#0F766E' },
  deshabilitado: { opacity: 0.45 },
  etiqueta: { color: '#0F766E', fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  textoPrincipal: { color: '#FFFFFF' },
  grupo: { gap: 6 },
  tituloCampo: { color: '#101828', fontWeight: '700', flexShrink: 1 },
  secundario: { color: '#475467' },
  aviso: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: '#FFFFFF' },
  lista: { padding: 8, borderRadius: 12, backgroundColor: '#FFFFFF' },
  input: { minHeight: 44, paddingHorizontal: 8, color: '#101828', backgroundColor: '#F2F4F7', borderRadius: 8 },
  opcion: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  error: { color: '#B42318' },
});
