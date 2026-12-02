import React from 'react';
import { Alert } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import CrearReporteScreen from '../../screens/shared/reportes/CrearReporteScreen';
import reporteService from '../../services/reporteService';

jest.mock('../../services/reporteService', () => ({ __esModule: true, default: { crearReporte: jest.fn() } }));
const nav = { goBack: jest.fn() };
const params = { tipo: 'SERVICIO', servicioId: 1, objetivoNombre: 'Eléctrico', objetivoSubtitulo: 'Electricidad' };
let alerta;
beforeEach(() => { alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(() => alerta.mockRestore());
const abrir = async (p = params) => render(<CrearReporteScreen route={{ params: p }} navigation={nav} />);
const campos = () => [screen.getByPlaceholderText('Ej. Información engañosa'), screen.getByPlaceholderText('Describe detalladamente qué ocurrió y por qué consideras que debe ser revisado.')];
const pulsar = async () => fireEvent.press(screen.getAllByText('Enviar reporte').at(-1));
const llenar = async (m = 'Motivo', d = 'Descripción válida') => { const [a,b] = campos(); await fireEvent.changeText(a,m); await fireEvent.changeText(b,d); };

test.each([
 ['', '', 'Motivo requerido'],
 ['ab', '', 'Motivo demasiado corto'],
 ['abc', '', 'Descripci\u00f3n requerida'],
 ['abc', 'corto', 'Descripci\u00f3n demasiado corta'],
 ['x'.repeat(201), 'x'.repeat(10), 'Motivo demasiado largo'],
 ['abc', 'x'.repeat(2001), 'Descripci\u00f3n demasiado larga'],
])('valida campo: %s', async (motivo, descripcion, error) => {
 await abrir(); await llenar(motivo, descripcion); await pulsar();
 expect(alerta).toHaveBeenLastCalledWith(error, expect.any(String));
 expect(reporteService.crearReporte).not.toHaveBeenCalled();
});

test('limita la longitud de los campos', async () => {
 await abrir();
 expect(campos()[0].props.maxLength).toBe(200);
 expect(campos()[1].props.maxLength).toBe(2000);
});

test('envía una vez, confirma y vuelve al origen', async () => {
 let resolver; reporteService.crearReporte.mockReturnValue(new Promise(r => { resolver = r; }));
 await abrir(); await llenar(); await pulsar(); const confirmar = alerta.mock.calls.at(-1)[2][1].onPress;
 await act(async () => { confirmar(); confirmar(); }); expect(reporteService.crearReporte).toHaveBeenCalledTimes(1);
 await act(async () => resolver({})); expect(alerta.mock.calls.at(-1)[0]).toBe('Reporte enviado');
 await act(async () => alerta.mock.calls.at(-1)[2][0].onPress()); expect(nav.goBack).toHaveBeenCalledTimes(1);
});

test('conserva los datos tras error y permite reintentar', async () => {
 reporteService.crearReporte.mockRejectedValueOnce(new Error('Sin conexión'));
 await abrir(); await llenar(); await pulsar(); await act(async () => alerta.mock.calls.at(-1)[2][1].onPress());
 expect(alerta).toHaveBeenLastCalledWith('No se pudo enviar','Sin conexión'); expect(campos()[0].props.value).toBe('Motivo'); expect(campos()[1].props.value).toBe('Descripción válida'); expect(nav.goBack).not.toHaveBeenCalled();
 await pulsar(); expect(alerta.mock.calls.at(-1)[0]).toBe('Enviar reporte');
});

test('destino inválido impide enviar', async () => { await abrir({tipo:'USUARIO', usuarioReportadoId: 0}); await llenar(); await pulsar(); expect(reporteService.crearReporte).not.toHaveBeenCalled(); });


test('muestra foto de usuario y conserva fallback si falla', async () => {
 await abrir({tipo:'USUARIO',usuarioReportadoId:7,objetivoFotoUrl:'https://example.test/foto.jpg'});
 const foto = screen.getByLabelText('Foto del trabajador reportado');
 expect(foto.props.source).toEqual({uri:'https://example.test/foto.jpg'});
 await fireEvent(foto,'error');
 expect(screen.getByText('person-outline', {includeHiddenElements:true})).toBeOnTheScreen();
});
test('usuario sin foto usa icono', async () => {
 await abrir({tipo:'USUARIO',usuarioReportadoId:7,objetivoFotoUrl:null});
 expect(screen.getByText('person-outline',{includeHiddenElements:true})).toBeOnTheScreen();
});
test('servicio mantiene su icono aunque reciba foto', async () => {
 await abrir({tipo:'SERVICIO',servicioId:1,objetivoFotoUrl:'https://example.test/foto.jpg'});
 expect(screen.getByText('briefcase-outline',{includeHiddenElements:true})).toBeOnTheScreen();
 expect(screen.queryByLabelText('Foto del trabajador reportado')).toBeNull();
});
