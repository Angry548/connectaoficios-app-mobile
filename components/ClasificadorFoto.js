import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { WebView } from 'react-native-webview';
import tensorflow from '@tensorflow/tfjs/dist/tf.min.js';
import teachableMachine from '@teachablemachine/image/dist/teachablemachine-image.min.js';
import model from '../assets/ai/model.json';
import metadata from '../assets/ai/metadata.json';

const weightsModule = require('../assets/ai/weights.bin');
const source = { html: `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; img-src data:;">
</head><body><script>
  const partes = [];
  let etapa = 'webview';
  let fallo = false;
  const enviar = (tipo, datos = {}) =>
    window.ReactNativeWebView.postMessage(JSON.stringify({ tipo, ...datos }));
  const avanzar = (nombre, detalle) => {
    etapa = nombre;
    enviar('etapa', { etapa, detalle });
  };
  const fallar = (error) => {
    if (fallo) return;
    fallo = true;
    enviar('error', { etapa, detalle: error && error.message ? error.message : String(error) });
  };
  window.addEventListener('error', (evento) => fallar(evento.error || evento.message));
  window.addEventListener('unhandledrejection', (evento) => fallar(evento.reason));
  window.recibirParte = (parte) => partes.push(parte);

  const clasificar = async ({ model, metadata, pesos, imagen }) => {
    let modelo;
    try {
      if (!Array.isArray(model.weightsManifest) || model.weightsManifest.length !== 1 ||
          model.weightsManifest[0].paths.length !== 1 ||
          model.weightsManifest[0].paths[0] !== 'weights.bin' ||
          !Array.isArray(metadata.labels) || !metadata.labels.length) {
        throw new Error('model.json o metadata.json no tiene el formato exportado esperado.');
      }
      // CPU evita depender del contexto WebGL del WebView oculto para una sola foto.
      if (!(await tf.setBackend('cpu'))) throw new Error('TensorFlow.js no pudo habilitar el backend CPU.');
      await tf.ready();
      avanzar('modelo', 'TensorFlow ' + tf.version.tfjs + ', backend ' + tf.getBackend() + '; cargando topología y pesos');
      const binario = atob(pesos);
      const bytes = new Uint8Array(binario.length);
      for (let i = 0; i < bytes.length; i++) bytes[i] = binario.charCodeAt(i);
      modelo = await tf.loadLayersModel(tf.io.fromMemory({
        modelTopology: model.modelTopology,
        weightSpecs: model.weightsManifest[0].weights,
        weightData: bytes.buffer,
      }));
      const clasificador = new tmImage.CustomMobileNet(modelo, metadata);
      avanzar('imagen', 'Modelo cargado; decodificando JPEG');
      const foto = new Image();
      await new Promise((resolve, reject) => {
        foto.onload = resolve;
        foto.onerror = () => reject(new Error('El navegador no pudo decodificar el JPEG.'));
        foto.src = 'data:image/jpeg;base64,' + imagen;
      });
      avanzar('inferencia', foto.naturalWidth + 'x' + foto.naturalHeight +
        '; preprocesamiento Teachable Machine a ' + metadata.imageSize + ' px');
      const predicciones = await clasificador.predict(foto);
      if (!fallo) enviar('prediccion', { predicciones });
    } catch (error) {
      fallar(error);
    } finally {
      // CustomMobileNet.dispose() en esta versión accede a truncatedModel, que este modelo no contiene.
      if (modelo) {
        try { modelo.dispose(); } catch (error) {
          enviar('etapa', { etapa: 'prediccion', detalle: 'Liberación de tensores: ' + error.message });
        }
      }
    }
  };

  window.recibirCompleto = (destino) => {
    const dato = partes.join('');
    partes.length = 0;
    if (fallo) return;
    try {
      avanzar(destino, 'Recursos recibidos');
      if (destino === 'modelo') {
        clasificar(JSON.parse(dato));
        return;
      }
      const script = document.createElement('script');
      script.textContent = dato;
      document.head.appendChild(script);
      if (destino === 'runtime-tensorflow' && !window.tf?.loadLayersModel) {
        throw new Error('TensorFlow.js no registró su API en la WebView.');
      }
      if (destino === 'runtime-teachable-machine' && !window.tmImage?.CustomMobileNet) {
        throw new Error('Teachable Machine no registró CustomMobileNet en la WebView.');
      }
    } catch (error) {
      fallar(error);
    }
  };
  enviar('listo');
</script></body></html>` };
const origins = ['about:blank'];
const CHUNK_SIZE = 64 * 1024;
const TIMEOUT_MS = 90000;
const etapasWebView = new Set([
  'webview', 'runtime-tensorflow', 'runtime-teachable-machine', 'modelo', 'imagen', 'inferencia', 'prediccion',
]);

