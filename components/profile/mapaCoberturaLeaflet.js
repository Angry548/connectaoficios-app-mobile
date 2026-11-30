import leaflet from './vendor/leaflet-1.9.4.json';

// Leaflet 1.9.4, distribución oficial. La licencia está en vendor/leaflet-LICENSE.txt.
export const documentoMapa = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-connecta-mapa'; style-src 'unsafe-inline'; img-src https://tile.openstreetmap.org data:; base-uri 'none'; form-action 'none'">
<style>${leaflet.css}
  html, body, #mapa { width: 100%; height: 100%; margin: 0; background: #e2e8f0; }
  #centro { position: absolute; z-index: 500; top: 50%; left: 50%; transform: translate(-50%, -50%);
    width: 12px; height: 12px; border: 3px solid white; background: #2563eb;
    border-radius: 50%; pointer-events: none; box-shadow: 0 1px 4px #344054; }
</style>
</head>
<body>
<div id="mapa" aria-label="Mapa de cobertura del servicio"></div><div id="centro" aria-hidden="true"></div>
<script nonce="connecta-mapa">${leaflet.js}</script>
<script nonce="connecta-mapa">
(() => {
  const enviar = (tipo, datos = {}) => {
    window.ReactNativeWebView?.postMessage(JSON.stringify({ version: 1, tipo, ...datos }));
  };
  try {
    const mapa = L.map('mapa', { attributionControl: false, zoomAnimation: false, maxZoom: 19 })
      .setView([13.7, -88.9], 7);
    const teselas = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, keepBuffer: 0, updateWhenIdle: true, updateWhenZooming: false,
    });
    let cargadas = 0;
    let ultimoEstado;
    let espera;
    const estado = (valor) => {
      if (ultimoEstado !== valor) {
        ultimoEstado = valor;
        enviar('teselas', { estado: valor });
      }
    };
    teselas.on('loading', () => {
      cargadas = 0;
      clearTimeout(espera);
      espera = setTimeout(() => { if (!cargadas) estado('error'); }, 10000);
    });
    teselas.on('tileload', () => {
      cargadas++;
      clearTimeout(espera);
      estado('listas');
    });
    teselas.on('load', () => {
      clearTimeout(espera);
      if (!cargadas) estado('error');
    });

    let circulo;
    let seleccion;
    let soloPunto = false;
    let radio = 10;
    let ajusteAnterior;
    let aplicando = false;
    let centroPublicado;
    const pintar = (punto) => {
      if (!punto || soloPunto) {
        if (circulo) circulo.remove();
        circulo = null;
        return;
      }
      if (!circulo) {
        circulo = L.circle(punto, {
          radius: radio * 1000, color: '#2563eb', fillColor: '#2563eb',
          fillOpacity: 0.18, weight: 2, interactive: false,
        }).addTo(mapa);
      } else circulo.setLatLng(punto).setRadius(radio * 1000);
    };
    window.actualizarCobertura = (datos) => {
      if (!datos || !Number.isInteger(datos.ajuste) || !Number.isInteger(datos.radio) ||
          datos.radio < 5 || datos.radio > 50) return;
      const punto = datos.punto;
      if (punto !== null && (!punto || !Number.isFinite(punto.latitude) || !Number.isFinite(punto.longitude) ||
          Math.abs(punto.latitude) > 90 || Math.abs(punto.longitude) > 180)) return;
      radio = datos.radio;
      soloPunto = datos.soloPunto === true;
      seleccion = punto && L.latLng(punto.latitude, punto.longitude);
      pintar(seleccion);
      if (ajusteAnterior !== datos.ajuste) {
        ajusteAnterior = datos.ajuste;
        if (circulo) {
          aplicando = true;
          try {
            mapa.fitBounds(circulo.getBounds(), { padding: [24, 24], animate: false });
          } finally { aplicando = false; }
        } else if (soloPunto && seleccion) {
          aplicando = true;
          try { mapa.setView(seleccion, Math.max(14, mapa.getZoom()), { animate: false }); }
          finally { aplicando = false; }
        }
        centroPublicado = mapa.getCenter().wrap();
      }
    };
    centroPublicado = mapa.getCenter().wrap();
    mapa.on('move', () => {
      if (!aplicando && circulo) circulo.setLatLng(mapa.getCenter().wrap());
    });
    mapa.on('moveend', () => {
      if (aplicando) return;
      const centro = mapa.getCenter().wrap();
      if (centro.equals(centroPublicado, 0.00001)) return;
      centroPublicado = centro;
      seleccion = centro;
      pintar(seleccion);
      enviar('centro', { latitude: centro.lat, longitude: centro.lng });
    });
    // El listener de React Native puede sincronizar el centro antes de pedir las primeras teselas.
    window.iniciarTeselas = () => { if (!mapa.hasLayer(teselas)) teselas.addTo(mapa); };
    enviar('listo');
  } catch {
    enviar('fallo');
  }
})();
</script>
</body>
</html>`;
