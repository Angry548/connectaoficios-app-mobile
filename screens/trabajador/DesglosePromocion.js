import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export const nombresMetodosSimulados = {
  STRIPE_SIMULADO: 'Stripe simulado',
  TIGO_MONEY_SIMULADO: 'Tigo Money simulado',
};

const moneda = valor => valor == null ? 'No registrado' : `$${Number(valor).toFixed(2)} USD`;

export default function DesglosePromocion({ precioBase, porcentajeComision, importeComision, total }) {
  return (
    <View style={styles.grupo}>
      <Fila etiqueta="Precio base" valor={moneda(precioBase)} />
      <Fila etiqueta={porcentajeComision == null ? 'Comisión de plataforma'
        : `Comisión de plataforma (${porcentajeComision} %)`} valor={moneda(importeComision)} />
      <Fila etiqueta="Total" valor={moneda(total)} total />
    </View>
  );
}

function Fila({ etiqueta, valor, total }) {
  return (
    <View style={[styles.fila, total && styles.total]}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <Text style={[styles.valor, total && styles.valorTotal]}>{valor}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: { gap: 7 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  etiqueta: { color: '#475467', fontSize: 13, flex: 1 },
  valor: { color: '#101828', fontWeight: '600' },
  total: { paddingTop: 7, borderTopWidth: 1, borderColor: '#EAECF0' },
  valorTotal: { color: '#0F766E', fontSize: 17, fontWeight: '700' },
});
