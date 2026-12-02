import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StackActions, usePreventRemove } from '@react-navigation/native';
import promocionService from '../../services/promocionService';
import transaccionPagoService from '../../services/transaccionPagoService';
import { mensajeError } from '../../services/mensajesError';
import DesglosePromocion, { nombresMetodosSimulados } from './DesglosePromocion';

const metodos = [
  { id: 'STRIPE_SIMULADO', icono: 'card-outline', detalle: 'Tarjeta de demostración · •••• 4242' },
  { id: 'TIGO_MONEY_SIMULADO', icono: 'wallet-outline', detalle: 'Billetera de demostración · Cuenta demo' },
];

function usarConsulta(cargar, id) {
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState({ cargando: true, datos: null, error: '' });
  useEffect(() => {
    const controller = new AbortController();
    setEstado({ cargando: true, datos: null, error: '' });
    cargar(id, { signal: controller.signal })
      .then(datos => {
        if (!controller.signal.aborted) setEstado({ cargando: false, datos, error: '' });
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setEstado({ cargando: false, datos: null, error: mensajeError(error, 'No se pudo cargar la información del pago.') });
        }
      });
    return () => controller.abort();
  }, [cargar, id, intento]);
  return { ...estado, reintentar: () => setIntento(valor => valor + 1) };
}

function Pantalla({ titulo, navigation, busy = false, children }) {
  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.encabezado}>
        <Pressable accessibilityRole="button" accessibilityLabel="Regresar" disabled={busy}
          style={styles.volver} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={23} color="#101828" />
        </Pressable>
        <Text style={styles.titulo}>{titulo}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.contenido}>{children}</ScrollView>
    </SafeAreaView>
  );
}

function Boton({ etiqueta, onPress, disabled, busy }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled || busy) }}
      disabled={disabled || busy} onPress={onPress}
      style={[styles.boton, (disabled || busy) && styles.deshabilitado]}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.botonTexto}>{etiqueta}</Text>}
    </Pressable>
  );
}

function EstadoConsulta({ consulta }) {
  if (consulta.cargando) return <ActivityIndicator color="#0D9488" />;
  if (!consulta.error) return null;
  return (
    <View style={styles.tarjeta}>
      <Text accessibilityRole="alert" style={styles.error}>{consulta.error}</Text>
      <Boton etiqueta="Reintentar" onPress={consulta.reintentar} />
    </View>
  );
}

