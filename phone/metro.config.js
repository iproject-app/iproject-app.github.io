const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

// The rules for money, bills, names and schedules are the site's own files.
const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, '../src/lib')];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
module.exports = config;
