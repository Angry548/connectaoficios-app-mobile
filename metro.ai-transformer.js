const path = require('node:path');

const expoTransformer = require(require.resolve('@expo/metro-config/babel-transformer', {
  paths: [path.dirname(require.resolve('expo/package.json'))],
}));

const browserBundles = /(?:^|[\\/])node_modules[\\/]@(?:tensorflow[\\/]tfjs[\\/]dist[\\/]tf\.min|teachablemachine[\\/]image[\\/]dist[\\/]teachablemachine-image\.min)\.js$/;
const teachableMachineBundle = /[\\/]@teachablemachine[\\/]image[\\/]dist[\\/]teachablemachine-image\.min\.js$/;

module.exports.transform = (input) => {
  if (!browserBundles.test(input.filename)) return expoTransformer.transform(input);

  // seedrandom uses indirect eval to find the global object. Here the bundle
  // always runs in a browser WebView, where globalThis is already available.
  const src = teachableMachineBundle.test(input.filename)
    ? input.src.replace("var global = (0, eval)('this'),", 'var global = globalThis,')
    : input.src;

  return expoTransformer.transform({ ...input, src: `module.exports = ${JSON.stringify(src)};` });
};
