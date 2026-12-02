import React, { Component, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle } from 'react-native-maps';

// Centro inicial de visualización de El Salvador. No se guarda como punto del servicio.
const PAIS = { latitude: 13.7, longitude: -88.9, latitudeDelta: 2.8, longitudeDelta: 3.2 };

class AlternativaMapa extends Component {
  state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch() { this.props.onInteractuar(false); }
  render() {
    if (this.state.fallo) return <Text>El mapa no está disponible. Usa GPS o el catálogo.</Text>;
    return this.props.children;
  }
}

function Selector({ punto, radio, ajuste, onCentro, onInteractuar, style, soloPunto = false }) {
  const mapa = useRef(null);
  const gesto = useRef(false);
  const [listo, setListo] = useState(false);
  const [teselas, setTeselas] = useState(false);
  const [demora, setDemora] = useState(false);
  const visible = listo && (Platform.OS !== 'android' || teselas);
  // Los cambios del slider actualizan el círculo inmediatamente. La cámara se ajusta al soltarlo.
  const vista = useRef({ punto, radio });
  vista.current = { punto, radio };

  useEffect(() => {
    if (visible) return;
    const timer = setTimeout(() => setDemora(true), 8000);
    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (!listo || !vista.current.punto) return;
    const { punto: centro, radio: km } = vista.current;
    const delta = soloPunto ? 0.035 : km * 2.6 / 111;
    const longitud = delta / Math.max(0.1, Math.cos(centro.latitude * Math.PI / 180));
    gesto.current = false;
    mapa.current?.animateToRegion({ ...centro, latitudeDelta: delta, longitudeDelta: longitud }, 300);
  }, [listo, ajuste, soloPunto]);

  const mover = () => { gesto.current = true; onInteractuar(true); };
  const soltar = () => onInteractuar(false);

  return <View style={[styles.contenedor, style]}>
    <MapView ref={mapa} style={StyleSheet.absoluteFill} initialRegion={PAIS}
      rotateEnabled={false} pitchEnabled={false} accessibilityLabel="Mapa de cobertura del servicio"
      onMapReady={() => setListo(true)} onMapLoaded={() => setTeselas(true)} onTouchStart={mover}
      onTouchEnd={soltar} onTouchCancel={soltar}
      onPanDrag={mover} onRegionChangeComplete={({ latitude, longitude }, detalle) => {
        soltar();
        if (!listo || (!gesto.current && !detalle?.isGesture)) return;
        gesto.current = false;
        if (punto && Math.abs(latitude - punto.latitude) < 0.00001 &&
            Math.abs(longitude - punto.longitude) < 0.00001) return;
        onCentro({ latitude, longitude });
      }}>
      {punto && !soloPunto ? <Circle center={punto} radius={radio * 1000} fillColor="#2563EB30"
        strokeColor="#2563EB" strokeWidth={2} /> : null}
    </MapView>
    {listo ? <View pointerEvents="none" style={styles.centro}><View style={styles.punto} /></View> : null}
    {!visible && demora ? <Text pointerEvents="none" style={styles.aviso}>El mapa tarda en cargar. Puedes usar el catálogo.</Text> : null}
  </View>;
}

export default function MapaCobertura(props) {
  return <AlternativaMapa onInteractuar={props.onInteractuar}><Selector {...props} /></AlternativaMapa>;
}

const styles = StyleSheet.create({
  contenedor: { height: 320, overflow: 'hidden', borderRadius: 16, backgroundColor: '#E2E8F0', marginBottom: 12 },
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  punto: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#2563EB', borderColor: '#FFFFFF', borderWidth: 3 },
  aviso: { position: 'absolute', bottom: 12, marginHorizontal: 12, padding: 8, borderRadius: 8, backgroundColor: '#FFFFFF', color: '#344054' },
});
