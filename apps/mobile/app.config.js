// Dynamic Expo config: everything lives in app.json; this file only adds per-build-profile tweaks.
// ALLOW_HTTP=1 (eas.json "development" / "preview") lets a test APK reach an http:// server on the LAN.
// Production builds keep Android's default: HTTPS only.
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ['expo-build-properties', { android: { usesCleartextTraffic: process.env.ALLOW_HTTP === '1' } }],
  ],
});
