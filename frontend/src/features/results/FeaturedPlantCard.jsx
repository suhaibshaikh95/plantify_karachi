// A top recommendation: large card with photo, why it fits, suitability, price and where to buy.
import Icon from '../../components/ui/Icon';
import ScoreRing from './ScoreRing';
import PlantPhoto from './PlantPhoto';
import { primaryBuyLink } from './plantLinks';
import styles from './FeaturedPlantCard.module.css';

const FORM_LABEL = { tree: 'Tree', shrub: 'Shrub', palm: 'Palm' };

export default function FeaturedPlantCard({ plant, rank, onOpen }) {
  const buy = primaryBuyLink(plant);
  return (
    <article className={styles.card} style={{ '--i': rank }}>
      <button type="button" className={styles.photoBtn} onClick={() => onOpen(plant)} aria-label={`Details for ${plant.common_name}`}>
        <PlantPhoto plant={plant} photo={plant.image} className={styles.photo} />
        <span className={styles.rank}>#{rank + 1} match</span>
      </button>
      <div className={styles.body}>
        <div className={styles.head}>
          <div className={styles.names}>
            <h3 className={styles.name}>{plant.common_name}</h3>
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
            {plant.tags.slice(0, 4).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
        <div className={styles.foot}>
          {plant.price && <p className={styles.price}>{plant.price}</p>}
          <div className={styles.buttons}>
            {buy && (
              <a className={styles.buy} href={buy.url} target="_blank" rel="noopener noreferrer">
                <Icon name="store" size={16} />
                {buy.label}
              </a>
            )}
            <button type="button" className={styles.more} onClick={() => onOpen(plant)}>
              Details
              <Icon name="arrowRight" size={16} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
