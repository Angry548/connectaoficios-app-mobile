import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { documentoMapa } from './mapaCoberturaLeaflet';

const FUENTE = { html: documentoMapa, baseUrl: 'about:blank' };
const ATRIBUCION = 'https://www.openstreetmap.org/copyright';
const esDocumentoLocal = (url) => url === 'about:blank' || url === '';
// En AndroidX WebKit, un documento local tiene un origen opaco serializado como "null".
const esOrigenLocal = (url) => esDocumentoLocal(url) || url === 'null';
const esPuntoValido = (punto) => punto !== null && typeof punto === 'object' &&
  Number.isFinite(punto.latitude) && Math.abs(punto.latitude) <= 90 &&
  Number.isFinite(punto.longitude) && Math.abs(punto.longitude) <= 180;

export default function MapaCobertura({ punto, radio, ajuste, onCentro, onInteractuar, style, soloPunto = false }) {
  const mapa = useRef(null);
  const [intento, setIntento] = useState(0);
  const [listo, setListo] = useState(false);
  const [estado, setEstado] = useState('cargando');
  const soltar = useRef(onInteractuar);
  soltar.current = onInteractuar;

  useEffect(() => {
    if (estado !== 'cargando') return;
    const espera = setTimeout(() => setEstado('error'), 12000);
    return () => clearTimeout(espera);
  }, [estado, intento]);

  useEffect(() => () => soltar.current(false), []);

  useEffect(() => {
    if (!listo || !Number.isInteger(radio) || radio < 5 || radio > 50 || !Number.isInteger(ajuste)) return;
    const centro = esPuntoValido(punto) ? { latitude: punto.latitude, longitude: punto.longitude } : null;
    const datos = JSON.stringify({ punto: centro, radio, ajuste, soloPunto });
    mapa.current?.injectJavaScript(
      'window.actualizarCobertura?.(' + datos + '); window.iniciarTeselas?.(); true;',
    );
  }, [listo, punto, radio, ajuste, soloPunto]);

  const recibir = ({ nativeEvent }) => {
    if (!esOrigenLocal(nativeEvent.url) || typeof nativeEvent.data !== 'string' || nativeEvent.data.length > 300) return;
    let mensaje;
    try { mensaje = JSON.parse(nativeEvent.data); } catch { return; }
    if (!mensaje || mensaje.version !== 1) return;
    const campos = Object.keys(mensaje).length;
    if (mensaje.tipo === 'listo' && campos === 2) setListo(true);
    if (mensaje.tipo === 'fallo' && campos === 2) marcarError();
    if (mensaje.tipo === 'teselas' && campos === 3 && ['listas', 'error'].includes(mensaje.estado)) {
      setEstado(mensaje.estado);
    }
    if (listo && mensaje.tipo === 'centro' && campos === 4 && esPuntoValido(mensaje)) {
      onCentro({ latitude: mensaje.latitude, longitude: mensaje.longitude });
    }
  };

  const marcarError = () => {
    setEstado('error');
    onInteractuar(false);
  };

  const reintentar = () => {
    setListo(false);
    setEstado('cargando');
    setIntento((anterior) => anterior + 1);
  };

  return <View style={[styles.contenedor, style]}>
    <WebView key={intento} ref={mapa} source={FUENTE} style={styles.mapa} containerStyle={styles.mapa}
      accessibilityLabel="Mapa interactivo de cobertura"
      applicationNameForUserAgent="ConnectaOficios/1.0"
      cacheEnabled cacheMode="LOAD_DEFAULT" forceDarkOn={false}
      javaScriptEnabled domStorageEnabled={false} thirdPartyCookiesEnabled={false}
      allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
      mixedContentMode="never" setSupportMultipleWindows={false} javaScriptCanOpenWindowsAutomatically={false}
      scrollEnabled={false} nestedScrollEnabled overScrollMode="never"
      originWhitelist={['*']}
      // Filtramos todas las navegaciones aquí. La lista de orígenes de WebView puede abrir URLs externas por su cuenta.
      onShouldStartLoadWithRequest={({ url }) => esDocumentoLocal(url)}
      onMessage={recibir} onError={marcarError} onRenderProcessGone={marcarError}
      onTouchStart={() => onInteractuar(true)} onTouchEnd={() => onInteractuar(false)}
      onTouchCancel={() => onInteractuar(false)} />
    <Pressable accessibilityRole="link" style={styles.atribucion}
      onPress={() => Linking.openURL(ATRIBUCION).catch(() => {})}>
      <Text style={styles.enlace}>© OpenStreetMap contributors</Text>
    </Pressable>
    {estado === 'cargando' ? <Text pointerEvents="none" style={styles.aviso}>Cargando mapa…</Text> : null}
    {estado === 'error' ? <View style={styles.aviso}>
      <Text accessibilityRole="alert" style={styles.texto}>No se pudo cargar el mapa. Usa GPS o elige «Buscar localidad».</Text>
      <Pressable accessibilityRole="button" onPress={reintentar}><Text style={styles.enlace}>Reintentar mapa</Text></Pressable>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  contenedor: { height: 320, overflow: 'hidden', borderRadius: 16, backgroundColor: '#E2E8F0', marginBottom: 12 },
  mapa: { flex: 1, backgroundColor: '#E2E8F0' },
  atribucion: { position: 'absolute', right: 0, bottom: 0, backgroundColor: '#FFFFFFF2', padding: 5 },
  aviso: { position: 'absolute', left: 12, right: 12, bottom: 34, padding: 10,
    borderRadius: 10, backgroundColor: '#FFFFFF', color: '#344054' },
  enlace: { color: '#1D4ED8', fontSize: 12, fontWeight: '600' },
  texto: { color: '#344054', marginBottom: 6 },
});
