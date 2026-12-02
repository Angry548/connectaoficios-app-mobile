import { authService } from '../../services/authService';
import { secureStorage } from '../../storage/secureStorage';
import apiDotNet from '../../services/apiDotNet';
import axios from 'axios';
import { manejar401, invalidarRenovaciones } from '../../services/renovacionSesion';

jest.mock('axios', () => { const post = jest.fn(); return { __esModule:true, default:{create:jest.fn(() => ({post}))}, mockPost:post }; });
jest.mock('../../storage/secureStorage', () => {
 const state = {};
 return { secureStorage: {
  obtenerToken:jest.fn(async () => state.token), obtenerRefreshToken:jest.fn(async () => state.refreshToken),
  obtenerIdentidadConfirmada:jest.fn(async () => null),
  guardarSesion:jest.fn(async ({token,refreshToken}) => {state.token=token; state.refreshToken=refreshToken;}),
  eliminarSesion:jest.fn(async () => {delete state.token; delete state.refreshToken;}),
 }, state };
});
const { state } = require('../../storage/secureStorage');
const { mockPost } = require('axios');
const jwt = exp => `e30.${Buffer.from(JSON.stringify({sub:'7',role:'CLIENTE',exp})).toString('base64url')}.signature`;
const valido = () => jwt(Math.floor(Date.now()/1000)+3600);
const vencido = () => jwt(Math.floor(Date.now()/1000)-10);
beforeEach(() => { invalidarRenovaciones(); delete state.token; delete state.refreshToken; mockPost.mockReset(); });

test('login guarda ambos tokens seguros', async () => {
 const token=valido(); apiDotNet.post.mockResolvedValue({data:{token,refreshToken:'RT-A'}});
 const sesion=await authService.login('cliente@example.test','clave');
 expect(sesion.usuario.id).toBe('7'); expect(state).toEqual({token,refreshToken:'RT-A'});
});
test('restaura sin renovar si el access token es valido', async () => {
 state.token=valido(); state.refreshToken='RT-A'; expect((await authService.obtenerUsuario()).id).toBe('7'); expect(mockPost).not.toHaveBeenCalled();
});
test('renueva y rota refresh token al restaurar sesion', async () => {
 state.token=vencido(); state.refreshToken='RT-A'; const token=valido();
 mockPost.mockResolvedValue({data:{token,refreshToken:'RT-B'}});
 expect((await authService.obtenerUsuario()).id).toBe('7');
 expect(mockPost).toHaveBeenCalledWith('/api/users/refresh',{refreshToken:'RT-A'}); expect(state).toEqual({token,refreshToken:'RT-B'});
 mockPost.mockResolvedValue({data:{token,refreshToken:'RT-C'}}); await authService.renovarSesion();
 expect(mockPost).toHaveBeenLastCalledWith('/api/users/refresh',{refreshToken:'RT-B'});
});
test('refresh rechazado limpia sesion', async () => {
 state.token=vencido(); state.refreshToken='RT-A'; mockPost.mockRejectedValue({response:{status:401}});
 await expect(authService.obtenerUsuario()).rejects.toBeTruthy(); expect(state.token).toBeUndefined(); expect(state.refreshToken).toBeUndefined();
});
test('error de red conserva tokens', async () => {
 state.token=vencido(); state.refreshToken='RT-A'; const token=state.token; mockPost.mockRejectedValue(new Error('Network Error'));
 await expect(authService.obtenerUsuario()).rejects.toThrow('Network Error'); expect(state).toEqual({token,refreshToken:'RT-A'});
});
test.each([false,true])('logout limpia tokens con o sin red: %s', async falla => {
 state.token=valido(); state.refreshToken='RT-A'; mockPost.mockImplementation(() => falla ? Promise.reject(new Error('Network Error')) : Promise.resolve({}));
 await authService.logout(); expect(mockPost).toHaveBeenCalledWith('/api/users/logout',{refreshToken:'RT-A'}); expect(state.token).toBeUndefined(); expect(state.refreshToken).toBeUndefined();
});
test('tres 401 simultaneos comparten una renovacion y usan token nuevo', async () => {
 state.token=vencido(); state.refreshToken='RT-A'; const token=valido(); let resolver;
 mockPost.mockReturnValue(new Promise(resolve => {resolver=resolve;}));
 const cliente=jest.fn(async config => config.headers.Authorization);
 const error=() => ({response:{status:401},config:{headers:{Authorization:`Bearer ${state.token}`}}});
 const a=manejar401(cliente,error()), b=manejar401(cliente,error()), c=manejar401(cliente,error());
 await new Promise(resolve => setImmediate(resolve)); resolver({data:{token,refreshToken:'RT-B'}});
 expect(await Promise.all([a,b,c])).toEqual([`Bearer ${token}`,`Bearer ${token}`,`Bearer ${token}`]);
 expect(mockPost).toHaveBeenCalledTimes(1); expect(cliente).toHaveBeenCalledTimes(3);
});
