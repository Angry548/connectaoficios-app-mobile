jest.mock('../../navigation/createRoleTabs', () => ({createRoleTabs: jest.fn(() => () => null)}));

test('CrearReporte pertenece al stack de Buscar del cliente', () => {
 jest.resetModules();
 const { createRoleTabs } = require('../../navigation/createRoleTabs');
 require('../../navigation/ClienteNavigator');
 const grupos = createRoleTabs.mock.calls[0][0];
 expect(grupos.find(g => g.name === 'BuscarTab').screens.map(([nombre]) => nombre)).toContain('CrearReporte');
 expect(grupos.flatMap(g => g.screens).filter(([nombre]) => nombre === 'CrearReporte')).toHaveLength(1);
});
