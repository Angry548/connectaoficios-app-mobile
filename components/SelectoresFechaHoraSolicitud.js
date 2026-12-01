import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dias = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const dosDigitos = (numero) => String(numero).padStart(2, '0');
const fechaLocal = (fecha) => [fecha.getFullYear(), dosDigitos(fecha.getMonth() + 1), dosDigitos(fecha.getDate())].join('-');

export function mostrarFechaSolicitud(fecha) {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return `${dia} de ${meses[mes - 1]} de ${anio}`;
}

export function mostrarHoraSolicitud(hora) {
  const [horas, minutos] = hora.split(':').map(Number);
  return `${horas % 12 || 12}:${dosDigitos(minutos)} ${horas < 12 ? 'AM' : 'PM'}`;
}

export function horarioEnPasado(fecha, hora, ahora = new Date()) {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const [horas, minutos] = hora.split(':').map(Number);
  return new Date(anio, mes - 1, dia, horas, minutos) < ahora;
}

function Acciones({ onCancelar, confirmar, inactivo }) {
  return <View style={styles.acciones}>
    <Pressable accessibilityRole="button" onPress={onCancelar} style={styles.accion}>
      <Text style={styles.secundario}>Cancelar</Text>
    </Pressable>
    <Pressable accessibilityRole="button" onPress={confirmar} disabled={inactivo}
      style={[styles.accion, styles.primario, inactivo && styles.atenuado]}>
      <Text style={styles.primarioTexto}>Confirmar</Text>
    </Pressable>
  </View>;
}

export function CalendarioSolicitud({ valor, onConfirmar, onCancelar }) {
  const actual = new Date();
  const hoy = fechaLocal(actual);
  const [elegida, setElegida] = useState(valor >= hoy ? valor : hoy);
  const [mesVisible, setMesVisible] = useState(() => {
    const [anio, mes] = (valor >= hoy ? valor : hoy).split('-').map(Number);
    return new Date(anio, mes - 1, 1);
  });
  const anio = mesVisible.getFullYear();
  const mes = mesVisible.getMonth();
  const anteriorDeshabilitado = anio === actual.getFullYear() && mes === actual.getMonth();
  const desplazamiento = (mesVisible.getDay() + 6) % 7;
  const diasDelMes = new Date(anio, mes + 1, 0).getDate();

  return <>
    <Text accessibilityRole="header" style={styles.titulo}>Fecha propuesta</Text>
    <View style={styles.filaMes}>
      <Pressable accessibilityRole="button" accessibilityLabel="Mes anterior" disabled={anteriorDeshabilitado}
        onPress={() => setMesVisible(new Date(anio, mes - 1, 1))}
        style={[styles.navegar, anteriorDeshabilitado && styles.atenuado]}>
        <Ionicons name="chevron-back" size={21} color="#2563EB" />
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={styles.mes}>{meses[mes]} de {anio}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Mes siguiente"
        onPress={() => setMesVisible(new Date(anio, mes + 1, 1))} style={styles.navegar}>
        <Ionicons name="chevron-forward" size={21} color="#2563EB" />
      </Pressable>
    </View>
    <View style={styles.calendario}>
      {dias.map((dia) => <Text key={dia} style={styles.diaSemana}>{dia}</Text>)}
      {Array.from({ length: desplazamiento + diasDelMes }, (_, indice) => {
        const dia = indice - desplazamiento + 1;
        if (dia < 1) return <View key={dia} style={styles.celda} />;
        const fecha = [anio, dosDigitos(mes + 1), dosDigitos(dia)].join('-');
        const pasado = fecha < hoy;
        const seleccionada = fecha === elegida;
        return <Pressable key={dia} accessibilityRole="button"
          accessibilityLabel={(fecha === hoy ? 'Hoy, ' : '') + mostrarFechaSolicitud(fecha)}
          accessibilityState={{ selected: seleccionada, disabled: pasado }}
          disabled={pasado} onPress={() => setElegida(fecha)} style={styles.celda}>
          <View style={[styles.numeroDia, fecha === hoy && styles.hoy, seleccionada && styles.seleccionada]}>
            <Text style={[styles.numero, pasado && styles.atenuado, seleccionada && styles.blanco]}>{dia}</Text>
          </View>
        </Pressable>;
      })}
    </View>
    <Acciones onCancelar={onCancelar} confirmar={() => onConfirmar(elegida)} inactivo={elegida < hoy} />
  </>;
}

