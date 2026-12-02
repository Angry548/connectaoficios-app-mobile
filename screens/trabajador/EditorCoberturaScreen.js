import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StackActions, useIsFocused, usePreventRemove } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import * as Location from 'expo-location';
import { useAuth } from '../../context/AuthContext';
import MapaCobertura from '../../components/profile/MapaCobertura';
import ProfileHeader from '../../components/profile/ProfileHeader';
import { guardarCoberturaServicio, guardarUbicacionBase, leerCoberturaServicio, leerUbicacionBase, puntoDeCobertura } from '../../services/coberturaTrabajador';
import {
  buscarReferenciasCobertura, describirCoordenadas, describirUbicacion, obtenerDireccionCobertura,
  obtenerReferenciaZona, obtenerUbicacionBusqueda,
} from '../../services/ubicacionBusquedaFoto';
import { zonaCoberturaService } from '../../services/zonaCoberturaService';

const nombreZona = zonaCoberturaService.obtenerNombreZona;
const sinScrollPadre = () => {};
async function permisoParaBuscar() {
  if (Platform.OS !== 'android') return true;
  let permiso = await Location.getForegroundPermissionsAsync();
  if (!permiso.granted && permiso.canAskAgain) permiso = await Location.requestForegroundPermissionsAsync();
  return permiso.granted;
}

function GuardiaSalidaEditor({ activa, alIntentarSalir }) {
  usePreventRemove(activa, alIntentarSalir);
  return null;
}

export default function EditorCoberturaScreen(props) {
  if (props.selectorCliente) return <EditorCobertura {...props} enfocado />;
  return <EditorCoberturaNavegado {...props} />;
}

function EditorCoberturaNavegado(props) {
  const enfocado = useIsFocused();
  return <EditorCobertura {...props} enfocado={enfocado} />;
}

