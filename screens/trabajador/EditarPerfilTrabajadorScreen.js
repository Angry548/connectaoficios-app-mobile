import { useIdentityDraft } from '../../hooks/useIdentityDraft';
import { guardarCambiosPerfil, guardarPerfilPropio, identidadCambio, perfilCambio, validarIdentidad } from '../../services/guardarCambiosPerfil';
import { mensajeError } from '../../services/mensajesError';
import { guardarUbicacionBase, leerUbicacionBase, puntoDeCobertura } from '../../services/coberturaTrabajador';
import { compararZonasUbicacion, describirUbicacion, obtenerDireccionCobertura } from '../../services/ubicacionBusquedaFoto';
import { StackActions } from '@react-navigation/native';
import AccountIdentityCard from '../../components/profile/AccountIdentityCard';
import ProfileHeader from '../../components/profile/ProfileHeader';
import ProfilePhotoCard from '../../components/profile/ProfilePhotoCard';
import { useAuth } from '../../context/AuthContext';
import { editorStyles } from '../../components/profile/profileStyles';
import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  SafeAreaView,
} from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { seleccionarImagenPerfil } from '../../services/seleccionImagenPerfil';
import {
  perfilTrabajadorService,
} from '../../services/perfilTrabajadorService';
import {
  zonaCoberturaService,
} from '../../services/zonaCoberturaService';
import {
  imagenService,
} from '../../services/imagenService';

