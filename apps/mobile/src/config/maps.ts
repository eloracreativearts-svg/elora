/**
 * Google Maps Platform key used for street-level addresses (store creation,
 * recce address re-verify, photo GPS stamp).
 *
 * The key that was in the app before ("AIzaSyBvOk…") is INVALID — Google
 * returns REQUEST_DENIED — so every address silently came from OpenStreetMap,
 * whose street data in Indian cities is sparse ("Jodhpur, Jodhpur Tehsil…").
 *
 * To enable Google addresses:
 *   1. console.cloud.google.com → create/select a project with billing on.
 *   2. APIs & Services → Library → enable "Geocoding API"
 *      (and "Places API (New)" for the nearest landmark).
 *   3. Credentials → API key → restrict to Android apps (package
 *      com.eloramob + both SHA-1s below) and to Geocoding API + Places API (New).
 *   4. Paste it below and rebuild the app.
 *
 * Leave it empty and the app falls back to OpenStreetMap as before.
 */
export const GOOGLE_MAPS_API_KEY = 'AIzaSyDVwMbnd5vYvRoSlRszqGnSk1QghuHhsrg';

/** Also look up the nearest landmark ("Near …") with Places API (New). */
export const GOOGLE_PLACES_LANDMARK = true;

/**
 * Sent with every Google request so a key restricted to "Android apps" accepts
 * it (plain HTTP calls don't identify the app on their own). This is the
 * RELEASE keystore (GBS_KEY.jks) SHA-1. Add both fingerprints to the key's
 * Android restriction in Google Cloud:
 *   release: D7:8F:D4:AE:BE:31:18:17:66:48:0A:73:4C:A7:DE:3B:B7:F6:90:1F
 *   debug:   5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25
 */
export const ANDROID_PACKAGE = 'com.eloramob';
export const ANDROID_CERT_SHA1 = 'D78FD4AEBE31181766480A734CA7DE3BB7F6901F';

/** Headers that identify this app to Google APIs (Android key restriction). */
export const googleAppHeaders = (): Record<string, string> => ({
  'X-Android-Package': ANDROID_PACKAGE,
  'X-Android-Cert': ANDROID_CERT_SHA1,
});