export function RelojSolicitud({ valor, fecha, onConfirmar, onCancelar }) {
  const proximoMinuto = new Date(Date.now() + 60000);
  const [horaInicial, minutoInicial] = valor ? valor.split(':').map(Number)
    : [proximoMinuto.getHours(), proximoMinuto.getMinutes()];
  const [hora, setHora] = useState(horaInicial % 12 || 12);
  const [minuto, setMinuto] = useState(minutoInicial);
  const [periodo, setPeriodo] = useState(horaInicial < 12 ? 'AM' : 'PM');
  const [eligiendoHora, setEligiendoHora] = useState(true);
  const { width } = useWindowDimensions();
  const diametro = Math.min(232, width - 66);
  const radio = (diametro - 43) / 2;
  const horaApi = dosDigitos(hora % 12 + (periodo === 'PM' ? 12 : 0)) + ':' + dosDigitos(minuto);
  const pasado = Boolean(fecha && horarioEnPasado(fecha, horaApi));
  const controles = [
    { etiqueta: dosDigitos(hora), activo: eligiendoHora, accion: () => setEligiendoHora(true), accesible: 'Elegir hora' },
    { etiqueta: dosDigitos(minuto), activo: !eligiendoHora, accion: () => setEligiendoHora(false), accesible: 'Elegir minutos' },
    ...['AM', 'PM'].map((item) => ({
      etiqueta: item, activo: periodo === item, accion: () => setPeriodo(item), accesible: item,
    })),
  ];

  return <>
    <Text accessibilityRole="header" style={styles.titulo}>Hora aproximada</Text>
    <View style={styles.controlesHora}>
      {controles.map(({ etiqueta, activo, accion, accesible }) => (
        <Pressable key={accesible} accessibilityRole="button" accessibilityLabel={accesible + (accesible === etiqueta ? '' : ', ' + etiqueta)}
          accessibilityState={{ selected: activo }} style={[styles.controlHora, activo && styles.controlActivo]} onPress={accion}>
          <Text style={styles.numero}>{etiqueta}</Text>
        </Pressable>
      ))}
    </View>
    <View style={[styles.reloj, { width: diametro, height: diametro }]}>
      {Array.from({ length: 12 }, (_, indice) => {
        const valorDial = eligiendoHora ? indice || 12 : indice * 5;
        const seleccionado = valorDial === (eligiendoHora ? hora : minuto);
        const angulo = Math.PI * indice / 6;
        return <Pressable key={indice} accessibilityRole="button" accessibilityState={{ selected: seleccionado }}
          accessibilityLabel={valorDial + (eligiendoHora ? ' horas' : ' minutos')}
          onPress={() => {
            if (eligiendoHora) { setHora(valorDial); setEligiendoHora(false); }
            else setMinuto(valorDial);
          }}
          style={[styles.marcaReloj, seleccionado && styles.seleccionada, {
            left: radio + Math.sin(angulo) * radio, top: radio - Math.cos(angulo) * radio,
          }]}>
          <Text style={[styles.numero, seleccionado && styles.blanco]}>
            {eligiendoHora ? valorDial : dosDigitos(valorDial)}
          </Text>
        </Pressable>;
      })}
      <Text style={styles.relojCentro}>{eligiendoHora ? 'Hora' : 'Minutos'}</Text>
    </View>
    {!eligiendoHora ? <View style={styles.ajusteMinutos}>
      <Pressable accessibilityRole="button" accessibilityLabel="Restar un minuto" disabled={minuto === 0}
        onPress={() => setMinuto(minuto - 1)} style={[styles.navegar, minuto === 0 && styles.atenuado]}>
        <Ionicons name="remove" size={21} color="#2563EB" />
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={styles.numero}>{dosDigitos(minuto)} min</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Sumar un minuto" disabled={minuto === 59}
        onPress={() => setMinuto(minuto + 1)} style={[styles.navegar, minuto === 59 && styles.atenuado]}>
        <Ionicons name="add" size={21} color="#2563EB" />
      </Pressable>
    </View> : null}
    {pasado ? <Text accessibilityLiveRegion="polite" style={styles.error}>Elige una hora posterior a la actual.</Text> : null}
    <Acciones onCancelar={onCancelar} confirmar={() => onConfirmar(horaApi)} inactivo={pasado} />
  </>;
}

const styles = StyleSheet.create({
  titulo: { fontSize: 17, fontWeight: '700', color: '#101828', marginBottom: 10 },
  filaMes: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  mes: { fontSize: 15, fontWeight: '700', color: '#344054' },
  navegar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  calendario: { flexDirection: 'row', flexWrap: 'wrap' },
  diaSemana: { width: '14.28%', textAlign: 'center', color: '#667085', fontSize: 12, marginBottom: 4 },
  celda: { width: '14.28%', minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  numeroDia: { borderRadius: 18, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  hoy: { borderWidth: 1, borderColor: '#2563EB' },
  seleccionada: { backgroundColor: '#2563EB' },
  numero: { fontSize: 14, fontWeight: '600', color: '#344054', fontVariant: ['tabular-nums'] },
  blanco: { color: '#FFFFFF' },
  atenuado: { opacity: 0.45 },
  controlesHora: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginBottom: 12 },
  controlHora: { borderRadius: 9, backgroundColor: '#F2F4F7', minWidth: 46, minHeight: 42,
    alignItems: 'center', justifyContent: 'center' },
  controlActivo: { backgroundColor: '#DBEAFE', borderWidth: 1, borderColor: '#93C5FD' },
  reloj: { borderRadius: 160, backgroundColor: '#EFF6FF', alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  marcaReloj: { width: 43, height: 43, position: 'absolute', alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  relojCentro: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  ajusteMinutos: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  acciones: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
  accion: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' },
  secundario: { color: '#475467', fontWeight: '700' },
  primario: { backgroundColor: '#2563EB' },
  primarioTexto: { color: '#FFFFFF', fontWeight: '700' },
  error: { color: '#B42318', fontSize: 12, textAlign: 'center', marginTop: 8 },
});
