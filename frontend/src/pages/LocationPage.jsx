// Step 1: photo of the plot and its location (photo GPS, current location, map pin or area list).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/layout/PageHeader';
import StepProgress from '../components/ui/StepProgress';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Notice from '../components/ui/Notice';
import Icon from '../components/ui/Icon';
import Mascot from '../components/mascot/Mascot';
import PhotoPicker from '../features/location/PhotoPicker';
import LocationMap from '../features/location/LocationMap';
import AreaSelect from '../features/location/AreaSelect';
import { usePlan } from '../context/PlanContext';
import { checkPhoto, getNearestSite } from '../services/plantifyApi';
import { ROUTES } from '../constants/routes';
import { formatCoords, siteName } from '../utils/format';
import styles from './LocationPage.module.css';

export default function LocationPage() {
  const navigate = useNavigate();
  const { plan, setPhoto, setPhotoFile, setPhotoAnalysis, setPhotoChecking, setSpacePrefilled, setBurntPrefilled, setSaltSign, setAnswer, setLocation, clearLocation } = usePlan();
  const { location, photo } = plan;
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(null); // 'gps' | 'lookup' | null
  const [message, setMessage] = useState(null); // { tone, text }

  async function setPoint(lat, lon, source) {
    setBusy('lookup');
    setMessage(null);
    try {
      const res = await getNearestSite(lat, lon);
      setLocation({
        lat,
        lon,
        source,
        site: res.site,
        distance_km: res.distance_km ?? null,
        distance_to_sea_km: res.distance_to_sea_km ?? null,
        within_2km_sea: Boolean(res.within_2km_sea),
      });
    } catch (err) {
      if (err.status === 422) {
        clearLocation();
      }
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  }

  async function handlePhoto({ name, gps, file }) {
    setPhoto({ name, hasGps: !!gps });
    setPhotoFile(file || null);
    setPhotoAnalysis(null);
    setSpacePrefilled(false);
    setBurntPrefilled(false);

    if (file) {
      setPhotoChecking(true);
      checkPhoto(file, {})
        .then((res) => {
          if (res && !res.skipped) {
            setPhotoAnalysis(res);
            if (res.suggested_answers?.space_id && plan.answers.space === undefined) {
              setAnswer('space', res.suggested_answers.space_id);
              setSpacePrefilled(true);
            }
            if (res.suggested_answers?.burnt === true && plan.answers.salt_signs?.burnt === undefined) {
              setSaltSign('burnt', true);
              setBurntPrefilled(true);
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          setPhotoChecking(false);
        });
    } else {
      setPhotoChecking(false);
    }

    if (gps) {
      await setPoint(gps.lat, gps.lon, 'photo');
    } else if (!location) {
      useCurrentLocation({ fromPhotoFallback: true });
    }
  }

  function useCurrentLocation({ fromPhotoFallback = false } = {}) {
    const noGpsHint = 'No GPS in photo (WhatsApp or Android gallery often removes it). Tap Use my current location, pick from Files, or drop a pin.';
    if (!navigator.geolocation) {
      setMessage({
        tone: fromPhotoFallback ? 'info' : 'error',
        text: fromPhotoFallback ? noGpsHint : 'Your browser cannot share its location. Choose your area from the list.',
      });
      return;
    }
    setBusy('gps');
    setMessage(
      fromPhotoFallback
        ? { tone: 'info', text: 'No GPS in photo — checking your current location instead…' }
        : null,
    );
    navigator.geolocation.getCurrentPosition(
      (pos) => setPoint(pos.coords.latitude, pos.coords.longitude, 'gps'),
      (err) => {
        setBusy(null);
        if (fromPhotoFallback) {
          setMessage({ tone: 'info', text: noGpsHint });
          return;
        }
        setMessage({
          tone: 'error',
          text:
            err.code === 1
              ? 'Location permission was blocked. Allow it in your browser, or choose your area from the list.'
              : 'Could not find your location. Try again, or choose your area from the list.',
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  async function chooseArea(site) {
    setMessage(null);
    try {
      const res = await getNearestSite(site.lat, site.lon);
      setLocation({
        lat: site.lat,
        lon: site.lon,
        source: 'list',
        site,
        distance_km: 0,
        distance_to_sea_km: res.distance_to_sea_km ?? null,
        within_2km_sea: Boolean(res.within_2km_sea),
      });
    } catch (_err) {
      setLocation({
        lat: site.lat,
        lon: site.lon,
        source: 'list',
        site,
        distance_km: 0,
        within_2km_sea: site.site_type === 'coastal',
      });
    }
  }

  const mascotPose = busy ? 'think' : moving ? 'listen' : location ? 'point' : 'idle';

  return (
    <div className={`container page-enter ${styles.page}`}>
      <StepProgress current={1} />
      <PageHeader
        backTo={ROUTES.home}
        title="Your plot"
        subtitle="A clear photo of the ground and where it is."
        action={<Mascot pose={mascotPose} size={64} toward="right" />}
      />

      <div className={styles.grid}>
        <section aria-label="Photo of the land" className={styles.photoCol}>
          <p className={styles.label}>Photo of the land</p>
          <PhotoPicker photo={photo} onPhoto={handlePhoto} />
        </section>

        <section aria-label="Location" className={styles.placeCol}>
          <p className={styles.label}>Location</p>
          <Card padded={false} className={styles.mapCard}>
            <LocationMap point={location} moving={moving} onPick={(lat, lon) => setPoint(lat, lon, 'map')} />
            <div className={styles.place}>
              <span className={styles.placeIcon}>
                <Icon name="pin" size={18} />
              </span>
              <div className={styles.placeText} aria-live="polite">
                <p className={styles.placeName}>{location ? siteName(location.site) : 'Set your location'}</p>
                <p className={styles.placeMeta}>
                  {busy === 'lookup'
                    ? 'Finding the nearest reference site…'
                    : location
                      ? `${formatCoords(location.lat, location.lon)}${location.distance_km ? ` · ${location.distance_km} km from reference site` : ''}`
                      : 'Use a photo with GPS, your current location, or the map'}
                </p>
              </div>
              <button type="button" className={styles.moveBtn} onClick={() => setMoving((m) => !m)} aria-pressed={moving}>
                {moving ? 'Done' : 'Move pin'}
              </button>
            </div>
          </Card>
          {moving && <p className={styles.hint}>Tap the map or drag the pin to your plot.</p>}

          <div className={styles.controls}>
            <Button variant="secondary" icon="crosshair" block onClick={useCurrentLocation} loading={busy === 'gps'}>
              Use my current location
            </Button>
            <AreaSelect selectedId={location?.source === 'list' ? location.site?.site_id : null} onSelect={chooseArea} />
          </div>

          {message && (
            <Notice tone={message.tone} className={styles.message}>
              {message.text}
            </Notice>
          )}
        </section>
      </div>

      <div className={styles.footer}>
        <Button size="lg" iconRight="arrowRight" disabled={!location || busy === 'lookup'} onClick={() => navigate(ROUTES.questions)}>
          Continue
        </Button>
      </div>
    </div>
  );
}
