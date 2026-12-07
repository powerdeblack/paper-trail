// Lets the app see if the X app is installed (Android 11+ package visibility), so a case image
// can go straight to X. Without X, sharing falls back to the system share sheet.
const { withAndroidManifest } = require('expo/config-plugins')

module.exports = function withShareQueries(config) {
  return withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest
    m.queries = m.queries ?? [{}]
    const q = m.queries[0]
    q.package = q.package ?? []
    if (!q.package.some((p) => p.$['android:name'] === 'com.twitter.android')) q.package.push({ $: { 'android:name': 'com.twitter.android' } })
    return c
  })
}
