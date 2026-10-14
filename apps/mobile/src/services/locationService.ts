import { PermissionsAndroid, Platform, Alert, Linking, AppState } from 'react-native';
import { GOOGLE_MAPS_API_KEY, GOOGLE_PLACES_LANDMARK, googleAppHeaders } from '../config/maps';
import Geolocation from '@react-native-community/geolocation';

// Configure Geolocation safely for Android and iOS
try {
  Geolocation.setRNConfiguration({
    skipPermissionRequests: true, // Manage permissions via PermissionsAndroid to avoid bridge collisions
    authorizationLevel: 'whenInUse',
    locationProvider: 'android', // Use stable Android LocationManager to eliminate PlayServices callback crashes
  });
} catch (e) {
  console.warn('Failed to set Geolocation configuration:', e);
}

export interface LocationData {
  latitude: number;
  longitude: number;
  address?: string;
  accuracy?: number;
  timestamp?: number;
}

export interface AddressComponents {
  placeName?: string;      // Store / building / establishment name
  street?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  formattedAddress?: string;
}

export interface LocationOverlayConfig {
  enabled: boolean;
  mapSize: number;
  showAddress: boolean;
  showCoordinates: boolean;
  showTimestamp: boolean;
  position: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
}

/** Why a location request failed in a way the user can fix. */
export type LocationIssue = 'LOCATION_OFF' | 'PERMISSION_DENIED';

const makeLocationError = (code: LocationIssue, message: string) => {
  const err: any = new Error(message);
  err.code = code;
  return err;
};

/** LOCATION_OFF / PERMISSION_DENIED if the error is one the user can fix, else null. */
export const getLocationIssue = (err: any): LocationIssue | null => {
  if (err?.code === 'LOCATION_OFF' || err?.code === 'PERMISSION_DENIED') return err.code;
  return null;
};

class LocationService {
  async requestLocationPermission(): Promise<boolean> {
    if (Platform.OS === 'android') {
      try {
        // Android 12+ (API 31+) requires requesting both FINE and COARSE together
        const results = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]);

        const fineGranted = results[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
        const coarseGranted = results[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;

        return fineGranted || coarseGranted;
      } catch (err) {
        console.error('Location permission request error:', err);
        return false;
      }
    }
    return true;
  }

