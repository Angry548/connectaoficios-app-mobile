import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { chatAvanzadoService } from '../../services/chatAvanzadoService';
import { abrirDocumentoChat, compartirDocumentoChat } from '../../services/abrirDocumentoChat';
import { MiniaturaChat, VisorImagenesChat } from '../../components/GaleriaImagenesChat';
import DocumentoChat from '../../components/DocumentoChat';
import { mensajeError } from '../../services/mensajesError';

const FILTROS = [{ id: 'TODOS', texto: 'Todos' }, { id: 'IMAGEN', texto: 'Fotos' }, { id: 'DOCUMENTO', texto: 'Documentos' }, { id: 'ENLACE', texto: 'Enlaces' }];
function urlHttp(url) { try { const parsed = new URL(url); return ['http:', 'https:'].includes(parsed.protocol) ? parsed.toString() : null; } catch { return null; } }

export default function RecursosChatScreen({ route, navigation }) {
  const { conversacionId, nombreServicio } = route.params || {};
  const [indiceVisor, setIndiceVisor] = useState(null);
  const [filtro, setFiltro] = useState('TODOS');
  const [items, setItems] = useState([]);
  const [pagina, setPagina] = useState(0);
  const [ultima, setUltima] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const cargar = useCallback(async (reiniciar = false) => {
    if (!conversacionId) return;
    const siguiente = reiniciar ? 0 : pagina;
    setCargando(true); setError('');
    try {
      const respuesta = await chatAvanzadoService.listarRecursos(conversacionId, { tipo: filtro, page: siguiente, size: 20 });
      const nuevos = respuesta.contenido || [];
      setItems(actuales => reiniciar ? nuevos : [...actuales, ...nuevos.filter(item => !actuales.some(anterior => anterior.tipo === item.tipo && anterior.id === item.id))]);
      setPagina(siguiente + 1); setUltima(Boolean(respuesta.ultima));
    } catch (err) { setError(mensajeError(err, 'No se pudieron cargar los recursos.')); }
    finally { setCargando(false); }
  }, [conversacionId, filtro, pagina]);
  useEffect(() => { setItems([]); setPagina(0); setUltima(false); void cargar(true); }, [filtro, conversacionId]);

  const imagenes = items.filter(item => item.tipo === 'IMAGEN').map(item => ({ id: item.id, tipo: 'IMAGE', mimeType: item.mimeType, nombre: item.nombreOriginal }));
  const filas = [];
  items.forEach(item => {
    if (item.tipo === 'IMAGEN') {
      const ultimaFila = filas[filas.length - 1];
      if (ultimaFila?.tipo === 'FOTOS' && ultimaFila.fotos.length < 3) ultimaFila.fotos.push(item);
      else filas.push({ tipo: 'FOTOS', id: item.id, fotos: [item] });
    } else filas.push(item);
  });
  const renderItem = ({ item }) => {
    if (item.tipo === 'FOTOS') return <View style={styles.filaFotos}>{item.fotos.map(foto => { const posicion = imagenes.findIndex(imagen => imagen.id === foto.id); return <MiniaturaChat key={String(foto.id)} adjunto={imagenes[posicion]} onPress={() => setIndiceVisor(posicion)} style={styles.miniatura} />; })}</View>;
    if (item.tipo === 'DOCUMENTO') return <View style={styles.item}><DocumentoChat onDownload={() => void compartirDocumentoChat({ id: item.id, nombre: item.nombreOriginal, mimeType: item.mimeType }).catch(() => setError('No se pudo compartir el documento.'))} adjunto={{ id: item.id, nombre: item.nombreOriginal, mimeType: item.mimeType, tamanoBytes: item.tamanoBytes }} onPress={() => abrirDocumentoChat({ id: item.id, nombre: item.nombreOriginal, mimeType: item.mimeType }).catch(err => setError(mensajeError(err, 'No se pudo abrir el documento.')))} /></View>;
    const url = urlHttp(item.url);
    return <Pressable style={styles.enlace} accessibilityRole="link" onPress={() => url && void Linking.openURL(url)}><Ionicons name="link-outline" size={20} color="#0D9488" /><View style={{ flex: 1 }}><Text style={styles.dominio}>{url ? new URL(url).hostname : 'Enlace'}</Text><Text style={styles.url} numberOfLines={2}>{item.url}</Text></View></Pressable>;
  };

  return <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
    <View style={styles.header}><Pressable onPress={() => navigation.goBack()} accessibilityLabel="Volver"><Ionicons name="arrow-back" size={24} color="#101828" /></Pressable><View style={{ flex: 1, marginLeft: 16 }}><Text style={styles.title}>Todos los archivos</Text><Text style={styles.subtitle}>{nombreServicio || 'Conversación'}</Text></View></View>
    <ScrollView style={{ flexGrow: 0 }} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{FILTROS.map(item => <Pressable key={item.id} onPress={() => setFiltro(item.id)} style={[styles.filter, filtro === item.id && styles.filterSelected]}><Text style={[styles.filterText, filtro === item.id && styles.filterTextSelected]}>{item.texto}</Text></Pressable>)}</ScrollView>
    {!!error && <Text style={styles.error}>{error}</Text>}
    <FlatList data={filas} keyExtractor={item => `${item.tipo}-${item.id}`} renderItem={renderItem} onEndReached={() => { if (!cargando && !ultima) void cargar(); }} onEndReachedThreshold={0.4} ListEmptyComponent={cargando ? <ActivityIndicator color="#0D9488" style={{ marginTop: 36 }} /> : <Text style={styles.empty}>Todavía no hay recursos en esta categoría.</Text>} ListFooterComponent={cargando && items.length ? <ActivityIndicator color="#0D9488" style={{ padding: 14 }} /> : null} />
    <VisorImagenesChat adjuntos={imagenes} indiceInicial={indiceVisor} onClose={() => setIndiceVisor(null)} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#F8FAFC' }, header: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, backgroundColor: '#FFF' }, title: { fontSize: 16, fontWeight: '700', color: '#101828' }, subtitle: { fontSize: 12, color: '#667085', marginTop: 3 }, filters: { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: '#FFF' }, filter: { borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#F2F4F7' }, filterSelected: { backgroundColor: '#D1FAE5' }, filterText: { color: '#475467', fontSize: 12 }, filterTextSelected: { color: '#027A48', fontWeight: '700' }, item: { margin: 10 }, filaFotos: { flexDirection: 'row', gap: 3, paddingHorizontal: 3, marginBottom: 3 }, miniatura: { width: '32.7%', aspectRatio: 1 }, enlace: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#FFF', borderRadius: 12, padding: 14, marginHorizontal: 12, marginVertical: 5 }, dominio: { color: '#344054', fontWeight: '700' }, url: { color: '#667085', fontSize: 12, marginTop: 4 }, error: { color: '#B42318', padding: 12 }, empty: { color: '#667085', textAlign: 'center', marginTop: 36, padding: 20 } });
