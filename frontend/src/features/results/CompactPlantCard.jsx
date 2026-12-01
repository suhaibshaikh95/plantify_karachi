// Another good plant: small card (photo, name, price, suitability). Opens the details panel.
import PlantPhoto from './PlantPhoto';
import { shortPrice } from './plantLinks';
import styles from './CompactPlantCard.module.css';

export default function CompactPlantCard({ plant, rank, onOpen }) {
  const price = shortPrice(plant);
  return (
    <li className={styles.item} style={{ '--i': rank }}>
      <button type="button" className={styles.card} onClick={() => onOpen(plant)}>
        <PlantPhoto plant={plant} photo={plant.image} className={styles.photo} />
        <span className={styles.score} aria-label={`Suitability ${plant.score} out of 100`}>
          {plant.score}
        </span>
        <span className={styles.name}>{plant.common_name}</span>
        <span className={styles.latin}>{plant.scientific_name}</span>
        <span className={styles.foot}>
          <span className={styles.price}>{price || ' '}</span>
          {plant.purpose_match === false && <span className={styles.other}>Other purpose</span>}
        </span>
      </button>
    </li>
  );
}
