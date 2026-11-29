// Reads GPS coordinates from JPEG, HEIC/HEIF (iPhone/Mac Photos), PNG, TIFF, or WebP in the browser.
// Returns { lat, lon } or null if the file has no embedded GPS metadata.
import exifr from 'exifr';

export async function readPhotoGps(file) {
  try {
    const gps = await exifr.gps(file);
    if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude)) {
      if (gps.latitude === 0 && gps.longitude === 0) return null;
      return { lat: gps.latitude, lon: gps.longitude };
    }
    return null;
  } catch {
    return null;
  }
}
