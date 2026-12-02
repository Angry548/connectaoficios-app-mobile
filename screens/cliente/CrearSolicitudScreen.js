import { mensajeError } from '../../services/mensajesError';
import React, {
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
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
import FormasPagoServicio from '../../components/FormasPagoServicio';
import { servicioService } from '../../services/servicioService';
import { CalendarioSolicitud, RelojSolicitud, horarioEnPasado, mostrarFechaSolicitud, mostrarHoraSolicitud }
  from '../../components/SelectoresFechaHoraSolicitud';
import EditorCoberturaScreen from '../trabajador/EditorCoberturaScreen';
import {
  solicitudService,
} from '../../services/solicitudService';

const obtenerFechaMinima = () => {
  const hoy = new Date();

  const anio = hoy.getFullYear();
  const mes = String(
    hoy.getMonth() + 1
  ).padStart(2, '0');
  const dia = String(
    hoy.getDate()
  ).padStart(2, '0');

  return `${anio}-${mes}-${dia}`;
};

const validarFecha = (fecha) => {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
  ) {
    return false;
  }

  const [
    anio,
    mes,
    dia,
  ] = fecha.split('-').map(Number);

  const fechaCreada = new Date(
    anio,
    mes - 1,
    dia
  );

  return (
    fechaCreada.getFullYear() === anio &&
    fechaCreada.getMonth() ===
      mes - 1 &&
    fechaCreada.getDate() === dia
  );
};

const validarHora = (hora) => {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(
    hora
  );
};

