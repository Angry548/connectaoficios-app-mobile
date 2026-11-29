import { crearHistorialChat, unirMensajes, reconciliarMensajeTemporal } from '../../services/historialChat';
import { useUnreadMessages } from '../../context/UnreadMessagesContext';
import { mensajeError } from '../../services/mensajesError';
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Keyboard,
  Image,
  Modal,
  Platform,
  Pressable,
  FlatList,
  ScrollView,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import { Ionicons } from '@expo/vector-icons';

import {
  useFocusEffect,
} from '@react-navigation/native';

import { jwtDecode } from 'jwt-decode';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  conversacionService,
} from '../../services/conversacionService';

import {
  mensajeService,
} from '../../services/mensajeService';

import {
  userService,
} from '../../services/userService';

import UserAvatar from '../../components/UserAvatar';
import MensajeTexto from '../../components/MensajeTexto';
import ImagenChat from '../../components/ImagenChat';
import DocumentoChat from '../../components/DocumentoChat';
import GaleriaImagenesChat from '../../components/GaleriaImagenesChat';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { FORMATOS_ADJUNTO, MAXIMO_IMAGENES_CHAT, validarAdjunto, validarImagenesChat } from '../../services/adjuntosChat';
import { chatAvanzadoService, CODIGOS_REACCION, actualizarReacciones } from '../../services/chatAvanzadoService';
import { etiquetaFechaChat, formatearHoraLocal, iniciaGrupoFecha } from '../../services/fechasChat';
import { conectarChat } from '../../services/tiempoRealChat';
import { normalizarMensaje } from '../../services/mensajeService';
import { abrirDocumentoChat, compartirDocumentoChat } from '../../services/abrirDocumentoChat';
import { obtenerFotoInterlocutor } from '../../services/avatarConversacion';
import { EMOJIS_CHAT, insertarEmoji } from '../../services/emojisChat';
import { guardarEstiloChat } from '../../services/estilosChat';

import {
  secureStorage,
} from '../../storage/secureStorage';

const obtenerMensajeError = (error, fallback = "Ocurrió un error al procesar el chat.") => mensajeError(error, fallback);

const obtenerMiId = async () => {
  const token =
    await secureStorage.obtenerToken();

  if (!token) {
    throw new Error(
      'No existe una sesión activa.'
    );
  }

  const payload = jwtDecode(token);

  const valor =
    payload?.sub ??
    payload?.nameid ??
    payload?.id ??
    payload?.userId ??
    payload?.usuarioId ??
    payload?.[
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'
    ];

  const id = Number(valor);

  if (
    !Number.isInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      'No se pudo identificar al usuario.'
    );
  }

  return id;
};

