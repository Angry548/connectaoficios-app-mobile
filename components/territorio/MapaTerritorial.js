import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import departamentos from '../../assets/territorios/departamentos.geo.json';
import { documentoMapaTerritorial, nivelesCalor, nivelesTerritorio } from './documentoMapaTerritorial';

const fuente = { html: documentoMapaTerritorial, baseUrl: 'about:blank' };
const urlFuente = 'https://data.humdata.org/dataset/cod-ab-slv';
const urlOpenStreetMap = 'https://www.openstreetmap.org/copyright';
const esDocumentoLocal = (url) => url === 'about:blank' || url === '';
const esOrigenLocal = (url) => esDocumentoLocal(url) || url === 'null';

function coleccionTerritorial(departamento) {
  if (!departamento) return departamentos;
  const { features } = require('../../assets/territorios/distritos.geo.json');
  return { type: 'FeatureCollection', features: features.filter(({ properties }) =>
    properties.codigo.startsWith(departamento)) };
}

function ListaTerritorios({ territorios, seleccionado, conteos, onSeleccionar }) {
  const columnas = [];
  for (let i = 0; i < territorios.length; i += 2) columnas.push(territorios.slice(i, i + 2));
  return (
    <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.lista}>
      {columnas.map((columna) => (
        <View key={columna[0].codigo} style={styles.columna}>
          {columna.map(({ codigo, nombre }) => (
            <Pressable key={codigo} onPress={() => onSeleccionar(codigo)}
              accessibilityRole="button" accessibilityState={{ selected: codigo === seleccionado }}
              accessibilityLabel={conteos ? nombre + ', ' + (conteos[codigo] ?? 0) + ' profesionales' : nombre}
              style={[styles.territorio, codigo === seleccionado && styles.seleccionado]}>
              <Text style={[styles.nombre, codigo === seleccionado && styles.nombreSeleccionado]}>{nombre}</Text>
              {conteos ? <Text style={styles.cantidad}>{conteos[codigo] ?? 0}</Text> : null}
            </Pressable>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

export default function MapaTerritorial({ activo, departamento, distrito, modo, marcadores, marcadorSeleccionado,
  conteos, cargandoConteos, errorConteos, onReintentarConteos, onSeleccionarMarcador, onSeleccionar, onVolver,
  onInteractuar }) {
  const webview = useRef(null);
  const capaEnviada = useRef(undefined);
  const marcadoresEnviados = useRef(null);
  const conteosEnviados = useRef(undefined);
  const [estado, setEstado] = useState('cargando');
  const [errorTeselas, setErrorTeselas] = useState(false);
  const [intento, setIntento] = useState(0);
  const muestraMarcadores = modo === 'marcadores';
  const muestraMapaBase = modo !== 'territorio';
  const conteosVisibles = muestraMapaBase || errorConteos ? null : conteos;
  const capa = useMemo(() => coleccionTerritorial(departamento), [departamento]);
  const territorios = useMemo(() => capa.features.map(({ properties }) => properties)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [capa]);
  const nombreDepartamento = departamentos.features.find(({ properties }) =>
    properties.codigo === departamento)?.properties.nombre;

  useEffect(() => {
    if (!activo || estado !== 'cargando') return;
    const espera = setTimeout(() => setEstado('error'), 10000);
    return () => clearTimeout(espera);
  }, [activo, estado, intento]);

  useEffect(() => {
    if (!activo || estado !== 'listo') return;
    const datos = { departamento, distrito, modo, seleccionado: marcadorSeleccionado };
    if (capaEnviada.current !== departamento) datos.geometria = capa;
    if (muestraMapaBase && marcadoresEnviados.current !== marcadores) datos.marcadores = marcadores;
    if (!muestraMapaBase && conteosEnviados.current !== conteosVisibles) datos.conteos = conteosVisibles;
    const cuadro = requestAnimationFrame(() => {
      webview.current?.injectJavaScript('window.actualizarTerritorio(' + JSON.stringify(datos) + '); true;');
      capaEnviada.current = departamento;
      if (datos.marcadores) marcadoresEnviados.current = marcadores;
      if (datos.conteos !== undefined) conteosEnviados.current = datos.conteos;
    });
    return () => cancelAnimationFrame(cuadro);
  }, [activo, estado, capa, departamento, distrito, modo, muestraMapaBase, marcadores, marcadorSeleccionado,
    conteosVisibles]);

  const marcarError = () => {
    setEstado('error');
    onInteractuar(false);
  };

  const seleccionar = (codigo) => {
    if (activo && territorios.some((territorio) => territorio.codigo === codigo)) {
      onSeleccionar(departamento ?? codigo, departamento ? codigo : null);
    }
  };

  const recibir = ({ nativeEvent }) => {
    if (!esOrigenLocal(nativeEvent.url) || typeof nativeEvent.data !== 'string' || nativeEvent.data.length > 128) return;
    let mensaje;
    try { mensaje = JSON.parse(nativeEvent.data); } catch { return; }
    if (!mensaje || mensaje.version !== 1) return;
    const campos = Object.keys(mensaje).length;
    if (mensaje.tipo === 'listo' && campos === 2) {
      capaEnviada.current = undefined;
      marcadoresEnviados.current = null;
      conteosEnviados.current = undefined;
      setEstado('listo');
    }
    if (mensaje.tipo === 'error' && campos === 2) marcarError();
    if (!muestraMapaBase && mensaje.tipo === 'seleccionar' && campos === 3 &&
        typeof mensaje.codigo === 'string' && estado === 'listo') {
      seleccionar(mensaje.codigo);
    }
    if (activo && muestraMapaBase && estado === 'listo' && campos === 3) {
      if (muestraMarcadores && mensaje.tipo === 'marcador' && marcadores.some(({ codigo }) => codigo === mensaje.codigo)) {
        onSeleccionarMarcador(mensaje.codigo);
      }
      if (mensaje.tipo === 'teselas' && ['error', 'listas'].includes(mensaje.estado)) {
        setErrorTeselas(mensaje.estado === 'error');
      }
    }
  };

  const reintentar = () => {
    capaEnviada.current = undefined;
    marcadoresEnviados.current = null;
    conteosEnviados.current = undefined;
    setEstado('cargando');
    setErrorTeselas(false);
    setIntento((anterior) => anterior + 1);
  };

  return (
    <View style={[styles.contenedor, !activo && styles.oculto]}>
      <View style={styles.cabecera}>
        <Text accessibilityRole="header" style={styles.titulo}>{nombreDepartamento ?? 'El Salvador'}</Text>
        {departamento ? (
          <Pressable onPress={onVolver} accessibilityRole="button" style={styles.volver}>
            <Ionicons name="arrow-back-outline" size={16} color="#0F766E" />
            <Text style={styles.accion}>Todo el país</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.marco}>
        <WebView key={intento} ref={webview} source={fuente} style={styles.mapa}
          accessibilityLabel="Mapa territorial de El Salvador" javaScriptEnabled
          applicationNameForUserAgent="ConnectaOficios/1.0" cacheEnabled cacheMode="LOAD_DEFAULT"
          domStorageEnabled={false} thirdPartyCookiesEnabled={false} mixedContentMode="never"
          allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
          setSupportMultipleWindows={false} javaScriptCanOpenWindowsAutomatically={false}
          scrollEnabled={false} bounces={false} overScrollMode="never" originWhitelist={['*']}
          onShouldStartLoadWithRequest={({ url }) => esDocumentoLocal(url)}
          onMessage={recibir} onError={marcarError} onRenderProcessGone={marcarError}
          onContentProcessDidTerminate={marcarError}
          onTouchStart={() => onInteractuar(true)}
          onTouchEnd={({ nativeEvent }) => onInteractuar(Boolean(nativeEvent.touches?.length))}
          onTouchCancel={() => onInteractuar(false)} />
        {estado === 'cargando' ? (
          <View style={styles.estado} pointerEvents="none">
            <ActivityIndicator accessibilityLabel="Cargando mapa territorial" color="#0F766E" />
          </View>
        ) : estado === 'error' ? (
          <View style={styles.estado}>
            <Text accessibilityRole="alert" style={styles.nombre}>No se pudo cargar el mapa.</Text>
            <Pressable accessibilityRole="button" onPress={reintentar} style={styles.volver}>
              <Text style={styles.accion}>Reintentar</Text>
            </Pressable>
          </View>
        ) : null}
        {muestraMapaBase && estado === 'listo' && errorTeselas ? (
          <View style={styles.avisoTeselas}>
            <Text accessibilityRole="alert" style={styles.nombre}>Mapa base no disponible.</Text>
            <Pressable accessibilityRole="button" onPress={() => {
              webview.current?.injectJavaScript('window.reintentarTeselas?.(); true;');
            }}>
              <Text style={styles.accion}>Reintentar teselas</Text>
            </Pressable>
          </View>
        ) : null}
        {muestraMapaBase ? (
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(urlOpenStreetMap).catch(() => {})}
            style={styles.fuenteOpenStreetMap}>
            <Text style={styles.atribucion}>© OpenStreetMap contributors</Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(urlFuente).catch(() => {})} style={styles.fuente}>
        <Text style={styles.atribucion}>Límites OCHA/HDX · CC BY 3.0 IGO</Text>
      </Pressable>
      {!muestraMapaBase ? <>
        <View style={styles.leyenda}>
          <Text style={styles.nombre}>Profesionales por territorio</Text>
          <View style={styles.nivelesCalor}>
            {nivelesTerritorio.map(({ etiqueta, color }) => (
              <View key={etiqueta} style={styles.nivelCalor}>
                <View style={[styles.muestraCalor, { backgroundColor: color }]} />
                <Text style={styles.nombre}>{etiqueta}</Text>
              </View>
            ))}
          </View>
        </View>
        {errorConteos ? (
          <View style={styles.avisoConteos}>
            <Text accessibilityRole="alert" style={styles.nombre}>{errorConteos}</Text>
            <Pressable accessibilityRole="button" onPress={onReintentarConteos}>
              <Text style={styles.accion}>Reintentar</Text>
            </Pressable>
          </View>
        ) : cargandoConteos ? (
          <View style={styles.avisoConteos}>
            <ActivityIndicator color="#0F766E" size="small" />
            <Text accessibilityLiveRegion="polite" style={styles.nombre}>Consultando profesionales…</Text>
          </View>
        ) : conteosVisibles && !territorios.some(({ codigo }) => conteosVisibles[codigo] > 0) ? (
          <Text accessibilityLiveRegion="polite" style={styles.nombre}>
            No hay profesionales asociados a estos territorios con los filtros actuales.
          </Text>
        ) : null}
        <Text style={styles.subtitulo}>{departamento ? 'Distritos' : 'Departamentos'}</Text>
        <ListaTerritorios territorios={territorios} seleccionado={distrito} conteos={conteosVisibles}
          onSeleccionar={seleccionar} />
      </> : null}
      {modo === 'calor' ? (
        <View accessible accessibilityLabel="Escala fija de concentración, de menor a mayor: 1, 5, 10 y 20 o más profesionales"
          style={styles.leyenda}>
          <Text style={styles.nombre}>Concentración · de menor a mayor</Text>
          <View style={styles.nivelesCalor}>
            {nivelesCalor.map(({ etiqueta, color }) => (
              <View key={etiqueta} style={styles.nivelCalor}>
                <View style={[styles.muestraCalor, { backgroundColor: color }]} />
                <Text style={styles.nombre}>{etiqueta}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { marginTop: 12, padding: 12, gap: 8, borderRadius: 16, borderWidth: 1,
    borderColor: '#DCE7E8', backgroundColor: '#FFFFFF' },
  oculto: { display: 'none' },
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titulo: { flexShrink: 1, color: '#101828', fontSize: 17, fontWeight: '700' },
  subtitulo: { color: '#344054', fontSize: 13, fontWeight: '700' },
  volver: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 34 },
  accion: { color: '#0F766E', fontWeight: '700', fontSize: 13 },
  marco: { height: 268, overflow: 'hidden', borderRadius: 12, backgroundColor: '#F1F5F6' },
  mapa: { flex: 1, backgroundColor: '#F1F5F6' },
  estado: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#F1F5F6', gap: 8, padding: 15 },
  fuente: { alignSelf: 'flex-end' },
  atribucion: { color: '#475467', fontSize: 11, textDecorationLine: 'underline' },
  fuenteOpenStreetMap: { position: 'absolute', right: 0, bottom: 0, backgroundColor: '#FFFFFFF2',
    paddingHorizontal: 5, paddingVertical: 3 },
  avisoTeselas: { position: 'absolute', top: 7, left: 7, maxWidth: '85%', backgroundColor: '#FFFFFFF2',
    borderRadius: 8, padding: 7, gap: 4 },
  leyenda: { gap: 5, backgroundColor: '#F8FAFC', borderRadius: 9, padding: 8 },
  avisoConteos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  nivelesCalor: { flexDirection: 'row' },
  nivelCalor: { flex: 1, alignItems: 'center', gap: 3 },
  muestraCalor: { height: 5, alignSelf: 'stretch' },
  lista: { gap: 7 },
  columna: { gap: 6 },
  territorio: { borderWidth: 1, borderColor: '#DCE7E8', paddingHorizontal: 10, paddingVertical: 6,
    minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderRadius: 9, backgroundColor: '#F8FAFC' },
  cantidad: { color: '#115E59', backgroundColor: '#E6F4F1', borderRadius: 7, paddingHorizontal: 6,
    fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  seleccionado: { borderColor: '#5EEAD4', backgroundColor: '#F0FDFA' },
  nombre: { color: '#344054', fontSize: 13 },
  nombreSeleccionado: { color: '#0F766E', fontWeight: '700' },
});
