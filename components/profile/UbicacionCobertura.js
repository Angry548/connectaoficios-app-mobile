import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function UbicacionCobertura({ registro, cargando, error, reintentar, editar, coincide }) {
  const localidad = registro?.localidad || 'Localidad sin identificar';
  const radio = registro?.radioKm + ' km';

  return <View style={styles.seccion}>
    <View style={styles.encabezado}>
      <Text style={styles.titulo}>Cobertura geográfica</Text>
    </View>
    {cargando ? <ActivityIndicator color="#2563EB" /> : null}
    {error ? <Pressable onPress={reintentar} accessibilityRole="button">
      <Text style={styles.reintentar}>No se pudo consultar la cobertura. Reintentar</Text>
    </Pressable> : null}
    {!registro && !cargando && !error ? <Text style={styles.detalle}>Todavía no hay una cobertura geográfica.</Text> : null}
    {registro ? coincide(localidad + ' ' + radio) ? (
      <View style={styles.registro}>
        <View style={styles.icono}><Ionicons name="location-outline" size={22} color="#2563EB" /></View>
        <View style={styles.contenido}>
          <Text style={styles.localidad}>{localidad}</Text>
          <Text style={styles.detalle}>Radio · {radio}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Editar cobertura" onPress={editar} style={styles.lapiz}>
          <Ionicons name="create-outline" size={20} color="#2563EB" />
        </Pressable>
      </View>
    ) : <Text style={styles.detalle}>La cobertura geográfica no coincide con la búsqueda.</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  seccion: { marginBottom: 18 },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 11 },
  titulo: { fontSize: 15, fontWeight: '700', color: '#344054' },
  registro: { minHeight: 82, flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderWidth: 1,
    borderColor: '#EAECF0', borderRadius: 15, backgroundColor: '#FFFFFF' },
  contenido: { flex: 1 },
  icono: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFF6FF' },
  localidad: { fontSize: 15, fontWeight: '700', color: '#101828' },
  detalle: { marginTop: 4, fontSize: 13, color: '#667085' },
  lapiz: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#EFF6FF' },
  reintentar: { color: '#1D4ED8', marginBottom: 8 },
});

