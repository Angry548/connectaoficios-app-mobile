import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StackActions, usePreventRemove } from '@react-navigation/native';
import PaginationControls from '../../components/PaginationControls';
import { usePagination } from '../../hooks/usePagination';
import { mensajeError } from '../../services/mensajesError';
import { PAGE_SIZE } from '../../services/paginacion';
import planPromocionService from '../../services/planPromocionService';
import promocionService from '../../services/promocionService';
import { servicioService } from '../../services/servicioService';
import DesglosePromocion from './DesglosePromocion';

const idValido = id => Number.isSafeInteger(Number(id)) && Number(id) > 0;
const planValido = plan => plan?.activo === true && idValido(plan.id)
  && Number.isInteger(plan.duracionDias) && plan.duracionDias > 0
  && Number.isFinite(plan.precio) && plan.precio > 0
  && plan.total != null && plan.importeComision != null && plan.porcentajeComision != null;
const precio = valor => `$${Number(valor).toFixed(2)} USD`;

function Opcion({ titulo, detalle, icono, seleccionada, disabled, onPress }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: seleccionada, disabled }}
      disabled={disabled} onPress={onPress} style={[styles.opcion, seleccionada && styles.opcionActiva]}>
      <Ionicons name={icono} size={21} color="#0D9488" />
      <View style={styles.flex}>
        <Text style={styles.nombre}>{titulo}</Text>
        {detalle && <Text style={styles.secundario}>{detalle}</Text>}
      </View>
      {seleccionada && <Ionicons name="checkmark-circle" size={21} color="#0D9488" />}
    </Pressable>
  );
}

function EstadoCarga({ estado, reintentar, vacio }) {
  if (estado.cargando) return <ActivityIndicator color="#0D9488" />;
  if (estado.error) return (
    <View>
      <Text accessibilityRole="alert" style={styles.error}>{estado.error}</Text>
      <Pressable accessibilityRole="button" onPress={reintentar}>
        <Text style={styles.enlace}>Reintentar</Text>
      </Pressable>
    </View>
  );
  return vacio ? <Text style={styles.secundario}>{vacio}</Text> : null;
}