export default function ChatScreen({
  route,
  navigation,
}) {
  const [adjunto, setAdjunto] = useState(null);
  const [imagenesSeleccionadas, setImagenesSeleccionadas] = useState([]);
  const [caption, setCaption] = useState('');
  const [menuAdjuntos, setMenuAdjuntos] = useState(false);
  const [seleccionados, setSeleccionados] = useState([]);
  const mensajeSeleccionado = seleccionados.length === 1 ? seleccionados[0] : null;
  const areaChatRef = useRef(null);
  const mensajesRefs = useRef(new Map());
  const accionEnCursoRef = useRef(false);
  const [posicionBarra, setPosicionBarra] = useState({ top: 8, left: 8 });
  const [menuMensajeVisible, setMenuMensajeVisible] = useState(false);
  const [menuChatVisible, setMenuChatVisible] = useState(false);
  const [estiloVisible, setEstiloVisible] = useState(false);
  const [infoVisible, setInfoVisible] = useState(false);
  const [fondoChat, setFondoChat] = useState('#F8FAFC');
  const [fondoBorrador, setFondoBorrador] = useState('#F8FAFC');
  const [dialogoVaciar, setDialogoVaciar] = useState(false);
  const [selectorReenvio, setSelectorReenvio] = useState(false);
  const [conversacionesReenvio, setConversacionesReenvio] = useState([]);
  const [cargandoReenvio, setCargandoReenvio] = useState(false);
  const [procesandoAccion, setProcesandoAccion] = useState(false);
  const [panelEmojis, setPanelEmojis] = useState(false);
  const [seleccion, setSeleccion] = useState({ start: 0, end: 0 });
  const inputRef = useRef(null);
  const [online, setOnline] = useState(false);
  useEffect(() => {
    if (!seleccionados.length) return undefined;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      setSeleccionados([]);
      setMenuMensajeVisible(false);
      return true;
    });
    return () => listener.remove();
  }, [seleccionados.length]);
  const aceptarArchivo = archivo => {
    const tipo = archivo?.mimeType?.startsWith('image/') ? 'IMAGE' : 'DOCUMENT';
    const errorArchivo = validarAdjunto(archivo, { tipo });
    if (errorArchivo) Alert.alert('Archivo no disponible', errorArchivo);
    else { setAdjunto(archivo); setImagenesSeleccionadas([]); setMenuAdjuntos(false); }
  };
  const aceptarImagenes = assets => {
    const seleccionadas = assets.map((asset, index) => {
      const mimeType = asset.mimeType || 'image/jpeg';
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      return { ...asset, mimeType, name: asset.fileName || `imagen-${Date.now()}-${index + 1}.${ext}`, size: asset.fileSize };
    });
    const errorArchivo = validarImagenesChat(seleccionadas);
    if (errorArchivo) { Alert.alert('Imágenes no disponibles', errorArchivo); return; }
    const todas = [...imagenesSeleccionadas, ...seleccionadas];
    const errorTotal = validarImagenesChat(todas);
    if (errorTotal) { Alert.alert('Imágenes no disponibles', errorTotal); return; }
    setAdjunto(null);
    setImagenesSeleccionadas(todas);
    setMenuAdjuntos(false);
  };
  const seleccionarGaleria = async () => {
    setMenuAdjuntos(false);
    try {
      const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permiso.granted) { Alert.alert('Permiso necesario', 'Permite el acceso a tus fotos para seleccionar una imagen.'); return; }
      const resultado = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAXIMO_IMAGENES_CHAT, quality: 0.9 });
      if (resultado.canceled) return;
      aceptarImagenes(resultado.assets || []);
    } catch { Alert.alert('Archivo no disponible', 'No se pudo seleccionar la imagen.'); }
  };
  const tomarFotografia = async () => {
    setMenuAdjuntos(false);
    try {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();
      if (!permiso.granted) { Alert.alert('Permiso necesario', 'Permite el acceso a la cámara para tomar una fotografía.'); return; }
      const resultado = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
      if (resultado.canceled) return;
      const asset = resultado.assets[0];
      const mimeType = asset.mimeType || 'image/jpeg';
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      aceptarImagenes([{ ...asset, mimeType, name: asset.fileName || `fotografia.${ext}`, size: asset.fileSize }]);
    } catch { Alert.alert('Cámara no disponible', 'No se pudo tomar la fotografía.'); }
  };
  const seleccionarDocumento = async () => {
    setMenuAdjuntos(false);
    try {
      const tipos = [...new Set(Object.entries(FORMATOS_ADJUNTO).filter(([ext]) => !['jpg', 'jpeg', 'png', 'webp'].includes(ext)).map(([, mime]) => mime))];
      const resultado = await DocumentPicker.getDocumentAsync({ type: tipos, copyToCacheDirectory: true });
      if (resultado.canceled) return;
      const seleccionado = resultado.assets[0];
      const extension = seleccionado.name?.split('.').pop()?.toLowerCase();
      aceptarArchivo({ ...seleccionado, mimeType: !seleccionado.mimeType || seleccionado.mimeType === 'application/octet-stream' ? FORMATOS_ADJUNTO[extension] : seleccionado.mimeType });
    } catch { Alert.alert('Archivo no disponible', 'No se pudo seleccionar el documento.'); }
  };
  const seleccionarAdjunto = () => { Keyboard.dismiss(); setPanelEmojis(false); setMenuAdjuntos(true); };
  const { refrescarNoLeidos } = useUnreadMessages();
  const conversacionIdRecibido =
    route?.params?.conversacionId;

  const solicitudId =
    route?.params?.solicitudId;

  const nombreInicial =
    route?.params?.nombreUsuario ??
    'Conversación';

  const fotoInicial =
    route?.params?.fotoUsuario ??
    null;

  const scrollRef = useRef(null);

  const intervaloRef =
    useRef(null);

  const primeraCargaRef =
    useRef(true);

  const tecladoVisibleRef =
    useRef(false);

  const [
    conversacion,
    setConversacion,
  ] = useState(null);

  useEffect(() => {
    if (!conversacion?.id) return;
    let activo = true;
    Promise.all([AsyncStorage.getItem(`chat-theme:${conversacion.id}`), AsyncStorage.getItem('chat-theme:all')]).then(([particular, global]) => { if (activo) setFondoChat(particular || global || '#F8FAFC'); }).catch(() => {});
    return () => { activo = false; };
  }, [conversacion?.id]);

  const [
    mensajes,
    setMensajes,
  ] = useState([]);

  useEffect(() => {
    if (seleccionados.length !== 1) return undefined;
    let activo = true;
    const nodo = mensajesRefs.current.get(String(seleccionados[0].id));
    if (!nodo) { setSeleccionados([]); return undefined; }
    areaChatRef.current?.measureInWindow?.((ax, ay, ancho, alto) => {
      nodo?.measureInWindow?.((x, y, anchoMensaje, altoMensaje) => {
        if (!activo || !ancho || !alto) return;
        if (y + altoMensaje <= ay || y >= ay + alto - 64) { setSeleccionados([]); return; }
        const altoBarra = 46;
        const arriba = y - ay - altoBarra - 4;
        const debajo = y - ay + altoMensaje + 4;
        const top = Math.max(0, Math.min(arriba >= 0 ? arriba : debajo, Math.max(0, alto - altoBarra - 64)));
        const left = Math.max(0, Math.min(x - ax + anchoMensaje - 280, Math.max(0, ancho - 280)));
        setPosicionBarra({ top, left });
      });
    });
    return () => { activo = false; };
  }, [seleccionados]);

  const [
    usuarioId,
    setUsuarioId,
  ] = useState(null);

  const [
    nombreUsuario,
    setNombreUsuario,
  ] = useState(nombreInicial);

  const [
    fotoUsuario,
    setFotoUsuario,
  ] = useState(fotoInicial);

  const [
    texto,
    setTexto,
  ] = useState('');

  const [
    cargando,
    setCargando,
  ] = useState(true);

  const [
    enviando,
    setEnviando,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState('');

  const [
    alturaTeclado,
    setAlturaTeclado,
  ] = useState(0);

  const irAlFinal = useCallback(
    (animado = false) => {
      requestAnimationFrame(() => {
        scrollRef.current
          ?.scrollToOffset({
            offset: 0,
            animated: animado,
          });
      });
    },
    []
  );

  useEffect(() => {
    const eventoMostrar =
      Platform.OS === 'ios'
        ? 'keyboardWillShow'
        : 'keyboardDidShow';

    const eventoOcultar =
      Platform.OS === 'ios'
        ? 'keyboardWillHide'
        : 'keyboardDidHide';

    const mostrar =
      Keyboard.addListener(
        eventoMostrar,
        (event) => {
          const altura =
            event?.endCoordinates
              ?.height ?? 0;

          tecladoVisibleRef.current =
            true;

          setAlturaTeclado(
            altura
          );

          setTimeout(() => {
            irAlFinal(true);
          }, 100);
        }
      );

    const ocultar =
      Keyboard.addListener(
        eventoOcultar,
        () => {
          tecladoVisibleRef.current =
            false;

          setAlturaTeclado(0);
        }
      );

    return () => {
      mostrar.remove();
      ocultar.remove();
    };
  }, [irAlFinal]);

  const obtenerConversacion =
    useCallback(async () => {
      const idConversacion =
        Number(
          conversacionIdRecibido
        );

      if (
        Number.isInteger(
          idConversacion
        ) &&
        idConversacion > 0
      ) {
        return conversacionService
          .obtenerConversacionPorId(
            idConversacion
          );
      }

      const idSolicitud =
        Number(solicitudId);

      if (
        Number.isInteger(
          idSolicitud
        ) &&
        idSolicitud > 0
      ) {
        return conversacionService
          .obtenerConversacionPorSolicitud(
            idSolicitud
          );
      }

      throw new Error(
        'No se recibió una conversación ni una solicitud válida.'
      );
    }, [
      conversacionIdRecibido,
      solicitudId,
    ]);

  const historialRef = useRef(crearHistorialChat());
  const sesionRef = useRef(0);
  const activoRef = useRef(false);
  const cercaDelFinalRef = useRef(true);
  const desplazamientoManualRef = useRef(false);
  const inicioRef = useRef(null);
  const totalRef = useRef(null);
  const consultasRef = useRef(new Set());
  const leidosRef = useRef(new Set());
  const [cargandoAnteriores, setCargandoAnteriores] = useState(false);
  const [sinAnteriores, setSinAnteriores] = useState(false);
  const [errorHistorial, setErrorHistorial] = useState('');

  const incorporar = useCallback(async (lista, miId, sesion) => {
    if (!activoRef.current || sesion !== sesionRef.current) return;
    setMensajes(actuales => lista.reduce((resultado, mensaje) => reconciliarMensajeTemporal(resultado, mensaje), actuales));
    const pendientes = lista.filter(m => !m.leido && Number(m.remitenteId) !== Number(miId) && !leidosRef.current.has(String(m.id)));
    pendientes.forEach(m => leidosRef.current.add(String(m.id)));
    // El contrato Java solo ofrece lectura individual, no batch/conversación.
    await mensajeService.marcarMensajesRecibidosComoLeidos(pendientes, miId);
    void refrescarNoLeidos();
    pendientes.forEach(m => leidosRef.current.delete(String(m.id)));
  }, [refrescarNoLeidos]);

  const cargarMensajes = useCallback(async (idConversacion, miId, mostrarError = false) => {
    if (!idConversacion || !activoRef.current) return;
    const sesion = sesionRef.current;
    const clave = sesion + ':recientes';
    if (consultasRef.current.has(clave)) return;
    consultasRef.current.add(clave);
    try {
      const resultado = await historialRef.current.recientes(idConversacion, totalRef.current);
      if (!activoRef.current || sesion !== sesionRef.current) return;
      totalRef.current = resultado.total;
      if (inicioRef.current === null) inicioRef.current = resultado.inicio;
      setSinAnteriores(inicioRef.current === 0);
      const desplazar = primeraCargaRef.current || cercaDelFinalRef.current;
      primeraCargaRef.current = false;
      await incorporar(resultado.mensajes, miId, sesion);
      if (activoRef.current && sesion === sesionRef.current && desplazar) irAlFinal(false);
    } catch (err) {
      if (activoRef.current && sesion === sesionRef.current && mostrarError) setError(obtenerMensajeError(err));
    } finally {
      consultasRef.current.delete(clave);
    }
  }, [irAlFinal, incorporar]);

  const cargarAnteriores = async () => {
    if (!desplazamientoManualRef.current || !activoRef.current || !conversacion?.id || inicioRef.current === null || inicioRef.current <= 0) return;
    const sesion = sesionRef.current;
    const clave = sesion + ':anteriores';
    if (consultasRef.current.has(clave)) return;
    consultasRef.current.add(clave);
    setCargandoAnteriores(true);
    setErrorHistorial('');
    try {
      const resultado = await historialRef.current.anteriores(conversacion.id, inicioRef.current);
      if (!activoRef.current || sesion !== sesionRef.current) return;
      inicioRef.current = resultado.inicio;
      setSinAnteriores(resultado.inicio === 0);
      await incorporar(resultado.mensajes, usuarioId, sesion);
    } catch (err) {
      if (activoRef.current && sesion === sesionRef.current) setErrorHistorial(obtenerMensajeError(err));
    } finally {
      consultasRef.current.delete(clave);
      if (activoRef.current && sesion === sesionRef.current) setCargandoAnteriores(false);
    }
  };

  const cargarChat =
    useCallback(async () => {
      const sesion = sesionRef.current;
      setCargando(true);
      setError('');

      try {
        const miId =
          await obtenerMiId();

        const conversacionObtenida =
          await obtenerConversacion();

        if (
          !conversacionObtenida?.id
        ) {
          throw new Error(
            'No se pudo obtener la conversación.'
          );
        }

        if (!activoRef.current || sesion !== sesionRef.current) return;
        setUsuarioId(miId);
        setConversacion(
          conversacionObtenida
        );
        try {
          const presencia = await conversacionService.obtenerPresencia(conversacionObtenida.id);
          if (activoRef.current && sesion === sesionRef.current) setOnline(presencia?.online === true);
        } catch { if (activoRef.current && sesion === sesionRef.current) setOnline(false); }

        const otroId =
          Number(
            conversacionObtenida
              .clienteId
          ) === Number(miId)
            ? conversacionObtenida
                .trabajadorId
            : conversacionObtenida
                .clienteId;

        try {
          const usuario =
            await userService
              .obtenerUsuarioPorId(
                otroId
              );

          if (usuario?.nombre) {
            setNombreUsuario(
              usuario.nombre
            );
          } else {
            setNombreUsuario(
              nombreInicial
            );
          }
        } catch {
          setNombreUsuario(
            nombreInicial
          );
        }

        if (!activoRef.current || sesion !== sesionRef.current) return;
        setFotoUsuario(obtenerFotoInterlocutor(conversacionObtenida, miId));

        await cargarMensajes(
          conversacionObtenida.id,
          miId,
          true
        );
      } catch (err) {
        if (!activoRef.current || sesion !== sesionRef.current) return;
        setConversacion(null);

        setError(
          obtenerMensajeError(err)
        );
      } finally {
        if (activoRef.current && sesion === sesionRef.current) setCargando(false);
      }
    }, [
      obtenerConversacion,
      nombreInicial,
      cargarMensajes,
    ]);

  useFocusEffect(
    useCallback(() => {
      primeraCargaRef.current =
        true;

      activoRef.current = true;
      sesionRef.current++;
      inicioRef.current = null;
      totalRef.current = null;
      cercaDelFinalRef.current = true;
      desplazamientoManualRef.current = false;
      setMensajes([]);
      setSinAnteriores(false);
      setCargandoAnteriores(false);
      setErrorHistorial('');
      cargarChat();

      return () => {
        activoRef.current = false;
        void refrescarNoLeidos();
        sesionRef.current++;
        if (
          intervaloRef.current
        ) {
          clearInterval(
            intervaloRef.current
          );

          intervaloRef.current =
            null;
        }
      };
    }, [cargarChat])
  );

  useEffect(() => {
    if (
      !usuarioId ||
      !conversacion?.id
    ) {
      return undefined;
    }

    intervaloRef.current =
      setInterval(() => {
        cargarMensajes(
          conversacion.id,
          usuarioId,
          false
        );
      }, 5000);

    return () => {
      if (
        intervaloRef.current
      ) {
        clearInterval(
          intervaloRef.current
        );

        intervaloRef.current =
          null;
      }
    };
  }, [
    usuarioId,
    conversacion?.id,
    cargarMensajes,
  ]);

  useFocusEffect(useCallback(() => {
    if (!conversacion?.id || !usuarioId) return undefined;
    const id = conversacion.id;
    return conectarChat([id], {
      desconectado: () => setOnline(false),
      mensaje: evento => { const recibido = normalizarMensaje(evento); if (recibido?.id && Number(recibido.conversacionId) === Number(id)) void incorporar([recibido], usuarioId, sesionRef.current); },
      reaccion: evento => { if (evento?.tipo !== 'REACCION_ACTUALIZADA') return; setMensajes(actuales => actuales.map(item => Number(item.id) === Number(evento.mensajeId) ? actualizarReacciones(item, evento.emojiCodigo ? { usuarioId: evento.usuarioId, emojiCodigo: evento.emojiCodigo } : null, evento.usuarioId) : item)); },
      presencia: (_, evento) => { if (Number(evento.usuarioId) !== Number(usuarioId)) setOnline(evento.online === true); },
      conectado: () => { void cargarMensajes(id, usuarioId); void conversacionService.obtenerPresencia(id).then(p => setOnline(p?.online === true)).catch(() => setOnline(false)); },
    });
  }, [conversacion?.id, usuarioId, cargarMensajes, incorporar]));

  const enviar = async () => {
    const contenido =
      texto.trim();

    if (
      !contenido ||
      enviando ||
      !conversacion?.id
    ) {
      return;
    }

    if (
      contenido.length >
      mensajeService
        .MAXIMO_CARACTERES
    ) {
      Alert.alert(
        'Mensaje demasiado largo',
        `El mensaje no puede superar los ${mensajeService.MAXIMO_CARACTERES} caracteres.`
      );

      return;
    }

    setEnviando(true);
    const sesion = sesionRef.current;
    const temporalId = `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setMensajes(actuales => [...actuales, { id: temporalId, conversacionId: conversacion.id, remitenteId: usuarioId, contenido, tipo: 'TEXT', fechaEnvio: new Date().toISOString(), leido: true, temporal: true }].sort((a, b) => new Date(a.fechaEnvio).getTime() - new Date(b.fechaEnvio).getTime()));

    try {
      const nuevoMensaje =
        await mensajeService
          .enviarMensaje(
            conversacion.id,
            contenido
          );

      if (!activoRef.current || sesion !== sesionRef.current) return;
      setTexto('');

      setMensajes(actuales => reconciliarMensajeTemporal(actuales, { ...nuevoMensaje, tipo: nuevoMensaje.tipo || 'TEXT' }));
      cercaDelFinalRef.current = true;

      setTimeout(() => {
        irAlFinal(true);
      }, 100);
    } catch (err) {
      setMensajes(actuales => actuales.filter(item => item.id !== temporalId));
      Alert.alert(
        'No se pudo enviar',
        obtenerMensajeError(err)
      );
    } finally {
      setEnviando(false);
    }
  };

  const volver = () => {
    Keyboard.dismiss();
    navigation.goBack();
  };

  if (cargando) {
    return (
      <SafeAreaView
        style={styles.contenedor}
      >
        <View
          style={styles.encabezado}
        >
          <Pressable
            style={styles.botonVolver}
            onPress={volver}
          >
            <Ionicons
              name="arrow-back"
              size={24}
              color="#101828"
            />
          </Pressable>

          <View
            style={
              styles.encabezadoTexto
            }
          >
            <Text
              style={styles.titulo}
            >
              Chat
            </Text>

            <Text
              style={styles.subtitulo}
            >
              Conversación del servicio
            </Text>
          </View>

          <View
            style={styles.espacio}
          />
        </View>

        <View style={styles.centro}>
          <ActivityIndicator
            size="large"
          />

          <Text
            style={styles.textoCarga}
          >
            Cargando conversación...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (
    error &&
    !conversacion
  ) {
    return (
      <SafeAreaView
        style={styles.contenedor}
      >
        <View
          style={styles.encabezado}
        >
          <Pressable
            style={styles.botonVolver}
            onPress={volver}
          >
            <Ionicons
              name="arrow-back"
              size={24}
              color="#101828"
            />
          </Pressable>

          <View
            style={
              styles.encabezadoTexto
            }
          >
            <Text
              style={styles.titulo}
            >
              Chat
            </Text>

            <Text
              style={styles.subtitulo}
            >
              Conversación del servicio
            </Text>
          </View>

          <View
            style={styles.espacio}
          />
        </View>

        <View
          style={
            styles.errorContenedor
          }
        >
          <Ionicons
            name="chatbubble-ellipses-outline"
            size={45}
            color="#B42318"
          />

          <Text
            style={styles.errorTitulo}
          >
            No se pudo cargar el chat
          </Text>

          <Text
            style={styles.errorTexto}
          >
            {error}
          </Text>

          <Pressable
            style={
              styles.botonReintentar
            }
            onPress={cargarChat}
          >
            <Text
              style={
                styles.botonReintentarTexto
              }
            >
              Intentar nuevamente
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const puedeEnviar = Boolean(conversacion?.id);

  const cancelarSeleccion = () => { setSeleccionados([]); setMenuMensajeVisible(false); };
  const seleccionarMensaje = mensaje => {
    if (mensaje.temporal) return;
    setSeleccionados(actuales => actuales.some(item => String(item.id) === String(mensaje.id)) ? actuales : [...actuales, mensaje]);
  };
  const alternarSeleccion = mensaje => setSeleccionados(actuales => actuales.some(item => String(item.id) === String(mensaje.id)) ? actuales.filter(item => String(item.id) !== String(mensaje.id)) : [...actuales, mensaje]);

  const reaccionar = async emojiCodigo => {
    const seleccionado = mensajes.find(item => Number(item.id) === Number(mensajeSeleccionado?.id)) || mensajeSeleccionado;
    if (!seleccionado?.id || procesandoAccion) return;
    if (seleccionado.reacciones?.some(item => Number(item.usuarioId) === Number(usuarioId) && item.emojiCodigo === emojiCodigo)) {
      return eliminarReaccion();
    }
    const anterior = seleccionado.reacciones?.find(item => Number(item.usuarioId) === Number(usuarioId));
    setProcesandoAccion(true);
    setMensajes(actuales => actuales.map(item => Number(item.id) === Number(seleccionado.id) ? actualizarReacciones(item, { usuarioId, emojiCodigo }, usuarioId) : item));
    cancelarSeleccion();
    try {
      const reaccion = await chatAvanzadoService.reaccionar(seleccionado.id, emojiCodigo);
      setMensajes(actuales => actuales.map(item => Number(item.id) === Number(seleccionado.id) ? actualizarReacciones(item, reaccion, usuarioId) : item));
    } catch (err) {
      setMensajes(actuales => actuales.map(item => Number(item.id) === Number(seleccionado.id) && item.reacciones?.some(reaccion => Number(reaccion.usuarioId) === Number(usuarioId) && reaccion.emojiCodigo === emojiCodigo) ? actualizarReacciones(item, anterior, usuarioId) : item));
      Alert.alert('No se pudo reaccionar', obtenerMensajeError(err, 'Inténtalo nuevamente.'));
    }
    finally { setProcesandoAccion(false); }
  };

  const eliminarReaccion = async () => {
    if (!mensajeSeleccionado?.id || procesandoAccion) return;
    const id = mensajeSeleccionado.id;
    const actual = mensajes.find(item => Number(item.id) === Number(id));
    const anterior = actual?.reacciones?.find(item => Number(item.usuarioId) === Number(usuarioId));
    setProcesandoAccion(true);
    setMensajes(actuales => actuales.map(item => Number(item.id) === Number(id) ? actualizarReacciones(item, null, usuarioId) : item));
    cancelarSeleccion();
    try {
      await chatAvanzadoService.eliminarReaccion(id);
    } catch (err) {
      setMensajes(actuales => actuales.map(item => Number(item.id) === Number(id) && !item.reacciones?.some(reaccion => Number(reaccion.usuarioId) === Number(usuarioId)) ? actualizarReacciones(item, anterior, usuarioId) : item));
      Alert.alert('No se pudo quitar la reacción', obtenerMensajeError(err));
    }
    finally { setProcesandoAccion(false); }
  };

  const borrarParaMi = async () => {
    if (!seleccionados.length || accionEnCursoRef.current) return;
    accionEnCursoRef.current = true;
    setProcesandoAccion(true);
    const fallidos = [];
    for (const item of seleccionados) {
      try { await chatAvanzadoService.ocultarMensaje(item.id); setMensajes(actuales => actuales.filter(m => String(m.id) !== String(item.id))); }
      catch { fallidos.push(item); }
    }
    setSeleccionados(fallidos); setMenuMensajeVisible(false);
    if (fallidos.length) Alert.alert('No se pudieron eliminar algunos mensajes', 'Los mensajes que fallaron siguen seleccionados para que puedas reintentarlo.');
    void refrescarNoLeidos();
    accionEnCursoRef.current = false; setProcesandoAccion(false);
  };

  const borrarParaTodos = async () => {
    if (!seleccionados.length || accionEnCursoRef.current || seleccionados.some(item => item.eliminadoParaTodos || Number(item.remitenteId) !== Number(usuarioId))) return;
    accionEnCursoRef.current = true;
    setProcesandoAccion(true);
    const fallidos = [];
    for (const seleccionado of seleccionados) {
      try {
        await chatAvanzadoService.eliminarParaTodos(seleccionado.id);
        setMensajes(actuales => actuales.map(item => String(item.id) === String(seleccionado.id) ? { ...item, contenido: '', eliminadoParaTodos: true, adjuntos: [], reacciones: [] } : item));
      } catch { fallidos.push(seleccionado); }
    }
    setSeleccionados(fallidos); setMenuMensajeVisible(false);
    if (fallidos.length) Alert.alert('No se pudieron eliminar algunos mensajes', 'Los mensajes que fallaron siguen seleccionados para que puedas reintentarlo.');
    accionEnCursoRef.current = false; setProcesandoAccion(false);
  };

  const abrirSelectorReenvio = async () => {
    setMenuMensajeVisible(false);
    setCargandoReenvio(true);
    setSelectorReenvio(true);
    try {
      const resultados = [];
      let pagina = 0, ultima = false;
      while (!ultima) {
        const datos = await conversacionService.obtenerConversacionesPaginadas({ pagina, tamanio: 100 });
        resultados.push(...datos.contenido);
        ultima = datos.ultima || !datos.contenido.length;
        pagina++;
      }
      setConversacionesReenvio([...new Map(resultados.map(item => [String(item.id), item])).values()].filter(item => Number(item.id) !== Number(conversacion?.id)));
    } catch (err) { Alert.alert('No se pudieron cargar las conversaciones', obtenerMensajeError(err)); setSelectorReenvio(false); }
    finally { setCargandoReenvio(false); }
  };

  const reenviarA = async conversacionDestinoId => {
    if (!seleccionados.length || accionEnCursoRef.current) return;
    accionEnCursoRef.current = true;
    setProcesandoAccion(true);
    const ordenados = [...seleccionados].sort((a, b) => new Date(a.fechaEnvio).getTime() - new Date(b.fechaEnvio).getTime() || Number(a.id) - Number(b.id));
    const fallidos = [];
    try {
      for (let indice = 0; indice < ordenados.length; indice++) {
        try { await chatAvanzadoService.reenviar(ordenados[indice].id, conversacionDestinoId); }
        catch { fallidos.push(...ordenados.slice(indice)); break; }
      }
      if (fallidos.length) {
        setSeleccionados(fallidos);
        Alert.alert('No se pudieron reenviar algunos mensajes', 'Los mensajes enviados ya llegaron. Los restantes siguen seleccionados para reintentarlo.');
        return;
      }
      setSelectorReenvio(false);
      cancelarSeleccion();
      const destino = conversacionesReenvio.find(item => Number(item.id) === Number(conversacionDestinoId));
      navigation.push('Chat', { conversacionId: conversacionDestinoId, solicitudId: destino?.solicitudId, servicioTitulo: destino?.servicioTitulo, nombreUsuario: destino?.nombreUsuario || 'Conversación' });
    } catch (err) { Alert.alert('No se pudo reenviar', obtenerMensajeError(err)); }
    finally { accionEnCursoRef.current = false; setProcesandoAccion(false); }
  };

  const vaciarChat = async () => {
    if (!conversacion?.id || procesandoAccion) return;
    setProcesandoAccion(true);
    try {
      await chatAvanzadoService.vaciarConversacion(conversacion.id);
      historialRef.current = crearHistorialChat();
      setMensajes([]);
      inicioRef.current = 0;
      totalRef.current = 0;
      setDialogoVaciar(false);
      void refrescarNoLeidos();
    } catch (err) { Alert.alert('No se pudo vaciar el chat', obtenerMensajeError(err)); }
    finally { setProcesandoAccion(false); }
  };

  const aplicarEstiloChat = async (color, todos = false) => {
    try {
      await guardarEstiloChat(conversacion?.id, color, todos);
      setFondoChat(color);
      setEstiloVisible(false);
    } catch { Alert.alert('No se pudo guardar el estilo', 'Inténtalo nuevamente.'); }
  };



  return (
    <SafeAreaView
      style={styles.contenedor}
    >
      <Modal visible={Boolean(adjunto || imagenesSeleccionadas.length)} transparent animationType="slide" onRequestClose={() => { setAdjunto(null); setImagenesSeleccionadas([]); }}>
        <View style={styles.modalOverlay}>
          <View style={styles.previewSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeading}><Text style={styles.previewTitle}>Vista previa</Text><Pressable accessibilityLabel="Eliminar archivo" onPress={() => { setAdjunto(null); setImagenesSeleccionadas([]); setCaption(''); }}><Ionicons name="close-circle" size={27} color="#667085" /></Pressable></View>
            {imagenesSeleccionadas.length ? <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
                {imagenesSeleccionadas.map((foto, index) => <View key={`${foto.uri}-${index}`} style={{ width: 150, height: 170 }}>
                  <Image source={{ uri: foto.uri }} resizeMode="cover" style={{ width: '100%', height: '100%', borderRadius: 12 }} />
                  <Pressable accessibilityLabel="Quitar imagen" onPress={() => setImagenesSeleccionadas(previas => previas.filter((_, i) => i !== index))} style={{ position: 'absolute', top: 5, right: 5, backgroundColor: '#FFFFFF', borderRadius: 15 }}><Ionicons name="close-circle" size={25} color="#B42318" /></Pressable>
                </View>)}
                {imagenesSeleccionadas.length < MAXIMO_IMAGENES_CHAT && <Pressable onPress={seleccionarGaleria} style={{ width: 92, height: 170, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#E6F4F1' }}><Ionicons name="add" size={30} color="#0D9488" /><Text style={{ color: '#0D9488', fontSize: 12 }}>Agregar</Text></Pressable>}
              </ScrollView>
              <TextInput value={caption} onChangeText={setCaption} placeholder="Añade un comentario..." multiline maxLength={2000} style={styles.captionInput} />
              <Text style={styles.previewSize}>{imagenesSeleccionadas.length} {imagenesSeleccionadas.length === 1 ? 'imagen' : 'imágenes'} · máximo 10</Text>
            </> : <>
              <DocumentoChat adjunto={{ nombre: adjunto?.name || adjunto?.fileName, mimeType: adjunto?.mimeType, tamanoBytes: adjunto?.size ?? adjunto?.fileSize }} />
              <Text style={styles.previewFilename} numberOfLines={2}>{adjunto?.name || adjunto?.fileName}</Text>
              <Text style={styles.previewSize}>{((adjunto?.size ?? adjunto?.fileSize ?? 0) / 1048576).toFixed(2)} MB · {adjunto?.mimeType?.split('/').pop()?.toUpperCase()}</Text>
            </>}
            <Pressable accessibilityRole="button" disabled={enviando} onPress={async () => {
              if ((!adjunto && !imagenesSeleccionadas.length) || enviando || !conversacion?.id) return;
              setEnviando(true);
              try {
                const mensaje = imagenesSeleccionadas.length ? await chatAvanzadoService.enviarImagenes(conversacion.id, imagenesSeleccionadas, caption) : await mensajeService.enviarAdjunto(conversacion.id, adjunto);
                setMensajes(actuales => unirMensajes(actuales, [mensaje]));
                setAdjunto(null);
                setImagenesSeleccionadas([]);
                setCaption('');
              } catch (error) { Alert.alert('No se pudo enviar el archivo', obtenerMensajeError(error, 'Inténtalo nuevamente.')); }
              finally { setEnviando(false); }
            }} style={styles.botonEnviarPreview}><Ionicons name="send" size={18} color="#FFFFFF" /><Text style={styles.botonEnviarPreviewTexto}>{enviando ? 'Enviando...' : 'Enviar archivo'}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setAdjunto(null); setImagenesSeleccionadas([]); setCaption(''); }} style={styles.botonCancelarPreview}><Text style={styles.botonCancelarPreviewTexto}>Cancelar</Text></Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={menuAdjuntos} transparent animationType="slide" onRequestClose={() => setMenuAdjuntos(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setMenuAdjuntos(false)}>
          <Pressable style={styles.attachmentSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.previewTitle}>Compartir archivo</Text>
            <View style={styles.attachmentOptions}>
              <Pressable style={styles.attachmentOption} onPress={seleccionarGaleria}><View style={[styles.attachmentIcon, { backgroundColor: '#E6F4F1' }]}><Ionicons name="images" size={26} color="#0D9488" /></View><Text style={styles.attachmentLabel}>Galería</Text></Pressable>
              <Pressable style={styles.attachmentOption} onPress={tomarFotografia}><View style={[styles.attachmentIcon, { backgroundColor: '#EFF6FF' }]}><Ionicons name="camera" size={26} color="#2563EB" /></View><Text style={styles.attachmentLabel}>Cámara</Text></Pressable>
              <Pressable style={styles.attachmentOption} onPress={seleccionarDocumento}><View style={[styles.attachmentIcon, { backgroundColor: '#FEF3F2' }]}><Ionicons name="document-text" size={26} color="#D92D20" /></View><Text style={styles.attachmentLabel}>Documento</Text><Text style={styles.attachmentHint}>PDF · Office · texto</Text></Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={menuChatVisible} transparent animationType="fade" onRequestClose={() => setMenuChatVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setMenuChatVisible(false)}><Pressable style={[styles.previewSheet, { marginTop: 'auto' }]} onPress={() => {}}>
          <View style={styles.sheetHandle} /><Text style={styles.previewTitle}>Opciones del chat</Text>
          <Pressable style={styles.actionRow} onPress={() => { setMenuChatVisible(false); navigation.navigate('RecursosChat', { conversacionId: conversacion?.id, nombreServicio: conversacion?.servicioTitulo }); }}><Ionicons name="folder-open-outline" size={21} color="#0D9488" /><Text style={styles.actionLabel}>Archivos, multimedia y enlaces</Text></Pressable>
          <Pressable style={styles.actionRow} onPress={() => { setMenuChatVisible(false); setFondoBorrador(fondoChat); setEstiloVisible(true); }}><Ionicons name="color-palette-outline" size={21} color="#0D9488" /><Text style={styles.actionLabel}>Estilo de chat</Text></Pressable>
          <Pressable style={styles.actionRow} onPress={() => { setMenuChatVisible(false); setDialogoVaciar(true); }}><Ionicons name="trash-outline" size={21} color="#B42318" /><Text style={[styles.actionLabel, { color: '#B42318' }]}>Vaciar chat</Text></Pressable>
        </Pressable></Pressable>
      </Modal>
      <Modal visible={estiloVisible} transparent animationType="slide" onRequestClose={() => setEstiloVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setEstiloVisible(false)}><Pressable style={[styles.previewSheet, { marginTop: 'auto' }]} onPress={() => {}}>
          <View style={styles.sheetHandle} /><Text style={styles.previewTitle}>Estilo del chat</Text><Text style={styles.previewSize}>Elige un fondo suave que mantenga los mensajes legibles.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 16 }}>{[['Connecta clásico', '#F8FAFC'], ['Aqua suave', '#E6F4F1'], ['Noche azul', '#DCE8F3'], ['Arena', '#F4F0E8'], ['Lavanda', '#EEF2FF'], ['Bosque', '#DAECE0'], ['Grafito', '#DBE1E5'], ['Cielo', '#DFEFF9'], ['Minimal claro', '#FFFFFF'], ['Minimal oscuro', '#CCD6DB']].map(([nombre, color]) => <Pressable key={nombre} accessibilityLabel={`Previsualizar estilo ${nombre}`} onPress={() => setFondoBorrador(color)} style={{ alignItems: 'center', width: 75 }}><View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color, borderWidth: fondoBorrador === color ? 3 : 1, borderColor: fondoBorrador === color ? '#0D9488' : '#D0D5DD' }} /><Text style={{ fontSize: 11, textAlign: 'center', color: '#344054' }}>{nombre}</Text></Pressable>)}</ScrollView>
          <Text style={styles.previewSize}>Vista previa</Text><View style={{ borderRadius: 12, backgroundColor: fondoBorrador, marginVertical: 12, padding: 12, gap: 5 }}><Text style={{ alignSelf: 'center', color: '#667085', fontSize: 10 }}>Hoy</Text><Text style={{ alignSelf: 'flex-start', backgroundColor: '#FFF', color: '#344054', padding: 8, borderRadius: 10 }}>Hola, nos vemos pronto</Text><Text style={{ alignSelf: 'flex-end', backgroundColor: '#0D9488', color: '#FFF', padding: 8, borderRadius: 10 }}>Perfecto https://connecta.com</Text></View>
          <Pressable style={styles.botonEnviarPreview} onPress={() => aplicarEstiloChat(fondoBorrador)}><Text style={styles.botonEnviarPreviewTexto}>Aplicar a este chat</Text></Pressable>
          <Pressable style={styles.botonCancelarPreview} onPress={() => aplicarEstiloChat(fondoBorrador, true)}><Text style={styles.botonCancelarPreviewTexto}>Aplicar a todos los chats</Text></Pressable>
        </Pressable></Pressable>
      </Modal>
      <Modal visible={menuMensajeVisible} transparent animationType="slide" onRequestClose={() => setMenuMensajeVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setMenuMensajeVisible(false)}><Pressable style={[styles.previewSheet, { marginTop: 'auto' }]} onPress={() => {}}>
          <View style={styles.sheetHandle} /><Text style={styles.previewTitle}>Reaccionar</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 }}>{CODIGOS_REACCION.map((codigo, index) => <Pressable key={codigo} accessibilityRole="button" accessibilityLabel={`Reacción ${codigo}`} onPress={() => void reaccionar(codigo)} style={{ padding: 8, backgroundColor: '#F2F4F7', borderRadius: 18 }}><Text style={{ fontSize: 23 }}>{['❤️', '😂', '😮', '😢', '🙏', '🔥'][index]}</Text></Pressable>)}</View>
        </Pressable></Pressable>
      </Modal>
      <Modal visible={selectorReenvio} transparent animationType="slide" onRequestClose={() => setSelectorReenvio(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setSelectorReenvio(false)}><Pressable style={[styles.previewSheet, { marginTop: 'auto', maxHeight: '75%' }]} onPress={() => {}}>
          <View style={styles.sheetHandle} /><Text style={styles.previewTitle}>Reenviar a</Text>
          {cargandoReenvio ? <ActivityIndicator color="#0D9488" /> : <ScrollView>{conversacionesReenvio.map(item => <Pressable key={item.id} disabled={procesandoAccion} style={styles.actionRow} onPress={() => void reenviarA(item.id)}><Ionicons name="chatbubble-ellipses-outline" size={21} color="#0D9488" /><View style={{ flex: 1 }}><Text style={styles.actionLabel}>{item.servicioTitulo || 'Servicio'}</Text><Text style={styles.previewSize}>{item.ultimoMensaje?.contenido || nombreUsuario}</Text></View></Pressable>)}</ScrollView>}
        </Pressable></Pressable>
      </Modal>
      <Modal visible={dialogoVaciar} transparent animationType="fade" onRequestClose={() => setDialogoVaciar(false)}>
        <View style={[styles.modalOverlay, { justifyContent: 'center', padding: 24 }]}><View style={styles.confirmCard}><Ionicons name="trash-outline" size={28} color="#B42318" /><Text style={styles.previewTitle}>Vaciar este chat</Text><Text style={styles.previewSize}>Se ocultarán tus mensajes de esta conversación. La otra persona conservará su historial.</Text><Pressable disabled={procesandoAccion} style={[styles.botonEnviarPreview, { backgroundColor: '#B42318', paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12, marginTop: 16 }]} onPress={() => void vaciarChat()}><Text style={styles.botonEnviarPreviewTexto}>{procesandoAccion ? 'Procesando…' : 'Vaciar mensajes'}</Text></Pressable><Pressable style={[styles.botonCancelarPreview, { paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12, marginTop: 8 }]} onPress={() => setDialogoVaciar(false)}><Text style={styles.botonCancelarPreviewTexto}>Cancelar</Text></Pressable></View></View>
      </Modal>
      <Modal visible={infoVisible} transparent animationType="slide" onRequestClose={() => setInfoVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setInfoVisible(false)}><Pressable style={[styles.previewSheet, { marginTop: 'auto', alignItems: 'center' }]} onPress={() => {}}>
          <View style={styles.sheetHandle} /><UserAvatar fotoUrl={fotoUsuario} nombre={nombreUsuario} size={82} /><Text style={[styles.previewTitle, { marginTop: 14 }]}>{nombreUsuario}</Text><Text style={styles.previewSize}>{Number(conversacion?.clienteId) === Number(usuarioId) ? 'Trabajador' : 'Cliente'} · {conversacion?.servicioTitulo || 'Servicio'}</Text>
          <Pressable style={[styles.actionRow, { width: '100%', marginTop: 18 }]} onPress={() => { setInfoVisible(false); navigation.navigate('RecursosChat', { conversacionId: conversacion?.id, nombreServicio: conversacion?.servicioTitulo }); }}><Ionicons name="folder-open-outline" size={21} color="#0D9488" /><Text style={styles.actionLabel}>Archivos, multimedia y enlaces</Text></Pressable>
          <Pressable style={styles.botonCancelarPreview} onPress={() => setInfoVisible(false)}><Text style={styles.botonCancelarPreviewTexto}>Cerrar</Text></Pressable>
        </Pressable></Pressable>
      </Modal>
      <View
        style={styles.encabezadoChat}
      >
        {seleccionados.length ? <>
          <Pressable accessibilityLabel="Cancelar selección" onPress={cancelarSeleccion} style={styles.botonVolver}><Ionicons name="arrow-back" size={24} color="#101828" /></Pressable>
          <Text accessibilityLabel={`${seleccionados.length} mensaje${seleccionados.length === 1 ? '' : 's'} seleccionado${seleccionados.length === 1 ? '' : 's'}`} style={[styles.nombreEncabezado, { flex: 1 }]}>{seleccionados.length}</Text>
          <Pressable accessibilityLabel="Eliminar mensaje seleccionado" style={{ padding: 12 }} onPress={() => {
            const acciones = [{ text: 'Cancelar', style: 'cancel' }, { text: 'Eliminar para mí', onPress: () => void borrarParaMi() }];
            if (seleccionados.every(item => !item.eliminadoParaTodos && Number(item.remitenteId) === Number(usuarioId))) acciones.push({ text: 'Eliminar para todos', style: 'destructive', onPress: () => void borrarParaTodos() });
            Alert.alert('Eliminar mensaje', 'Elige una opción.', acciones);
          }}><Ionicons name="trash-outline" size={23} color="#B42318" /></Pressable>
          {seleccionados.every(item => !item.eliminadoParaTodos) && <Pressable accessibilityLabel="Reenviar mensaje seleccionado" disabled={procesandoAccion} style={{ padding: 12 }} onPress={() => void abrirSelectorReenvio()}><Ionicons name="arrow-redo-outline" size={24} color="#0D9488" /></Pressable>}
        </> : <>
        <Pressable
          style={styles.botonVolver}
          onPress={volver}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color="#101828"
          />
        </Pressable>

        <Pressable accessibilityRole="button" accessibilityLabel="Información del contacto y chat" onPress={() => setInfoVisible(true)} style={styles.avatarEncabezado}>
          <UserAvatar fotoUrl={fotoUsuario} nombre={nombreUsuario} size={42} />
        </Pressable>

        <Pressable onPress={() => setInfoVisible(true)} style={styles.datosEncabezado}>
          <Text
            style={
              styles.nombreEncabezado
            }
            numberOfLines={1}
          >
            {conversacion?.servicioTitulo?.trim() || route?.params?.servicioTitulo?.trim() || 'Servicio'}
          </Text>

          <Text style={styles.estadoEncabezadoTexto}>{online ? 'En línea' : nombreUsuario}</Text>
        </Pressable>

          <View
          style={styles.espacio}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Opciones del chat" onPress={() => setMenuChatVisible(true)} style={{ padding: 9 }}><Ionicons name="ellipsis-vertical" size={21} color="#344054" /></Pressable>
        </>}
      </View>

      <View
        testID="fondo-chat"
        ref={areaChatRef}
        style={[styles.areaChat, { backgroundColor: fondoChat }]}
      >
        <FlatList
          ref={scrollRef}
          style={styles.listaMensajes}
          contentContainerStyle={styles.contenidoMensajes}
          data={[...mensajes].reverse()}
          inverted
          keyExtractor={item => String(item.id)}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="none"
          showsVerticalScrollIndicator={false}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onScrollBeginDrag={() => { desplazamientoManualRef.current = true; if (seleccionados.length === 1) cancelarSeleccion(); }}
          onEndReached={cargarAnteriores}
          onEndReachedThreshold={0.15}
          onScroll={({ nativeEvent }) => {
            const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
            cercaDelFinalRef.current = contentOffset.y < 80;
            if (contentSize.height - layoutMeasurement.height - contentOffset.y < 80) cargarAnteriores();
          }}
          scrollEventThrottle={16}
          ListFooterComponent={cargandoAnteriores ? <View style={{ padding: 12 }}><ActivityIndicator size="small" /><Text style={styles.textoCarga}>Cargando mensajes anteriores...</Text></View>
            : errorHistorial ? <Text style={styles.textoCarga}>{errorHistorial}</Text>
            : sinAnteriores && mensajes.length ? <Text style={styles.textoCarga}>Inicio de la conversación</Text> : null}
          ListEmptyComponent={

            <View
              style={
                styles.chatVacio
              }
            >
              <View
                style={
                  styles.chatVacioIcono
                }
              >
                <Ionicons
                  name="chatbubbles-outline"
                  size={37}
                  color="#0D9488"
                />
              </View>

              <Text
                style={
                  styles.chatVacioTitulo
                }
              >
                Inicia la conversación
              </Text>

              <Text
                style={
                  styles.chatVacioTexto
                }
              >
                {puedeEnviar
                  ? 'Envía un mensaje para coordinar los detalles del servicio.'
                  : 'Esta conversación todavía no tiene mensajes.'}
              </Text>
            </View>
          }
          renderItem={({ item: mensaje, index }) => {
                  const anterior = mensajes[mensajes.length - index - 2];
                  const mostrarFecha = iniciaGrupoFecha(mensaje, anterior);
                  const esMio =
                    Number(
                      mensaje.remitenteId
                    ) ===
                    Number(usuarioId);

                  return (
                    <View>
                      {mostrarFecha ? (
                        <View
                          style={
                            styles.fechaSeparador
                          }
                        >
                          <Text
                            style={
                              styles.fechaSeparadorTexto
                            }
                          >
                            {etiquetaFechaChat(
                              mensaje.fechaEnvio
                            )}
                          </Text>
                        </View>
                      ) : null}

                      <View
                        style={[
                          styles.mensajeFila,
                          seleccionados.some(item => String(item.id) === String(mensaje.id)) && { backgroundColor: 'rgba(13,148,136,0.12)', borderRadius: 12 },
                          esMio
                            ? styles.mensajeFilaMio
                            : styles.mensajeFilaOtro,
                        ]}
                      >
                        <Pressable
                          ref={nodo => { if (nodo) mensajesRefs.current.set(String(mensaje.id), nodo); else mensajesRefs.current.delete(String(mensaje.id)); }}
                          accessibilityLabel={`Mensaje ${mensaje.id}`}
                          onLongPress={evento => seleccionarMensaje(mensaje, evento)}
                          onPress={() => { if (seleccionados.length) alternarSeleccion(mensaje); }}
                          delayLongPress={350}
                          style={[
                            styles.burbuja,
                            esMio
                              ? styles.burbujaMia
                              : styles.burbujaOtro,
                          ]}
                        >
                          {mensaje.reenviado && !mensaje.eliminadoParaTodos ? <Text style={{ color: esMio ? '#D1FAE5' : '#667085', fontSize: 11, fontStyle: 'italic', marginBottom: 4 }}>↪ Reenviado</Text> : null}
                          {mensaje.eliminadoParaTodos ? <Text style={[styles.mensajeTexto, { color: '#667085', fontStyle: 'italic' }]}>Este mensaje fue eliminado</Text> : ['IMAGE', 'STICKER'].includes(mensaje.tipo) && mensaje.adjuntos?.length ? <GaleriaImagenesChat adjuntos={mensaje.adjuntos} comentario={mensaje.contenido} onLongPress={evento => seleccionarMensaje(mensaje, evento)} /> : mensaje.tipo === 'DOCUMENT' && mensaje.adjuntos?.[0] ? <DocumentoChat adjunto={mensaje.adjuntos?.[0]} onLongPress={evento => seleccionarMensaje(mensaje, evento)} onDownload={() => void compartirDocumentoChat(mensaje.adjuntos?.[0]).catch(() => Alert.alert('No se pudo compartir el documento.'))} onPress={async () => { try { await abrirDocumentoChat(mensaje.adjuntos?.[0]); } catch { Alert.alert('Documento no disponible', 'No se pudo abrir el archivo. Inténtalo nuevamente.'); } }} /> : <MensajeTexto
                            onLongPress={evento => seleccionarMensaje(mensaje, evento)}
                            esMio={esMio}
                            contenido={mensaje.contenido}
                            style={[
                              styles.mensajeTexto,
                              esMio
                                ? styles.mensajeTextoMio
                                : styles.mensajeTextoOtro,
                            ]}
                          />}

                          <View
                            style={
                              styles.mensajePie
                            }
                          >
                            <Text
                              style={[
                                styles.hora,
                                esMio
                                  ? styles.horaMia
                                  : styles.horaOtro,
                              ]}
                            >
                              {formatearHoraLocal(
                                mensaje.fechaEnvio
                              )}
                            </Text>

                            {esMio ? (
                              <Ionicons
                                name={
                                  mensaje.leido
                                    ? 'checkmark-done'
                                    : 'checkmark'
                                }
                                size={15}
                                color={
                                  mensaje.leido
                                    ? '#60A5FA'
                                    : '#D1FAE5'
                                }
                                style={
                                  styles.check
                                }
                              />
                            ) : null}
                          </View>
                          {!!mensaje.reacciones?.length && <View style={{ position: 'absolute', bottom: -12, right: 8, flexDirection: 'row', gap: 2 }}>{mensaje.reacciones.map((reaccion, index) => <Text key={`${reaccion.usuarioId}-${index}`} style={{ backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 7, paddingVertical: 2, fontSize: 12 }}>{({ LOVE: '❤️', LAUGH: '😂', WOW: '😮', SAD: '😢', THANKS: '🙏', FIRE: '🔥' })[reaccion.emojiCodigo] || '✨'}</Text>)}</View>}
                          {seleccionados.length > 0 && <Pressable accessibilityLabel={`Seleccionar mensaje ${mensaje.id}`} onPress={() => alternarSeleccion(mensaje)} onLongPress={() => seleccionarMensaje(mensaje)} delayLongPress={350} style={StyleSheet.absoluteFill} />}
                        </Pressable>
                      </View>
                    </View>
                  );
          }}
        />

        {mensajeSeleccionado && !mensajeSeleccionado.eliminadoParaTodos && <View testID="overlay-reacciones" style={{ position: 'absolute', top: posicionBarra.top, left: posicionBarra.left, zIndex: 100, elevation: 20, flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 24, padding: 3 }}>{CODIGOS_REACCION.map((codigo, index) => {
          const actual = mensajes.find(item => String(item.id) === String(mensajeSeleccionado.id)) || mensajeSeleccionado;
          const elegida = actual.reacciones?.some(item => Number(item.usuarioId) === Number(usuarioId) && item.emojiCodigo === codigo);
          return <Pressable key={codigo} accessibilityRole="button" accessibilityLabel={`Reacción ${codigo}`} accessibilityState={{ selected: Boolean(elegida) }} onPress={() => void reaccionar(codigo)} style={{ padding: 5, borderRadius: 18, backgroundColor: elegida ? '#BDEDE2' : 'transparent' }}><Text style={{ fontSize: 21 }}>{['❤️', '😂', '😮', '😢', '🙏', '🔥'][index]}</Text></Pressable>;
        })}<Pressable accessibilityLabel="Más reacciones" onPress={() => setMenuMensajeVisible(true)} style={{ padding: 6 }}><Ionicons name="add" size={23} color="#344054" /></Pressable></View>}

        {!puedeEnviar ? (
          <View
            style={
              styles.soloLectura
            }
          >
            <Ionicons
              name="lock-closed-outline"
              size={18}
              color="#667085"
            />

            <Text
              style={
                styles.soloLecturaTexto
              }
            >
              Esta conversación está en modo lectura.
            </Text>
          </View>
        ) : (
          <View
            style={
              styles.compositor
            }
          >
            <Pressable accessibilityRole="button" accessibilityLabel="Seleccionar archivo" onPress={seleccionarAdjunto} style={{ padding: 10 }}>
              <Ionicons name="attach" size={24} color="#0D9488" />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Emojis" disabled={enviando} onPress={() => { if (panelEmojis) { setPanelEmojis(false); inputRef.current?.focus(); } else { Keyboard.dismiss(); setPanelEmojis(true); } }} style={{ padding: 8 }}><Ionicons name="happy-outline" size={24} color={panelEmojis ? '#2563EB' : '#0D9488'} /></Pressable>
            <View
              style={
                styles.inputContenedor
              }
            >
              <TextInput
                ref={inputRef}
                style={styles.input}
                selection={seleccion}
                onSelectionChange={({ nativeEvent }) => setSeleccion(nativeEvent.selection)}
                onFocus={() => setPanelEmojis(false)}
                value={texto}
                onChangeText={setTexto}
                placeholder="Escribe un mensaje..."
                placeholderTextColor="#98A2B3"
                multiline
                maxLength={
                  mensajeService
                    .MAXIMO_CARACTERES
                }
                textAlignVertical="center"
                blurOnSubmit={false}
              />
            </View>

            <Pressable
              style={[
                styles.botonEnviar,
                (
                  !texto.trim() ||
                  enviando
                ) &&
                  styles.botonEnviarDeshabilitado,
              ]}
              disabled={
                !texto.trim() ||
                enviando
              }
              onPress={enviar}
            >
              {enviando ? (
                <ActivityIndicator
                  size="small"
                  color="#FFFFFF"
                />
              ) : (
                <Ionicons
                  name="send"
                  size={20}
                  color="#FFFFFF"
                />
              )}
            </Pressable>
          </View>
        )}

        {panelEmojis && puedeEnviar ? <View style={styles.emojiPanel}>
          <View style={styles.emojiPanelHeader}><Text style={styles.emojiPanelTitle}>Emojis</Text><Pressable accessibilityRole="button" accessibilityLabel="Usar teclado" onPress={() => { setPanelEmojis(false); inputRef.current?.focus(); }}><Ionicons name="keypad-outline" size={20} color="#667085" /></Pressable></View>
          <ScrollView style={styles.emojiScroll} keyboardShouldPersistTaps="always"><View style={styles.emojiGrid}>{EMOJIS_CHAT.map((emoji, index) => <Pressable key={`${emoji}-${index}`} accessibilityRole="button" accessibilityLabel={`Insertar ${emoji}`} style={styles.emojiOption} onPress={() => { const resultado = insertarEmoji(texto, emoji, seleccion); setTexto(resultado.texto); const nueva = { start: resultado.cursor, end: resultado.cursor }; setSeleccion(nueva); }}><Text style={styles.emoji}>{emoji}</Text></Pressable>)}</View></ScrollView>
        </View> : null}

        {alturaTeclado > 0 ? (
          <View
            style={{
              height: alturaTeclado,
            }}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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

  encabezadoChat: {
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
  },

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

  espacio: {
    width: 44,
  },

  avatarEncabezado: {
    width: 46,
    height: 46,
    marginLeft: 11,
  },

  avatarFoto: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#F2F4F7',
  },

  avatarVacio: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  datosEncabezado: {
    flex: 1,
    marginLeft: 11,
  },

  nombreEncabezado: {
    fontSize: 16,
    fontWeight: '700',
    color: '#101828',
  },

  estadoEncabezado: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },

  puntoEstado: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 5,
  },

  puntoActivo: {
    backgroundColor: '#12B76A',
  },

  puntoLectura: {
    backgroundColor: '#98A2B3',
  },

  estadoEncabezadoTexto: {
    fontSize: 11,
    color: '#667085',
  },

  areaChat: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },

  listaMensajes: {
    flex: 1,
  },

  contenidoMensajes: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    paddingTop: 20,
    paddingBottom: 14,
  },

  grupoMensajes: {
    width: '100%',
  },

  fechaSeparador: {
    alignItems: 'center',
    marginVertical: 10,
  },

  fechaSeparadorTexto: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAECF0',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 5,
    fontSize: 10,
    fontWeight: '600',
    color: '#667085',
  },

  mensajeFila: {
    width: '100%',
    flexDirection: 'row',
    marginBottom: 7,
  },

  mensajeFilaMio: {
    justifyContent: 'flex-end',
  },

  mensajeFilaOtro: {
    justifyContent: 'flex-start',
  },

  burbuja: {
    maxWidth: '82%',
    minWidth: 75,
    paddingHorizontal: 12,
    paddingTop: 9,
    paddingBottom: 6,
    borderRadius: 15,
  },

  burbujaMia: {
    backgroundColor: '#0D9488',
    borderBottomRightRadius: 4,
  },

  burbujaOtro: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAECF0',
    borderBottomLeftRadius: 4,
  },

  mensajeTexto: {
    fontSize: 14,
    lineHeight: 20,
  },

  mensajeTextoMio: {
    color: '#FFFFFF',
  },

  mensajeTextoOtro: {
    color: '#344054',
  },

  mensajePie: {
    marginTop: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },

  hora: {
    fontSize: 9,
  },

  horaMia: {
    color: '#CCFBF1',
  },

  horaOtro: {
    color: '#98A2B3',
  },

  check: {
    marginLeft: 3,
  },

  compositor: {
    minHeight: 68,
    paddingHorizontal: 12,
    paddingTop: 9,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EAECF0',
    flexDirection: 'row',
    alignItems: 'flex-end',
  },

  inputContenedor: {
    flex: 1,
    minHeight: 48,
    maxHeight: 112,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 14,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
  },

  input: {
    minHeight: 46,
    maxHeight: 108,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 10,
    color: '#101828',
    fontSize: 14,
    lineHeight: 19,
  },

  botonEnviar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },

  botonEnviarDeshabilitado: {
    opacity: 0.45,
  },

  soloLectura: {
    minHeight: 58,
    paddingHorizontal: 18,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EAECF0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  soloLecturaTexto: {
    marginLeft: 7,
    fontSize: 12,
    color: '#667085',
    fontWeight: '600',
  },

  chatVacio: {
    flex: 1,
    minHeight: 280,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 35,
    paddingBottom: 25,
  },

  chatVacioIcono: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: '#E6F4F1',
    alignItems: 'center',
    justifyContent: 'center',
  },

  chatVacioTitulo: {
    marginTop: 15,
    fontSize: 17,
    fontWeight: '700',
    color: '#101828',
  },

  chatVacioTexto: {
    marginTop: 7,
    fontSize: 13,
    lineHeight: 19,
    color: '#667085',
    textAlign: 'center',
  },

  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  textoCarga: {
    marginTop: 12,
    color: '#667085',
    fontSize: 13,
  },

  errorContenedor: {
    margin: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAECF0',
    borderRadius: 17,
    padding: 30,
    alignItems: 'center',
  },

  errorTitulo: {
    marginTop: 13,
    fontSize: 17,
    fontWeight: '700',
    color: '#101828',
    textAlign: 'center',
  },

  errorTexto: {
    marginTop: 7,
    fontSize: 13,
    lineHeight: 19,
    color: '#667085',
    textAlign: 'center',
  },

  botonReintentar: {
    marginTop: 18,
    backgroundColor: '#2563EB',
    borderRadius: 11,
    paddingHorizontal: 17,
    paddingVertical: 11,
  },

  botonReintentarTexto: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,24,40,0.48)' },
  previewSheet: { backgroundColor: '#FFFFFF', paddingHorizontal: 22, paddingTop: 10, paddingBottom: 30, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  attachmentSheet: { backgroundColor: '#FFFFFF', paddingHorizontal: 22, paddingTop: 10, paddingBottom: 28, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetHandle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: '#D0D5DD', marginBottom: 16 },
  sheetHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewTitle: { color: '#101828', fontWeight: '700', fontSize: 18 },
  previewImage: { width: '100%', height: 290, marginTop: 14, borderRadius: 16, backgroundColor: '#F2F4F7' },
  previewFilename: { color: '#101828', fontSize: 15, fontWeight: '700', marginTop: 16 },
  previewSize: { color: '#667085', fontSize: 12, marginTop: 5 },
  captionInput: { minHeight: 44, maxHeight: 100, borderWidth: 1, borderColor: '#D0D5DD', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, color: '#344054', marginTop: 10 },
  actionRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F2F4F7' },
  actionLabel: { color: '#344054', fontSize: 14, fontWeight: '600' },
  confirmCard: { backgroundColor: '#FFF', borderRadius: 20, padding: 22, alignItems: 'center' },
  botonEnviarPreview: { marginTop: 22, minHeight: 48, backgroundColor: '#0D9488', borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  botonEnviarPreviewTexto: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  botonCancelarPreview: { alignItems: 'center', paddingVertical: 12, marginTop: 3 },
  botonCancelarPreviewTexto: { color: '#667085', fontSize: 14, fontWeight: '600' },
  attachmentOptions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 24 },
  attachmentOption: { alignItems: 'center', minWidth: 82 },
  attachmentIcon: { width: 58, height: 58, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  attachmentLabel: { marginTop: 8, color: '#344054', fontSize: 12, fontWeight: '600' },
  attachmentHint: { fontSize: 10, color: '#98A2B3', marginTop: 2 },
  emojiPanel: { backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 14, borderTopWidth: 1, borderTopColor: '#EAECF0' },
  emojiPanelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  emojiPanelTitle: { color: '#344054', fontSize: 12, fontWeight: '700' },
  emojiScroll: { maxHeight: 190 },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  emojiOption: { width: '12.5%', height: 39, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 25 },
});
