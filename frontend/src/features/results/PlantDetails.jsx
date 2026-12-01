// Details panel for one plant (a modal <dialog>): photo and credit, why it scored what it did,
// model rank confidence and notes, and where to buy it. Esc, the close button or a click outside closes it.
import { useEffect, useRef } from 'react';
import Icon from '../../components/ui/Icon';
import ScoreRing from './ScoreRing';
import PlantPhoto from './PlantPhoto';
import BuyLinks from './BuyLinks';
import styles from './PlantDetails.module.css';

const FORM_LABEL = { tree: 'Tree', shrub: 'Shrub', palm: 'Palm' };

export default function PlantDetails({ plant, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    if (plant && !dialog.open) dialog.showModal();
    if (!plant && dialog.open) dialog.close();
    return undefined;
  }, [plant]);

  const photo = plant?.image;
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="plant-details-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close(); // click on the backdrop
      }}
    >
      {plant && (
        <div className={styles.inner}>
          <button type="button" className={styles.close} onClick={() => ref.current.close()} aria-label="Close">
            ×
          </button>
          <PlantPhoto plant={plant} photo={photo} className={styles.photo} />
          {photo?.credit && (
            <p className={styles.credit}>
              Photo:{' '}
              {photo.source_url ? (
                <a href={photo.source_url} target="_blank" rel="noopener noreferrer">
                  {photo.credit}
                </a>
              ) : (
                photo.credit
              )}
              {photo.license ? `, ${photo.license}` : ''}
            </p>
          )}

          <div className={styles.head}>
            <div>
              <h2 id="plant-details-title" className={styles.name}>
                {plant.common_name}
              </h2>
              <p className={styles.latin}>
                {FORM_LABEL[plant.form] && (
                  <span className={styles.form}>
                    <Icon name={plant.form} size={14} />
                    {FORM_LABEL[plant.form]}
                  </span>
                )}
                <i>{plant.scientific_name}</i>
              </p>
            </div>
            <ScoreRing score={plant.score} />
          </div>
          {plant.summary && <p className={styles.summary}>{plant.summary}</p>}
          {plant.tags?.length > 0 && (
            <ul className={styles.tags}>
              {plant.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}

          {plant.score_breakdown?.length > 0 && (
            <section className={styles.section}>
              <h3 className={styles.h3}>Why this score</h3>
              {plant.score_breakdown.map((b) => {
                const pct = Math.round(Math.max(0, Math.min(1, b.value)) * 100);
                return (
                  <div key={b.label} className={styles.bar}>
                    <span>{b.label}</span>
                    <span className={styles.track}>
                      <span style={{ width: `${pct}%` }} />
                    </span>
                    <span className={styles.pct}>{pct}%</span>
                  </div>
                );
              })}
              {plant.notes?.map((n) => (
                <p key={n} className={styles.note}>
                  {n}
                </p>
              ))}
            </section>
          )}

          <div className={styles.buy}>
            <BuyLinks buy={plant.buy} price={plant.price} />
          </div>
        </div>
      )}
    </dialog>
  );
}
