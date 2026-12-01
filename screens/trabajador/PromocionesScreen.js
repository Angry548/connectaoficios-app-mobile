import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import PaginationControls from '../../components/PaginationControls';
import { useLocalPagination } from '../../hooks/usePagination';
import promocionService from '../../services/promocionService';
import { servicioService } from '../../services/servicioService';
import { mensajeError } from '../../services/mensajesError';

const ESTADOS = [
  'TODAS',
  'PENDIENTE',
  'ACTIVA',
  'FINALIZADA',
  'CANCELADA',
];

const obtenerNombreEstado = (estado) => {
  if (!estado) {
    return 'Sin estado';
  }

  return estado
    .toString()
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(
      /\b\w/g,
      (letra) => letra.toUpperCase()
    );
};

const formatearFecha = (fecha) => {
  if (!fecha) {
    return 'Pendiente';
  }

  const valor = new Date(fecha);

  if (Number.isNaN(valor.getTime())) {
    return fecha;
  }

  return valor.toLocaleDateString('es-SV', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const obtenerTituloServicio = (servicioId, servicios) => {
  const titulo = servicios[servicioId];

  return titulo || `Servicio #${servicioId}`;
};

const obtenerColorEstado = (estado) => {
  switch (estado) {
    case 'ACTIVA':
      return {
        fondo: '#ECFDF3',
        texto: '#027A48',
      };

    case 'PENDIENTE':
      return {
        fondo: '#FFFAEB',
        texto: '#B54708',
      };

    case 'FINALIZADA':
      return {
        fondo: '#F2F4F7',
        texto: '#475467',
      };

    case 'CANCELADA':
      return {
        fondo: '#FEF3F2',
        texto: '#B42318',
      };

    default:
      return {
        fondo: '#F2F4F7',
        texto: '#475467',
      };
  }
};

export default function PromocionesScreen({ navigation, route }) {
  const [promociones, setPromociones] = useState([]);
  const [serviciosPromociones, setServiciosPromociones] = useState({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [avisoDetalles, setAvisoDetalles] = useState('');
  const [busquedaPromociones, setBusquedaPromociones] = useState('');
  const [estadoSeleccionado, setEstadoSeleccionado] = useState('TODAS');
  const secuencia = useRef(0);
  const titulos = useRef({});
  const nueva = route.params?.promocionCreada;
  const porEstado = estadoSeleccionado === 'TODAS'
    ? promociones : promociones.filter(p => p.estado === estadoSeleccionado);
  const paginacion = useLocalPagination(porEstado, estadoSeleccionado);

  const cargarDatos = useCallback(async () => {
    const solicitud = ++secuencia.current;
    setCargando(true);
    setError('');
    try {
      const lista = await promocionService.obtenerMisPromociones();
      if (solicitud === secuencia.current) {
        setPromociones(lista.sort((a, b) => Number(b.id) - Number(a.id)));
      }
    } catch (err) {
      if (solicitud === secuencia.current) {
        setError(mensajeError(err, 'No se pudieron cargar tus promociones.'));
      }
    } finally {
      if (solicitud === secuencia.current) setCargando(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void cargarDatos();
    return () => { secuencia.current += 1; };
  }, [cargarDatos]));

  useEffect(() => {
    if (!nueva) return;
    if (nueva.servicioTitulo) {
      titulos.current[nueva.servicioId] = nueva.servicioTitulo;
      setServiciosPromociones(anterior => ({ ...anterior, [nueva.servicioId]: nueva.servicioTitulo }));
    }
    setEstadoSeleccionado('TODAS');
    setBusquedaPromociones('');
    paginacion.setPagina(0);
    setPromociones(anterior => anterior.some(item => item.id === nueva.id) ? anterior : [nueva, ...anterior]);
    navigation.setParams({ promocionCreada: undefined });
  }, [nueva, navigation.setParams]);

  const claveServicios = [...new Set(paginacion.items.map(p => p.servicioId).filter(Boolean))].join(',');
  useEffect(() => {
    let vigente = true;
    setAvisoDetalles('');
    const ids = claveServicios.split(',').filter(id => id && !Object.hasOwn(titulos.current, id));
    if (!ids.length) return undefined;
    Promise.allSettled(ids.map(id => servicioService.obtenerPorId(Number(id)))).then(detalles => {
      if (!vigente) return;
      const nuevos = {};
      detalles.forEach((resultado, i) => {
        if (resultado.status === 'fulfilled') nuevos[ids[i]] = resultado.value.titulo;
      });
      Object.assign(titulos.current, nuevos);
      setServiciosPromociones(anterior => ({ ...anterior, ...nuevos }));
      if (detalles.some(resultado => resultado.status === 'rejected')) {
        setAvisoDetalles('No se pudieron cargar los detalles de algunos servicios promocionados.');
      }
    });
    return () => { vigente = false; };
  }, [claveServicios]);

  const abrirCreacion = () => navigation.navigate('CrearPromocion');
  const texto = busquedaPromociones.trim().toLowerCase();
  const promocionesFiltradas = paginacion.items.filter(promocion => !texto || [
    promocion.planNombre,
    promocion.estado,
    promocion.servicioId,
    obtenerTituloServicio(promocion.servicioId, serviciosPromociones),
  ].some(valor => String(valor ?? '').toLowerCase().includes(texto)));

  if (cargando && promociones.length === 0) {
    return (
      <SafeAreaView style={styles.contenedor}>
        <View style={styles.centro}>
          <ActivityIndicator size="large" />

          <Text style={styles.textoCarga}>
            Cargando promociones...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.encabezado}>
        <View style={styles.encabezadoPrincipal}>
          <Pressable
            style={styles.botonVolver}
            onPress={() => navigation.goBack()}
          >
            <Ionicons
              name="arrow-back"
              size={23}
              color="#101828"
            />
          </Pressable>

          <View style={styles.encabezadoTexto}>
            <Text style={styles.titulo}>
              Promociones
            </Text>

            <Text style={styles.subtitulo}>
              Promociona tus servicios
            </Text>
          </View>

          <Pressable
            style={styles.botonAgregar}
            accessibilityRole="button"
            onPress={abrirCreacion}
          >
            <Ionicons
              name="add"
              size={19}
              color="#FFFFFF"
            />
            <Text style={styles.botonVacioTexto}>Crear promoción</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="none"
        refreshControl={
          <RefreshControl
            refreshing={cargando}
            onRefresh={cargarDatos}
          />
        }
      >
        <View style={styles.buscadorPrincipal}>
          <Ionicons
            name="search-outline"
            size={20}
            color="#667085"
          />

          <TextInput
            style={styles.inputBuscador}
            value={busquedaPromociones}
            onChangeText={setBusquedaPromociones}
            placeholder="Buscar en esta página..."
            placeholderTextColor="#98A2B3"
          />

          {busquedaPromociones ? (
            <Pressable
              onPress={() =>
                setBusquedaPromociones('')
              }
            >
              <Ionicons
                name="close-circle"
                size={20}
                color="#98A2B3"
              />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtros}
        >
          {ESTADOS.map((estado) => {
            const seleccionado =
              estadoSeleccionado === estado;

            return (
              <Pressable
                key={estado}
                style={[
                  styles.filtro,
                  seleccionado &&
                    styles.filtroSeleccionado,
                ]}
                onPress={() =>
                  setEstadoSeleccionado(estado)
                }
              >
                <Text
                  style={[
                    styles.filtroTexto,
                    seleccionado &&
                      styles.filtroTextoSeleccionado,
                  ]}
                >
                  {estado === 'TODAS'
                    ? 'Todas'
                    : obtenerNombreEstado(estado)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {avisoDetalles ? <Text style={styles.errorTexto} accessibilityRole="alert">{avisoDetalles}</Text> : null}
        {error ? (
          <View style={styles.errorCaja}>
            <Ionicons
              name="alert-circle-outline"
              size={21}
              color="#B42318"
            />

            <View style={styles.flex}>
              <Text style={styles.errorTitulo}>
                No se pudieron cargar tus promociones
              </Text>

              <Text style={styles.errorTexto}>
                {error}
              </Text>
              <Pressable accessibilityRole="button" onPress={cargarDatos}>
                <Text style={styles.verDetalle}>Reintentar</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.seccionTituloFila}>
          <Text style={styles.seccionTitulo}>
            Mis promociones
          </Text>

          <Text style={styles.contador}>
            {paginacion.props.totalItems}
          </Text>
        </View>

        {promocionesFiltradas.length === 0 && !error && !cargando ? (
          <View style={styles.vacio}>
            <View style={styles.vacioIcono}>
              <Ionicons
                name="megaphone-outline"
                size={32}
                color="#667085"
              />
            </View>

            <Text style={styles.vacioTitulo}>
              No hay promociones
            </Text>

            <Text style={styles.vacioTexto}>
              {promociones.length === 0
                ? 'Cuando promociones un servicio aparecerá aquí.'
                : 'No hay promociones que coincidan con los filtros seleccionados.'}
            </Text>

            {promociones.length === 0 ? (
              <Pressable
                style={styles.botonVacio}
                accessibilityRole="button"
                onPress={abrirCreacion}
              >
                <Ionicons
                  name="add"
                  size={19}
                  color="#FFFFFF"
                />

                <Text style={styles.botonVacioTexto}>
                  Crear promoción
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          promocionesFiltradas.map((promocion) => {
            const color = obtenerColorEstado(
              promocion.estado
            );

            return (
              <Pressable
                key={promocion.id}
                style={styles.tarjeta}
                accessibilityRole="button"
                onPress={() => navigation.navigate('DetallePromocion', {
                  promocionId: promocion.id,
                  servicioTitulo: obtenerTituloServicio(promocion.servicioId, serviciosPromociones),
                })}
              >
                <View style={styles.tarjetaSuperior}>
                  <View style={styles.iconoTarjeta}>
                    <Ionicons
                      name="megaphone-outline"
                      size={22}
                      color="#0F766E"
                    />
                  </View>

                  <View style={styles.flex}>
                    <Text style={styles.tarjetaTitulo}>
                      {promocion.planNombre ||
                        `Promoción #${promocion.id}`}
                    </Text>

                    <Text style={styles.tarjetaSubtitulo}>
                      {obtenerTituloServicio(promocion.servicioId, serviciosPromociones)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.estado,
                      {
                        backgroundColor:
                          color.fondo,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.estadoTexto,
                        {
                          color: color.texto,
                        },
                      ]}
                    >
                      {obtenerNombreEstado(
                        promocion.estado
                      )}
                    </Text>
                  </View>
                </View>

                <View style={styles.tarjetaDatos}>
                  <View style={styles.datoFila}>
                    <Ionicons
                      name="calendar-outline"
                      size={18}
                      color="#667085"
                    />

                    <Text style={styles.datoTexto}>
                      Creada:{' '}
                      {formatearFecha(
                        promocion.fechaCreacion
                      )}
                    </Text>
                  </View>

                  {promocion.fechaInicio ? (
                    <View style={styles.datoFila}>
                      <Ionicons
                        name="play-circle-outline"
                        size={18}
                        color="#667085"
                      />

                      <Text style={styles.datoTexto}>
                        Inicio:{' '}
                        {formatearFecha(
                          promocion.fechaInicio
                        )}
                      </Text>
                    </View>
                  ) : null}

                  {promocion.fechaFin ? (
                    <View style={styles.datoFila}>
                      <Ionicons
                        name="time-outline"
                        size={18}
                        color="#667085"
                      />

                      <Text style={styles.datoTexto}>
                        Fin:{' '}
                        {formatearFecha(
                          promocion.fechaFin
                        )}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.tarjetaPie}>
                  <Text style={styles.verDetalle}>
                    {promocion.estado === 'PENDIENTE' ? 'Ver detalle y pago' : 'Ver detalle'}
                  </Text>

                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color="#0F766E"
                  />
                </View>
              </Pressable>
            );
          })
        )}
        {!cargando && !error ? <PaginationControls {...paginacion.props} notice={busquedaPromociones.trim() ? 'La búsqueda se aplica a los registros de esta página.' : null} loading={cargando} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  encabezado: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EAECF0',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  encabezadoPrincipal: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  botonVolver: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#F2F4F7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  encabezadoTexto: {
    flex: 1,
  },
  titulo: {
    fontSize: 22,
    fontWeight: '700',
    color: '#101828',
  },
  subtitulo: {
    fontSize: 13,
    color: '#667085',
    marginTop: 2,
  },
  botonAgregar: {
    minHeight: 42,
    paddingHorizontal: 9,
    flexDirection: 'row',
    gap: 3,
    borderRadius: 13,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  contenido: {
    padding: 20,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoCarga: {
    marginTop: 12,
    fontSize: 14,
    color: '#667085',
  },
  flex: {
    flex: 1,
  },
  buscadorPrincipal: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    marginBottom: 12,
  },
  inputBuscador: {
    flex: 1,
    color: '#101828',
    fontSize: 15,
    paddingHorizontal: 9,
    paddingVertical: 11,
  },
  filtros: {
    gap: 8,
    paddingBottom: 18,
  },
  filtro: {
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  filtroSeleccionado: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  filtroTexto: {
    color: '#475467',
    fontSize: 13,
    fontWeight: '600',
  },
  filtroTextoSeleccionado: {
    color: '#0F766E',
  },
  errorCaja: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#FEF3F2',
    borderWidth: 1,
    borderColor: '#FECDCA',
    borderRadius: 13,
    padding: 13,
    marginBottom: 16,
  },
  errorTitulo: {
    color: '#B42318',
    fontWeight: '700',
    fontSize: 13,
    marginBottom: 2,
  },
  errorTexto: {
    flex: 1,
    color: '#B42318',
    fontSize: 12,
    lineHeight: 18,
  },
  seccionTituloFila: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  seccionTitulo: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#101828',
  },
  contador: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    color: '#0F766E',
    textAlign: 'center',
    lineHeight: 28,
    fontSize: 12,
    fontWeight: '700',
  },
  tarjeta: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAECF0',
    borderRadius: 18,
    padding: 12,
    marginBottom: 10,
  },
  tarjetaSuperior: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconoTarjeta: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  tarjetaTitulo: {
    fontSize: 15,
    fontWeight: '700',
    color: '#101828',
    paddingRight: 6,
  },
  tarjetaSubtitulo: {
    fontSize: 12,
    color: '#667085',
    marginTop: 4,
  },
  estado: {
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  estadoTexto: {
    fontSize: 10,
    fontWeight: '700',
  },
  tarjetaDatos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
    gap: 8,
  },
  datoFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  datoTexto: {
    color: '#475467',
    fontSize: 13,
  },
  tarjetaPie: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: '#F2F4F7',
    marginTop: 9,
    paddingTop: 8,
  },
  verDetalle: {
    color: '#0F766E',
    fontWeight: '600',
    fontSize: 13,
  },
  vacio: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAECF0',
    borderRadius: 18,
    paddingHorizontal: 22,
    paddingVertical: 30,
    alignItems: 'center',
  },
  vacioIcono: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#F2F4F7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },
  vacioTitulo: {
    color: '#101828',
    fontWeight: '700',
    fontSize: 16,
  },
  vacioTexto: {
    color: '#667085',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
  },
  botonVacio: {
    marginTop: 16,
    backgroundColor: '#0F766E',
    borderRadius: 12,
    minHeight: 44,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  botonVacioTexto: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
