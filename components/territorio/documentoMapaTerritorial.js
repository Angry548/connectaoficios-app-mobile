import leaflet from '../profile/vendor/leaflet-1.9.4.json';
import leafletHeat from './vendor/leaflet-heat-1.0.0.json';

export const nivelesCalor = [
  { valor: 1, etiqueta: '1', color: '#22C55E' },
  { valor: 5, etiqueta: '5', color: '#FACC15' },
  { valor: 10, etiqueta: '10', color: '#F97316' },
  { valor: 20, etiqueta: '20+', color: '#DC2626' },
];
const maximoCalor = nivelesCalor[nivelesCalor.length - 1].valor;
const gradienteCalor = Object.fromEntries(nivelesCalor.map(({ valor, color }) => [valor / maximoCalor, color]));

export const nivelesTerritorio = [
  { minimo: 0, etiqueta: '0', color: '#EAECF0' },
  { minimo: 1, etiqueta: '1–4', color: '#CCFBF1' },
  { minimo: 5, etiqueta: '5–9', color: '#5EEAD4' },
  { minimo: 10, etiqueta: '10–19', color: '#0D9488' },
  { minimo: 20, etiqueta: '20+', color: '#115E59' },
];

export const documentoMapaTerritorial = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-mapa-territorial'; style-src 'unsafe-inline'; img-src https://tile.openstreetmap.org; base-uri 'none'; form-action 'none'">
<style>${leaflet.css}
  html, body, #mapa { width: 100%; height: 100%; margin: 0; }
  #mapa { background: #f1f5f6; }
  @media (prefers-color-scheme: dark) { #mapa { background: #18262d; } }
  .profesional-pin { background: #0f766e; border: 2px solid white; border-radius: 50%;
    box-shadow: 0 1px 5px #34405466; }
  .profesional-pin-grupo { background: #2563eb; color: white; text-align: center;
    font: 700 12px/28px system-ui, sans-serif; }
  .profesional-pin-activo { background: #115e59; border-color: #5eead4; }
  .leaflet-heatmap-layer { pointer-events: none; }
</style>
</head>
<body>
<div id="mapa" aria-label="Mapa territorial de El Salvador"></div>
<script nonce="mapa-territorial">${leaflet.js}</script>
<script nonce="mapa-territorial">${leafletHeat.js}</script>
<script nonce="mapa-territorial">
(() => {
  const enviar = (tipo, campos = {}) => window.ReactNativeWebView?.postMessage(
    JSON.stringify({ version: 1, tipo, ...campos }),
  );
  try {
    const mapa = L.map('mapa', {
      attributionControl: false, zoomControl: false, preferCanvas: true,
      zoomSnap: 0.25, minZoom: 5, maxZoom: 13,
    });
    const oscuro = window.matchMedia('(prefers-color-scheme: dark)');
    let capa;
    let departamento = null;
    let distrito = null;
    let modo = 'territorio';
    let conteos = null;
    const nivelesTerritorio = ${JSON.stringify(nivelesTerritorio)};
    let pines = [];
    let seleccionado = null;
    let capaCalor;
    const capaPines = L.layerGroup();
    const controlZoom = L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' });
    const teselas = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 13, keepBuffer: 1, updateWhenIdle: true, updateWhenZooming: false,
    });
    let esperaTeselas;
    let teselasVisibles = 0;
    teselas.on('loading', () => {
      teselasVisibles = 0;
      clearTimeout(esperaTeselas);
      esperaTeselas = setTimeout(() => {
        if (!teselasVisibles) enviar('teselas', { estado: 'error' });
      }, 10000);
    });
    teselas.on('tileload', () => {
      if (++teselasVisibles === 1) enviar('teselas', { estado: 'listas' });
    });
    teselas.on('load', () => {
      clearTimeout(esperaTeselas);
      if (!teselasVisibles) enviar('teselas', { estado: 'error' });
    });
    teselas.on('remove', () => clearTimeout(esperaTeselas));
    window.reintentarTeselas = () => teselas.redraw();

    const estilo = (feature) => {
      const codigo = feature.properties.codigo;
      const seleccionado = codigo === distrito;
      if (modo === 'territorio') {
        const cantidad = conteos?.[codigo] ?? 0;
        let relleno = nivelesTerritorio[0].color;
        for (const { minimo, color } of nivelesTerritorio) {
          if (minimo > cantidad) break;
          relleno = color;
        }
        return {
          fillColor: relleno, fillOpacity: 1, opacity: 1,
          color: seleccionado ? (cantidad >= 10 ? '#CCFBF1' : '#0F766E') : '#66868A',
          weight: seleccionado ? 2.5 : 1.15,
        };
      }
      return {
        color: seleccionado ? (oscuro.matches ? '#5EEAD4' : '#0F766E') : (oscuro.matches ? '#93A9A9' : '#66868A'),
        fillColor: seleccionado ? (oscuro.matches ? '#0F766E' : '#5EEAD4') : (oscuro.matches ? '#29414A' : '#DAE7E7'),
        fillOpacity: seleccionado ? 0.12 : 0,
        opacity: seleccionado ? 1 : 0.55,
        weight: seleccionado ? 2.5 : 1.15,
      };
    };
    oscuro.addEventListener?.('change', () => capa?.setStyle(estilo));

    window.actualizarTerritorio = (estado) => {
      const nivelNuevo = !capa || departamento !== estado.departamento;
      const distritoNuevo = distrito !== estado.distrito;
      const modoNuevo = modo !== estado.modo;
      const usabaMapaBase = modo !== 'territorio';
      const repintarPines = estado.marcadores !== undefined || seleccionado !== estado.seleccionado;
      departamento = estado.departamento;
      distrito = estado.distrito;
      modo = estado.modo;
      seleccionado = estado.seleccionado;
      const conteosNuevos = estado.conteos !== undefined;
      if (conteosNuevos) conteos = estado.conteos;
      if (estado.marcadores !== undefined) pines = estado.marcadores;
      if (modo === 'territorio') {
        teselas.remove();
        controlZoom.remove();
      }
      if (modo !== 'marcadores') capaPines.remove();
      if (modo !== 'calor') capaCalor?.remove();

      if (nivelNuevo && estado.geometria) {
        const tieneVista = Boolean(capa);
        capa?.remove();
        capa = L.geoJSON(estado.geometria, {
          style: estilo,
          onEachFeature(feature, territorio) {
            territorio.on('click', () => {
              if (modo === 'territorio') enviar('seleccionar', { codigo: feature.properties.codigo });
            });
          },
        });

        mapa.invalidateSize({ pan: false });
        mapa.stop();
        const limites = capa.getBounds();
        const opciones = { padding: [20, 20], maxZoom: departamento ? 11 : 9 };
        if (tieneVista) {
          mapa.flyToBounds(limites, { ...opciones, duration: 0.5 });
        } else {
          mapa.fitBounds(limites, { ...opciones, animate: false });
        }
        capa.addTo(mapa);
      } else {
        mapa.invalidateSize({ pan: false });
        if (distritoNuevo || modoNuevo || conteosNuevos) capa?.setStyle(estilo);
      }
      if (distrito) {
        capa?.eachLayer((capaDistrito) => {
          if (capaDistrito.feature.properties.codigo === distrito) capaDistrito.bringToFront();
        });
      }
      if (modo !== 'territorio' && capa) {
        if (!mapa.hasLayer(teselas)) teselas.addTo(mapa);
        if (!usabaMapaBase) controlZoom.addTo(mapa);
      }
      if (modo === 'calor' && capa) {
        if (!capaCalor || estado.marcadores !== undefined || modoNuevo) {
          const puntos = pines.map(({ punto, cantidad }) => [punto[0], punto[1], cantidad]);
          if (capaCalor) {
            capaCalor.setLatLngs(puntos);
          } else {
            capaCalor = L.heatLayer(puntos, {
              radius: 17, blur: 17, minOpacity: 0.11, maxZoom: 5,
              max: ${maximoCalor}, gradient: ${JSON.stringify(gradienteCalor)},
            });
          }
        }
        if (!mapa.hasLayer(capaCalor)) capaCalor.addTo(mapa);
      }
      if (modo === 'marcadores' && capa) {
        if (repintarPines || modoNuevo) {
          capaPines.clearLayers();
          for (const { codigo, punto, cantidad, localidad } of pines) {
            const grupo = cantidad > 1;
            const tamano = grupo ? 32 : 20;
            const clases = 'profesional-pin ' + (grupo ? 'profesional-pin-grupo ' : '')
              + (seleccionado === codigo ? 'profesional-pin-activo' : '');
            const icono = L.divIcon({
              className: clases, iconSize: [tamano, tamano],
              html: grupo ? String(Math.min(cantidad, 999)) + (cantidad > 999 ? '+' : '') : '',
            });
            const etiqueta = grupo ? cantidad + ' profesionales' : 'Profesional';
            L.marker(punto, { icon: icono, title: localidad ? etiqueta + ' · ' + localidad : etiqueta,
              zIndexOffset: seleccionado === codigo ? 1000 : 0 })
              .on('click', () => enviar('marcador', { codigo })).addTo(capaPines);
          }
        }
        if (!mapa.hasLayer(capaPines)) capaPines.addTo(mapa);
      }
    };
    enviar('listo');
  } catch {
    enviar('error');
  }
})();
</script>
</body>
</html>`;
