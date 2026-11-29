import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Slider from '@react-native-community/slider';
import * as Location from 'expo-location';
import MapaCobertura from './MapaCobertura';
import { perfilStyles } from './profileStyles';
import { describirCoordenadas, describirUbicacion, obtenerReferenciaZona, obtenerUbicacionBusqueda } from '../../services/ubicacionBusquedaFoto';
import {
  eliminarCoberturaServicio, guardarCoberturaServicio, leerCoberturaServicio,
  leerCoberturasPropias, leerUbicacionBase,
} from '../../services/coberturaTrabajador';
import { zonaCoberturaService } from '../../services/zonaCoberturaService';

const SIN_PLANTILLAS = { ultima: null, plantillas: [] };
const nombreZona = zonaCoberturaService.obtenerNombreZona;
const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const aPunto = (datos) => datos?.ubicacion?.latitud != null && datos.ubicacion.longitud != null
  ? { latitude: datos.ubicacion.latitud, longitude: datos.ubicacion.longitud } : null;

export default function UbicacionCobertura({ servicioId, usuarioId, onInteractuarMapa }) {
  const clave = 'coberturas-servicio:v1:' + usuarioId;
  const [punto, setPunto] = useState(null);
  const [radio, setRadio] = useState(10);
  const [ajuste, setAjuste] = useState(0);
  const [localidad, setLocalidad] = useState('');
  const [guardada, setGuardada] = useState(false);
  const [cambios, setCambios] = useState(false);
  const [datosLocales, setDatosLocales] = useState(SIN_PLANTILLAS);
  const [localCargado, setLocalCargado] = useState(false);
  const [edicion, setEdicion] = useState(null);
  const [nombre, setNombre] = useState('');
  const [zonas, setZonas] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [propios, setPropios] = useState(null);
  const [estado, setEstado] = useState('Cargando cobertura…');
  const [mensaje, setMensaje] = useState('');
  const [cargado, setCargado] = useState(false);
  const [reintento, setReintento] = useState(0);

  useEffect(() => {
    let vigente = true;
    leerCoberturaServicio(servicioId).then((datos) => {
      if (!vigente) return;
      const base = aPunto(datos);
      setPunto(base);
      if (base) setRadio(datos.ubicacion.radioKm);
      setLocalidad(datos.localidad || '');
      setGuardada(Boolean(base));
      setCargado(true);
      setAjuste((valor) => valor + 1);
    }).catch(() => {
      if (vigente) setMensaje('No se pudo consultar la cobertura del servicio.');
    }).finally(() => { if (vigente) setEstado(''); });
    return () => { vigente = false; };
  }, [servicioId, reintento]);

  useEffect(() => {
    let vigente = true;
    AsyncStorage.getItem(clave).then((texto) => {
      if (!vigente) return;
      const datos = texto ? JSON.parse(texto) : SIN_PLANTILLAS;
      if (!Array.isArray(datos.plantillas)) throw new Error();
      setDatosLocales(datos);
      setLocalCargado(true);
    }).catch(() => { if (vigente) setLocalCargado(false); });
    return () => { vigente = false; };
  }, [clave]);

  useEffect(() => {
    if (!punto || localidad) return;
    let vigente = true;
    const temporizador = setTimeout(async () => {
      try {
        if (Platform.OS === 'android' && !(await Location.getForegroundPermissionsAsync()).granted) return;
        if (!vigente) return;
        const nombreUbicacion = await describirCoordenadas(punto);
        if (vigente) setLocalidad(nombreUbicacion);
      } catch {
        // El punto del mapa sigue siendo válido si el dispositivo no puede describir la localidad.
      }
    }, 550);
    return () => { vigente = false; clearTimeout(temporizador); };
  }, [punto, localidad]);

  const ejecutar = async (texto, fallback, operacion) => {
    if (estado) return;
    setEstado(texto);
    setMensaje('');
    try { await operacion(); }
    catch (error) { setMensaje(error.estado ? error.message : fallback); }
    finally { setEstado(''); }
  };

  const seleccionarPunto = (centro, etiqueta = '', encuadrar = true) => {
    setPunto(centro);
    setLocalidad(etiqueta);
    setCambios(true);
    if (encuadrar) setAjuste((valor) => valor + 1);
  };

  const copiar = (datos) => {
    const centro = aPunto(datos);
    if (!centro) return;
    setRadio(datos.ubicacion.radioKm);
    seleccionarPunto(centro, datos.localidad || '');
    setPropios(null);
    setMensaje('Cobertura copiada. Guarda los cambios para aplicarla al servicio.');
  };

  const borrar = () => Alert.alert('Quitar el radio del servicio', 'Las zonas adicionales seguirán disponibles.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Quitar radio', style: 'destructive', onPress: () => ejecutar('Eliminando…', 'No se pudo quitar el radio.', async () => {
      await eliminarCoberturaServicio(servicioId);
      setPunto(null);
      setLocalidad('');
      setGuardada(false);
      setCambios(false);
      setEdicion(null);
      setMensaje('Radio eliminado.');
    }) },
  ]);

  const actual = () => ({
    ubicacion: {
      latitud: Number(punto.latitude.toFixed(6)), longitud: Number(punto.longitude.toFixed(6)), radioKm: radio,
    },
    localidad: localidad.slice(0, 180),
  });
  const persistirLocal = async (datos) => {
    await AsyncStorage.setItem(clave, JSON.stringify(datos));
    setDatosLocales(datos);
  };

  const guardar = () => ejecutar('Guardando cobertura…', 'No se pudo guardar la cobertura.', async () => {
    const confirmada = await guardarCoberturaServicio(servicioId, actual());
    setGuardada(true);
    setCambios(false);
    setMensaje('Cobertura del servicio guardada.');
    if (localCargado) {
      try { await persistirLocal({ ...datosLocales, ultima: confirmada }); }
      catch { setMensaje('Cobertura guardada. No se pudo actualizar la última cobertura en este dispositivo.'); }
    }
  });

  const guardarPlantilla = () => ejecutar('Guardando plantilla…', 'No se pudo guardar la plantilla.', async () => {
    const texto = nombre.trim();
    if (!texto) return;
    const plantillas = edicion === 'nueva'
      ? [...datosLocales.plantillas, { id: String(Date.now()), nombre: texto, cobertura: actual() }]
      : datosLocales.plantillas.map((item) => item.id === edicion ? { ...item, nombre: texto } : item);
    await persistirLocal({ ...datosLocales, plantillas });
    setEdicion(null);
    setNombre('');
  });

  const eliminarPlantilla = (id) => Alert.alert('Eliminar cobertura guardada', 'Los servicios que ya la copiaron conservarán su cobertura.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: () => ejecutar('Eliminando plantilla…', 'No se pudo eliminar la plantilla.', async () => {
      await persistirLocal({ ...datosLocales, plantillas: datosLocales.plantillas.filter((item) => item.id !== id) });
      if (edicion === id) setEdicion(null);
    }) },
  ]);

  const usarGps = () => ejecutar('Obteniendo GPS…', 'No se pudo obtener tu ubicación.', async () => {
    const resultado = await obtenerUbicacionBusqueda(() => true, true);
    seleccionarPunto(resultado.coordenadas, resultado.direccion ? describirUbicacion(resultado.direccion) : '');
  });

  const usarZona = (zona) => ejecutar('Verificando la localidad…', 'No se pudo verificar una referencia para esa localidad.', async () => {
    if (Platform.OS === 'android') {
      let permiso = await Location.getForegroundPermissionsAsync();
      if (!permiso.granted && permiso.canAskAgain) permiso = await Location.requestForegroundPermissionsAsync();
      if (!permiso.granted) {
        setMensaje('Habilita el permiso de ubicación para geocodificar la localidad en Android.');
        return;
      }
    }
    const referencia = await obtenerReferenciaZona(zona, true);
    if (!referencia) {
      setMensaje('La localidad no tiene una referencia verificable. Puedes conservarla como zona adicional.');
      return;
    }
    seleccionarPunto(referencia, nombreZona(zona) + ' (referencia aproximada)');
    setZonas(null);
  });

  const boton = (texto, accion, inactivo = false) => (
    <Pressable accessibilityRole="button" disabled={Boolean(estado) || inactivo} onPress={accion}
      style={[styles.boton, (estado || inactivo) && styles.inactivo]}>
      <Text style={styles.textoBoton}>{texto}</Text>
    </Pressable>
  );

  const visibles = zonas?.filter((zona) => normalizar(nombreZona(zona)).includes(normalizar(filtro.trim()))).slice(0, 8);
  return <View style={perfilStyles.tarjeta}>
    <Text style={styles.titulo}>Mapa y radio de cobertura</Text>
    {estado ? <View style={styles.fila}><ActivityIndicator /><Text style={styles.texto}>{estado}</Text></View> : null}
    {mensaje ? <Text accessibilityRole="alert" style={styles.texto}>{mensaje}</Text> : null}
    {cargado ? <>
      <Text style={styles.texto}>Mueve el mapa para centrar el punto. El radio se mide en línea recta.</Text>
      <MapaCobertura punto={punto} radio={radio} ajuste={ajuste} onInteractuar={onInteractuarMapa}
        onCentro={(centro) => { if (!estado) seleccionarPunto(centro, '', false); }} />
      <Text style={styles.texto}>{punto ? localidad || 'Punto seleccionado' : 'Sin radio configurado'}</Text>
      <View style={styles.fila}>
        {boton('Usar GPS', usarGps)}
        {boton(zonas ? 'Cerrar catálogo' : 'Buscar localidad', zonas ? () => setZonas(null) : () =>
          ejecutar('Cargando localidades…', 'No se pudo cargar el catálogo.', async () => {
            setFiltro('');
            setZonas(await zonaCoberturaService.listarActivas());
          }))}
      </View>
      {zonas ? <>
        <TextInput accessibilityLabel="Filtrar localidades" placeholder="Municipio o localidad" value={filtro}
          onChangeText={setFiltro} style={styles.input} editable={!estado} />
        {visibles.length ? visibles.map((zona) => <View key={zona.id} style={styles.fila}>
          {boton(nombreZona(zona), () => usarZona(zona))}
        </View>) : <Text style={styles.texto}>No hay coincidencias en el catálogo.</Text>}
      </> : null}
      {punto ? <>
        <Text style={styles.titulo}>Radio de cobertura · {radio} km</Text>
        <Slider accessibilityLabel="Radio de cobertura en kilómetros" minimumValue={5} maximumValue={50} step={1}
          value={radio} minimumTrackTintColor="#2563EB" disabled={Boolean(estado)}
          onValueChange={(valor) => { setRadio(valor); setCambios(true); }}
          onSlidingComplete={(valor) => { setRadio(valor); setAjuste((actualAjuste) => actualAjuste + 1); }} />
        <View style={styles.fila}>
          {boton('Guardar cobertura del servicio', guardar, !cambios)}
          {guardada ? boton('Quitar radio', borrar) : null}
        </View>
      </> : null}
      <Text style={styles.titulo}>Coberturas guardadas y recientes</Text>
      <View style={styles.fila}>
        {datosLocales.ultima ? boton('Usar última cobertura', () => copiar(datosLocales.ultima)) : null}
        {boton(propios ? 'Cerrar servicios' : 'Copiar de otro servicio', propios ? () => setPropios(null) : () =>
          ejecutar('Cargando servicios…', 'No se pudieron consultar las coberturas propias.', async () => {
            setPropios((await leerCoberturasPropias()).filter((item) => Number(item.servicioId) !== Number(servicioId)));
          }))}
        {boton('Usar base del perfil', () =>
          ejecutar('Consultando ubicación base…', 'No se pudo consultar la ubicación base.', async () => {
            const ubicacion = await leerUbicacionBase();
            if (ubicacion.latitud == null || ubicacion.longitud == null) {
              setMensaje('Tu perfil no tiene una ubicación base guardada.');
              return;
            }
            copiar({ ubicacion });
          }))}
        {localCargado && datosLocales.plantillas.length < 25
          ? boton('Guardar con un nombre', () => { setEdicion('nueva'); setNombre(''); }, !punto) : null}
      </View>
      {!localCargado ? <Text style={styles.texto}>Las plantillas locales no están disponibles.</Text> : null}
      {propios ? propios.length ? propios.map((item) => <View key={item.servicioId} style={styles.fila}>
        {boton(item.titulo + ' · ' + item.cobertura.ubicacion.radioKm + ' km', () => copiar(item.cobertura))}
      </View>) : <Text style={styles.texto}>Aún no hay otros servicios con radio configurado.</Text> : null}
      {datosLocales.plantillas.map((item) => <View key={item.id} style={styles.fila}>
        {boton(item.nombre + ' · ' + item.cobertura.ubicacion.radioKm + ' km', () => copiar(item.cobertura))}
        {boton('Renombrar ' + item.nombre, () => { setEdicion(item.id); setNombre(item.nombre); })}
        {boton('Eliminar ' + item.nombre, () => eliminarPlantilla(item.id))}
      </View>)}
      {edicion ? <>
        <TextInput accessibilityLabel="Nombre de cobertura" value={nombre} maxLength={64} editable={!estado}
          onChangeText={setNombre} placeholder="Nombre de cobertura" style={styles.input} />
        <View style={styles.fila}>
          {boton('Guardar nombre', guardarPlantilla, !nombre.trim() || (edicion === 'nueva' && !punto))}
          {boton('Cancelar', () => setEdicion(null))}
        </View>
      </> : null}
    </> : !estado ? boton('Reintentar', () => { setEstado('Cargando cobertura…'); setMensaje(''); setReintento(reintento + 1); }) : null}
  </View>;
}

const styles = StyleSheet.create({
  titulo: { fontSize: 17, fontWeight: '700', color: '#101828', marginBottom: 8 },
  texto: { fontSize: 14, color: '#475467', marginBottom: 8 },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  boton: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#F1F5F9' },
  inactivo: { opacity: 0.5 },
  textoBoton: { color: '#1D4ED8', fontWeight: '600' },
  input: { padding: 10, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, marginBottom: 8 },
});

