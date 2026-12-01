import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { descargarAdjuntoChat } from '../services/descargarAdjuntoChat';

export default function ImagenChat({ adjunto, comentario }) {
  const [uri, setUri] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [ampliada, setAmpliada] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(1.35);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    setError('');
    setUri(null);
    descargarAdjuntoChat(adjunto)
      .then(valor => { if (activo) setUri(valor); })
      .catch(err => { if (activo) setError(err?.message || 'No se pudo cargar la imagen.'); })
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, [adjunto?.id, adjunto?.mimeType]);

  const contenido = (fullscreen = false) => {
    if (cargando) return <View style={fullscreen ? styles.cargandoFullscreen : styles.cargando}><ActivityIndicator color="#0D9488" /></View>;
    if (error || !uri) return <View style={styles.error}><Ionicons name="image-outline" size={22} color="#B42318" /><Text style={styles.errorTexto}>{error || 'No se pudo cargar la imagen.'}</Text><Pressable onPress={() => { setError(''); setCargando(true); descargarAdjuntoChat(adjunto).then(setUri).catch(err => setError(err?.message || 'No se pudo cargar la imagen.')).finally(() => setCargando(false)); }}><Text style={styles.reintentar}>Reintentar</Text></Pressable></View>;
    const imagen = <Image source={{ uri }} resizeMode={fullscreen ? 'contain' : 'cover'} onLoad={({ nativeEvent }) => { const { width, height } = nativeEvent.source || {}; if (width > 0 && height > 0) setAspectRatio(width / height); }} style={fullscreen ? styles.imagenFullscreen : [styles.imagen, { aspectRatio: Math.max(0.8, Math.min(aspectRatio, 1.8)) }]} />;
    return fullscreen ? imagen : <Pressable accessibilityRole="button" accessibilityLabel="Ampliar imagen" onPress={() => setAmpliada(true)}>{imagen}</Pressable>;
  };

  return <View style={styles.contenedor}>
    {contenido()}
    {comentario?.trim() ? <Text style={styles.comentario}>{comentario}</Text> : null}
    <Modal visible={ampliada} animationType="fade" onRequestClose={() => setAmpliada(false)} statusBarTranslucent>
      <View style={styles.modal}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar imagen" style={styles.cerrar} onPress={() => setAmpliada(false)}><Ionicons name="close" size={28} color="#FFFFFF" /></Pressable>
        {contenido(true)}
      </View>
    </Modal>
  </View>;
}

const styles = {
  contenedor: { width: 240, maxWidth: '100%' },
  imagen: { width: '100%', borderRadius: 12, backgroundColor: '#EAECF0' },
  cargando: { width: 230, height: 170, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F2F4F7', borderRadius: 12 },
  cargandoFullscreen: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  error: { minHeight: 110, padding: 14, borderRadius: 12, backgroundColor: '#FEF3F2', alignItems: 'center', justifyContent: 'center', gap: 6 },
  errorTexto: { color: '#B42318', fontSize: 12, textAlign: 'center' },
  reintentar: { color: '#0D9488', fontWeight: '700', padding: 5 },
  comentario: { color: '#344054', fontSize: 13, paddingHorizontal: 3, paddingTop: 7 },
  modal: { flex: 1, backgroundColor: '#101828', justifyContent: 'center', padding: 12 },
  cerrar: { position: 'absolute', top: 44, right: 16, zIndex: 1, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  imagenFullscreen: { width: '100%', height: '85%' },
};