export default function EditarPerfilTrabajadorScreen({
  route,
  navigation,
}) {
  const { usuario, actualizarIdentidad, refrescarIdentidad } = useAuth();
  const { identidad, setIdentidad, identidadBase } = useIdentityDraft(usuario);
  const perfilBase = useRef(route?.params?.perfil ?? null);
  const bloqueoGuardado = useRef(false);
  const selectorAbierto = useRef(false);
  const [seleccionandoImagen, setSeleccionandoImagen] = useState(false);
  const perfilInicial =
    route?.params?.perfil ?? null;

  const modoCreacion = !perfilBase.current;
  const ubicacionPendiente = route?.params?.ubicacionPendiente;
  const ubicacionConocida = route?.params?.ubicacionBase;
  const perfilId = perfilBase.current?.id;

  const [oficioPrincipal, setOficioPrincipal] =
    useState(
      perfilInicial?.oficioPrincipal ?? ''
    );

  const [
    descripcionProfesional,
    setDescripcionProfesional,
  ] = useState(
    perfilInicial?.descripcionProfesional ?? ''
  );

  const [
    experienciaLaboral,
    setExperienciaLaboral,
  ] = useState(
    perfilInicial?.experienciaLaboral ?? ''
  );

  const [fotoUrl, setFotoUrl] = useState(
    perfilInicial?.fotoUrl ?? ''
  );

  const [imagenSeleccionada, setImagenSeleccionada] =
    useState(null);

  const [subiendoImagen, setSubiendoImagen] =
    useState(false);

  const [baseGuardada, setBaseGuardada] = useState(ubicacionConocida ?? null);
  const [cargandoBase, setCargandoBase] = useState(Boolean(perfilId));
  const [errorBase, setErrorBase] = useState(false);
  const [reintentoBase, setReintentoBase] = useState(0);
  const seleccionMapa = ubicacionPendiente ?? baseGuardada;
  const [guardando, setGuardando] =
    useState(false);
  const [alturaTeclado, setAlturaTeclado] =
    useState(0);

  useEffect(() => {
    const mostrarTeclado =
      Keyboard.addListener(
        'keyboardDidShow',
        (event) => {
          setAlturaTeclado(
            event.endCoordinates.height
          );
        }
      );

    const ocultarTeclado =
      Keyboard.addListener(
        'keyboardDidHide',
        () => {
          setAlturaTeclado(0);
        }
      );

    return () => {
      mostrarTeclado.remove();
      ocultarTeclado.remove();
    };
  }, []);

  useEffect(() => {
    if (!perfilId) return undefined;
    let vigente = true;
    setCargandoBase(true);
    setErrorBase(false);
    leerUbicacionBase().then(async (ubicacion) => {
      if (!vigente) return;
      const punto = puntoDeCobertura({ ubicacion });
      if (!punto) { setBaseGuardada(null); return; }
      const previa = ubicacionConocida?.ubicacion;
      const misma = previa?.latitud === ubicacion.latitud && previa?.longitud === ubicacion.longitud;
      const localidad = ubicacion.localidad ?? (misma ? ubicacionConocida.localidad : '');
      setBaseGuardada({ ubicacion, localidad });
      if (localidad) return;
      const direccion = await obtenerDireccionCobertura(punto).catch(() => null);
      if (vigente && direccion) setBaseGuardada({ ubicacion, localidad: describirUbicacion(direccion) });
    }).catch(() => { if (vigente) setErrorBase(true); })
      .finally(() => { if (vigente) setCargandoBase(false); });
    return () => { vigente = false; };
  }, [perfilId, reintentoBase, ubicacionConocida]);

  const imagenVistaPrevia = useMemo(
    () =>
      imagenSeleccionada?.uri ||
      fotoUrl.trim() ||
      '',
    [imagenSeleccionada, fotoUrl]
  );

  const obtenerMensajeError = (error, fallback = "No fue posible completar la operación.") => mensajeError(error, fallback);

  const seleccionarImagen = async () => {
    if (bloqueoGuardado.current || selectorAbierto.current) return;
    if (
      guardando ||
      subiendoImagen
    ) {
      return;
    }

    try {
      selectorAbierto.current = true;
      setSeleccionandoImagen(true);
      const asset = await seleccionarImagenPerfil();
      if (!asset) return;

      setImagenSeleccionada(asset);
    } catch (err) {
      Alert.alert(
        'No se pudo abrir la galería',
        obtenerMensajeError(err)
      );
    } finally { selectorAbierto.current = false; setSeleccionandoImagen(false); }
  };

  const quitarImagen = () => {
    if (
      guardando ||
      subiendoImagen
    ) {
      return;
    }

    setImagenSeleccionada(null);
    setFotoUrl('');
  };

  const validarFormulario = () => {
    const oficio = oficioPrincipal.trim();

    if (!oficio) {
      Alert.alert(
        'Campo requerido',
        'Ingresa tu oficio principal.'
      );
      return false;
    }

    if (oficio.length > 100) {
      Alert.alert(
        'Oficio demasiado largo',
        'El oficio principal no puede superar los 100 caracteres.'
      );
      return false;
    }

    if (
      descripcionProfesional.trim().length >
      1000
    ) {
      Alert.alert(
        'Descripción demasiado larga',
        'La descripción profesional no puede superar los 1000 caracteres.'
      );
      return false;
    }

    if (
      experienciaLaboral.trim().length >
      2000
    ) {
      Alert.alert(
        'Experiencia demasiado larga',
        'La experiencia laboral no puede superar los 2000 caracteres.'
      );
      return false;
    }

    if (
      fotoUrl.trim().length > 500 &&
      !imagenSeleccionada
    ) {
      Alert.alert(
        'Fotografía no válida',
        'La URL de la fotografía supera el límite permitido.'
      );
      return false;
    }

    return true;
  };

  const guardar = async () => {
    if (bloqueoGuardado.current || selectorAbierto.current || guardando || subiendoImagen) return;
    const datos = {
      oficioPrincipal: oficioPrincipal.trim(), descripcionProfesional: descripcionProfesional.trim(),
      experienciaLaboral: experienciaLaboral.trim(), fotoUrl: fotoUrl.trim(),
      zonaPrincipalId: perfilBase.current?.zonaPrincipalId ?? null,
    };
    const cambioCuenta = identidadCambio(identidad, identidadBase.current);
    const cambioPerfil = Boolean(imagenSeleccionada) || perfilCambio(datos, perfilBase.current);
    if (!cambioCuenta && !cambioPerfil && !ubicacionPendiente) { Alert.alert('Sin cambios', 'No hay cambios por guardar.'); return; }
    const validacion = cambioCuenta && validarIdentidad(identidad);
    if (validacion) { Alert.alert('Revisa tus datos', validacion); return; }
    if (cambioPerfil && !validarFormulario()) return;
    if (modoCreacion && cambioPerfil && !ubicacionPendiente) {
      Alert.alert('Zona requerida', 'Agrega tu zona principal en el mapa.');
      return;
    }
    bloqueoGuardado.current = true;
    setGuardando(true);
    try {
      let zonaMapaId = ubicacionPendiente?.zonaCatalogo?.id ?? null;
      let localidadMapa = ubicacionPendiente?.localidad?.trim() ?? '';
      if (ubicacionPendiente && (!zonaMapaId || !localidadMapa)) {
        const punto = puntoDeCobertura(ubicacionPendiente);
        const direccion = punto ? await obtenerDireccionCobertura(punto).catch(() => null) : null;
        if (direccion) {
          if (!localidadMapa) localidadMapa = describirUbicacion(direccion).slice(0, 180);
          if (!zonaMapaId) {
            const zonas = await zonaCoberturaService.listarActivas();
            const zona = compararZonasUbicacion(direccion, zonas).zona;
            if (zona) zonaMapaId = zona.id;
          }
        }
        const baseAnterior = puntoDeCobertura(baseGuardada);
        if (!zonaMapaId && punto && punto.latitude === baseAnterior?.latitude && punto.longitude === baseAnterior.longitude) {
          // Cambiar solo el radio conserva la zona previamente vinculada al mismo punto.
          zonaMapaId = perfilBase.current?.zonaPrincipalId ?? null;
        }
      }
      if (modoCreacion && cambioPerfil) {
        if (!zonaMapaId) {
          Alert.alert('Zona requerida', 'Elige un resultado del catálogo en el mapa para vincular tu zona al perfil.');
          return;
        }
        datos.zonaPrincipalId = zonaMapaId;
      }
      let perfilListo = !cambioPerfil && Boolean(perfilBase.current);
      const resultado = await guardarCambiosPerfil({
        identidad: cambioCuenta ? async () => {
          const guardada = await actualizarIdentidad(identidad);
          identidadBase.current = guardada;
          return guardada;
        } : null,
        perfil: cambioPerfil ? async () => {
          let urlFinal = fotoUrl.trim();
          if (imagenSeleccionada) {
            setSubiendoImagen(true);
            try {
              const subida = await imagenService.subirFotoPerfil(imagenSeleccionada);
              urlFinal = subida.url;
              if (!urlFinal || urlFinal.length > 500) throw new Error('La fotografía seleccionada no es válida.');
              setFotoUrl(urlFinal); setImagenSeleccionada(null);
            } finally { setSubiendoImagen(false); }
          }
          const guardado = await guardarPerfilPropio(perfilTrabajadorService, { ...datos, fotoUrl: urlFinal }, perfilBase.current)
            || await perfilTrabajadorService.obtenerMiPerfil();
          perfilBase.current = guardado;
          perfilListo = true;
          return guardado;
        } : null,
        ubicacion: ubicacionPendiente ? async () => {
          if (!perfilListo) throw new Error('El perfil debe guardarse antes de registrar la ubicación.');
          const ubicacion = await guardarUbicacionBase(ubicacionPendiente.ubicacion, zonaMapaId, localidadMapa);
          perfilBase.current = { ...perfilBase.current, zonaPrincipalId: zonaMapaId };
          return { localidad: ubicacion.localidad ?? '', ubicacion };
        } : null,
      });
      const zonaPerfilGuardada = resultado.resultados.ubicacion;
      if (zonaPerfilGuardada) {
        setBaseGuardada(zonaPerfilGuardada);
        navigation.setParams({ ubicacionPendiente: null });
      }
      if (resultado.completo) {
        Alert.alert('Perfil actualizado', 'Tus cambios se guardaron correctamente.', [
          { text: 'Aceptar', onPress: () => {
            if (zonaPerfilGuardada) navigation.dispatch(StackActions.popTo('MiPerfilProfesional', { zonaPerfilGuardada }, { merge: true }));
            else navigation.goBack();
          } },
        ]);
      } else {
        await Promise.allSettled([
          cambioCuenta ? refrescarIdentidad().then(actual => { identidadBase.current = actual; }) : Promise.resolve(),
          cambioPerfil ? perfilTrabajadorService.obtenerMiPerfil().then(actual => { perfilBase.current = actual; })
            .catch(err => { if (err?.response?.status === 404) perfilBase.current = null; }) : Promise.resolve(),
        ]);
        const parcial = resultado.parcial || (cambioCuenta && !identidadCambio(identidad, identidadBase.current));
        Alert.alert(parcial ? 'Cambios guardados parcialmente' : 'No se pudo guardar', parcial
          ? (resultado.errores.ubicacion && perfilListo
            ? 'El perfil se guardó. La zona del mapa quedó pendiente. Pulsa Guardar cambios para reintentar.'
            : 'Parte de la información se actualizó, pero algunos cambios no pudieron guardarse. Intenta nuevamente.')
          : mensajeError(Object.values(resultado.errores)[0], 'No se pudieron guardar los cambios. Intenta nuevamente.'));
      }
    } catch (err) { Alert.alert('No se pudo guardar', mensajeError(err)); }
    finally { bloqueoGuardado.current = false; setSubiendoImagen(false); setGuardando(false); }
  };

  const operacionEnCurso =
    guardando || subiendoImagen || seleccionandoImagen;

  return (
    <SafeAreaView style={styles.contenedor}>
      <ProfileHeader editor titulo={modoCreacion ? 'Crear perfil' : 'Editar perfil'}
        subtitulo="Completa tu información profesional" onBack={() => navigation.goBack()}
        disabled={operacionEnCurso} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.contenido,
            alturaTeclado > 0 && {
              paddingBottom:
                alturaTeclado + 24,
            },
          ]}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="none"
          showsVerticalScrollIndicator={false}
        >
          <AccountIdentityCard editable disabled={operacionEnCurso} value={identidad} onChange={setIdentidad} />
          <View style={styles.tarjeta}>
            <View style={styles.seccionEncabezado}>
              <View style={styles.iconoSeccion}>
                <Ionicons
                  name="briefcase-outline"
                  size={22}
                  color="#2563EB"
                />
              </View>

              <View style={styles.seccionTexto}>
                <Text style={styles.seccionTitulo}>
                  Información profesional
                </Text>

                <Text style={styles.seccionSubtitulo}>
                  Cuéntales a los clientes sobre tu trabajo
                </Text>
              </View>
            </View>

            <Text style={styles.label}>
              Oficio principal *
            </Text>

            <TextInput
              style={styles.input}
              value={oficioPrincipal}
              onChangeText={setOficioPrincipal}
              placeholder="Ej. Electricista"
              placeholderTextColor="#98A2B3"
              maxLength={100}
              editable={!operacionEnCurso}
              returnKeyType="next"
            />

            <Text style={styles.contador}>
              {oficioPrincipal.length}/100
            </Text>

            <Text style={styles.label}>
              Descripción profesional
            </Text>

            <TextInput
              style={[
                styles.input,
                styles.inputMultilinea,
              ]}
              value={descripcionProfesional}
              onChangeText={
                setDescripcionProfesional
              }
              placeholder="Describe tus habilidades, especialidades y la forma en que trabajas..."
              placeholderTextColor="#98A2B3"
              multiline
              textAlignVertical="top"
              maxLength={1000}
              editable={!operacionEnCurso}
            />

            <Text style={styles.contador}>
              {descripcionProfesional.length}/1000
            </Text>

            <Text style={styles.label}>
              Experiencia laboral
            </Text>

            <TextInput
              style={[
                styles.input,
                styles.inputExperiencia,
              ]}
              value={experienciaLaboral}
              onChangeText={
                setExperienciaLaboral
              }
              placeholder="Describe tu experiencia laboral, trabajos realizados y trayectoria..."
              placeholderTextColor="#98A2B3"
              multiline
              textAlignVertical="top"
              maxLength={2000}
              editable={!operacionEnCurso}
            />

            <Text style={styles.contador}>
              {experienciaLaboral.length}/2000
            </Text>
          </View>

          <ProfilePhotoCard profesional fotoUrl={imagenVistaPrevia} nombre={usuario?.nombre}
            nueva={Boolean(imagenSeleccionada)} disabled={operacionEnCurso} seleccionando={seleccionandoImagen}
            onSelect={seleccionarImagen} onRemove={quitarImagen} />

          <View style={styles.tarjeta}>
            <View style={styles.seccionEncabezado}>
              <View style={styles.iconoSeccion}>
                <Ionicons
                  name="location-outline"
                  size={22}
                  color="#2563EB"
                />
              </View>

              <View style={styles.seccionTexto}>
                <Text style={styles.seccionTitulo}>
                  Zona principal
                </Text>

                <Text style={styles.seccionSubtitulo}>
                  Ubicación y radio de referencia del perfil
                </Text>
              </View>
            </View>

            {cargandoBase && !seleccionMapa ? <ActivityIndicator color="#2563EB" /> : null}
            {errorBase ? <Pressable accessibilityRole="button" onPress={() => setReintentoBase((valor) => valor + 1)}>
              <Text style={styles.zonaSeleccionadaEtiqueta}>No se pudo consultar la zona. Reintentar</Text>
            </Pressable> : null}
            {seleccionMapa || (!cargandoBase && !errorBase) ? (
              <Pressable accessibilityRole="button" accessibilityLabel={seleccionMapa ? 'Editar zona principal' : 'Agregar zona'}
                style={styles.zonaSeleccionadaResumen} disabled={operacionEnCurso}
                onPress={() => navigation.navigate('EditorZonaPrincipal', { borradorPerfil: true, ubicacionInicial: seleccionMapa })}>
                <View style={styles.zonaSeleccionadaIcono}>
                  <Ionicons name="map-outline" size={20} color="#2563EB" />
                </View>
                <View style={styles.zonaSeleccionadaContenido}>
                  <Text style={styles.zonaSeleccionadaTexto}>
                    {seleccionMapa ? seleccionMapa.localidad || 'Localidad sin identificar' : 'Agregar zona'}
                  </Text>
                  {seleccionMapa ? <Text style={styles.zonaSeleccionadaEtiqueta}>
                    Radio · {seleccionMapa.ubicacion.radioKm} km{ubicacionPendiente ? ' · Pendiente de guardar' : ''}
                  </Text> : null}
                </View>
                <Ionicons name={seleccionMapa ? 'create-outline' : 'add-outline'} size={22} color="#2563EB" />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            style={[
              styles.botonGuardar,
              operacionEnCurso &&
                styles.botonDeshabilitado,
            ]}
            onPress={guardar}
            disabled={operacionEnCurso}
          >
            {operacionEnCurso ? (
              <ActivityIndicator
                size="small"
                color="#FFFFFF"
              />
            ) : (
              <Ionicons
                name={
                  modoCreacion
                    ? 'add-circle-outline'
                    : 'save-outline'
                }
                size={21}
                color="#FFFFFF"
              />
            )}

            <Text
              style={styles.botonGuardarTexto}
            >
              {subiendoImagen
                ? 'Subiendo fotografía...'
                : guardando
                  ? 'Guardando...'
                  : 'Guardar cambios'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  ...editorStyles,
  inputMultilinea: {
    minHeight: 125,
    paddingTop: 13,
    paddingBottom: 13,
  },
  inputExperiencia: {
    minHeight: 155,
    paddingTop: 13,
    paddingBottom: 13,
  },
  contador: {
    alignSelf: 'flex-end',
    marginTop: 5,
    marginBottom: 16,
    fontSize: 11,
    color: '#98A2B3',
  },
  zonaSeleccionadaResumen: {
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    borderRadius: 13,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  zonaSeleccionadaIcono: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  zonaSeleccionadaContenido: {
    flex: 1,
  },
  zonaSeleccionadaEtiqueta: {
    fontSize: 11,
    color: '#667085',
  },
  zonaSeleccionadaTexto: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: '700',
    color: '#101828',
  },
});
