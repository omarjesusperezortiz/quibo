const { quiboBrandingBabelPlugin } = require('../config/quibo-branding/quibo-branding.mjs')

module.exports = function (api) {
  api.cache(true)
  return {
    presets: ['babel-preset-expo'],
    plugins: [quiboBrandingBabelPlugin, './scripts/babel-plugin-lucide-direct-imports.cjs']
  }
}