function EditorCobertura({ navigation, route, selectorCliente, enfocado }) {
  const { servicioId, borradorPerfil, ubicacionInicial } = route?.params ?? {};
  const esPerfil = route?.name === 'EditorZonaPrincipal';
  const esCliente = Boolean(selectorCliente);
  const esZonaBusqueda = selectorCliente?.modo === 'zonaBusqueda';
  const esLugarServicio = selectorCliente?.modo === 'lugarServicio';
  const ubicacionCliente = selectorCliente?.inicial;
  const usuarioId = useAuth().usuario?.id;
  const bloqueo = useRef(false);
  const saliendo = useRef(false);
  const confirmacionVigente = useRef(true);
  const [punto, setPunto] = useState(ubicacionCliente?.coordenadas ?? null);
  const [radio, setRadio] = useState(esZonaBusqueda ? ubicacionCliente?.radioKm ?? 10 : 10);
  const [localidad, setLocalidad] = useState(ubicacionCliente?.localidad ?? '');
  const [zonaCatalogo, setZonaCatalogo] = useState(ubicacionCliente?.zona ?? null);
  const [usarOrigenGps, setUsarOrigenGps] = useState(ubicacionCliente?.origen === 'gps');
  const [ajuste, setAjuste] = useState(0);
  const [texto, setTexto] = useState('');
  const [resultados, setResultados] = useState(null);
  const [cambios, setCambios] = useState(false);
  const [listo, setListo] = useState(esCliente);
  const [reintento, setReintento] = useState(0);
  const [ocupado, setOcupado] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [guardada, setGuardada] = useState(null);
  const [editando, setEditando] = useState(false);
  const titulo = esLugarServicio ? 'Lugar del servicio' : esZonaBusqueda ? 'Zona de búsqueda' : esCliente ? 'Elegir ubicación'
    : esPerfil ? (editando ? 'Editar zona principal' : 'Agregar zona principal')
    : (editando ? 'Editar cobertura' : 'Agregar cobertura');
  const bloqueado = Boolean(ocupado);

  useEffect(() => {
    if (!esLugarServicio) return undefined;
    confirmacionVigente.current = true;
    return () => { confirmacionVigente.current = false; };
  }, [esLugarServicio]);

  useEffect(() => {
    if (esCliente) return undefined;
    let vigente = true;
    const cargar = async () => {
      if (!usuarioId || (!esPerfil && !servicioId)) throw new Error();
      if (esPerfil) return borradorPerfil ? ubicacionInicial : { ubicacion: await leerUbicacionBase() };
      return leerCoberturaServicio(servicioId);
    };
    setOcupado('Cargando cobertura…');
    cargar().then((datos) => {
      if (!vigente) return;
      const centro = puntoDeCobertura(datos);
      setPunto(centro);
      setEditando(Boolean(centro));
      if (centro) setRadio(datos.ubicacion.radioKm);
      setLocalidad(centro ? datos.localidad ?? '' : '');
      if (esPerfil) setZonaCatalogo(datos?.zonaCatalogo ?? null);
      setListo(true);
    }).catch(() => {
      if (vigente) setMensaje(esPerfil ? 'No se pudo consultar la zona principal.' : 'No se pudo abrir la cobertura del servicio.');
    }).finally(() => { if (vigente) setOcupado(''); });
    return () => { vigente = false; };
  }, [usuarioId, servicioId, esPerfil, borradorPerfil, ubicacionInicial, reintento, esCliente]);

  useEffect(() => {
    if (!enfocado || !punto || localidad || ocupado) return;
    let vigente = true;
    const timer = setTimeout(async () => {
      try {
        if (Platform.OS === 'android' && !(await Location.getForegroundPermissionsAsync()).granted) return;
        if (!vigente) return;
        const referencia = await describirCoordenadas(punto);
        if (vigente) setLocalidad(referencia);
      } catch {
        // El punto sigue siendo válido. La interfaz conserva el aviso de localidad sin identificar.
      }
    }, 650);
    return () => { vigente = false; clearTimeout(timer); };
  }, [enfocado, localidad, punto, ocupado]);

  const confirmarSalida = ({ data }) => {
    if (bloqueo.current && ocupado === 'Guardando…') return;
    Alert.alert(
      'Descartar cambios',
      'Los cambios de esta pantalla se perderán.',
      [{ text: 'Continuar aquí', style: 'cancel' }, { text: 'Salir', style: 'destructive', onPress: () => navigation.dispatch(data.action) }],
    );
  };

  useEffect(() => {
    if (guardada && !saliendo.current) {
      saliendo.current = true;
      if (!esPerfil) {
        navigation.dispatch(StackActions.popTo('ZonaCobertura', { servicioId, coberturaGuardada: guardada }));
      } else if (borradorPerfil) {
        navigation.dispatch(StackActions.popTo('EditarPerfilTrabajador', { ubicacionPendiente: guardada }, { merge: true }));
      } else {
        navigation.dispatch(StackActions.popTo('MiPerfilProfesional', { zonaPerfilGuardada: guardada }, { merge: true }));
      }
    }
  }, [guardada, navigation, servicioId, esPerfil, borradorPerfil]);

  const ejecutar = async (estado, fallo, operacion) => {
    if (bloqueo.current) return;
    bloqueo.current = true;
    setOcupado(estado);
    setMensaje('');
    try { await operacion(); }
    catch (error) { setMensaje(error.estado ? error.message : fallo); }
    finally { bloqueo.current = false; setOcupado(''); }
  };

  const elegir = (centro, etiqueta = '', encuadrar = true, zona = null, desdeGps = false) => {
    setPunto(centro);
    setLocalidad(etiqueta);
    if (esPerfil || esCliente) setZonaCatalogo(zona);
    if (esCliente) setUsarOrigenGps(desdeGps);
    setCambios(true);
    if (encuadrar) setAjuste((valor) => valor + 1);
  };

  const buscar = () => {
    const consulta = texto.trim();
    if (consulta.length < 2 || bloqueado) return;
    Keyboard.dismiss();
    setResultados(null);
    ejecutar('Buscando localidades…', 'No se pudo buscar esa localidad.', async () => {
      const [catalogo, geocodificador] = await Promise.allSettled([
        zonaCoberturaService.buscar(consulta),
        permisoParaBuscar().then((permiso) => permiso ? buscarReferenciasCobertura(consulta) : null),
      ]);
      const lista = [
        ...(catalogo.status === 'fulfilled' ? catalogo.value.filter(({ activo }) => activo !== false)
          .map((zona) => ({ id: 'zona:' + zona.id, etiqueta: nombreZona(zona), zona })) : []),
        ...(geocodificador.status === 'fulfilled' ? (geocodificador.value ?? []).map((item) => ({
          id: 'geo:' + item.punto.latitude + ',' + item.punto.longitude, etiqueta: item.localidad, punto: item.punto,
        })) : []),
      ];
      setResultados(lista);
      if (geocodificador.status === 'rejected') setMensaje('El geocodificador no respondió. Puedes usar los resultados del catálogo o mover el mapa.');
      else if (geocodificador.value === null) setMensaje('En Android, la búsqueda de coordenadas requiere permiso de ubicación.');
      else if (catalogo.status === 'rejected') setMensaje('No se pudieron consultar las zonas del catálogo.');
    });
  };

  const seleccionarResultado = (item) => {
    Keyboard.dismiss();
    if (item.punto) {
      elegir(item.punto, item.etiqueta);
      setResultados(null);
      return;
    }
    ejecutar('Verificando localidad…', 'No se pudo comprobar la localidad. Puedes elegir el punto en el mapa.', async () => {
      if (!(await permisoParaBuscar())) {
        if (esCliente && !esZonaBusqueda) { elegir(null, item.etiqueta, false, item.zona); setResultados(null); return; }
        setMensaje('Habilita el permiso de ubicación para geocodificar la localidad.');
        return;
      }
      const referencia = esCliente
        ? await obtenerReferenciaZona(item.zona, true).catch(() => null) : await obtenerReferenciaZona(item.zona, true);
      if (!referencia) {
        if (esCliente && !esZonaBusqueda) { elegir(null, item.etiqueta, false, item.zona); setResultados(null); return; }
        setMensaje('No se encontró un punto verificable. Puedes elegir el centro en el mapa o usar GPS.');
        return;
      }
      elegir(referencia, item.etiqueta, true, item.zona);
      setResultados(null);
    });
  };

  const usarGps = () => {
    Keyboard.dismiss();
    setResultados(null);
    ejecutar('Obteniendo GPS…', 'No se pudo obtener la ubicación.', async () => {
      const gps = await obtenerUbicacionBusqueda(() => true, true);
      elegir(gps.coordenadas, gps.direccion ? describirUbicacion(gps.direccion) : '', true, null, true);
    });
  };

  const confirmarLugarServicio = () => {
    ejecutar('Consultando dirección…', 'No se pudo confirmar la ubicación.', async () => {
      const geocodificada = await obtenerDireccionCobertura(punto).catch(() => null);
      if (!confirmacionVigente.current) return;
      const calle = geocodificada?.street?.trim();
      const via = calle ? [calle, geocodificada.streetNumber?.trim()].filter(Boolean).join(' ') : '';
      const zona = (geocodificada && describirUbicacion(geocodificada)) || localidad;
      const partes = [via, zona].filter(Boolean);
      const direccion = [...new Set(partes)].join(', ');
      selectorCliente.confirmar({ coordenadas: punto, localidad: zona, direccion,
        origen: usarOrigenGps ? 'gps' : 'manual' });
    });
  };

  const guardar = () => {
    if (!punto || guardada) return;
    Keyboard.dismiss();
    ejecutar('Guardando…', esPerfil ? 'No se pudo guardar la zona principal.' : 'No se pudo guardar la cobertura del servicio.', async () => {
      const cobertura = {
        ubicacion: {
          latitud: Number(punto.latitude.toFixed(6)), longitud: Number(punto.longitude.toFixed(6)), radioKm: radio,
        },
        localidad: localidad.slice(0, 180),
      };
      if (esPerfil) {
        if (borradorPerfil) setGuardada({ ...cobertura, zonaCatalogo });
        else {
          const respuesta = await guardarUbicacionBase(cobertura.ubicacion, undefined, cobertura.localidad);
          setGuardada({ localidad: respuesta.localidad ?? '', ubicacion: respuesta });
        }
        return;
      }
      const respuesta = await guardarCoberturaServicio(servicioId, cobertura);
      setGuardada({ localidad: respuesta?.localidad ?? cobertura.localidad,
        radioKm: respuesta?.ubicacion?.radioKm ?? radio });
    });
  };

  const boton = (etiqueta, accion, inactivo = false) => (
    <Pressable accessibilityRole="button" disabled={inactivo} onPress={accion}
      style={[styles.boton, inactivo && styles.inactivo]}><Text style={styles.botonTexto}>{etiqueta}</Text></Pressable>
  );

  return <SafeAreaView style={styles.pantalla} edges={esLugarServicio ? ['top', 'bottom'] : ['top']}>
    {!esCliente ? <GuardiaSalidaEditor activa={!guardada && (cambios || ocupado === 'Guardando…')}
      alIntentarSalir={confirmarSalida} /> : null}
    <ProfileHeader titulo={titulo} editor disabled={ocupado === 'Guardando…'}
      onBack={esCliente ? selectorCliente.cerrar : () => navigation.goBack()} />
    {!listo ? <View style={styles.panel}>
      {ocupado ? <ActivityIndicator color="#2563EB" /> : <>
        <Text accessibilityRole="alert" style={styles.texto}>{mensaje}</Text>
        {boton('Reintentar', () => { setMensaje(''); setReintento((valor) => valor + 1); })}
      </>}
    </View> : <KeyboardAvoidingView style={styles.cuerpo} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.areaMapa}>
        <MapaCobertura style={styles.mapa} punto={punto} radio={radio} ajuste={ajuste}
          soloPunto={esCliente && !esZonaBusqueda} onInteractuar={sinScrollPadre}
          onCentro={(centro) => {
            if (!bloqueado) {
              setResultados(null);
              elegir(centro, '', false);
            }
          }} />
        {!esLugarServicio ? <View pointerEvents="box-none" style={styles.superposicion}>
          <View style={styles.buscador}>
            <TextInput style={styles.entradaBusqueda} value={texto} onChangeText={(valor) => {
              setTexto(valor);
              setResultados(null);
            }} placeholder="Municipio, distrito o colonia" accessibilityLabel="Buscar localidad"
              maxLength={100} returnKeyType="search" onSubmitEditing={buscar} editable={!bloqueado} />
            <Pressable accessibilityLabel="Buscar" accessibilityRole="button" onPress={buscar} disabled={bloqueado || texto.trim().length < 2}>
              <Ionicons name="search" size={23} color="#1D4ED8" />
            </Pressable>
          </View>
          {resultados ? <View style={styles.resultados}>
            <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled>
              {resultados.length ? resultados.map((item) =>
                <Pressable key={item.id} accessibilityRole="button" style={styles.resultado}
                  disabled={bloqueado} onPress={() => seleccionarResultado(item)}>
                  <Text style={styles.texto}>{item.etiqueta}</Text>
                  <Text style={styles.secundario}>{item.zona ? 'Catálogo de zonas' : 'Referencia del dispositivo'}</Text>
                </Pressable>)
                : <Text style={styles.resultado}>Sin coincidencias. Prueba con un municipio o distrito.</Text>}
              <Pressable onPress={() => setResultados(null)} style={styles.resultado} accessibilityRole="button">
                <Text style={styles.enlace}>Cerrar resultados</Text>
              </Pressable>
            </ScrollView>
          </View> : null}
        </View> : null}
        <Pressable style={styles.gps} accessibilityLabel="Usar mi ubicación GPS" accessibilityRole="button"
          onPress={usarGps} disabled={bloqueado}><Ionicons name="locate-outline" size={25} color="#1D4ED8" /></Pressable>
      </View>
      <ScrollView style={styles.panelDesplazable} contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled">
        <Text style={styles.localidad}>{localidad || (punto ? 'Punto seleccionado · localidad sin identificar' : 'Selecciona un punto en el mapa')}</Text>
        {!esCliente || esZonaBusqueda ? <>
          <Text style={styles.texto}>{esZonaBusqueda ? 'Radio de búsqueda' : 'Radio en línea recta'} · {radio} km</Text>
          <Slider accessibilityLabel={esZonaBusqueda ? 'Radio de búsqueda' : 'Radio de cobertura'}
            minimumValue={5} maximumValue={50} step={esZonaBusqueda ? 5 : 1}
            value={radio} minimumTrackTintColor="#2563EB" disabled={!punto || bloqueado}
            onValueChange={(valor) => { setRadio(valor); setCambios(true); }}
            onSlidingComplete={(valor) => { setRadio(valor); setAjuste((actual) => actual + 1); }} />
        </> : null}
        {ocupado ? <Text accessibilityRole="alert" style={styles.texto}>{ocupado}</Text> : null}
        {mensaje ? <Text accessibilityRole="alert" style={styles.texto}>{mensaje}</Text> : null}
        {esLugarServicio ? boton('Confirmar ubicación', confirmarLugarServicio, !punto || bloqueado)
          : esCliente ? boton(esZonaBusqueda ? 'Confirmar zona de búsqueda' : 'Confirmar ubicación', () => selectorCliente.confirmar({
          coordenadas: punto, localidad, zona: zonaCatalogo, origen: usarOrigenGps ? 'gps' : 'manual',
          ...(esZonaBusqueda ? { radioKm: radio } : {}),
        }), (!punto && (esZonaBusqueda || !zonaCatalogo)) || bloqueado)
          : boton('Guardar', guardar, !punto || bloqueado || Boolean(guardada))}
      </ScrollView>
    </KeyboardAvoidingView>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: '#F8FAFC' },
  cuerpo: { flex: 1 },
  areaMapa: { flex: 1, minHeight: 145, backgroundColor: '#E2E8F0' },
  mapa: { flex: 1, height: '100%', marginBottom: 0, borderRadius: 0 },
  superposicion: { position: 'absolute', top: 12, left: 12, right: 12, zIndex: 2 },
  buscador: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#FFFFFF' },
  entradaBusqueda: { flex: 1, minHeight: 46, color: '#101828' },
  resultados: { maxHeight: 170, marginTop: 6, borderRadius: 12, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  resultado: { padding: 10, borderBottomWidth: 1, borderColor: '#EAECF0' },
  secundario: { color: '#667085', fontSize: 12 },
  enlace: { color: '#1D4ED8', fontWeight: '600' },
  gps: { position: 'absolute', bottom: 82, right: 12, padding: 10, borderRadius: 24, backgroundColor: '#FFFFFF', elevation: 3 },
  panelDesplazable: { flexGrow: 0, maxHeight: '47%' },
  panel: { padding: 14, gap: 6, backgroundColor: '#FFFFFF' },
  localidad: { color: '#101828', fontWeight: '700', fontSize: 16 },
  texto: { color: '#475467', fontSize: 14 },
  boton: { padding: 11, borderRadius: 12, alignItems: 'center', backgroundColor: '#2563EB' },
  botonTexto: { color: '#FFFFFF', fontWeight: '700' },
  inactivo: { opacity: 0.5 },
});