  async checkLocationPermission(): Promise<boolean> {
    if (Platform.OS === 'android') {
      try {
        const fineGranted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
        );
        if (fineGranted) return true;

        const coarseGranted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION
        );
        return coarseGranted;
      } catch (err) {
        console.error('Location permission check error:', err);
        return false;
      }
    }
    return true;
  }

  async checkFineLocationPermission(): Promise<boolean> {
    if (Platform.OS === 'android') {
      try {
        return await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
        );
      } catch (err) {
        console.error('Fine location permission check error:', err);
        return false;
      }
    }
    return true;
  }

  /**
   * Get the current GPS position with high accuracy first, falling back to network/cell location if needed.
   */
  async getCurrentLocation(): Promise<LocationData> {
    const hasPermission = await this.checkLocationPermission();
    if (!hasPermission) {
      const granted = await this.requestLocationPermission();
      if (!granted) {
        throw makeLocationError('PERMISSION_DENIED', 'Location permission denied. Please grant location access in device settings.');
      }
    }

    // Android 12+ Security check: only request high accuracy (GPS) if FINE location is granted
    const hasFinePermission = await this.checkFineLocationPermission();

    if (hasFinePermission) {
      // Try high accuracy (GPS) first
      try {
        return await this.fetchPosition({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 10000,
        });
      } catch (highAccuracyError) {
        console.warn('High accuracy location failed or timed out, trying standard accuracy fallback:', highAccuracyError);
      }
    }

    // Fallback to standard/network accuracy (safe for coarse-only permissions too)
    try {
      return await this.fetchPosition({
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 60000,
      });
    } catch (fallbackError: any) {
      console.error('All location attempts failed:', fallbackError);
      // @react-native-community/geolocation reports "location switched off" as
      // POSITION_UNAVAILABLE (code 2) with "No location provider available"
      // (Android) — it never shows the system "Turn on location" dialog itself.
      const msg = String(fallbackError?.message || '');
      if (fallbackError?.code === 1) {
        throw makeLocationError('PERMISSION_DENIED', 'Location permission denied. Please grant location access in settings.');
      }
      if (/no location provider|location not available|disabled/i.test(msg) || (Platform.OS === 'ios' && fallbackError?.code === 2)) {
        throw makeLocationError('LOCATION_OFF', 'Location (GPS) is turned off. Please turn it on.');
      }
      throw new Error('Unable to retrieve GPS coordinates. Please ensure Location (GPS) is turned ON in your phone settings.');
    }
  }

  /**
   * Ask the user to turn on location (or grant permission) and send them to the
   * right settings screen. Resolves true once they come back to the app after
   * tapping "Turn on", false if they cancel.
   */
  promptToEnableLocation(issue: LocationIssue, purpose = 'This needs your current GPS location.'): Promise<boolean> {
    const isOff = issue === 'LOCATION_OFF';
    return new Promise((resolve) => {
      Alert.alert(
        isOff ? 'Turn on Location' : 'Allow Location Access',
        isOff
          ? `${purpose} Your phone's Location (GPS) is off. Turn it on, then come back to the app.`
          : `${purpose} Please allow location access for this app in Settings, then come back.`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          {
            text: isOff ? 'Turn on' : 'Open Settings',
            onPress: async () => {
              // Wait for the user to return from Settings before retrying.
              let sub: any;
              const done = () => { sub?.remove(); resolve(true); };
              sub = AppState.addEventListener('change', (state) => { if (state === 'active') done(); });
              try {
                if (isOff && Platform.OS === 'android') {
                  await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
                } else {
                  await Linking.openSettings();
                }
              } catch (e) {
                console.warn('Could not open location settings:', e);
                sub?.remove();
                resolve(false);
              }
            },
          },
        ],
        { cancelable: false }
      );
    });
  }

  /**
   * getCurrentLocation(), but if location is off / permission denied, prompt
   * the user to fix it and retry once. Still throws if they cancel.
   */
  async getCurrentLocationWithPrompt(purpose?: string): Promise<LocationData> {
    try {
      return await this.getCurrentLocation();
    } catch (err) {
      const issue = getLocationIssue(err);
      if (!issue) throw err;
      const fixed = await this.promptToEnableLocation(issue, purpose);
      if (!fixed) throw err;
      // Give the GPS provider a moment to come up after being switched on.
      await new Promise((r) => setTimeout(r, 800));
      return await this.getCurrentLocation();
    }
  }

  private fetchPosition(options: { enableHighAccuracy: boolean; timeout: number; maximumAge: number }): Promise<LocationData> {
    return new Promise((resolve, reject) => {
      let isSettled = false;

      // Safety timeout guard in JS to prevent hanging or duplicate callback resolution
      const timer = setTimeout(() => {
        if (!isSettled) {
          isSettled = true;
          reject(new Error(`Location request timed out after ${options.timeout}ms`));
        }
      }, options.timeout + 1500);

      try {
        Geolocation.getCurrentPosition(
          (position) => {
            if (!isSettled) {
              isSettled = true;
              clearTimeout(timer);
              if (position && position.coords) {
                resolve({
                  latitude: position.coords.latitude,
                  longitude: position.coords.longitude,
                  accuracy: position.coords.accuracy,
                  timestamp: position.timestamp,
                });
              } else {
                reject(new Error('Invalid location coordinates returned by device'));
              }
            }
          },
          (error) => {
            if (!isSettled) {
              isSettled = true;
              clearTimeout(timer);
              reject(error || new Error('Failed to acquire location'));
            }
          },
          options
        );
      } catch (err) {
        if (!isSettled) {
          isSettled = true;
          clearTimeout(timer);
          reject(err);
        }
      }
    });
  }

  /**
   * Reverse geocode coordinates to a human-readable address.
   *
   * Store creation, the recce address and the photo GPS stamp all use this.
   * OpenStreetMap (Nominatim) gives the street-level address; BigDataCloud is
   * only a city/district-level fallback ("Jodhpur, Jodhpur, Jodhpur Tehsil").
   * The recce flow used to fire many lookups at once (form open + every camera
   * open), Nominatim throttled them (~1 req/s policy) and they silently fell
   * back. So: reuse nearby recent results, queue Nominatim calls, retry it,
   * and only keep a fallback result briefly so the next lookup tries again.
   */
  async reverseGeocode(latitude: number, longitude: number): Promise<AddressComponents> {
    const cached = this.findCachedAddress(latitude, longitude);
    if (cached) return cached;

    const key = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
    const pending = this.geocodeInFlight.get(key);
    if (pending) return pending;

    const job = (async () => {
      // 1. Google (best street/area/landmark data for India) — when a key is set.
      const google = await this.reverseGeocodeGoogle(latitude, longitude);
      if (google) {
        this.cacheAddress(latitude, longitude, google, false);
        return google;
      }
      // 2. OpenStreetMap.
      const osm = await this.reverseGeocodeOSM(latitude, longitude);
      if (osm) {
        this.cacheAddress(latitude, longitude, osm, false);
        return osm;
      }
      const fallback = await this.reverseGeocodeBigDataCloud(latitude, longitude);
      if (fallback) {
        this.cacheAddress(latitude, longitude, fallback, true);
        return fallback;
      }
      return { formattedAddress: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` } as AddressComponents;
    })();

    this.geocodeInFlight.set(key, job);
    try {
      return await job;
    } finally {
      this.geocodeInFlight.delete(key);
    }
  }

  // ---- geocode cache: reuse an address looked up within ~30 m recently ----
  private geocodeCache: Array<{ lat: number; lng: number; at: number; approximate: boolean; address: AddressComponents }> = [];
  private geocodeInFlight = new Map<string, Promise<AddressComponents>>();
  private lastNominatimAt = 0;
  private nominatimQueue: Promise<void> = Promise.resolve();

  private distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
    const R = 6371000;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(bLat - aLat);
    const dLng = toRad(bLng - aLng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  private findCachedAddress(lat: number, lng: number): AddressComponents | null {
    const now = Date.now();
    // Street-level results live 10 min; city-level fallbacks only 1 min.
    this.geocodeCache = this.geocodeCache.filter((e) => now - e.at < (e.approximate ? 60_000 : 600_000));
    const near = this.geocodeCache
      .filter((e) => this.distanceMeters(lat, lng, e.lat, e.lng) <= 30)
      .sort((a, b) => Number(a.approximate) - Number(b.approximate) || b.at - a.at);
    return near.length ? near[0].address : null;
  }

  private cacheAddress(lat: number, lng: number, address: AddressComponents, approximate: boolean) {
    this.geocodeCache.unshift({ lat, lng, at: Date.now(), approximate, address });
    if (this.geocodeCache.length > 30) this.geocodeCache.length = 30;
  }

  /** Run Nominatim calls one at a time, at most ~1 per 1.1 s (their usage policy). */
  private scheduleNominatim<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.nominatimQueue.then(async () => {
      const wait = this.lastNominatimAt + 1100 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.lastNominatimAt = Date.now();
      return fn();
    });
    this.nominatimQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  /**
   * Street-level address from Google Geocoding (+ optional nearest landmark
   * from Places). Best coverage for Indian addresses. Null if no key / error.
   */
  private async reverseGeocodeGoogle(latitude: number, longitude: number): Promise<AddressComponents | null> {
    if (!GOOGLE_MAPS_API_KEY) return null;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&language=en&key=${GOOGLE_MAPS_API_KEY}`,
        { signal: controller.signal, headers: googleAppHeaders() }
      );
      clearTimeout(timeoutId);
      const data = await res.json();
      if (data.status !== 'OK' || !Array.isArray(data.results) || data.results.length === 0) {
        console.warn('Google geocode:', data.status, data.error_message || '');
        return null;
      }

      // Prefer the most precise result (a real street address / building),
      // not a plus code or a whole-city result.
      const rank = (r: any) => {
        const t: string[] = r.types || [];
        if (t.includes('street_address') || t.includes('premise') || t.includes('subpremise')) return 0;
        if (t.includes('establishment') || t.includes('point_of_interest')) return 1;
        if (t.includes('route')) return 2;
        if (t.includes('neighborhood') || t.some((x) => x.startsWith('sublocality'))) return 3;
        if (t.includes('plus_code')) return 9;
        return 5;
      };
      const best = [...data.results].sort((a: any, b: any) => rank(a) - rank(b))[0];

      // Merge components from all results so missing pieces (e.g. PIN) get filled.
      const comp = (type: string) => {
        for (const r of [best, ...data.results]) {
          const c = (r.address_components || []).find((x: any) => (x.types || []).includes(type));
          if (c) return c.long_name as string;
        }
        return '';
      };
      const houseNo = [comp('subpremise'), comp('premise'), comp('street_number')].filter(Boolean).join(', ');
      const route = comp('route');
      const area = [comp('sublocality_level_2'), comp('sublocality_level_1') || comp('neighborhood')]
        .filter(Boolean)
        .filter((v, i, a) => a.indexOf(v) === i)
        .join(', ');
      const city = comp('locality') || comp('administrative_area_level_3');
      const district = comp('administrative_area_level_2');
      const state = comp('administrative_area_level_1');
      const postalCode = comp('postal_code');
      const country = comp('country');
      const street = [houseNo, route].filter(Boolean).join(', ');

      let landmark = '';
      if (GOOGLE_PLACES_LANDMARK) landmark = await this.nearestLandmarkGoogle(latitude, longitude);

      // Google's formatted_address is already a complete postal address; use
      // it for the best result unless it's only a plus code.
      const isPlusCodeOnly = (best.types || []).includes('plus_code');
      const seen = new Set<string>();
      const built = [street, area, city, district, state, postalCode, country].filter((p) => {
        const k = String(p || '').trim().toLowerCase();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      }).join(', ');
      const base = !isPlusCodeOnly && best.formatted_address ? best.formatted_address : built;
      const formattedAddress = landmark && !base.toLowerCase().includes(landmark.toLowerCase())
        ? `Near ${landmark}, ${base}`
        : base;

      return {
        placeName: landmark || undefined,
        street: [street, area].filter(Boolean).join(', '),
        city,
        district,
        state,
        country,
        postalCode,
        formattedAddress,
      };
    } catch (e) {
      console.warn('Google geocode error:', e);
      return null;
    }
  }

  /** Nearest named landmark within ~150 m (Places API (New) searchNearby). '' if none/off. */
  private async nearestLandmarkGoogle(latitude: number, longitude: number): Promise<string> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
          'X-Goog-FieldMask': 'places.displayName,places.location',
          ...googleAppHeaders(),
        },
        body: JSON.stringify({
          maxResultCount: 5,
          rankPreference: 'DISTANCE',
          languageCode: 'en',
          locationRestriction: { circle: { center: { latitude, longitude }, radius: 150 } },
        }),
      });
      clearTimeout(timeoutId);
      const data = await res.json();
      if (!res.ok) {
        console.warn('Google Places (New):', data?.error?.status, data?.error?.message || '');
        return '';
      }
      const near = (data.places || []).find((p: any) => p?.displayName?.text);
      return near?.displayName?.text || '';
    } catch {
      return '';
    }
  }

  /** Street-level address from OpenStreetMap, with retries. Null if unavailable. */
  private async reverseGeocodeOSM(latitude: number, longitude: number): Promise<AddressComponents | null> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await this.scheduleNominatim(async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
            {
              headers: {
                'User-Agent': 'EloraMobileApp/1.0 (contact@elora.com)',
                'Accept-Language': 'en',
              },
              signal: controller.signal,
            }
          );
          if (!response.ok) {
            console.warn(`OSM reverse geocode HTTP ${response.status} (attempt ${attempt + 1})`);
            return response.status === 429 || response.status >= 500 ? 'retry' : null;
          }
          const data = await response.json();
          if (!data || !data.address) return null;
          const addr = data.address;
          const street = [addr.house_number, addr.road || addr.street || addr.pedestrian || addr.footway]
            .filter(Boolean)
            .join(' ');
          const city = addr.city || addr.town || addr.village || addr.suburb || addr.county || '';
          const district = addr.state_district || addr.county || '';
          const state = addr.state || addr.region || '';
          const country = addr.country || '';
          const postalCode = addr.postcode || '';
          const placeName = addr.amenity || addr.shop || addr.building || addr.office || '';
          const formattedParts = [placeName, street, city, state, postalCode, country].filter(Boolean);
          const formattedAddress = data.display_name || formattedParts.join(', ');
          return { placeName, street, city, district, state, country, postalCode, formattedAddress } as AddressComponents;
        } catch (osmError: any) {
          console.warn(`OSM reverse geocode ${osmError?.name === 'AbortError' ? 'timeout' : 'error'} (attempt ${attempt + 1})`);
          return 'retry';
        } finally {
          clearTimeout(timeoutId);
        }
      });
      if (result && result !== 'retry') return result;
      if (result === null) return null;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
    return null;
  }

  /** City/district-level fallback (BigDataCloud). Never invents a street. */
  private async reverseGeocodeBigDataCloud(latitude: number, longitude: number): Promise<AddressComponents | null> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);
      if (!response.ok) return null;
      const data = await response.json();
      // The most specific *named place* (neighbourhood / suburb), not the tehsil.
      const informative: any[] = data.localityInfo?.informative || [];
      const neighbourhood =
        informative
          .filter((i: any) => i?.name && !/tehsil|tahsil|district|state|country|india|time zone|plate/i.test(i.description || i.name))
          .sort((a: any, b: any) => (b.order || 0) - (a.order || 0))[0]?.name || '';
      const locality = data.locality && !/tehsil|tahsil/i.test(data.locality) ? data.locality : '';
      const city = data.city || data.localityInfo?.administrative?.[2]?.name || '';
      const state = data.principalSubdivision || data.localityInfo?.administrative?.[1]?.name || '';
      const country = data.countryName || '';
      const postalCode = data.postcode || '';
      const street = [neighbourhood, locality].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(', ');
      // De-duplicate repeated names ("Jodhpur, Jodhpur") case-insensitively.
      const seen = new Set<string>();
      const parts = [street, city, state, postalCode, country].filter((p) => {
        const k = String(p || '').trim().toLowerCase();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      const formattedAddress = parts.join(', ') || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
      return { street, city, state, country, postalCode, formattedAddress };
    } catch (bdcError) {
      console.warn('BigDataCloud reverse geocode error:', bdcError);
      return null;
    }
  }

  /**
   * Build formatted address string from individual components
   */
  private buildFormattedAddress(components: AddressComponents): string {
    const parts: string[] = [];
    if (components.placeName) parts.push(components.placeName);
    if (components.street) parts.push(components.street);
    if (components.city) parts.push(components.city);
    if (components.state) parts.push(components.state);
    if (components.postalCode) parts.push(components.postalCode);
    if (components.country) parts.push(components.country);
    return parts.filter(p => p && p.trim().length > 0).join(', ');
  }

  /**
   * Generate a reliable static map URL for embedding in photos without requiring paid API keys.
   */
  getStaticMapUrl(latitude: number, longitude: number, size: number = 80, zoom: number = 15): string {
    // Yandex Static Maps provides free, reliable static map tiles with markers
    const s = Math.min(Math.max(size, 60), 300);
    return `https://static-maps.yandex.ru/1.x/?ll=${longitude.toFixed(6)},${latitude.toFixed(6)}&z=${zoom}&l=map&size=${s},${s}&pt=${longitude.toFixed(6)},${latitude.toFixed(6)},pm2rdm`;
  }

  async getLocationForImageEmbedding(): Promise<{
    location: LocationData;
    address: AddressComponents;
    mapUrl: string;
  }> {
    const location = await this.getCurrentLocation();
    const address = await this.reverseGeocode(location.latitude, location.longitude);
    const mapUrl = this.getStaticMapUrl(location.latitude, location.longitude, 120, 15);

    return {
      location,
      address,
      mapUrl,
    };
  }

  /**
   * Format location data for display
   */
  formatLocationForDisplay(location: LocationData, address: AddressComponents): {
    coordinates: string;
    address: string;
    timestamp: string;
  } {
    return {
      coordinates: `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`,
      address: address.formattedAddress || `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`,
      timestamp: new Date(location.timestamp || Date.now()).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
    };
  }
}

export const locationService = new LocationService();