import apiJava from '../../services/apiJava';
import reporteService from '../../services/reporteService';

test.each([
 ['USUARIO', 7, null, {tipo:'USUARIO', usuarioReportadoId:7, servicioId:null}],
 ['SERVICIO', null, 1, {tipo:'SERVICIO', usuarioReportadoId:null, servicioId:1}],
])('envía el identificador correspondiente a %s', async (tipo, usuarioReportadoId, servicioId, esperado) => {
 apiJava.post.mockResolvedValue({data:{id:42}});
 await reporteService.crearReporte({tipo, usuarioReportadoId, servicioId, motivo:' motivo ', descripcion:' descripción válida '});
 expect(apiJava.post).toHaveBeenCalledWith('/api/reportes', {...esperado, motivo:'motivo', descripcion:'descripción válida'});
});