export default function CrearSolicitudScreen({
  route,
  navigation,
}) {
  const servicioId =
    route?.params?.servicioId;

  const trabajadorId =
    route?.params?.trabajadorId;

  const perfilTrabajadorId =
    route?.params?.perfilTrabajadorId;

  const servicioTitulo =
    route?.params?.servicioTitulo ||
    'Servicio';

  const trabajadorNombre =
    route?.params?.trabajadorNombre ||
    'Trabajador';

  const [fechaPropuesta, setFechaPropuesta] =
    useState('');

  const [
    horaAproximada,
    setHoraAproximada,
  ] = useState('');

  const [selector, setSelector] = useState(null);
  const [lugarServicio, setLugarServicio] = useState(null);
  const [direccionManual, setDireccionManual] = useState('');
  const [referenciaAdicional, setReferenciaAdicional] = useState('');
  const direccionBase = lugarServicio?.direccion || direccionManual.trim();
  const direccionServicio = [direccionBase, referenciaAdicional.trim()].filter(Boolean).join(' · ');

  const [
    descripcionTrabajo,
    setDescripcionTrabajo,
  ] = useState('');

  const [enviando, setEnviando] =
    useState(false);

  const [formasDisponibles, setFormasDisponibles] = useState([]);
  const [formasSeleccionadas, setFormasSeleccionadas] = useState([]);
  const [estadoFormas, setEstadoFormas] = useState('cargando');
  const [intentoFormas, setIntentoFormas] = useState(0);
  const formaPago = formasSeleccionadas[0];
  const formaPagoValida = formasDisponibles.includes(formaPago);

  useEffect(() => {
    let vigente = true;
    setEstadoFormas('cargando');
    setFormasDisponibles([]);
    servicioService.obtenerPorId(servicioId).then(servicio => {
      if (!vigente) return;
      const formas = servicio.formasPagoAceptadas ?? [];
      setFormasDisponibles(formas);
      setFormasSeleccionadas(formas.length === 1 ? formas : []);
      setEstadoFormas(formas.length ? 'listo' : 'error');
    }).catch(() => {
      if (vigente) setEstadoFormas('error');
    });
    return () => { vigente = false; };
  }, [servicioId, intentoFormas]);

  const [alturaTeclado, setAlturaTeclado] =
    useState(0);

  useEffect(() => {
    const mostrarTeclado = Keyboard.addListener(
      'keyboardDidShow',
      (event) => {
        setAlturaTeclado(
          event.endCoordinates.height
        );
      }
    );

    const ocultarTeclado = Keyboard.addListener(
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

  const formularioValido = useMemo(() => {
    return (
      fechaPropuesta.trim().length > 0 &&
      horaAproximada.trim().length > 0 &&
      Boolean(direccionBase) &&
      descripcionTrabajo.trim().length > 0 &&
      formaPagoValida &&
      !enviando
    );
  }, [
    fechaPropuesta,
    horaAproximada,
    direccionBase,
    descripcionTrabajo,
    formaPagoValida,
    enviando,
  ]);

  const abrirSelector = (nombre) => {
    Keyboard.dismiss();
    setSelector(nombre);
  };
  const cerrarSelector = () => setSelector(null);

  const confirmarLugar = (seleccion) => {
    if (lugarServicio?.coordenadas.latitude !== seleccion.coordenadas.latitude ||
        lugarServicio?.coordenadas.longitude !== seleccion.coordenadas.longitude) setDireccionManual('');
    setLugarServicio(seleccion);
    cerrarSelector();
  };

  const obtenerMensajeError = (error, fallback = "No se pudo registrar la solicitud.") => mensajeError(error, fallback);

  const validarFormulario = () => {
    if (!servicioId) {
      Alert.alert(
        'Servicio no disponible',
        'No se recibió el identificador del servicio.'
      );

      return false;
    }

    if (!trabajadorId) {
      Alert.alert(
        'Trabajador no disponible',
        'No se pudo identificar al trabajador que ofrece este servicio.'
      );

      return false;
    }

    const fecha =
      fechaPropuesta.trim();

    const hora =
      horaAproximada.trim();

    const direccion =
      direccionServicio.trim();

    const descripcion =
      descripcionTrabajo.trim();

    if (!fecha) {
      Alert.alert(
        'Fecha requerida',
        'Selecciona la fecha propuesta para realizar el servicio.'
      );

      return false;
    }

    if (!validarFecha(fecha)) {
      Alert.alert(
        'Fecha no válida',
        'Selecciona una fecha válida en el calendario.'
      );

      return false;
    }

    if (fecha < obtenerFechaMinima()) {
      Alert.alert(
        'Fecha no válida',
        'La fecha propuesta no puede ser anterior a la fecha actual.'
      );

      return false;
    }

    if (!hora) {
      Alert.alert(
        'Hora requerida',
        'Selecciona una hora aproximada para el servicio.'
      );

      return false;
    }

    if (!validarHora(hora)) {
      Alert.alert(
        'Hora no válida',
        'Selecciona una hora válida en el reloj.'
      );

      return false;
    }

    if (horarioEnPasado(fecha, hora)) {
      Alert.alert('Horario no disponible', 'La fecha y hora deben corresponder a un momento futuro.');
      return false;
    }

    if (!direccionBase) {
      Alert.alert(
        'Dirección requerida',
        'Confirma el punto en el mapa y completa la dirección si hace falta.'
      );

      return false;
    }

    if (direccion.length > 255) {
      Alert.alert(
        'Dirección demasiado larga',
        'La dirección y la referencia adicional no pueden superar los 255 caracteres en total.'
      );

      return false;
    }

    if (!descripcion) {
      Alert.alert(
        'Descripción requerida',
        'Describe brevemente el trabajo que necesitas.'
      );

      return false;
    }

    if (descripcion.length > 1000) {
      Alert.alert(
        'Descripción demasiado larga',
        'La descripción no puede superar los 1000 caracteres.'
      );

      return false;
    }

    if (!formaPagoValida) {
      Alert.alert('Forma de pago requerida', 'Selecciona una forma de pago aceptada por el trabajador.');
      return false;
    }

    return true;
  };

  const enviarSolicitud = async () => {
    if (enviando) {
      return;
    }

    Keyboard.dismiss();

    if (!validarFormulario()) {
      return;
    }

    setEnviando(true);

    try {
      const clienteId =
        await solicitudService.obtenerMiId();

      const datos = {
        servicioId: Number(servicioId),
        formaPago,
        clienteId: Number(clienteId),
        trabajadorId: Number(
          trabajadorId
        ),
        fechaPropuesta:
          fechaPropuesta.trim(),
        horaAproximada:
          `${horaAproximada.trim()}:00`,
        direccionServicio:
          direccionServicio.trim(),
        descripcionTrabajo:
          descripcionTrabajo.trim(),
      };

      const solicitudCreada =
        await solicitudService.crearSolicitud(
          datos
        );

      Alert.alert(
        'Solicitud enviada',
        'Tu solicitud fue enviada correctamente al trabajador.',
        [
          {
            text: 'Abrir chat',
            onPress: () => navigation.navigate('Chat', {
              conversacionId: solicitudCreada.conversacionId,
              solicitudId: solicitudCreada.idSolicitud,
              servicioTitulo: solicitudCreada.servicioTitulo || servicioTitulo,
            }),
          },
          {
            text: 'Ver solicitud',
            onPress: () => {
              navigation.replace(
                'DetalleSolicitudCliente',
                {
                  solicitudId:
                    solicitudCreada.idSolicitud,
                }
              );
            },
          },
          {
            text: 'Mis solicitudes',
            onPress: () => {
              navigation.navigate(
                'MisSolicitudes'
              );
            },
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'No se pudo enviar',
        obtenerMensajeError(err)
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.encabezado}>
        <Pressable
          style={styles.botonVolver}
          onPress={() =>
            navigation.goBack()
          }
          disabled={enviando}
        >
          <Ionicons
            name="arrow-back"
            size={23}
            color="#101828"
          />
        </Pressable>

        <View style={styles.encabezadoTexto}>
          <Text style={styles.titulo}>
            Solicitar servicio
          </Text>

          <Text style={styles.subtitulo}>
            Completa los datos de tu solicitud
          </Text>
        </View>

        <View style={styles.espacio} />
      </View>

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
          <View style={styles.resumen}>
            <View
              style={styles.resumenIcono}
            >
              <Ionicons
                name="construct-outline"
                size={27}
                color="#FFFFFF"
              />
            </View>

            <View
              style={styles.resumenContenido}
            >
              <Text
                style={styles.resumenEtiqueta}
              >
                Servicio solicitado
              </Text>

              <Text
                style={styles.resumenTitulo}
              >
                {servicioTitulo}
              </Text>

              <View
                style={
                  styles.trabajadorFila
                }
              >
                <Ionicons
                  name="person-outline"
                  size={15}
                  color="#D6E4EC"
                />

                <Text
                  style={
                    styles.trabajadorTexto
                  }
                >
                  {trabajadorNombre}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.tarjeta}>
            <View
              style={styles.seccionTituloFila}
            >
              <View
                style={styles.iconoSeccion}
              >
                <Ionicons
                  name="calendar-outline"
                  size={21}
                  color="#2563EB"
                />
              </View>

              <View>
                <Text
                  style={styles.seccionTitulo}
                >
                  Fecha y hora
                </Text>

                <Text
                  style={
                    styles.seccionSubtitulo
                  }
                >
                  Indica cuándo necesitas el servicio
                </Text>
              </View>
            </View>

            <Text style={styles.etiqueta}>Fecha propuesta</Text>
            <Pressable accessibilityRole="button"
              accessibilityLabel={fechaPropuesta ? 'Fecha propuesta, ' + mostrarFechaSolicitud(fechaPropuesta) : 'Fecha propuesta'}
              style={styles.campoContenedor} onPress={() => abrirSelector('fecha')} disabled={enviando}>
              <Ionicons name="calendar-outline" size={20} color="#667085" />
              <Text style={[styles.campo, !fechaPropuesta && styles.placeholder]}>
                {fechaPropuesta ? mostrarFechaSolicitud(fechaPropuesta) : 'Seleccionar fecha'}
              </Text>
              <Ionicons name="chevron-down" size={17} color="#667085" />
            </Pressable>

            <Text style={[styles.etiqueta, styles.etiquetaSeparada]}>Hora aproximada</Text>
            <Pressable accessibilityRole="button"
              accessibilityLabel={horaAproximada ? 'Hora aproximada, ' + mostrarHoraSolicitud(horaAproximada) : 'Hora aproximada'}
              style={styles.campoContenedor} onPress={() => abrirSelector('hora')} disabled={enviando}>
              <Ionicons name="time-outline" size={20} color="#667085" />
              <Text style={[styles.campo, !horaAproximada && styles.placeholder]}>
                {horaAproximada ? mostrarHoraSolicitud(horaAproximada) : 'Seleccionar hora'}
              </Text>
              <Ionicons name="chevron-down" size={17} color="#667085" />
            </Pressable>
          </View>

          <View style={styles.tarjeta}>
            <View
              style={styles.seccionTituloFila}
            >
              <View
                style={styles.iconoSeccion}
              >
                <Ionicons
                  name="location-outline"
                  size={21}
                  color="#2563EB"
                />
              </View>

              <View style={styles.flex}>
                <Text
                  style={styles.seccionTitulo}
                >
                  Lugar del servicio
                </Text>

                <Text
                  style={
                    styles.seccionSubtitulo
                  }
                >
                  Indica dónde debe realizarse
                </Text>
              </View>
            </View>

            <Pressable accessibilityRole="button"
              accessibilityLabel={lugarServicio ? 'Editar lugar del servicio' : 'Elegir ubicación en el mapa'}
              accessibilityHint={direccionBase || undefined}
              style={styles.campoContenedor} onPress={() => abrirSelector('lugar')} disabled={enviando}>
              <Ionicons name="location-outline" size={20} color="#667085" />
              <Text style={[styles.campo, !lugarServicio && styles.placeholder]}>
                {direccionBase || (lugarServicio ? 'Punto seleccionado en el mapa' : 'Elegir ubicación en el mapa')}
              </Text>
              <Ionicons name={lugarServicio ? 'pencil-outline' : 'map-outline'} size={19} color="#2563EB" />
            </Pressable>
            {lugarServicio && !lugarServicio.direccion ? <>
              <Text style={[styles.etiqueta, styles.etiquetaSeparada]}>Completar dirección</Text>
              <Text style={styles.ayudaDireccion}>El punto quedó seleccionado. Escribe la dirección para indicar dónde se realizará el servicio.</Text>
              <View style={styles.campoContenedor}>
                <TextInput accessibilityLabel="Completar dirección" style={styles.campoSinIcono} maxLength={255}
                  value={direccionManual} onChangeText={setDireccionManual} editable={!enviando}
                  placeholder="Ej. Colonia y calle" placeholderTextColor="#98A2B3" multiline />
              </View>
            </> : null}
            {lugarServicio ? <>
              <Text style={[styles.etiqueta, styles.etiquetaSeparada]}>Referencia adicional (opcional)</Text>
              <View style={styles.campoContenedor}>
                <TextInput accessibilityLabel="Referencia adicional" style={styles.campoSinIcono} maxLength={255}
                  value={referenciaAdicional} onChangeText={setReferenciaAdicional} editable={!enviando}
                  placeholder="Ej. Casa 12, portón azul" placeholderTextColor="#98A2B3" multiline />
              </View>
              <Text style={[styles.contadorCaracteres, direccionServicio.length > 255 && styles.limiteExcedido]}>
                {direccionServicio.length}/255
              </Text>
            </> : null}
          </View>

          <View style={styles.tarjeta}>
            <View
              style={styles.seccionTituloFila}
            >
              <View
                style={styles.iconoSeccion}
              >
                <Ionicons
                  name="document-text-outline"
                  size={21}
                  color="#2563EB"
                />
              </View>

              <View style={styles.flex}>
                <Text
                  style={styles.seccionTitulo}
                >
                  Trabajo requerido
                </Text>

                <Text
                  style={
                    styles.seccionSubtitulo
                  }
                >
                  Explica qué necesitas realizar
                </Text>
              </View>
            </View>

            <Text style={styles.etiqueta}>
              Descripción del trabajo
            </Text>

            <View
              style={[
                styles.campoContenedor,
                styles.campoDescripcion,
              ]}
            >
              <TextInput
                style={[
                  styles.campo,
                  styles.textoDescripcion,
                ]}
                value={descripcionTrabajo}
                onChangeText={
                  setDescripcionTrabajo
                }
                placeholder="Describe el problema, trabajo o servicio que necesitas..."
                placeholderTextColor="#98A2B3"
                multiline
                maxLength={1000}
                editable={!enviando}
                textAlignVertical="top"
              />
            </View>

            <Text
              style={styles.contadorCaracteres}
            >
              {descripcionTrabajo.length}/1000
            </Text>
          </View>

          <View style={styles.tarjeta}>
            <Text style={styles.formaPagoTitulo}>Forma de pago</Text>
            {estadoFormas === 'cargando' && (
              <ActivityIndicator size="small" color="#0D9488" />
            )}
            {estadoFormas === 'error' && (
              <Pressable accessibilityRole="button" onPress={() => setIntentoFormas(intento => intento + 1)}>
                <Text style={styles.formaPagoReintentar}>No se pudieron cargar las formas de pago. Reintentar</Text>
              </Pressable>
            )}
            {estadoFormas === 'listo' && (
              <FormasPagoServicio
                disponibles={formasDisponibles}
                seleccionadas={formasSeleccionadas}
                onChange={setFormasSeleccionadas}
                disabled={enviando || formasDisponibles.length === 1}
              />
            )}
            <Text style={styles.formaPagoNota}>
              Coordina el pago directamente con el trabajador. La app no realiza cobros.
            </Text>
          </View>

          <View style={styles.aviso}>
            <Ionicons
              name="information-circle-outline"
              size={23}
              color="#2563EB"
            />

            <Text style={styles.avisoTexto}>
              El trabajador recibirá tu solicitud y podrá aceptarla o rechazarla. Podrás consultar su estado desde Mis solicitudes.
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.botonEnviar,
              (!formularioValido ||
                enviando) &&
                styles.botonEnviarDeshabilitado,
              pressed &&
                formularioValido &&
                !enviando &&
                styles.botonEnviarPresionado,
            ]}
            onPress={enviarSolicitud}
            disabled={
              !formularioValido ||
              enviando
            }
          >
            {enviando ? (
              <>
                <ActivityIndicator
                  size="small"
                  color="#FFFFFF"
                />

                <Text
                  style={
                    styles.botonEnviarTexto
                  }
                >
                  Enviando solicitud...
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="paper-plane-outline"
                  size={21}
                  color="#FFFFFF"
                />

                <Text
                  style={
                    styles.botonEnviarTexto
                  }
                >
                  Enviar solicitud
                </Text>
              </>
            )}
          </Pressable>

          <Pressable
            style={styles.botonCancelar}
            onPress={() =>
              navigation.goBack()
            }
            disabled={enviando}
          >
            <Text
              style={styles.botonCancelarTexto}
            >
              Cancelar
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
      <Modal visible={selector !== null} transparent animationType="slide"
        onRequestClose={cerrarSelector}>
        {selector === 'lugar' ? (
          <EditorCoberturaScreen selectorCliente={{ modo: 'lugarServicio', inicial: lugarServicio,
            confirmar: confirmarLugar, cerrar: cerrarSelector }} />
        ) : selector ? (
          <SafeAreaView style={styles.fondoSelector}>
            <View style={styles.marcoSelector}>
              <ScrollView style={styles.selectorScroll} contentContainerStyle={styles.contenidoSelector}>
                {selector === 'fecha' ? (
                  <CalendarioSolicitud valor={fechaPropuesta} onCancelar={cerrarSelector}
                    onConfirmar={(fecha) => { setFechaPropuesta(fecha); cerrarSelector(); }} />
                ) : (
                  <RelojSolicitud valor={horaAproximada} fecha={fechaPropuesta} onCancelar={cerrarSelector}
                    onConfirmar={(hora) => { setHoraAproximada(hora); cerrarSelector(); }} />
                )}
              </ScrollView>
            </View>
          </SafeAreaView>
        ) : null}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  contenedor: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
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
  encabezadoTexto: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  titulo: {
    fontSize: 19,
    fontWeight: '700',
    color: '#101828',
  },
  subtitulo: {
    marginTop: 2,
    fontSize: 11,
    color: '#667085',
    textAlign: 'center',
  },
  espacio: {
    width: 44,
  },
  scroll: {
    flex: 1,
  },
  contenido: {
    padding: 18,
    paddingBottom: 45,
  },
  resumen: {
    backgroundColor: '#12344D',
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  resumenIcono: {
    width: 56,
    height: 56,
    borderRadius: 17,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumenContenido: {
    flex: 1,
    marginLeft: 14,
  },
  resumenEtiqueta: {
    fontSize: 11,
    color: '#B8CBD7',
    fontWeight: '600',
  },
  resumenTitulo: {
    marginTop: 3,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  trabajadorFila: {
    marginTop: 7,
    flexDirection: 'row',
    alignItems: 'center',
  },
  trabajadorTexto: {
    marginLeft: 5,
    fontSize: 12,
    color: '#D6E4EC',
  },
  formaPagoTitulo: { color: '#101828', fontWeight: '700', fontSize: 16 },
  formaPagoNota: { color: '#667085', fontSize: 13, marginTop: 8 },
  formaPagoReintentar: { color: '#0F766E', fontWeight: '600', paddingVertical: 8 },
  tarjeta: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAECF0',
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },
  seccionTituloFila: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 19,
  },
  iconoSeccion: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  seccionTitulo: {
    fontSize: 16,
    fontWeight: '700',
    color: '#101828',
  },
  seccionSubtitulo: {
    marginTop: 2,
    fontSize: 11,
    color: '#667085',
  },
  etiqueta: {
    marginBottom: 7,
    fontSize: 13,
    fontWeight: '600',
    color: '#344054',
  },
  etiquetaSeparada: {
    marginTop: 17,
  },
  campoContenedor: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  campo: {
    flex: 1,
    marginLeft: 9,
    paddingVertical: 12,
    fontSize: 14,
    color: '#101828',
  },
  placeholder: { color: '#667085' },
  campoSinIcono: { flex: 1, paddingVertical: 10, fontSize: 14, color: '#101828' },
  ayudaDireccion: { fontSize: 12, color: '#667085', marginBottom: 8 },
  limiteExcedido: { color: '#B42318' },
  fondoSelector: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: '#10182880' },
  marcoSelector: { width: '100%', maxWidth: 374, maxHeight: '100%', borderRadius: 18, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  selectorScroll: { flexGrow: 0 },
  contenidoSelector: { padding: 16 },
  campoDescripcion: {
    minHeight: 135,
    alignItems: 'flex-start',
  },
  textoDescripcion: {
    minHeight: 130,
    marginLeft: 0,
    paddingTop: 13,
    paddingBottom: 13,
  },
  contadorCaracteres: {
    marginTop: 6,
    fontSize: 10,
    color: '#98A2B3',
    textAlign: 'right',
  },
  aviso: {
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 15,
    marginBottom: 17,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  avisoTexto: {
    flex: 1,
    marginLeft: 9,
    fontSize: 12,
    lineHeight: 18,
    color: '#1D4ED8',
  },
  botonEnviar: {
    minHeight: 56,
    borderRadius: 14,
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  botonEnviarDeshabilitado: {
    opacity: 0.5,
  },
  botonEnviarPresionado: {
    opacity: 0.85,
  },
  botonEnviarTexto: {
    marginLeft: 8,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  botonCancelar: {
    minHeight: 50,
    marginTop: 10,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonCancelarTexto: {
    fontSize: 14,
    fontWeight: '600',
    color: '#667085',
  },
});
