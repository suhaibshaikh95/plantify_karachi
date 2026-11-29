// Shimmering placeholder shown on the questions page while AI analyzes the uploaded photo.
import styles from './QuestionsSkeleton.module.css';

export default function QuestionsSkeleton() {
  return (
    <div className={styles.wrap} aria-busy="true" aria-live="polite">
      <p className={styles.status}>AI analyzing the photo…</p>
      <div className={`${styles.sk} ${styles.saltCard}`} />
      <div className={styles.grid}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`${styles.sk} ${styles.question}`} />
        ))}
      </div>
    </div>
  );
}