function detalleSeguro(valor) {
  return String(valor || 'Sin detalle')
    .replace(/data:[^\s"'<>]+/gi, '[datos omitidos]')
    .replace(/([a-z0-9+/_=-]{32,}(?:\.[a-z0-9+/_=-]+)*)/gi, '[datos omitidos]')
    .replace(/(?:https?|file):\/\/[^\s"'<>]+/gi, '[URL omitida]')
    .replace(/\s+/g, ' ').slice(0, 280);
}

function enviar(webview, dato, destino) {
  for (let inicio = 0; inicio < dato.length; inicio += CHUNK_SIZE) {
    webview.injectJavaScript(
      'window.recibirParte(' + JSON.stringify(dato.slice(inicio, inicio + CHUNK_SIZE)) + ');true;',
    );
  }
  webview.injectJavaScript('window.recibirCompleto(' + JSON.stringify(destino) + ');true;');
}

export default function ClasificadorFoto({ imagen, onResultado, onError }) {
  const webview = useRef(null);
  const estado = useRef('esperando');
  const etapa = useRef('webview');

  useEffect(() => {
    console.info('[Buscar con foto] webview: iniciando');
    const timer = setTimeout(() => {
      if (estado.current === 'terminado') return;
      estado.current = 'terminado';
      console.warn('[Buscar con foto] timeout en ' + etapa.current);
      onError('El análisis tardó demasiado. Intenta nuevamente.');
    }, TIMEOUT_MS);
    return () => {
      estado.current = 'terminado';
      clearTimeout(timer);
    };
  }, [onError]);

  const avanzar = (nombre, detalle) => {
    etapa.current = nombre;
    console.info('[Buscar con foto] ' + nombre + ': ' + detalleSeguro(detalle));
  };

  const fallar = (nombre, detalle) => {
    if (estado.current === 'terminado') return;
    estado.current = 'terminado';
    console.warn('[Buscar con foto] error en ' + nombre + ': ' + detalleSeguro(detalle));
    if (nombre === 'imagen') {
      onError('No se pudo procesar la foto. Intenta con otra imagen.');
    } else if (nombre === 'inferencia' || nombre === 'prediccion') {
      onError('No se pudo completar el análisis de la foto. Intenta nuevamente.');
    } else {
      onError('No se pudo iniciar el modelo de imagen. Intenta nuevamente.');
    }
  };

  const recibir = async ({ nativeEvent }) => {
    if (estado.current === 'terminado') return;
    let mensaje;
    try {
      mensaje = JSON.parse(nativeEvent.data);
    } catch {
      fallar('puente', 'La WebView devolvió un mensaje que no es JSON.');
      return;
    }
    if (mensaje?.tipo === 'etapa' && etapasWebView.has(mensaje.etapa)) {
      avanzar(mensaje.etapa, mensaje.detalle);
      return;
    }
    if (mensaje?.tipo === 'error') {
      fallar(etapasWebView.has(mensaje.etapa) ? mensaje.etapa : 'puente', mensaje.detalle);
      return;
    }
    try {
      if (mensaje?.tipo === 'listo' && estado.current === 'esperando') {
        estado.current = 'cargando';
        avanzar('pesos', 'Abriendo weights.bin desde los recursos de Expo');
        const asset = await Asset.fromModule(weightsModule).downloadAsync();
        if (estado.current !== 'cargando') return;
        if (!asset.localUri) throw new Error('Expo Asset no devolvió un archivo local.');
        const pesos = await new File(asset.localUri).base64();
        if (estado.current !== 'cargando' || !webview.current) return;
        const bytes = pesos.length * 3 / 4 - (pesos.endsWith('==') ? 2 : pesos.endsWith('=') ? 1 : 0);
        if (!bytes) throw new Error('El archivo de pesos está vacío.');
        avanzar('pesos', bytes + ' bytes leídos');
        estado.current = 'enviando';
        avanzar('puente', 'Enviando runtime y entradas a la WebView');
        enviar(webview.current, tensorflow, 'runtime-tensorflow');
        enviar(webview.current, teachableMachine, 'runtime-teachable-machine');
        enviar(webview.current, JSON.stringify({ model, metadata, pesos, imagen }), 'modelo');
      } else if (mensaje?.tipo === 'prediccion' && estado.current === 'enviando') {
        if (!Array.isArray(mensaje.predicciones) || mensaje.predicciones.length !== metadata.labels.length ||
          mensaje.predicciones.some((item) => !metadata.labels.includes(item?.className) ||
            !Number.isFinite(item.probability) || item.probability < 0 || item.probability > 1)) {
          fallar('prediccion', 'La respuesta no coincide con las etiquetas o probabilidades esperadas.');
          return;
        }
        avanzar('prediccion', mensaje.predicciones.length + ' clases recibidas');
        estado.current = 'terminado';
        onResultado(mensaje.predicciones);
      }
    } catch (error) {
      fallar(etapa.current, error.message);
    }
  };

  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>
      <WebView ref={webview} source={source} originWhitelist={origins}
        onShouldStartLoadWithRequest={({ url }) => url === 'about:blank'}
        onMessage={recibir}
        onError={({ nativeEvent }) => fallar('webview', nativeEvent.description)}
        onRenderProcessGone={() => fallar('webview', 'El proceso de renderizado de Android se cerró.')}
        onContentProcessDidTerminate={() => fallar('webview', 'El proceso de contenido de iOS se cerró.')}
        allowFileAccess={false} cacheEnabled={false} domStorageEnabled={false} javaScriptEnabled />
    </View>
  );
}

