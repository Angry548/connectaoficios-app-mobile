import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import MensajeTexto from '../../components/MensajeTexto';
import { separarEnlaces, urlSegura } from '../../components/MensajeTexto';

test('un mensaje largo se puede expandir y volver a colapsar', async () => {
  await render(<MensajeTexto contenido="Mensaje largo" />);
  const texto = screen.getByText('Mensaje largo');
  await fireEvent(texto, 'textLayout', { nativeEvent: { lines: Array(7).fill({}) } });
  expect(screen.getByText('Ver más')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Ver más'));
  expect(screen.getByText('Ver menos')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Ver menos'));
  expect(screen.getByText('Ver más')).toBeOnTheScreen();
});

test('detecta enlaces HTTP y conserva texto que los rodea', () => {
  expect(separarEnlaces('Mira https://docs.google.com/file y listo')).toEqual([
    { tipo: 'texto', valor: 'Mira ' }, { tipo: 'url', valor: 'https://docs.google.com/file' }, { tipo: 'texto', valor: ' y listo' },
  ]);
  expect(urlSegura('javascript:alert(1)')).toBeNull();
  expect(urlSegura('https://docs.google.com')).toBe('https://docs.google.com/');
});