export default function CrearPromocionScreen({ navigation }) {
  const perfilId = useRef(null);
  const [servicios, setServicios] = useState({ cargando: true, error: '', items: [] });
  const [planes, setPlanes] = useState({ cargando: true, error: '', items: [] });
  const [servicio, setServicio] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [reintentoServicios, setReintentoServicios] = useState(0);
  const [reintentoPlanes, setReintentoPlanes] = useState(0);
  const [procesando, setProcesando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState('');
  const [promocionCreada, setPromocionCreada] = useState(null);
  const enviando = useRef(false);
  const serviciosPagina = usePagination();
  const planesPagina = usePagination(busqueda.trim());
  const textoPlan = busqueda.trim();

  usePreventRemove(procesando, () => {});

  useEffect(() => {
    if (promocionCreada) {
      navigation.dispatch(StackActions.popTo('Promociones', { promocionCreada }, { merge: true }));
    }
  }, [promocionCreada, navigation.dispatch]);

  useEffect(() => {
    let vigente = true;
    const cargar = async () => {
      setServicios({ cargando: true, error: '', items: [] });
      try {
        const id = perfilId.current ?? await servicioService.obtenerMiPerfilTrabajadorId();
        if (!vigente) return;
        perfilId.current = id;
        const datos = await servicioService.listarPorTrabajador(id, serviciosPagina.pagina, PAGE_SIZE);
        if (!vigente) return;
        const items = serviciosPagina.registrar(datos).filter(item => item.estado === 'ACTIVO' && idValido(item.id));
        setServicios({ cargando: false, error: '', items });
      } catch (error) {
        if (!vigente) return;
        const texto = error.perfilTrabajadorFaltante
          ? 'Configura tu perfil profesional antes de promocionar un servicio.'
          : mensajeError(error, 'No se pudieron cargar tus servicios.');
        setServicios({ cargando: false, error: texto, items: [] });
      }
    };
    cargar();
    return () => { vigente = false; };
  }, [serviciosPagina.pagina, reintentoServicios]);

  useEffect(() => {
    if (textoPlan.length === 1) {
      setPlanes({ cargando: false, error: '', items: [] });
      return undefined;
    }
    let vigente = true;
    const controller = new AbortController();
    setPlanes({ cargando: true, error: '', items: [] });
    const cargar = async () => {
      try {
        const opciones = { signal: controller.signal };
        const datos = textoPlan
          ? await planPromocionService.buscar(textoPlan, planesPagina.pagina, PAGE_SIZE, opciones)
          : await planPromocionService.obtenerActivos(planesPagina.pagina, PAGE_SIZE, opciones);
        if (!vigente) return;
        const items = planesPagina.registrar({ ...datos.pagina, contenido: datos.planes }).filter(planValido);
        setPlanes({ cargando: false, error: '', items });
      } catch (error) {
        if (!vigente) return;
        setPlanes({ cargando: false, error: mensajeError(error, 'No se pudieron cargar los planes.'), items: [] });
      }
    };
    const temporizador = setTimeout(cargar, textoPlan ? 350 : 0);
    return () => {
      vigente = false;
      clearTimeout(temporizador);
      controller.abort();
    };
  }, [textoPlan, planesPagina.pagina, reintentoPlanes]);

  const servicioValido = servicio?.estado === 'ACTIVO' && idValido(servicio.id);
  const faltante = !servicioValido ? 'Selecciona un servicio activo.'
    : !planValido(plan) ? 'Selecciona un plan de promoción.' : '';
  const solicitar = async () => {
    if (faltante || enviando.current) return;
    enviando.current = true;
    setProcesando(true);
    setErrorEnvio('');
    try {
      const creada = await promocionService.crear(servicio.id, plan.id);
      setPromocionCreada({ ...creada, servicioTitulo: servicio.titulo });
    } catch (error) {
      enviando.current = false;
      setErrorEnvio(mensajeError(error, 'No se pudo registrar la promoción. Intenta nuevamente.'));
    } finally {
      setProcesando(false);
    }
  };

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.encabezado}>
        <Pressable accessibilityLabel="Regresar" accessibilityRole="button" style={styles.volver}
          disabled={procesando} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={23} color="#101828" />
        </Pressable>
        <Text style={styles.titulo}>Crear promoción</Text>
      </View>
      <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <View style={styles.tarjeta}>
          <Text style={styles.seccion}>Servicio</Text>
          <EstadoCarga estado={servicios} reintentar={() => setReintentoServicios(i => i + 1)}
            vacio={!servicios.items.length && 'No hay servicios activos en esta página.'} />
          {servicios.items.map(item => (
            <Opcion key={item.id} titulo={item.titulo} icono="briefcase-outline" seleccionada={item.id === servicio?.id}
              disabled={procesando} onPress={() => { setServicio(item); setErrorEnvio(''); }} />
          ))}
          {!servicios.error && serviciosPagina.props.totalPages > 1 && (
            <PaginationControls {...serviciosPagina.props} loading={servicios.cargando || procesando} />
          )}
        </View>

        <View style={styles.tarjeta}>
          <Text style={styles.seccion}>Plan de promoción</Text>
          <View style={styles.buscador}>
            <Ionicons name="search-outline" size={20} color="#667085" />
            <TextInput style={styles.input} placeholder="Buscar plan..." placeholderTextColor="#667085"
              value={busqueda} onChangeText={setBusqueda} editable={!procesando} />
          </View>
          <EstadoCarga estado={planes} reintentar={() => setReintentoPlanes(i => i + 1)}
            vacio={!planes.items.length && (textoPlan.length === 1
              ? 'Escribe al menos dos caracteres para buscar.' : 'No hay planes disponibles.')} />
          {planes.items.map(item => (
            <Opcion key={item.id} titulo={item.nombre} detalle={`${item.duracionDias} días · ${precio(item.total)}`}
              icono="rocket-outline" seleccionada={item.id === plan?.id} disabled={procesando}
              onPress={() => { setPlan(item); setErrorEnvio(''); }} />
          ))}
          {!planes.error && textoPlan.length !== 1 && planesPagina.props.totalPages > 1 && (
            <PaginationControls {...planesPagina.props} loading={planes.cargando || procesando} />
          )}
        </View>

        {!faltante && (
          <View style={styles.tarjeta}>
            <Text style={styles.seccion}>Resumen</Text>
            <Text style={styles.nombre}>{servicio.titulo}</Text>
            <Text style={styles.secundario}>{plan.nombre} · {plan.duracionDias} días</Text>
            <DesglosePromocion precioBase={plan.precio} porcentajeComision={plan.porcentajeComision}
              importeComision={plan.importeComision} total={plan.total} />
          </View>
        )}
        {faltante ? <Text style={styles.secundario}>{faltante}</Text> : null}
        {errorEnvio ? <Text accessibilityRole="alert" style={styles.error}>{errorEnvio}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(faltante) || procesando }}
          style={[styles.boton, (faltante || procesando) && styles.deshabilitado]}
          disabled={Boolean(faltante) || procesando} onPress={solicitar}>
          {procesando ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.botonTexto}>Solicitar promoción</Text>}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: '#F8FAFC' },
  encabezado: { backgroundColor: '#FFFFFF', padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderColor: '#EAECF0' },
  volver: { padding: 8, backgroundColor: '#F2F4F7', borderRadius: 12 },
  titulo: { fontSize: 22, fontWeight: '700', color: '#101828' },
  contenido: { padding: 16, gap: 12, paddingBottom: 32 },
  tarjeta: { padding: 14, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#EAECF0', gap: 8 },
  seccion: { fontSize: 16, fontWeight: '700', color: '#101828' },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#EAECF0' },
  opcionActiva: { borderColor: '#0D9488', backgroundColor: '#F0FDFA' },
  flex: { flex: 1 },
  nombre: { color: '#344054', fontWeight: '600' },
  secundario: { color: '#475467', fontSize: 13 },
  buscador: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 10 },
  input: { flex: 1, minHeight: 42, color: '#101828' },
  error: { color: '#B42318' },
  enlace: { color: '#0F766E', fontWeight: '700', paddingVertical: 8 },
  boton: { minHeight: 46, borderRadius: 12, backgroundColor: '#0F766E', alignItems: 'center', justifyContent: 'center' },
  deshabilitado: { opacity: 0.5 },
  botonTexto: { color: '#FFFFFF', fontWeight: '700' },
});
