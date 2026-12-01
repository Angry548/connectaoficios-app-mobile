import { listadosPaginados } from '../../services/listadosPaginados';
import PaginationControls from '../../components/PaginationControls';
import BuscarConFotoModal from '../../components/BuscarConFotoModal';
import AsistenteFotoModal from '../../components/AsistenteFotoModal';
import MapaTerritorial from '../../components/territorio/MapaTerritorial';
import TarjetaMarcador from '../../components/territorio/TarjetaMarcador';
import { useMarcadoresServicios } from '../../hooks/useMarcadoresServicios';
import EditorCoberturaScreen from '../trabajador/EditorCoberturaScreen';
import { usePagination } from '../../hooks/usePagination';
import { mensajeError } from '../../services/mensajesError';
import departamentosGeo from '../../assets/territorios/departamentos.geo.json';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Image,
  Keyboard,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { servicioService } from '../../services/servicioService';
import { zonaCoberturaService } from '../../services/zonaCoberturaService';
import { userService } from '../../services/userService';
import { PROFESIONALES_POR_PAGINA, recomendarProfesionales } from '../../services/busquedaFoto';

const DIAS_SEMANA = [
  {
    valor: 'LUNES',
    etiqueta: 'Lunes',
  },
  {
    valor: 'MARTES',
    etiqueta: 'Martes',
  },
  {
    valor: 'MIERCOLES',
    etiqueta: 'Miércoles',
  },
  {
    valor: 'JUEVES',
    etiqueta: 'Jueves',
  },
  {
    valor: 'VIERNES',
    etiqueta: 'Viernes',
  },
  {
    valor: 'SABADO',
    etiqueta: 'Sábado',
  },
  {
    valor: 'DOMINGO',
    etiqueta: 'Domingo',
  },
];

const CALIFICACIONES = [
  { valor: null, etiqueta: 'Todas las calificaciones' },
  { valor: 3, etiqueta: '3 estrellas o más' },
  { valor: 4, etiqueta: '4 estrellas o más' },
  { valor: 4.5, etiqueta: '4.5 estrellas o más' },
];
const tienePuntoBusqueda = (ubicacion) => {
  const punto = ubicacion?.coordenadas;
  return Number.isFinite(punto?.latitude) && Math.abs(punto.latitude) <= 90 &&
    Number.isFinite(punto?.longitude) && Math.abs(punto.longitude) <= 180;
};

const textoBandaDistancia = (km) => km === 5 ? 'Hasta 5 km' : `Entre ${km - 5} y ${km} km`;

