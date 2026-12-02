import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const opciones = [
  { valor: 'EFECTIVO', etiqueta: 'Efectivo', icono: 'cash-outline' },
  { valor: 'TRANSFERENCIA', etiqueta: 'Transferencia bancaria', icono: 'business-outline' },
];

export function textoFormaPago(valor) {
  return opciones.find(opcion => opcion.valor === valor)?.etiqueta ?? 'Forma de pago no especificada';
}

export default function FormasPagoServicio({
  seleccionadas = [],
  disponibles = opciones.map(opcion => opcion.valor),
  onChange,
  multiple = false,
  disabled = false,
}) {
  const visibles = opciones.filter(opcion => disponibles.includes(opcion.valor));
  if (visibles.length === 0) return null;

  return (
    <View style={styles.fila}>
      {visibles.map(({ valor, etiqueta, icono }) => {
        const seleccionada = seleccionadas.includes(valor);

        if (!onChange) {
          return (
            <View key={valor} style={[styles.opcion, styles.informativa]}>
              <Ionicons name={icono} size={17} color="#0D9488" />
              <Text style={styles.etiqueta}>{etiqueta}</Text>
            </View>
          );
        }

        const seleccionar = () => {
          if (!multiple) onChange([valor]);
          else if (seleccionada) onChange(seleccionadas.filter(forma => forma !== valor));
          else onChange([...seleccionadas, valor]);
        };

        return (
          <Pressable
            key={valor}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: seleccionada, disabled }}
            disabled={disabled}
            onPress={seleccionar}
            style={[styles.opcion, seleccionada && styles.seleccionada]}
          >
            <Ionicons name={icono} size={18} color={seleccionada ? '#0D9488' : '#667085'} />
            <Text style={[styles.etiqueta, seleccionada && styles.etiquetaSeleccionada]}>{etiqueta}</Text>
            {seleccionada && <Ionicons name="checkmark-circle" size={17} color="#0D9488" />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#EAECF0',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  seleccionada: { borderColor: '#0D9488', backgroundColor: '#F0FDFA' },
  informativa: { backgroundColor: '#F0FDFA', borderWidth: 0, paddingVertical: 5 },
  etiqueta: { color: '#344054', fontSize: 13, fontWeight: '600' },
  etiquetaSeleccionada: { color: '#0F766E' },
});
