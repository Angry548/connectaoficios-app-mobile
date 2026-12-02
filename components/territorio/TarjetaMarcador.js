import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { userService } from '../../services/userService';

export default function TarjetaMarcador({ grupo, onCerrar, onServicio, onPerfil }) {
  const [indice, setIndice] = useState(0);
  const [servicioElegido, setServicioElegido] = useState(null);
  const [usuario, setUsuario] = useState(null);
  const [avatarFallido, setAvatarFallido] = useState(null);
  const posicion = Math.min(indice, grupo.profesionales.length - 1);
  const servicios = grupo.profesionales[posicion];
  const servicio = servicios.find(({ servicioId }) => servicioId === servicioElegido) ?? servicios[0];
  const { trabajadorId, fotoUrl, calificacion, tarifaMinima, distanciaKm } = servicio;

  useEffect(() => {
    const solicitud = new AbortController();
    userService.obtenerUsuarioPorId(trabajadorId, { signal: solicitud.signal })
      .then((datos) => {
        if (!solicitud.signal.aborted) setUsuario({ trabajadorId, nombre: datos?.nombre });
      }).catch(() => {});
    return () => solicitud.abort();
  }, [trabajadorId]);

  const nombre = (usuario?.trabajadorId === trabajadorId && usuario.nombre) || 'Profesional';
  const cambiarProfesional = (proximo) => {
    setIndice(proximo);
    setServicioElegido(null);
  };
  const total = grupo.profesionales.length;

  return (
    <View style={styles.tarjeta}>
      <View style={styles.fila}>
        <View style={styles.localidad}>
          <Ionicons name="location-outline" size={17} color="#0F766E" />
          <Text style={styles.textoLocalidad}>{grupo.localidad}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar profesionales" onPress={onCerrar} style={styles.icono}>
          <Ionicons name="close" size={20} color="#475467" />
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Ver perfil de ${nombre}`}
        onPress={() => onPerfil(trabajadorId)} style={styles.profesional}>
        {fotoUrl && avatarFallido !== fotoUrl ? (
          <Image source={{ uri: fotoUrl }} style={styles.avatar} onError={() => setAvatarFallido(fotoUrl)} />
        ) : (
          <View style={[styles.avatar, styles.avatarVacio]}>
            <Ionicons name="person-outline" size={20} color="#0F766E" />
          </View>
        )}
        <Text style={styles.nombre} numberOfLines={2}>{nombre}</Text>
        <Ionicons name="chevron-forward" size={18} color="#2563EB" />
      </Pressable>
      {total > 1 ? (
        <View style={styles.selectorProfesional}>
          <Pressable accessibilityRole="button" accessibilityLabel="Profesional anterior" disabled={posicion === 0}
            style={styles.icono} onPress={() => cambiarProfesional(posicion - 1)}>
            <Ionicons name="chevron-back" size={20} color={posicion === 0 ? '#98A2B3' : '#2563EB'} />
          </Pressable>
          <Text style={styles.detalle}>Profesional {posicion + 1} de {total}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Profesional siguiente" disabled={posicion === total - 1}
            style={styles.icono} onPress={() => cambiarProfesional(posicion + 1)}>
            <Ionicons name="chevron-forward" size={20} color={posicion === total - 1 ? '#98A2B3' : '#2563EB'} />
          </Pressable>
        </View>
      ) : null}
      {servicios.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.opciones}>
          {servicios.map(({ servicioId, titulo }) => (
            <Pressable key={servicioId} accessibilityRole="button"
              accessibilityState={{ selected: servicioId === servicio.servicioId }}
              style={[styles.opcion, servicioId === servicio.servicioId && styles.opcionActiva]}
              onPress={() => setServicioElegido(servicioId)}>
              <Text style={styles.detalle} numberOfLines={1}>{titulo}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : <Text style={styles.servicio}>{servicio.titulo}</Text>}
      <View style={styles.datos}>
        {Number.isFinite(calificacion) ? (
          <View style={styles.localidad}>
            <Ionicons name="star-outline" size={16} color="#0F766E" />
            <Text style={styles.detalle}>{calificacion.toFixed(1)} / 5</Text>
          </View>
        ) : null}
        <Text style={styles.detalle}>Desde ${Number(tarifaMinima).toFixed(2)}</Text>
        {Number.isInteger(distanciaKm) ? (
          <Text style={styles.detalle}>Hasta {distanciaKm} km al centro del servicio</Text>
        ) : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Ver servicio: ${servicio.titulo}`}
        onPress={() => onServicio(servicio.servicioId)} style={styles.accion}>
        <Text style={styles.textoAccion}>Ver servicio</Text>
        <Ionicons name="arrow-forward" size={16} color="#2563EB" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: { padding: 10, gap: 6, borderRadius: 12, borderWidth: 1, borderColor: '#DCE7E8', backgroundColor: '#F8FAFC' },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  localidad: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  textoLocalidad: { flexShrink: 1, color: '#0F766E', fontSize: 13, fontWeight: '700' },
  profesional: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 },
  nombre: { flex: 1, color: '#101828', fontSize: 15, fontWeight: '700' },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#CCFBF1' },
  avatarVacio: { alignItems: 'center', justifyContent: 'center' },
  icono: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  selectorProfesional: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  opciones: { gap: 6, paddingVertical: 2 },
  opcion: { borderRadius: 9, borderWidth: 1, borderColor: '#DCE7E8', padding: 7, maxWidth: 220 },
  opcionActiva: { borderColor: '#5EEAD4', backgroundColor: '#F0FDFA' },
  servicio: { color: '#344054', fontSize: 14, fontWeight: '600' },
  detalle: { color: '#475467', fontSize: 13 },
  datos: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  accion: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', minHeight: 36, gap: 5 },
  textoAccion: { color: '#2563EB', fontSize: 13, fontWeight: '700' },
});
