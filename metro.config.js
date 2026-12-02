const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('bin');
config.transformer.babelTransformerPath = require.resolve('./metro.ai-transformer');

module.exports = config;
