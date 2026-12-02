// Side-margin 1.5in waiting mascot with a fading "waiting..." dialog box above its head for Step 1 & Step 2.
import MascotPromptBubble from './MascotPromptBubble';
import PlantMascot from './PlantMascot';
import styles from './WaitingSideMascot.module.css';

export default function WaitingSideMascot({ label = 'Plantify mascot waiting' }) {
  return (
    <div className={styles.wrap} aria-hidden="true">
      <MascotPromptBubble
        message="waiting..."
        tailPosition="bottom"
        compact
        className={styles.bubble}
      />
      <PlantMascot variant="home" mood="waiting" size={132} label={label} className={styles.mascot} />
    </div>
  );
}