export default function PagoPromocionScreen({ route, navigation }) {
  const { promocionId, servicioTitulo } = route.params;
  const consulta = usarConsulta(promocionService.obtenerPorId, promocionId);
  const promocion = consulta.datos;
  const [metodo, setMetodo] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [reciboId, setReciboId] = useState(null);
  const procesandoRef = useRef(false);
  // Mantiene la misma transacción si se pierde la respuesta al confirmar.
  const pendiente = useRef(null);

  usePreventRemove(procesando, () => {});
  useEffect(() => {
    if (reciboId) navigation.replace('ComprobantePromocion', { transaccionId: reciboId });
  }, [reciboId, navigation.replace]);

  const confirmar = async () => {
    if (!metodo || resultado == null || procesandoRef.current || promocion?.total == null) return;
    procesandoRef.current = true;
    setProcesando(true);
    setError('');
    try {
      if (!pendiente.current) pendiente.current = await transaccionPagoService.iniciarSimulado(promocionId);
      const intento = pendiente.current;
      const pago = intento.estado === 'APROBADA' ? intento
        : await transaccionPagoService.procesarPagoSimulado(intento.id, metodo, resultado);
      if (pago.estado === 'APROBADA') {
        setReciboId(pago.id);
      } else if (pago.estado === 'RECHAZADA') {
        pendiente.current = null;
        setResultado(null);
        setError('Pago simulado rechazado. La promoción sigue pendiente y puedes reintentar.');
      }
    } catch (err) {
      setError(mensajeError(err, 'No se pudo confirmar el intento. Intenta nuevamente.'));
    } finally {
      procesandoRef.current = false;
      setProcesando(false);
    }
  };

  return (
    <Pantalla titulo="Pagar promoción" navigation={navigation} busy={procesando}>
      <Text style={styles.aviso}>Simulación académica sin cobros reales. Los métodos son ilustrativos y no tienen conexión con Stripe ni Tigo Money.</Text>
      <EstadoConsulta consulta={consulta} />
      {promocion && (
        <>
          <View style={styles.tarjeta}>
            <Text style={styles.nombre}>{servicioTitulo || `Servicio #${promocion.servicioId}`}</Text>
            <Text style={styles.texto}>{promocion.planNombre}{promocion.duracionAcordadaDias ? ` · ${promocion.duracionAcordadaDias} días` : ''}</Text>
            <DesglosePromocion {...promocion} />
          </View>
          {promocion.estado === 'PENDIENTE' && promocion.total != null ? (
            <>
              <View style={styles.tarjeta}>
                <Text style={styles.nombre}>Método de pago simulado</Text>
                {metodos.map(opcion => (
                  <Pressable key={opcion.id} accessibilityRole="radio" accessibilityState={{ checked: metodo === opcion.id }}
                    disabled={procesando} onPress={() => setMetodo(opcion.id)}
                    style={[styles.opcion, metodo === opcion.id && styles.seleccion]}>
                    <Ionicons name={opcion.icono} size={22} color="#0F766E" />
                    <View style={styles.flex}>
                      <Text style={styles.nombre}>{nombresMetodosSimulados[opcion.id]}</Text>
                      <Text style={styles.texto}>{opcion.detalle}</Text>
                    </View>
                    {metodo === opcion.id && <Ionicons name="checkmark-circle" size={20} color="#0F766E" />}
                  </Pressable>
                ))}
              </View>
              <View style={styles.tarjeta}>
                <Text style={styles.nombre}>Resultado a simular</Text>
                <View style={styles.resultados}>
                  {[true, false].map(valor => (
                    <Pressable key={String(valor)} accessibilityRole="radio"
                      accessibilityState={{ checked: resultado === valor }} disabled={procesando}
                      onPress={() => setResultado(valor)}
                      style={[styles.opcion, resultado === valor && styles.seleccion]}>
                      <Text style={styles.nombre}>{valor ? 'Aprobado' : 'Rechazado'}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Boton etiqueta="Confirmar pago simulado" onPress={confirmar}
                busy={procesando} disabled={!metodo || resultado == null || Boolean(reciboId)} />
            </>
          ) : (
            <Text style={styles.texto}>{promocion.total == null
              ? 'Esta promoción anterior no conserva un importe acordado para la simulación.'
              : 'La promoción ya no está pendiente de pago. Consulta el detalle para ver sus transacciones.'}</Text>
          )}
        </>
      )}
    </Pantalla>
  );
}

export function ComprobantePromocionScreen({ route, navigation }) {
  const consulta = usarConsulta(transaccionPagoService.obtenerPorId, route.params.transaccionId);
  const pago = consulta.datos;
  return (
    <Pantalla titulo="Comprobante de demostración" navigation={navigation}>
      <EstadoConsulta consulta={consulta} />
      {pago?.simulada && pago.estado === 'APROBADA' ? (
        <View style={styles.tarjeta}>
          <Ionicons name="checkmark-circle" size={42} color="#0D9488" />
          <Text style={styles.titulo}>Pago simulado aprobado</Text>
          <Text selectable style={styles.texto}>Referencia {pago.referenciaExterna}</Text>
          <Text style={styles.nombre}>{pago.servicioTitulo}</Text>
          <Text style={styles.texto}>{pago.planNombre}</Text>
          <Text style={styles.texto}>{nombresMetodosSimulados[pago.metodoSimulado]}</Text>
          <Text style={styles.texto}>{new Date(pago.fecha).toLocaleString('es-SV')}</Text>
          <DesglosePromocion {...pago} total={pago.monto} />
          <Text style={styles.aviso}>Comprobante de demostración sin validez fiscal ni bancaria.</Text>
        </View>
      ) : pago && <Text style={styles.texto}>El intento no tiene un comprobante de pago simulado aprobado.</Text>}
      <Boton etiqueta="Volver a mis promociones" onPress={() => navigation.dispatch(StackActions.popTo('Promociones'))} />
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: '#F8FAFC' },
  encabezado: { backgroundColor: '#FFFFFF', padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderColor: '#EAECF0' },
  volver: { padding: 8, backgroundColor: '#F2F4F7', borderRadius: 12 },
  titulo: { color: '#101828', fontSize: 20, fontWeight: '700', flexShrink: 1 },
  contenido: { gap: 12, padding: 16, paddingBottom: 32 },
  tarjeta: { borderRadius: 16, borderWidth: 1, borderColor: '#EAECF0', backgroundColor: '#FFFFFF', padding: 14, gap: 9 },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1, borderColor: '#EAECF0', padding: 10 },
  seleccion: { backgroundColor: '#F0FDFA', borderColor: '#0D9488' },
  nombre: { color: '#101828', fontWeight: '700', fontSize: 15 },
  texto: { color: '#475467' },
  flex: { flex: 1 },
  resultados: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  aviso: { backgroundColor: '#F0FDFA', color: '#115E59', borderRadius: 12, padding: 12, lineHeight: 19 },
  error: { color: '#B42318' },
  boton: { backgroundColor: '#0F766E', borderRadius: 12, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  deshabilitado: { opacity: 0.5 },
  botonTexto: { color: '#FFFFFF', fontWeight: '700' },
});
