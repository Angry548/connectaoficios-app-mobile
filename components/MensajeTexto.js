import React, { useMemo, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const URL_REGEX = /https?:\/\/[^\s<>"']+/gi;

function separarEnlaces(texto) {
  const partes = [];
  let inicio = 0;
  for (const coincidencia of texto.matchAll(URL_REGEX)) {
    const cruda = coincidencia[0];
    const url = cruda.replace(/[),.!?;:]+$/g, '');
    if (coincidencia.index > inicio) partes.push({ tipo: 'texto', valor: texto.slice(inicio, coincidencia.index) });
    if (url) partes.push({ tipo: 'url', valor: url });
    if (url.length < cruda.length) partes.push({ tipo: 'texto', valor: cruda.slice(url.length) });
    inicio = coincidencia.index + cruda.length;
  }
  if (inicio < texto.length) partes.push({ tipo: 'texto', valor: texto.slice(inicio) });
  return partes;
}

export function urlSegura(valor) {
  try { const url = new URL(valor); return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null; } catch { return null; }
}

export default function MensajeTexto({ contenido, style, esMio = false, onLongPress }) {
  const [expandido, setExpandido] = useState(false);
  const [largo, setLargo] = useState(false);
  const partes = useMemo(() => separarEnlaces(String(contenido || '')), [contenido]);

  const primeraUrl = partes.find(parte => parte.tipo === 'url' && urlSegura(parte.valor));
  const abrir = valor => { const url = urlSegura(valor); if (url) void Linking.openURL(url).catch(() => {}); };
  const dominio = primeraUrl ? new URL(primeraUrl.valor).hostname : '';
  return <View>
    {primeraUrl && <Pressable accessibilityRole="link" onLongPress={onLongPress} delayLongPress={350} onPress={() => abrir(primeraUrl.valor)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderLeftWidth: 3, borderLeftColor: '#0D9488', backgroundColor: '#E8F5F2', borderRadius: 8, padding: 9, marginBottom: 6 }}><Ionicons name="globe-outline" size={20} color="#08756D" /><View style={{ flex: 1 }}><Text style={{ color: '#075E57', fontWeight: '700' }} numberOfLines={1}>{dominio}</Text><Text style={{ color: '#475467', fontSize: 12 }} numberOfLines={1}>{primeraUrl.valor}</Text></View></Pressable>}
    <View style={{ maxHeight: !expandido && largo ? 126 : undefined, overflow: !expandido && largo ? 'hidden' : 'visible' }}>
      <Text style={style} onTextLayout={event => setLargo(event.nativeEvent.lines.length > 6)}>{partes.map((parte, index) => parte.tipo === 'texto' ? parte.valor : <Text key={index} accessibilityRole="link" onLongPress={onLongPress} suppressHighlighting onPress={() => abrir(parte.valor)} style={{ color: esMio ? '#B9F1FF' : '#006B88', textDecorationLine: 'underline', fontWeight: '600' }}>{parte.valor}</Text>)}</Text>
    </View>
    {largo && <Pressable accessibilityRole="button" onPress={() => setExpandido(valor => !valor)}><Text style={[style, { fontWeight: '700', marginTop: 4 }]}>{expandido ? 'Ver menos' : 'Ver más'}</Text></Pressable>}
  </View>;
}

export { separarEnlaces };