function SelectorFiltro({ icono, titulo, opciones, valor, seleccionar }) {
  return (
    <>
      <View style={styles.seccionFiltroCabecera}>
        <View style={styles.seccionFiltroIcono}>
          <Ionicons name={icono} size={18} color="#2563EB" />
        </View>
        <Text style={styles.seccionFiltroTitulo}>{titulo}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always" contentContainerStyle={styles.opcionesHorizontales}>
        {opciones.map((opcion) => {
          const activo = valor === opcion.valor;
          return (
            <Pressable key={opcion.valor ?? opcion.etiqueta} accessibilityRole="button" accessibilityState={{ selected: activo }}
              style={[styles.opcionFiltro, activo && styles.opcionFiltroSeleccionada]}
              onPress={() => seleccionar(opcion.valor)}>
              <Text style={[styles.opcionFiltroTexto, activo && styles.opcionFiltroTextoSeleccionado]}>
                {opcion.etiqueta}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );
}

const VISTAS_EXPLORACION = [
  { id: 'lista', nombre: 'Lista', icono: 'list-outline' },
  { id: 'mapa', nombre: 'Mapa', icono: 'map-outline' },
];
const VISTAS_MAPA = [
  { id: 'territorio', nombre: 'Territorio', icono: 'earth-outline' },
  { id: 'marcadores', nombre: 'Marcadores', icono: 'location-outline' },
  { id: 'calor', nombre: 'Calor', icono: 'flame-outline' },
];

function SelectorVista({ opciones, vista, seleccionar }) {
  return (
    <View style={styles.selectorVista}>
      {opciones.map(({ id, nombre, icono }) => {
        const seleccionado = vista === id;
        return (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: seleccionado }}
            style={[styles.opcionVista, seleccionado && styles.opcionVistaActiva]}
            onPress={() => { if (!seleccionado) seleccionar(id); }}>
            <Ionicons name={icono} size={17} color={seleccionado ? '#0F766E' : '#475467'} />
            <Text style={[styles.textoVista, seleccionado && styles.textoVistaActivo]}>{nombre}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const convertirNumero = (valor) => {
  if (
    valor === null ||
    valor === undefined ||
    String(valor).trim() === ''
  ) {
    return null;
  }

  const numero = Number(
    String(valor).replace(',', '.')
  );

  return Number.isFinite(numero)
    ? numero
    : null;
};

export default function BuscarServiciosScreen({
  navigation,
}) {
  const [servicios, setServicios] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [trabajadores, setTrabajadores] = useState({});

  const [texto, setTexto] = useState('');

  const [categoriaId, setCategoriaId] = useState(null);
  const [departamento, setDepartamento] = useState(null);
  const [distrito, setDistrito] = useState(null);
  const [vistaExploracion, setVistaExploracion] = useState(null);
  const [vistaMapa, setVistaMapa] = useState('territorio');
  const [marcadorSeleccionado, setMarcadorSeleccionado] = useState(null);
  const [interactuandoMapa, setInteractuandoMapa] = useState(false);
  const [calificacionMinima, setCalificacionMinima] = useState(null);
  const [ubicacionBusqueda, setUbicacionBusqueda] = useState(null);
  const [distanciaMaximaKm, setDistanciaMaximaKm] = useState(null);
  const [diaSemana, setDiaSemana] = useState(null);
  const [tarifaMinima, setTarifaMinima] = useState(null);
  const [tarifaMaxima, setTarifaMaxima] = useState(null);

  const [modalFiltrosVisible, setModalFiltrosVisible] =
    useState(false);

  const [
    categoriaTemporalId,
    setCategoriaTemporalId,
  ] = useState(null);

  const [quitarTerritorioTemporal, setQuitarTerritorioTemporal] = useState(false);
  const [calificacionTemporal, setCalificacionTemporal] = useState(null);
  const [ubicacionTemporal, setUbicacionTemporal] = useState(null);
  const [filtrarDistanciaTemporal, setFiltrarDistanciaTemporal] = useState(false);
  const [selectorUbicacionVisible, setSelectorUbicacionVisible] = useState(false);
  const [diaTemporal, setDiaTemporal] = useState(null);

  const [
    tarifaMinimaTemporal,
    setTarifaMinimaTemporal,
  ] = useState('');

  const [
    tarifaMaximaTemporal,
    setTarifaMaximaTemporal,
  ] = useState('');

  const [errorFiltros, setErrorFiltros] = useState('');

  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] =
    useState(false);
  const [error, setError] = useState('');
  const [modalFotoVisible, setModalFotoVisible] = useState(false);
  const [asistenteVisible, setAsistenteVisible] = useState(false);
  const [criteriosFoto, setCriteriosFoto] = useState(null);
  const recomendaciones = useRef(null);

  const latitudBusqueda = distanciaMaximaKm === null ? null : ubicacionBusqueda?.coordenadas?.latitude;
  const longitudBusqueda = distanciaMaximaKm === null ? null : ubicacionBusqueda?.coordenadas?.longitude;
  const mapaActivo = vistaExploracion === 'mapa';
  const resultadosMapaActivos = mapaActivo && vistaMapa !== 'territorio';
  const filtrosSinAlcanceMapa = useMemo(() => ({
    texto: texto.trim() || null, categoriaId,
    calificacionMinima, latitud: latitudBusqueda, longitud: longitudBusqueda, distanciaMaximaKm,
    diaSemana, estado: 'ACTIVO', tarifaMinima, tarifaMaxima,
  }), [texto, categoriaId, calificacionMinima, latitudBusqueda,
    longitudBusqueda, distanciaMaximaKm, diaSemana, tarifaMinima, tarifaMaxima]);
  const filtrosServicios = useMemo(() => departamento || distrito
    ? { ...filtrosSinAlcanceMapa, departamento, distrito } : filtrosSinAlcanceMapa,
  [filtrosSinAlcanceMapa, departamento, distrito]);
  // Territorio compara todos los códigos con los mismos filtros, incluso al enfocar un distrito.
  const filtrosSegunVista = resultadosMapaActivos ? filtrosServicios : filtrosSinAlcanceMapa;
  const filtrosMapa = useMemo(() => criteriosFoto ? {
    categoriaId: criteriosFoto.categoria.id, zonaId: criteriosFoto.zona?.id, diaSemana: criteriosFoto.diaSemana,
    tarifaMaxima: criteriosFoto.tarifaMaxima, estado: 'ACTIVO',
  } : filtrosSegunVista, [criteriosFoto, filtrosSegunVista]);
  const consultaMapa = useMarcadoresServicios(mapaActivo, filtrosMapa);
  const marcadores = useMemo(() => consultaMapa.grupos.map(({ codigo, punto, localidad, profesionales }) =>
    ({ codigo, punto, localidad, cantidad: profesionales.length })), [consultaMapa.grupos]);
  const grupoMarcador = consultaMapa.grupos.find(({ codigo }) => codigo === marcadorSeleccionado);
  const paginacion = usePagination(JSON.stringify(criteriosFoto
    ? ['foto', criteriosFoto.categoria.id, criteriosFoto.zona.id, criteriosFoto.diaSemana]
    : [texto, categoriaId, departamento, distrito, calificacionMinima,
      latitudBusqueda, longitudBusqueda, distanciaMaximaKm, diaSemana, tarifaMinima, tarifaMaxima]));
  const obtenerContenidoPagina = (data) => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.contenido)) {
      return data.contenido;
    }
    if (Array.isArray(data?.content)) {
      return data.content;
    }
    if (Array.isArray(data?.elementos)) {
      return data.elementos;
    }

    return [];
  };

  const obtenerMensajeError = (error, fallback = "No se pudieron cargar los servicios.") => mensajeError(error, fallback);

  const departamentoAplicado = departamentosGeo.features.find(({ properties }) => properties.codigo === departamento)?.properties;
  const distritoAplicado = distrito
    ? require('../../assets/territorios/distritos.geo.json').features.find(({ properties }) => properties.codigo === distrito)?.properties
    : null;
  const nombreDepartamento = departamentoAplicado?.nombre ?? departamento;
  const nombreTerritorio = distrito
    ? [distritoAplicado?.nombre ?? distrito, nombreDepartamento].filter(Boolean).join(' · ')
    : nombreDepartamento;
  const reemplazaTerritorio = Boolean(nombreTerritorio && filtrarDistanciaTemporal &&
    tienePuntoBusqueda(ubicacionTemporal) && (
      ubicacionTemporal.radioKm !== distanciaMaximaKm ||
      ubicacionTemporal.coordenadas.latitude !== latitudBusqueda ||
      ubicacionTemporal.coordenadas.longitude !== longitudBusqueda
    ));

  const categoriasPagina = usePagination();
  const cargarCategorias = useCallback(async () => {
    const solicitud = categoriasPagina.iniciarSolicitud();
    try {
      const data = await listadosPaginados.categorias(categoriasPagina.pagina);
      if (!categoriasPagina.esActual(solicitud)) return;
      setCategorias(categoriasPagina.registrar(data));
    } catch {
      setCategorias([]);
    }
  }, [categoriasPagina.pagina]);

  const cargarTrabajadores = useCallback(
    async (serviciosObtenidos, solicitudPagina) => {
      const perfilesIds = [
        ...new Set(
          serviciosObtenidos
            .map((servicio) =>
              Number(servicio.perfilTrabajadorId)
            )
            .filter(
              (id) =>
                Number.isInteger(id) &&
                id > 0
            )
        ),
      ];

      const resultado = {};

      await Promise.all(
        perfilesIds.map(async (perfilId) => {
          try {
            const perfil =
              await servicioService.obtenerPerfilTrabajadorPorId(
                perfilId
              );

            const trabajadorId = Number(
              perfil?.trabajadorId
            );

            if (
              !Number.isInteger(trabajadorId) ||
              trabajadorId <= 0
            ) {
              return;
            }

            let usuario = null;

            try {
              usuario =
                await userService.obtenerUsuarioPorId(
                  trabajadorId
                );
            } catch {
              usuario = null;
            }

            resultado[perfilId] = {
              perfil,
              usuario,
              trabajadorId,
            };
          } catch {
            resultado[perfilId] = null;
          }
        })
      );

      if (paginacion.esActual(solicitudPagina)) setTrabajadores(resultado);
    },
    []
  );

  const cargarServicios = useCallback(async (mostrarCarga = true) => {
    const solicitudPagina = paginacion.iniciarSolicitud();
    if (mostrarCarga) {
      setCargando(true);
    }
    setError('');
    try {
      let data;
      if (criteriosFoto) {
        if (recomendaciones.current?.criterios !== criteriosFoto) {
          const resultados = await recomendarProfesionales(criteriosFoto, () => paginacion.esActual(solicitudPagina));
          if (!paginacion.esActual(solicitudPagina)) return;
          recomendaciones.current = { criterios: criteriosFoto, resultados };
        }
        const { resultados } = recomendaciones.current;
        const inicio = paginacion.pagina * PROFESIONALES_POR_PAGINA;
        data = {
          contenido: resultados.slice(inicio, inicio + PROFESIONALES_POR_PAGINA),
          totalElementos: resultados.length,
          totalPaginas: Math.ceil(resultados.length / PROFESIONALES_POR_PAGINA),
          tamanio: PROFESIONALES_POR_PAGINA,
        };
      } else {
        data = await servicioService.listar({
          ...filtrosServicios,
          page: paginacion.pagina,
          size: 10,
        });
      }
      if (!paginacion.esActual(solicitudPagina)) return;
      const serviciosObtenidos = paginacion.registrar(data);
      setServicios(serviciosObtenidos);
      await cargarTrabajadores(serviciosObtenidos, solicitudPagina);
      if (!paginacion.esActual(solicitudPagina)) return;
    } catch (err) {
      if (!paginacion.esActual(solicitudPagina)) return;
      setServicios([]);
      setTrabajadores({});
      setError(obtenerMensajeError(err));
    } finally {
      if (paginacion.esActual(solicitudPagina)) {
        setCargando(false);
        setActualizando(false);
      }
    }
  }, [paginacion.pagina, filtrosServicios, cargarTrabajadores, criteriosFoto]);

  useEffect(() => {
    cargarCategorias();
  }, [cargarCategorias]);

  useEffect(() => {
    if (resultadosMapaActivos) return undefined;
    const temporizador = setTimeout(() => {
      cargarServicios();
    }, 350);

    return () => {
      clearTimeout(temporizador);
    };
  }, [cargarServicios, resultadosMapaActivos]);

  const actualizar = async () => {
    recomendaciones.current = null;
    setActualizando(true);
    await cargarServicios(false);
  };

  const abrirFiltros = () => {
    setCategoriaTemporalId(categoriaId);
    setQuitarTerritorioTemporal(false);
    setCalificacionTemporal(calificacionMinima);
    setUbicacionTemporal(ubicacionBusqueda);
    setFiltrarDistanciaTemporal(distanciaMaximaKm !== null);
    setDiaTemporal(diaSemana);

    setTarifaMinimaTemporal(
      tarifaMinima !== null &&
        tarifaMinima !== undefined
        ? String(tarifaMinima)
        : ''
    );

    setTarifaMaximaTemporal(
      tarifaMaxima !== null &&
        tarifaMaxima !== undefined
        ? String(tarifaMaxima)
        : ''
    );

    setErrorFiltros('');
    setModalFiltrosVisible(true);
  };

  const cerrarFiltros = () => {
    Keyboard.dismiss();
    setSelectorUbicacionVisible(false);
    setUbicacionTemporal(null);
    setModalFiltrosVisible(false);
    setErrorFiltros('');
  };

  const cerrarSelectorUbicacion = () => setSelectorUbicacionVisible(false);

  const confirmarZonaBusqueda = (ubicacion) => {
    setUbicacionTemporal(ubicacion);
    setErrorFiltros('');
    cerrarSelectorUbicacion();
  };

  const seleccionarTerritorioMapa = (codigoDepartamento, codigoDistrito) => {
    setCriteriosFoto(null);
    setDepartamento(codigoDepartamento);
    setDistrito(codigoDistrito);
  };

  const limpiarFiltrosTemporales = () => {
    setCategoriaTemporalId(null);
    setQuitarTerritorioTemporal(true);
    setCalificacionTemporal(null);
    setUbicacionTemporal(null);
    setFiltrarDistanciaTemporal(false);
    setDiaTemporal(null);
    setTarifaMinimaTemporal('');
    setTarifaMaximaTemporal('');
    setErrorFiltros('');
  };

  const aplicarFiltros = () => {
    const minimo = convertirNumero(
      tarifaMinimaTemporal
    );

    const maximo = convertirNumero(
      tarifaMaximaTemporal
    );

    if (
      tarifaMinimaTemporal.trim() &&
      minimo === null
    ) {
      setErrorFiltros(
        'Ingresa una tarifa mínima válida.'
      );
      return;
    }

    if (
      tarifaMaximaTemporal.trim() &&
      maximo === null
    ) {
      setErrorFiltros(
        'Ingresa una tarifa máxima válida.'
      );
      return;
    }

    if (
      minimo !== null &&
      minimo < 0
    ) {
      setErrorFiltros(
        'La tarifa mínima no puede ser negativa.'
      );
      return;
    }

    if (
      maximo !== null &&
      maximo < 0
    ) {
      setErrorFiltros(
        'La tarifa máxima no puede ser negativa.'
      );
      return;
    }

    if (
      minimo !== null &&
      maximo !== null &&
      minimo > maximo
    ) {
      setErrorFiltros(
        'La tarifa mínima no puede ser mayor que la tarifa máxima.'
      );
      return;
    }

    if (filtrarDistanciaTemporal && !tienePuntoBusqueda(ubicacionTemporal)) {
      setErrorFiltros('Para filtrar por distancia, confirma un punto en el mapa o utiliza el GPS.');
      return;
    }

    if (quitarTerritorioTemporal || reemplazaTerritorio) seleccionarTerritorioMapa(null, null);
    else setCriteriosFoto(null);
    setCategoriaId(categoriaTemporalId);
    setCalificacionMinima(calificacionTemporal);
    setUbicacionBusqueda(ubicacionTemporal);
    setDistanciaMaximaKm(filtrarDistanciaTemporal ? ubicacionTemporal.radioKm : null);
    setDiaSemana(diaTemporal);
    setTarifaMinima(minimo);
    setTarifaMaxima(maximo);

    Keyboard.dismiss();
    setModalFiltrosVisible(false);
    setErrorFiltros('');
  };

  const limpiarFiltros = () => {
    setCategoriaId(null);
    setDepartamento(null);
    setDistrito(null);
    setCalificacionMinima(null);
    setUbicacionBusqueda(null);
    setDistanciaMaximaKm(null);
    setDiaSemana(null);
    setTarifaMinima(null);
    setTarifaMaxima(null);
  };

  const limpiarTodo = () => {
    setCriteriosFoto(null);
    setTexto('');
    limpiarFiltros();
  };

  const obtenerNombreCategoria = (id) => {
    return (
      categorias.find(
        (categoria) =>
          Number(categoria.id) === Number(id)
      )?.nombre ?? `Categoría ${id}`
    );
  };

  const obtenerNombreDia = (dia) => {
    return (
      DIAS_SEMANA.find(
        (item) => item.valor === dia
      )?.etiqueta ?? dia
    );
  };

  const obtenerTarifa = (servicio) => {
    const minima = Number(
      servicio.tarifaMinima
    );

    const maxima =
      servicio.tarifaMaxima !== null &&
      servicio.tarifaMaxima !== undefined
        ? Number(servicio.tarifaMaxima)
        : null;

    if (
      Number.isFinite(maxima) &&
      maxima !== null
    ) {
      return `$${minima.toFixed(
        2
      )} - $${maxima.toFixed(2)}`;
    }

    if (Number.isFinite(minima)) {
      return `Desde $${minima.toFixed(2)}`;
    }

    return 'Consultar tarifa';
  };

  const obtenerTrabajador = (servicio) => {
    return trabajadores[
      Number(servicio.perfilTrabajadorId)
    ];
  };

  const cantidadFiltros = useMemo(() => {
    let cantidad = 0;

    if (categoriaId !== null) {
      cantidad += 1;
    }

    if (nombreTerritorio) cantidad += 1;
    if (calificacionMinima !== null) cantidad += 1;
    if (distanciaMaximaKm !== null) cantidad += 1;

    if (diaSemana !== null) {
      cantidad += 1;
    }

    if (
      tarifaMinima !== null ||
      tarifaMaxima !== null
    ) {
      cantidad += 1;
    }

    return cantidad;
  }, [
    categoriaId,
    nombreTerritorio,
    calificacionMinima,
    distanciaMaximaKm,
    diaSemana,
    tarifaMinima,
    tarifaMaxima,
  ]);

  const hayFiltros = useMemo(
    () =>
      !!texto.trim() ||
      cantidadFiltros > 0,
    [
      texto,
      cantidadFiltros,
    ]
  );

  const filtrosActivos = useMemo(() => {
    const filtros = [];

    if (categoriaId !== null) {
      filtros.push({
        id: 'categoria',
        icono: 'pricetag-outline',
        texto:
          obtenerNombreCategoria(
            categoriaId
          ),
      });
    }

    if (calificacionMinima !== null) {
      filtros.push({ id: 'calificacion', icono: 'star-outline',
        texto: CALIFICACIONES.find(({ valor }) => valor === calificacionMinima).etiqueta });
    }

    if (distanciaMaximaKm !== null) {
      filtros.push({ id: 'distancia', icono: 'navigate-outline', texto: `Hasta ${distanciaMaximaKm} km` });
    }

    if (diaSemana) {
      filtros.push({
        id: 'dia',
        icono: 'calendar-outline',
        texto:
          obtenerNombreDia(diaSemana),
      });
    }

    if (
      tarifaMinima !== null ||
      tarifaMaxima !== null
    ) {
      let textoPrecio = '';

      if (
        tarifaMinima !== null &&
        tarifaMaxima !== null
      ) {
        textoPrecio =
          `$${Number(
            tarifaMinima
          ).toFixed(2)} - $${Number(
            tarifaMaxima
          ).toFixed(2)}`;
      } else if (
        tarifaMinima !== null
      ) {
        textoPrecio =
          `Desde $${Number(
            tarifaMinima
          ).toFixed(2)}`;
      } else {
        textoPrecio =
          `Hasta $${Number(
            tarifaMaxima
          ).toFixed(2)}`;
      }

      filtros.push({
        id: 'precio',
        icono: 'cash-outline',
        texto: textoPrecio,
      });
    }

    return filtros;
  }, [
    categoriaId,
    calificacionMinima,
    distanciaMaximaKm,
    diaSemana,
    tarifaMinima,
    tarifaMaxima,
    categorias,
  ]);

  const obtenerTextoSinResultados = () => {
    if (distritoAplicado && cantidadFiltros === 1 && !texto.trim()) {
      return `No encontramos servicios para el distrito de ${distritoAplicado.nombre}.`;
    }

    if (cantidadFiltros > 1) {
      return 'No encontramos servicios que cumplan simultáneamente con los filtros seleccionados.';
    }

    if (departamentoAplicado) {
      return `No encontramos servicios para ${departamentoAplicado.nombre}.`;
    }

    if (calificacionMinima !== null) {
      return 'No encontramos servicios de trabajadores con esa calificación mínima.';
    }

    if (distanciaMaximaKm !== null) {
      return `No encontramos servicios con un centro de cobertura a ${distanciaMaximaKm} km o menos.`;
    }

    if (diaSemana) {
      return `No encontramos servicios disponibles para ${obtenerNombreDia(
        diaSemana
      ).toLowerCase()}.`;
    }

    if (
      tarifaMinima !== null ||
      tarifaMaxima !== null
    ) {
      return 'No encontramos servicios dentro del rango de precio seleccionado.';
    }

    if (categoriaId !== null) {
      return 'No encontramos servicios disponibles en la categoría seleccionada.';
    }

    if (texto.trim()) {
      return 'No encontramos servicios relacionados con tu búsqueda.';
    }

    return 'No hay servicios disponibles en este momento.';
  };

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.encabezado}>
        <Pressable
          style={styles.botonVolver}
          onPress={() => navigation.goBack()}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color="#101828"
          />
        </Pressable>

        <View style={styles.encabezadoTexto}>
          <Text style={styles.titulo}>
            Explorar servicios
          </Text>

          <Text style={styles.subtitulo}>
            Encuentra el servicio que necesitas
          </Text>
        </View>

        <Pressable
          style={[
            styles.botonFiltroEncabezado,
            cantidadFiltros > 0 &&
              styles.botonFiltroEncabezadoActivo,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Filtros"
          onPress={abrirFiltros}
        >
          <Ionicons
            name="options-outline"
            size={22}
            color={
              cantidadFiltros > 0
                ? '#FFFFFF'
                : '#101828'
            }
          />

          {cantidadFiltros > 0 ? (
            <View style={styles.contadorFiltros}>
              <Text
                style={styles.contadorFiltrosTexto}
              >
                {cantidadFiltros}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        scrollEnabled={!mapaActivo || !interactuandoMapa}
        contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="none"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={resultadosMapaActivos ? consultaMapa.cargando && consultaMapa.totalServicios !== undefined : actualizando}
            onRefresh={resultadosMapaActivos ? consultaMapa.reintentar : () => {
              if (mapaActivo) consultaMapa.reintentar();
              actualizar();
            }}
          />
        }
      >
        <View style={styles.buscador}>
          <Ionicons
            name="search-outline"
            size={21}
            color="#667085"
          />

          <TextInput
            style={styles.inputBusqueda}
            value={texto}
            onChangeText={(valor) => {
              setCriteriosFoto(null);
              setTexto(valor);
            }}
            placeholder="Buscar servicios..."
            placeholderTextColor="#98A2B3"
            returnKeyType="search"
          />

          {texto ? (
            <Pressable
              onPress={() => {
                setCriteriosFoto(null);
                setTexto('');
              }}
            >
              <Ionicons
                name="close-circle"
                size={21}
                color="#98A2B3"
              />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.tarjetaAsistente}>
          <View style={styles.asistenteCabecera}>
            <View style={styles.asistenteIcono}>
              <Ionicons name="chatbubble-ellipses-outline" size={22} color="#0F766E" />
            </View>
            <View style={styles.asistenteInformacion}>
              <Text style={styles.asistenteTitulo}>Asistente inteligente</Text>
              <Text style={styles.asistenteDescripcion}>
                Cuéntanos qué necesitas y encuentra al profesional adecuado.
              </Text>
            </View>
          </View>
          <View style={styles.asistentePie}>
            <View style={styles.asistenteMedios}>
              <Ionicons name="camera-outline" size={15} color="#0F766E" />
              <Text style={styles.asistenteMediosTexto}>Texto y fotos</Text>
            </View>
            <Pressable accessibilityRole="button"
              style={({ pressed }) => [styles.asistenteAccion, pressed && styles.asistenteAccionPulsada]}
              onPress={() => {
                Keyboard.dismiss();
                setAsistenteVisible(true);
              }}>
              <Text style={styles.asistenteAccionTexto}>Iniciar conversación</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {!criteriosFoto && (nombreTerritorio || filtrosActivos.length > 0) ? (
          <View style={styles.filtrosAplicados}>
            <View style={styles.chipsActivos}>
              {nombreTerritorio ? (
                <Pressable accessibilityRole="button" accessibilityLabel={"Quitar filtro territorial de " + nombreTerritorio}
                  onPress={() => seleccionarTerritorioMapa(null, null)} style={styles.chipActivo} hitSlop={6}>
                  <Ionicons name="map-outline" size={15} color="#0D9488" />
                  <Text style={styles.chipActivoTexto} numberOfLines={2}>{nombreTerritorio}</Text>
                  <Ionicons name="close" size={16} color="#0D9488" />
                </Pressable>
              ) : null}
              {filtrosActivos.map((filtro) => (
                <View key={filtro.id} style={styles.chipActivo}>
                  <Ionicons name={filtro.icono} size={15} color="#0D9488" />
                  <Text style={styles.chipActivoTexto} numberOfLines={1}>{filtro.texto}</Text>
                </View>
              ))}
            </View>
            <Pressable accessibilityRole="button" onPress={limpiarFiltros} style={styles.limpiarFiltrosCompacto}>
              <Text style={styles.limpiarTexto}>Limpiar filtros</Text>
            </Pressable>
          </View>
        ) : null}

        <SelectorVista opciones={VISTAS_EXPLORACION} vista={vistaExploracion ?? 'lista'}
          seleccionar={(vista) => { setInteractuandoMapa(false); setVistaExploracion(vista); }} />
        {mapaActivo ? <SelectorVista opciones={VISTAS_MAPA} vista={vistaMapa} seleccionar={setVistaMapa} /> : null}
        {vistaExploracion !== null ? (
          <MapaTerritorial activo={mapaActivo} departamento={departamento} distrito={distrito} modo={vistaMapa}
            conteos={consultaMapa.conteos} cargandoConteos={consultaMapa.cargando} errorConteos={consultaMapa.error}
            onReintentarConteos={consultaMapa.reintentar}
            marcadores={marcadores} marcadorSeleccionado={grupoMarcador?.codigo ?? null}
            onSeleccionarMarcador={setMarcadorSeleccionado}
            onSeleccionar={seleccionarTerritorioMapa} onVolver={() => seleccionarTerritorioMapa(null, null)}
            onInteractuar={setInteractuandoMapa} />
        ) : null}

        {resultadosMapaActivos ? (
          <View style={styles.resultadosMapa}>
            <Text style={styles.filtrosDescripcion}>
              {vistaMapa === 'calor' ? 'Concentración aproximada de profesionales por distrito.'
                : 'Zonas aproximadas de actividad profesional.'}
            </Text>
            {consultaMapa.error ? (
              <Pressable accessibilityRole="button" onPress={consultaMapa.reintentar}>
                <Text style={styles.botonSecundarioTexto}>{consultaMapa.error} Reintentar</Text>
              </Pressable>
            ) : consultaMapa.cargando && consultaMapa.totalServicios === undefined ? (
              <ActivityIndicator accessibilityLabel="Buscando profesionales para el mapa" color="#0F766E" />
            ) : !marcadores.length ? (
              <Text style={styles.filtrosDescripcion}>
                {consultaMapa.totalServicios
                  ? 'Los servicios encontrados carecen de un distrito verificable. Puedes consultarlos en Lista.'
                  : 'No encontramos servicios con estos filtros.'}
              </Text>
            ) : consultaMapa.totalServicios > consultaMapa.totalMarcables ? (
              <Text style={styles.filtrosDescripcion}>Lista también incluye servicios sin una zona verificable para el mapa.</Text>
            ) : null}
            {vistaMapa === 'marcadores' && grupoMarcador ? (
              <TarjetaMarcador key={grupoMarcador.codigo} grupo={grupoMarcador}
                onCerrar={() => setMarcadorSeleccionado(null)}
                onServicio={(servicioId) => navigation.navigate('DetalleServicio', { servicioId })}
                onPerfil={(trabajadorId) => navigation.navigate('PerfilPublicoTrabajador', { trabajadorId })} />
            ) : null}
          </View>
        ) : <>
        <View style={styles.resultadosCabecera}>
          <Text style={styles.resultadosTitulo}>
            {criteriosFoto ? 'Profesionales recomendados' : 'Servicios disponibles'}
          </Text>

          {!cargando && !error ? (
            <Text
              style={styles.resultadosCantidad}
            >
              {servicios.length}
            </Text>
          ) : null}
        </View>

        {criteriosFoto && (
          <View style={styles.buscarFoto}>
            <Ionicons name="location-outline" size={18} color="#0F766E" />
            <Text style={styles.filtrosDescripcion}>
              {criteriosFoto.categoria.nombre} · {zonaCoberturaService.obtenerNombreZona(criteriosFoto.zona)}
              {criteriosFoto.diaSemana ? ' · ' + obtenerNombreDia(criteriosFoto.diaSemana) : ''}
            </Text>
            {!!criteriosFoto.ubicacionDetectada && <Text style={styles.filtrosDescripcion}>
              Detectada: {criteriosFoto.ubicacionDetectada}
            </Text>}
            <Pressable accessibilityRole="button" onPress={() => setModalFotoVisible(true)}>
              <Text style={styles.buscarFotoTexto}>Cambiar categoría o ubicación</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setCriteriosFoto(null)}>
              <Text style={styles.buscarFotoTexto}>Volver a búsqueda</Text>
            </Pressable>
          </View>
        )}

        {cargando ? (
          <View style={styles.cargando}>
            <ActivityIndicator size="large" />

            <Text style={styles.cargandoTexto}>
              Buscando servicios...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.estadoContenedor}>
            <Ionicons
              name="alert-circle-outline"
              size={45}
              color="#B42318"
            />

            <Text style={styles.estadoTitulo}>
              No pudimos cargar los servicios
            </Text>

            <Text style={styles.estadoTexto}>
              {error}
            </Text>

            <Pressable
              style={styles.botonReintentar}
              onPress={() =>
                cargarServicios()
              }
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
        ) : servicios.length === 0 ? (
          <View style={styles.estadoContenedor}>
            <Ionicons
              name="search-outline"
              size={45}
              color="#98A2B3"
            />

            <Text style={styles.estadoTitulo}>
              {criteriosFoto
                ? (criteriosFoto.diaSemana ? 'No encontramos profesionales disponibles ese día'
                  : 'No encontramos profesionales de esta categoría que cubran la zona')
                : 'No encontramos servicios'}
            </Text>

            <Text style={styles.estadoTexto}>
              {criteriosFoto ? 'Prueba con otra categoría, zona o día.' : obtenerTextoSinResultados()}
            </Text>

            {criteriosFoto ? (
              <Pressable accessibilityRole="button" style={styles.botonSecundario}
                onPress={() => setModalFotoVisible(true)}>
                <Text style={styles.botonSecundarioTexto}>Cambiar criterios</Text>
              </Pressable>
            ) : hayFiltros ? (
              <Pressable
                style={styles.botonSecundario}
                onPress={limpiarTodo}
              >
                <Text
                  style={
                    styles.botonSecundarioTexto
                  }
                >
                  Limpiar filtros
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          servicios.map((servicio) => {
            const trabajador =
              obtenerTrabajador(servicio);

            const nombreTrabajador =
              trabajador?.usuario?.nombre ||
              'Profesional';

            const fotoTrabajador =
              trabajador?.perfil?.fotoUrl;

            return (
              <Pressable
                key={servicio.id}
                style={styles.tarjeta}
                onPress={() =>
                  navigation.navigate(
                    'DetalleServicio',
                    {
                      servicioId:
                        servicio.id,
                    }
                  )
                }
              >
                <View
                  style={styles.tarjetaSuperior}
                >
                  <View
                    style={styles.iconoServicio}
                  >
                    <Ionicons
                      name="construct-outline"
                      size={25}
                      color="#0D9488"
                    />
                  </View>

                  <View
                    style={
                      styles.tarjetaInformacion
                    }
                  >
                    <Text
                      style={
                        styles.servicioTitulo
                      }
                      numberOfLines={2}
                    >
                      {servicio.titulo}
                    </Text>

                    <View
                      style={
                        styles.categoriaFila
                      }
                    >
                      <Ionicons
                        name="pricetag-outline"
                        size={14}
                        color="#667085"
                      />

                      <Text
                        style={
                          styles.categoriaNombre
                        }
                      >
                        {criteriosFoto?.categoria.nombre ?? obtenerNombreCategoria(
                          servicio.categoriaId
                        )}
                      </Text>
                    </View>
                    {!criteriosFoto && distanciaMaximaKm !== null && Number.isInteger(servicio.distanciaKm) ? (
                      <View style={styles.categoriaFila}>
                        <Ionicons name="navigate-outline" size={14} color="#667085" />
                        <Text style={styles.categoriaNombre}>
                          {textoBandaDistancia(servicio.distanciaKm)} al centro del servicio
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Ionicons
                    name="chevron-forward"
                    size={22}
                    color="#98A2B3"
                  />
                </View>

                <View
                  style={styles.trabajadorFila}
                >
                  {fotoTrabajador ? (
                    <Image
                      source={{
                        uri: fotoTrabajador,
                      }}
                      style={
                        styles.trabajadorFoto
                      }
                    />
                  ) : (
                    <View
                      style={
                        styles.trabajadorFotoVacia
                      }
                    >
                      <Ionicons
                        name="person"
                        size={17}
                        color="#2563EB"
                      />
                    </View>
                  )}

                  <View
                    style={
                      styles.trabajadorDatos
                    }
                  >
                    <Text
                      style={
                        styles.trabajadorEtiqueta
                      }
                    >
                      Ofrecido por
                    </Text>

                    <Text
                      style={
                        styles.trabajadorNombre
                      }
                      numberOfLines={1}
                    >
                      {nombreTrabajador}
                    </Text>
                    {criteriosFoto && (
                      <Text style={styles.trabajadorEtiqueta}>
                        {servicio.reputacion?.totalResenas > 0
                          ? `${servicio.reputacion.promedioCalificacion.toFixed(1)} / 5 · ${servicio.reputacion.totalResenas} reseñas`
                          : 'Sin reseñas'}
                      </Text>
                    )}
                  </View>

                  {trabajador?.perfil
                    ?.oficioPrincipal ? (
                    <Text
                      style={
                        styles.trabajadorOficio
                      }
                      numberOfLines={1}
                    >
                      {
                        trabajador.perfil
                          .oficioPrincipal
                      }
                    </Text>
                  ) : null}
                </View>

                <Text
                  style={
                    styles.servicioDescripcion
                  }
                  numberOfLines={3}
                >
                  {servicio.descripcion}
                </Text>

                <View
                  style={styles.tarjetaInferior}
                >
                  <View>
                    <Text
                      style={
                        styles.tarifaEtiqueta
                      }
                    >
                      Tarifa
                    </Text>

                    <Text style={styles.tarifa}>
                      {obtenerTarifa(
                        servicio
                      )}
                    </Text>
                  </View>

                  <View
                    style={styles.verDetalle}
                  >
                    <Text
                      style={
                        styles.verDetalleTexto
                      }
                    >
                      Ver detalle
                    </Text>

                    <Ionicons
                      name="arrow-forward"
                      size={17}
                      color="#2563EB"
                    />
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
        {!cargando && !error ? <PaginationControls {...paginacion.props}
          pageSize={criteriosFoto ? PROFESIONALES_POR_PAGINA : paginacion.props.pageSize}
          loading={cargando} /> : null}
        </>}
      </ScrollView>

      <AsistenteFotoModal visible={asistenteVisible}
        onCerrar={() => setAsistenteVisible(false)}
        onVisual={() => setModalFotoVisible(true)}
        onDetalle={(servicioId) => navigation.navigate('DetalleServicio', { servicioId })} />

      <BuscarConFotoModal visible={modalFotoVisible} dias={DIAS_SEMANA}
        diaInicial={diaSemana}
        onCerrar={() => setModalFotoVisible(false)}
        onBuscar={(criterios) => {
          paginacion.setPagina(0);
          setCargando(true);
          setCriteriosFoto(criterios);
          setModalFotoVisible(false);
        }} />

      <Modal
        visible={modalFiltrosVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={selectorUbicacionVisible ? cerrarSelectorUbicacion : cerrarFiltros}
      >
        <View style={selectorUbicacionVisible ? styles.editorUbicacionFiltro : styles.modalFondo}>
          <Pressable
            style={[styles.modalFondoCerrar, selectorUbicacionVisible && styles.panelFiltrosOculto]}
            onPress={cerrarFiltros}
          />

          <SafeAreaView
            style={[styles.modalContenedor, selectorUbicacionVisible && styles.panelFiltrosOculto]}
          >
            <View
              style={styles.modalIndicador}
            />

            <View
              style={styles.modalEncabezado}
            >
              <View>
                <Text
                  style={styles.modalTitulo}
                >
                  Filtrar servicios
                </Text>

                <Text
                  style={
                    styles.modalSubtitulo
                  }
                >
                  Selecciona solo los filtros
                  que necesites
                </Text>
              </View>

              <Pressable
                style={styles.modalCerrar}
                onPress={cerrarFiltros}
              >
                <Ionicons
                  name="close"
                  size={23}
                  color="#344054"
                />
              </Pressable>
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={
                styles.modalContenido
              }
              keyboardShouldPersistTaps="always"
              keyboardDismissMode="none"
              showsVerticalScrollIndicator={false}
            >
              <View
                style={
                  styles.seccionFiltroCabecera
                }
              >
                <View
                  style={
                    styles.seccionFiltroIcono
                  }
                >
                  <Ionicons
                    name="pricetag-outline"
                    size={18}
                    color="#2563EB"
                  />
                </View>

                <View>
                  <Text
                    style={
                      styles.seccionFiltroTitulo
                    }
                  >
                    Categoría u oficio
                  </Text>

                  <Text
                    style={
                      styles.seccionFiltroDescripcion
                    }
                  >
                    Selecciona una categoría
                  </Text>
                </View>
              </View>

              <>
<ScrollView
                horizontal
                showsHorizontalScrollIndicator={
                  false
                }
                keyboardShouldPersistTaps="always"
                contentContainerStyle={
                  styles.opcionesHorizontales
                }
              >
                <Pressable
                  style={[
                    styles.opcionFiltro,
                    categoriaTemporalId ===
                      null &&
                      styles.opcionFiltroSeleccionada,
                  ]}
                  onPress={() =>
                    setCategoriaTemporalId(
                      null
                    )
                  }
                >
                  <Text
                    style={[
                      styles.opcionFiltroTexto,
                      categoriaTemporalId ===
                        null &&
                        styles.opcionFiltroTextoSeleccionado,
                    ]}
                  >
                    Todas
                  </Text>
                </Pressable>

                {categorias.map(
                  (categoria) => {
                    const seleccionada =
                      Number(
                        categoriaTemporalId
                      ) ===
                      Number(
                        categoria.id
                      );

                    return (
                      <Pressable
                        key={categoria.id}
                        style={[
                          styles.opcionFiltro,
                          seleccionada &&
                            styles.opcionFiltroSeleccionada,
                        ]}
                        onPress={() =>
                          setCategoriaTemporalId(
                            Number(
                              categoria.id
                            )
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.opcionFiltroTexto,
                            seleccionada &&
                              styles.opcionFiltroTextoSeleccionado,
                          ]}
                        >
                          {categoria.nombre}
                        </Text>
                      </Pressable>
                    );
                  }
                )}

              </ScrollView>
{!cargando && !error ? <PaginationControls {...categoriasPagina.props} loading={cargando} /> : null}
</>

              <View style={styles.separador} />
              <View style={styles.seccionFiltroCabecera}>
                <View style={styles.seccionFiltroIcono}>
                  <Ionicons name="navigate-outline" size={18} color="#2563EB" />
                </View>
                <Text style={styles.seccionFiltroTitulo}>Ubicación y distancia</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityHint="Abre el mapa"
                style={[styles.campoFiltro, styles.tarjetaZonaBusqueda, ubicacionTemporal && styles.campoFiltroSeleccionado]}
                onPress={() => { Keyboard.dismiss(); setSelectorUbicacionVisible(true); }}>
                <View style={styles.datosUbicacionFiltro}>
                  <Text numberOfLines={2} style={styles.opcionFiltroTexto}>
                    {ubicacionTemporal ? (ubicacionTemporal.localidad || 'Punto seleccionado en el mapa') : 'Configurar zona de búsqueda'}
                  </Text>
                  {ubicacionTemporal ? (
                    <Text style={styles.seccionFiltroDescripcion}>Radio de búsqueda · {ubicacionTemporal.radioKm} km</Text>
                  ) : null}
                </View>
                <Ionicons name={ubicacionTemporal ? 'pencil-outline' : 'map-outline'} size={19} color="#2563EB" />
              </Pressable>
              <View style={styles.controlDistancia}>
                <Text style={styles.opcionFiltroTexto}>Filtrar por distancia</Text>
                <Switch accessibilityLabel="Filtrar por distancia" value={filtrarDistanciaTemporal}
                  trackColor={{ true: '#0D9488' }}
                  onValueChange={(activo) => { setFiltrarDistanciaTemporal(activo); setErrorFiltros(''); }} />
              </View>
              {reemplazaTerritorio && !quitarTerritorioTemporal ? (
                <Text style={styles.seccionFiltroDescripcion}>Al aplicar la nueva distancia se quitará el filtro territorial.</Text>
              ) : null}
              <View style={styles.separador} />
              <SelectorFiltro icono="star-outline" titulo="Calificación mínima" opciones={CALIFICACIONES}
                valor={calificacionTemporal} seleccionar={setCalificacionTemporal} />

              <View
                style={styles.separador}
              />

              <View
                style={
                  styles.seccionFiltroCabecera
                }
              >
                <View
                  style={
                    styles.seccionFiltroIcono
                  }
                >
                  <Ionicons
                    name="cash-outline"
                    size={18}
                    color="#2563EB"
                  />
                </View>

                <View>
                  <Text
                    style={
                      styles.seccionFiltroTitulo
                    }
                  >
                    Precio
                  </Text>

                  <Text
                    style={
                      styles.seccionFiltroDescripcion
                    }
                  >
                    Define un rango de tarifa
                  </Text>
                </View>
              </View>

              <View style={styles.preciosFila}>
                <View
                  style={
                    styles.precioContenedor
                  }
                >
                  <Text
                    style={
                      styles.precioEtiqueta
                    }
                  >
                    Mínimo
                  </Text>

                  <View
                    style={styles.campoPrecio}
                  >
                    <Text
                      style={
                        styles.simboloPrecio
                      }
                    >
                      $
                    </Text>

                    <TextInput
                      style={
                        styles.inputPrecio
                      }
                      value={
                        tarifaMinimaTemporal
                      }
                      onChangeText={(valor) => {
                        setTarifaMinimaTemporal(
                          valor.replace(
                            /[^0-9.,]/g,
                            ''
                          )
                        );
                        setErrorFiltros('');
                      }}
                      placeholder="0.00"
                      placeholderTextColor="#98A2B3"
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>

                <View
                  style={styles.precioSeparador}
                >
                  <Text
                    style={
                      styles.precioSeparadorTexto
                    }
                  >
                    —
                  </Text>
                </View>

                <View
                  style={
                    styles.precioContenedor
                  }
                >
                  <Text
                    style={
                      styles.precioEtiqueta
                    }
                  >
                    Máximo
                  </Text>

                  <View
                    style={styles.campoPrecio}
                  >
                    <Text
                      style={
                        styles.simboloPrecio
                      }
                    >
                      $
                    </Text>

                    <TextInput
                      style={
                        styles.inputPrecio
                      }
                      value={
                        tarifaMaximaTemporal
                      }
                      onChangeText={(valor) => {
                        setTarifaMaximaTemporal(
                          valor.replace(
                            /[^0-9.,]/g,
                            ''
                          )
                        );
                        setErrorFiltros('');
                      }}
                      placeholder="100.00"
                      placeholderTextColor="#98A2B3"
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.separador} />
              <View
                style={
                  styles.seccionFiltroCabecera
                }
              >
                <View
                  style={
                    styles.seccionFiltroIcono
                  }
                >
                  <Ionicons
                    name="calendar-outline"
                    size={18}
                    color="#2563EB"
                  />
                </View>

                <View>
                  <Text
                    style={
                      styles.seccionFiltroTitulo
                    }
                  >
                    Disponibilidad
                  </Text>

                  <Text
                    style={
                      styles.seccionFiltroDescripcion
                    }
                  >
                    Selecciona el día que
                    necesitas el servicio
                  </Text>
                </View>
              </View>

              <View style={styles.dias}>
                {DIAS_SEMANA.map(
                  (dia) => {
                    const seleccionado =
                      diaTemporal ===
                      dia.valor;

                    return (
                      <Pressable
                        key={dia.valor}
                        style={[
                          styles.dia,
                          seleccionado &&
                            styles.diaSeleccionado,
                        ]}
                        onPress={() =>
                          setDiaTemporal(
                            seleccionado
                              ? null
                              : dia.valor
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.diaTexto,
                            seleccionado &&
                              styles.diaTextoSeleccionado,
                          ]}
                        >
                          {dia.etiqueta}
                        </Text>
                      </Pressable>
                    );
                  }
                )}
              </View>


              {errorFiltros ? (
                <View
                  style={
                    styles.errorFiltros
                  }
                >
                  <Ionicons
                    name="alert-circle-outline"
                    size={18}
                    color="#B42318"
                  />

                  <Text
                    style={
                      styles.errorFiltrosTexto
                    }
                  >
                    {errorFiltros}
                  </Text>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.modalAcciones}>
              <Pressable
                style={
                  styles.botonLimpiarModal
                }
                onPress={
                  limpiarFiltrosTemporales
                }
              >
                <Text
                  style={
                    styles.botonLimpiarModalTexto
                  }
                >
                  Limpiar filtros
                </Text>
              </Pressable>

              <Pressable
                style={
                  styles.botonAplicarModal
                }
                onPress={aplicarFiltros}
              >
                <Ionicons
                  name="checkmark"
                  size={19}
                  color="#FFFFFF"
                />

                <Text
                  style={
                    styles.botonAplicarModalTexto
                  }
                >
                  Aplicar filtros
                </Text>
              </Pressable>
            </View>
          </SafeAreaView>
          {selectorUbicacionVisible ? (
            <EditorCoberturaScreen selectorCliente={{
              modo: 'zonaBusqueda',
              inicial: ubicacionTemporal,
              confirmar: confirmarZonaBusqueda,
              cerrar: cerrarSelectorUbicacion,
            }} />
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tarjetaAsistente: { padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#99F6E4',
    backgroundColor: '#F0FDFA', marginTop: 12, gap: 8 },
  asistenteCabecera: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  asistenteIcono: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#CCFBF1',
    alignItems: 'center', justifyContent: 'center' },
  asistenteInformacion: { flex: 1 },
  asistenteTitulo: { fontSize: 16, fontWeight: '700', color: '#101828' },
  asistenteDescripcion: { marginTop: 2, fontSize: 13, lineHeight: 18, color: '#475467' },
  asistentePie: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    justifyContent: 'space-between', gap: 8 },
  asistenteMedios: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  asistenteMediosTexto: { fontSize: 12, color: '#0F766E' },
  asistenteAccion: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: '#0F766E' },
  asistenteAccionPulsada: { backgroundColor: '#115E59' },
  asistenteAccionTexto: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  buscarFoto: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8,
    backgroundColor: '#F0FDFA', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  buscarFotoTexto: { color: '#0F766E', fontWeight: '700' },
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
    fontSize: 12,
    color: '#667085',
  },
  botonFiltroEncabezado: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F2F4F7',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  botonFiltroEncabezadoActivo: {
    backgroundColor: '#2563EB',
  },
  contadorFiltros: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#0D9488',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contadorFiltrosTexto: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  scroll: {
    flex: 1,
  },
  contenido: {
    padding: 18,
    paddingBottom: 40,
  },
  buscador: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputBusqueda: {
    flex: 1,
    marginHorizontal: 9,
    fontSize: 15,
    color: '#101828',
  },
  filtrosDescripcion: {
    marginTop: 3,
    maxWidth: 220,
    fontSize: 12,
    lineHeight: 17,
    color: '#667085',
  },
  filtrosAplicados: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  limpiarFiltrosCompacto: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  limpiarTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  chipsActivos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chipActivo: {
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#F0FDFA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chipActivoTexto: {
    maxWidth: 230,
    fontSize: 12,
    fontWeight: '600',
    color: '#0F766E',
  },
  selectorVista: { flexDirection: 'row', gap: 4, marginTop: 12, padding: 4,
    borderRadius: 12, backgroundColor: '#EEF3F4' },
  opcionVista: { flex: 1, minHeight: 34, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 6, borderRadius: 9 },
  opcionVistaActiva: { backgroundColor: '#FFFFFF' },
  textoVista: { color: '#475467', fontSize: 13, fontWeight: '600' },
  textoVistaActivo: { color: '#0F766E', fontWeight: '700' },
  resultadosMapa: { marginTop: 10, gap: 8 },
  resultadosCabecera: {
    marginTop: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resultadosTitulo: {
    fontSize: 17,
    fontWeight: '700',
    color: '#101828',
  },
  resultadosCantidad: {
    minWidth: 29,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#F2F4F7',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: '#475467',
  },
  cargando: {
    paddingVertical: 65,
    alignItems: 'center',
  },
  cargandoTexto: {
    marginTop: 13,
    fontSize: 14,
    color: '#667085',
  },
  estadoContenedor: {
    paddingHorizontal: 22,
    paddingVertical: 55,
    alignItems: 'center',
  },
  estadoTitulo: {
    marginTop: 15,
    fontSize: 17,
    fontWeight: '700',
    color: '#101828',
    textAlign: 'center',
  },
  estadoTexto: {
    marginTop: 7,
    fontSize: 13,
    lineHeight: 20,
    color: '#667085',
    textAlign: 'center',
  },
  botonReintentar: {
    marginTop: 19,
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderRadius: 11,
    backgroundColor: '#2563EB',
  },
  botonReintentarTexto: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  botonSecundario: {
    marginTop: 18,
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderRadius: 11,
    backgroundColor: '#EFF6FF',
  },
  botonSecundarioTexto: {
    color: '#2563EB',
    fontSize: 13,
    fontWeight: '700',
  },
  tarjeta: {
    marginBottom: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EAECF0',
    backgroundColor: '#FFFFFF',
  },
  tarjetaSuperior: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconoServicio: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tarjetaInformacion: {
    flex: 1,
    marginHorizontal: 12,
  },
  servicioTitulo: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '700',
    color: '#101828',
  },
  categoriaFila: {
    marginTop: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  categoriaNombre: {
    flex: 1,
    fontSize: 12,
    color: '#667085',
  },
  trabajadorFila: {
    marginTop: 15,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: '#F2F4F7',
    flexDirection: 'row',
    alignItems: 'center',
  },
  trabajadorFoto: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F2F4F7',
  },
  trabajadorFotoVacia: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trabajadorDatos: {
    flex: 1,
    marginLeft: 10,
  },
  trabajadorEtiqueta: {
    fontSize: 10,
    color: '#98A2B3',
  },
  trabajadorNombre: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: '700',
    color: '#344054',
  },
  trabajadorOficio: {
    maxWidth: 120,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    fontSize: 10,
    fontWeight: '600',
    color: '#667085',
  },
  servicioDescripcion: {
    marginTop: 14,
    fontSize: 13,
    lineHeight: 20,
    color: '#475467',
  },
  tarjetaInferior: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  tarifaEtiqueta: {
    fontSize: 10,
    color: '#98A2B3',
  },
  tarifa: {
    marginTop: 3,
    fontSize: 15,
    fontWeight: '800',
    color: '#0D9488',
  },
  verDetalle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  verDetalleTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  modalFondo: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(16, 24, 40, 0.45)',
  },
  editorUbicacionFiltro: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  panelFiltrosOculto: { display: 'none' },
  datosUbicacionFiltro: { flex: 1 },
  tarjetaZonaBusqueda: { paddingVertical: 8, gap: 8 },
  controlDistancia: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalFondoCerrar: {
    flex: 1,
  },
  modalContenedor: {
    height: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  modalIndicador: {
    alignSelf: 'center',
    width: 42,
    height: 5,
    marginTop: 9,
    borderRadius: 3,
    backgroundColor: '#D0D5DD',
  },
  modalEncabezado: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#EAECF0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitulo: {
    fontSize: 19,
    fontWeight: '800',
    color: '#101828',
  },
  modalSubtitulo: {
    marginTop: 3,
    fontSize: 12,
    color: '#667085',
  },
  modalCerrar: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#F2F4F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flex: 1,
  },
  modalContenido: {
    padding: 18,
    paddingBottom: 35,
  },
  seccionFiltroCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 13,
  },
  seccionFiltroIcono: {
    width: 38,
    height: 38,
    marginRight: 10,
    borderRadius: 11,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seccionFiltroTitulo: {
    fontSize: 15,
    fontWeight: '700',
    color: '#101828',
  },
  seccionFiltroDescripcion: {
    marginTop: 2,
    fontSize: 11,
    color: '#667085',
  },
  opcionesHorizontales: {
    gap: 8,
    paddingRight: 15,
  },
  opcionFiltro: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    backgroundColor: '#FFFFFF',
  },
  opcionFiltroSeleccionada: {
    borderColor: '#0D9488',
    backgroundColor: '#F0FDFA',
  },
  opcionFiltroTexto: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475467',
  },
  opcionFiltroTextoSeleccionado: {
    color: '#0F766E',
    fontWeight: '700',
  },
  separador: {
    height: 1,
    marginVertical: 22,
    backgroundColor: '#EAECF0',
  },
  campoFiltro: {
    minHeight: 50,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
  },
  campoFiltroSeleccionado: {
    borderColor: '#5EEAD4',
    backgroundColor: '#F0FDFA',
  },
  dias: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dia: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    backgroundColor: '#FFFFFF',
  },
  diaSeleccionado: {
    borderColor: '#0D9488',
    backgroundColor: '#F0FDFA',
  },
  diaTexto: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475467',
  },
  diaTextoSeleccionado: {
    fontWeight: '700',
    color: '#0F766E',
  },
  preciosFila: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  precioContenedor: {
    flex: 1,
  },
  precioEtiqueta: {
    marginBottom: 7,
    fontSize: 11,
    fontWeight: '600',
    color: '#475467',
  },
  campoPrecio: {
    height: 50,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
  },
  simboloPrecio: {
    fontSize: 15,
    fontWeight: '700',
    color: '#667085',
  },
  inputPrecio: {
    flex: 1,
    marginLeft: 6,
    fontSize: 14,
    color: '#101828',
  },
  precioSeparador: {
    width: 28,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  precioSeparadorTexto: {
    fontSize: 17,
    color: '#98A2B3',
  },
  errorFiltros: {
    marginTop: 14,
    padding: 11,
    borderRadius: 10,
    backgroundColor: '#FEF3F2',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  errorFiltrosTexto: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#B42318',
  },
  modalAcciones: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: '#EAECF0',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    gap: 10,
  },
  botonLimpiarModal: {
    flex: 1,
    minHeight: 49,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonLimpiarModalTexto: {
    fontSize: 13,
    fontWeight: '700',
    color: '#344054',
  },
  botonAplicarModal: {
    flex: 1.35,
    minHeight: 49,
    borderRadius: 13,
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  botonAplicarModalTexto: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
