import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { estiloDocumento } from '../services/emojisChat';

export default function DocumentoChat({ adjunto, onPress, onLongPress, onDownload, colorTexto = '#344054' }) {
  const nombre = adjunto?.nombre || 'Documento';
  const visual = estiloDocumento(adjunto?.mimeType, nombre);
  const bytes = Number(adjunto?.tamanoBytes || adjunto?.size || 0);
  const tamano = bytes > 0 ? bytes >= 1024 * 1024 ? `${(bytes / 1048576).toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB` : null;
  const Contenedor = onPress ? Pressable : View;
  return <Contenedor {...(onPress ? { accessibilityRole: 'button', accessibilityLabel: `Abrir ${nombre}`, onPress, onLongPress, delayLongPress: 350 } : {})} style={styles.tarjeta}>
    <View style={[styles.icono, { backgroundColor: `${visual.color}14` }]}><Ionicons name={visual.icono} size={24} color={visual.color} /></View>
    <View style={styles.info}><Text style={[styles.nombre, { color: colorTexto }]} numberOfLines={2}>{nombre}</Text><Text style={styles.detalle} numberOfLines={1}>{[visual.etiqueta, tamano].filter(Boolean).join(' · ')}</Text></View>
    {onDownload ? <Pressable accessibilityLabel={`Compartir ${nombre}`} onLongPress={onLongPress} delayLongPress={350} onPress={event => { event.stopPropagation(); onDownload(); }} hitSlop={10}><Ionicons name="download-outline" size={19} color="#667085" /></Pressable> : <Ionicons name="download-outline" size={19} color="#667085" />}
  </Contenedor>;
}

const styles = {
  tarjeta: { minWidth: 220, maxWidth: 270, minHeight: 68, flexDirection: 'row', alignItems: 'center', padding: 9, borderRadius: 12, backgroundColor: '#FFFFFF', gap: 10 },
  icono: { width: 42, height: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  nombre: { fontSize: 12, fontWeight: '700' },
  detalle: { color: '#667085', fontSize: 10, marginTop: 4 },
};
