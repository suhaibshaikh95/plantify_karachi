// Photo of the plot: pick from gallery/files or capture live with rear camera, preview it, and report GPS found inside it.
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/ui/Icon';
import { readPhotoGps } from '../../utils/exif';
import styles from './PhotoPicker.module.css';

/**
 * onPhoto({ name, gps, file }) is called after a photo is chosen; gps is { lat, lon } or null.
 * `photo` is the saved { name, hasGps } (the preview is only kept while the page is open).
 */
export default function PhotoPicker({ photo, onPhoto }) {
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [preview, setPreview] = useState(null);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function handleChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    const gps = await readPhotoGps(file);
    onPhoto({ name: file.name, gps, file });
    e.target.value = '';
  }

  return (
    <div className={styles.photo}>
      {preview ? (
        <img src={preview} alt="Your plot" className={styles.image} onError={() => setPreview(null)} />
      ) : (
        <div className={styles.empty}>
          <div className={styles.emptyMain}>
            <span className={styles.emptyIcon}>
              <Icon name="camera" size={22} />
            </span>
            <div className={styles.emptyCopy}>
              <span className={styles.emptyTitle}>{photo ? 'Add the photo again to see it' : 'Add a photo of the land'}</span>
              <span className={styles.emptyText}>Upload a clear photo of the ground, then confirm your spot on the map.</span>
            </div>
          </div>
          <div className={styles.emptyActions}>
            <button type="button" className={styles.actionBtn} onClick={() => cameraInputRef.current?.click()}>
              Take photo
            </button>
            <button type="button" className={styles.actionBtnSecondary} onClick={() => galleryInputRef.current?.click()}>
              Choose file
            </button>
          </div>
        </div>
      )}

      {photo && (
        <div className={styles.chips}>
          <span className={styles.chip}>{photo.name}</span>
          <span className={`${styles.chip} ${photo.hasGps ? styles.ok : ''}`}>
            {photo.hasGps ? 'GPS found in photo' : 'No GPS in photo'}
          </span>
        </div>
      )}
      {preview && (
        <button type="button" className={styles.replace} onClick={() => galleryInputRef.current?.click()}>
          Replace
        </button>
      )}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="visually-hidden"
        onChange={handleChange}
        aria-label="Take a photo of the land"
        tabIndex={-1}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="visually-hidden"
        onChange={handleChange}
        aria-label="Choose a photo of the land"
        tabIndex={-1}
      />
    </div>
  );
}
