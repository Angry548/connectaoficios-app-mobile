import React from 'react';
import { Alert } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import Perfil from '../../screens/cliente/PerfilPublicoTrabajadorScreen';
import Detalle from '../../screens/cliente/DetalleServicioScreen';
import { perfilTrabajadorService } from '../../services/perfilTrabajadorService';
import { servicioService } from '../../services/servicioService';
import { userService } from '../../services/userService';
import { reputacionService } from '../../services/reputacionService';
import { disponibilidadService } from '../../services/disponibilidadService';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: cb => require('react').useEffect(cb, [cb]) }));
jest.mock('../../services/perfilTrabajadorService', () => ({perfilTrabajadorService:{obtenerPerfilPorTrabajador:jest.fn()}}));
jest.mock('../../services/servicioService', () => ({servicioService:{obtenerPorId:jest.fn(), obtenerCategoriaPorId:jest.fn(), obtenerPerfilTrabajadorPorId:jest.fn(), listarPorTrabajador:jest.fn()}}));
jest.mock('../../services/userService', () => ({userService:{obtenerUsuarioPorId:jest.fn()}}));
jest.mock('../../services/reputacionService', () => ({reputacionService:{obtenerPorPerfilTrabajador:jest.fn()}}));
jest.mock('../../services/disponibilidadService', () => ({disponibilidadService:{buscarPaginadas:jest.fn()}}));
beforeEach(() => {
 perfilTrabajadorService.obtenerPerfilPorTrabajador.mockResolvedValue({id:99, trabajadorId:7, oficioPrincipal:'Electricista'});
 servicioService.obtenerPorId.mockResolvedValue({id:1, titulo:'Eléctrico', categoriaId:2, perfilTrabajadorId:99, zonasCoberturaIds:[]});
 servicioService.obtenerCategoriaPorId.mockResolvedValue({nombre:'Electricidad'});
 servicioService.obtenerPerfilTrabajadorPorId.mockResolvedValue({id:99, trabajadorId:7});
 servicioService.listarPorTrabajador.mockResolvedValue({contenido:[], totalElementos:0});
 disponibilidadService.buscarPaginadas.mockResolvedValue({contenido:[], totalElementos:0});
 userService.obtenerUsuarioPorId.mockResolvedValue({nombre:'Señor J'});
 reputacionService.obtenerPorPerfilTrabajador.mockResolvedValue({totalResenas:0});
});
test('reporta al usuario real del trabajador, no al perfil', async () => {
 const navigation={navigate:jest.fn(),goBack:jest.fn()}; await render(<Perfil route={{params:{trabajadorId:7}}} navigation={navigation}/>);
 await fireEvent.press(await screen.findByText('Reportar trabajador'));
 expect(navigation.navigate).toHaveBeenCalledWith('CrearReporte',{tipo:'USUARIO',usuarioReportadoId:7,objetivoNombre:'Señor J',objetivoFotoUrl:null,objetivoSubtitulo:'Electricista'});
});
test('reporta el servicio y conserva la acción de solicitar', async () => {
 const navigation={navigate:jest.fn(),goBack:jest.fn()}; await render(<Detalle route={{params:{servicioId:1}}} navigation={navigation}/>);
 await fireEvent.press(await screen.findByText('Reportar servicio'));
 expect(navigation.navigate).toHaveBeenCalledWith('CrearReporte',{tipo:'SERVICIO',servicioId:1,objetivoNombre:'Eléctrico',objetivoSubtitulo:'Electricidad'});
 expect(screen.getByText('Solicitar servicio')).toBeOnTheScreen();
});
test('no navega si el servicio cargado tiene ID inválido', async () => {
 jest.spyOn(Alert,'alert').mockImplementation(() => {}); servicioService.obtenerPorId.mockResolvedValue({id:-1,titulo:'Eléctrico',categoriaId:2,zonasCoberturaIds:[]});
 const navigation={navigate:jest.fn(),goBack:jest.fn()}; await render(<Detalle route={{params:{servicioId:1}}} navigation={navigation}/>);
 await fireEvent.press(await screen.findByText('Reportar servicio')); expect(navigation.navigate).not.toHaveBeenCalled(); expect(Alert.alert).toHaveBeenCalled(); Alert.alert.mockRestore();
});

test('no navega si el ID de usuario trabajador es invalido', async () => {
 jest.spyOn(Alert, 'alert').mockImplementation(() => {});
 const navigation = { navigate: jest.fn(), goBack: jest.fn() };
 await render(<Perfil route={{params:{trabajadorId:-1}}} navigation={navigation}/>);
 await fireEvent.press(await screen.findByText('Reportar trabajador'));
 expect(navigation.navigate).not.toHaveBeenCalled();
 expect(Alert.alert).toHaveBeenCalled();
 Alert.alert.mockRestore();
});
