import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library/next';
import { esExpoGo } from '../services/pushService';
import { descargarAdjuntoChat } from '../services/descargarAdjuntoChat';

export function VisorImagenesChat({ adjuntos, indiceInicial, onClose }) {
  const [indice, setIndice] = useState(indiceInicial ?? 0);
  const [uris, setUris] = useState({});
  const [guardando, setGuardando] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  useEffect(() => { if (indiceInicial !== null) setIndice(indiceInicial); }, [indiceInicial]);
  useEffect(() => {
    if (indiceInicial === null) return;
    let activo = true;
    adjuntos.slice(Math.max(0, indice - 1), indice + 2).forEach(item => {
      if (!uris[String(item.id)]) descargarAdjuntoChat(item).then(uri => { if (activo) setUris(actual => ({ ...actual, [String(item.id)]: uri })); }).catch(() => {});
    });
    return () => { activo = false; };
  }, [indice, indiceInicial, adjuntos.map(item => item.id).join(',')]);
  const actual = adjuntos[indice];
  const uri = actual && uris[String(actual.id)];
  const guardar = async () => {
    if (guardando) return;
    if (esExpoGo()) { Alert.alert('Guardar imagen', 'Guardar directamente en la galería requiere la versión instalada de ConnectaOficios. Mientras pruebas con Expo Go puedes compartir o abrir la imagen.'); return; }
    setGuardando(true);
    try {
      const local = uri || await descargarAdjuntoChat(actual);
      if (typeof local !== 'string' || !local.startsWith('file://')) throw new Error('Archivo local no disponible.');
      const permiso = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
      if (!permiso.granted) { Alert.alert('Permiso necesario', 'Permite guardar imágenes para continuar.'); return; }
      await MediaLibrary.Asset.create(local);
      Alert.alert('Imagen guardada');
    } catch { Alert.alert('No se pudo guardar la imagen', 'Inténtalo nuevamente.'); }
    finally { setGuardando(false); }
  };
  return <Modal visible={indiceInicial !== null} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={{ flex: 1, backgroundColor: '#101828' }}>
      <FlatList key={`${indiceInicial}-${width}`} horizontal pagingEnabled data={adjuntos} initialScrollIndex={indiceInicial ?? 0} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })} keyExtractor={item => String(item.id)} showsHorizontalScrollIndicator={false} onMomentumScrollEnd={event => setIndice(Math.round(event.nativeEvent.contentOffset.x / width))} renderItem={({ item }) => <View style={{ width, flex: 1, justifyContent: 'center' }}>{uris[String(item.id)] ? <Image source={{ uri: uris[String(item.id)] }} resizeMode="contain" style={{ width, height: '82%' }} /> : <ActivityIndicator color="#FFF" />}</View>} />
      <View style={{ position: 'absolute', top: insets.top + 8, right: 8, flexDirection: 'row' }}>
        <Pressable accessibilityLabel="Guardar imagen en galería" onPress={guardar} style={{ padding: 12 }}><Ionicons name="download-outline" size={24} color="#FFF" /></Pressable>
        <Pressable accessibilityLabel="Compartir imagen" disabled={!uri} onPress={() => { if (uri) void Sharing.shareAsync(uri, { mimeType: actual?.mimeType, dialogTitle: actual?.nombre || 'Imagen' }).catch(() => Alert.alert('No se pudo compartir la imagen')); }} style={{ padding: 12 }}><Ionicons name="share-outline" size={24} color="#FFF" /></Pressable>
        <Pressable accessibilityLabel="Cerrar visor" onPress={onClose} style={{ padding: 12 }}><Ionicons name="close" size={28} color="#FFF" /></Pressable>
      </View>
      <Text style={{ position: 'absolute', bottom: insets.bottom + 20, alignSelf: 'center', color: '#FFF' }}>{indice + 1} / {adjuntos.length}</Text>
    </View>
  </Modal>;
}

export function MiniaturaChat({ adjunto, onPress, onLongPress, style }) {
  const [uri, setUri] = useState(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => { let activo = true; setUri(null); setCargando(true); descargarAdjuntoChat(adjunto).then(valor => { if (activo) setUri(valor); }).catch(() => {}).finally(() => { if (activo) setCargando(false); }); return () => { activo = false; }; }, [adjunto.id, adjunto.mimeType]);
  return <Pressable accessibilityLabel="Abrir imagen" onPress={onPress} onLongPress={onLongPress} delayLongPress={350} style={[{ overflow: 'hidden', backgroundColor: '#EAECF0', justifyContent: 'center', alignItems: 'center' }, style]}>{uri ? <Image source={{ uri }} resizeMode="cover" style={{ width: '100%', height: '100%' }} /> : cargando ? <ActivityIndicator color="#0D9488" /> : <Ionicons name="image-outline" size={26} color="#98A2B3" />}</Pressable>;
}

export default function GaleriaImagenesChat({ adjuntos = [], comentario = '', onLongPress }) {
  const [indice, setIndice] = useState(null);
  return <View style={{ width: 244, maxWidth: '100%' }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: adjuntos.length === 1 ? 'flex-start' : 'space-between' }}>{adjuntos.slice(0, 4).map((item, i) => <View key={String(item.id)} style={{ width: adjuntos.length === 1 ? 236 : '49%', height: adjuntos.length === 1 ? 205 : 118, marginBottom: 3 }}><MiniaturaChat adjunto={item} onLongPress={onLongPress} onPress={() => setIndice(i)} style={{ flex: 1, borderRadius: 10 }} />{i === 3 && adjuntos.length > 4 && <Text pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: '35%', color: '#FFF', fontSize: 24, fontWeight: '700' }}>+{adjuntos.length - 4}</Text>}</View>)}</View>
    {!!comentario?.trim() && <Text style={{ color: '#344054', fontSize: 13, paddingTop: 7 }}>{comentario}</Text>}
    <VisorImagenesChat adjuntos={adjuntos} indiceInicial={indice} onClose={() => setIndice(null)} />
  </View>;
}
