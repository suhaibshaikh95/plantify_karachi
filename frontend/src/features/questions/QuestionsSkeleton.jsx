// Shimmering placeholder shown on the questions page while AI analyzes the uploaded photo.
import Mascot from '../../components/mascot/Mascot';
import styles from './QuestionsSkeleton.module.css';

export default function QuestionsSkeleton() {
  return (
    <div className={styles.wrap} aria-busy="true" aria-live="polite">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Mascot pose="think" size={76} />
        <p className={styles.status}>AI analyzing the photo…</p>
      </div>
      <div className={`${styles.sk} ${styles.saltCard}`} />
      <div className={styles.grid}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`${styles.sk} ${styles.question}`} />
        ))}
      </div>
    </div>
  );
}
