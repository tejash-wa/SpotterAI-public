const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Native build tools can leave transient sockets here that Windows denies to Metro's watcher.
config.resolver.blockList = [
  ...(config.resolver.blockList || []),
  /(?:^|[\\/])\.tmp(?:[\\/]|$)/,
  /(?:^|[\\/])\.build-tools(?:[\\/]|$)/,
];

module.exports = config;
