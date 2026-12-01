// Landing page: full-page frosted glass box (10px top, 15px sides, 20px bottom) over full-width Karachi skyline (15px from bottom).
import { useNavigate } from 'react-router-dom';
import Button from '../components/ui/Button';
import Mascot from '../components/mascot/Mascot';
import { useMascotFlow } from '../hooks/useMascotFlow';
import { ROUTES } from '../constants/routes';
import styles from './WelcomePage.module.css';

export default function WelcomePage() {
  const navigate = useNavigate();
  const mascot = useMascotFlow({ waveMs: 2000 });

  function handleGetStarted(e) {
    e.preventDefault();
    mascot.triggerCelebrate(() => navigate(ROUTES.location));
  }

  return (
    <div className={`page-enter ${styles.page}`}>
      <div className={styles.skylineBackdrop} aria-hidden="true">
        <img src="/karachi-skyline.png" alt="" className={styles.skylineImg} draggable="false" />
      </div>

      <div className={styles.skylineBackdrop} aria-hidden="true">
        <img src="/karachi-skyline.png" alt="" className={styles.skylineImg} draggable="false" />
      </div>

      <div className={styles.stageWrap}>
        <div className={styles.ambientBg} aria-hidden="true">
          <span className={`${styles.orb} ${styles.orbPrimary}`} />
          <span className={`${styles.orb} ${styles.orbLeaf}`} />
          <span className={`${styles.orb} ${styles.orbSun}`} />
        </div>

        <div className={styles.glassPanel}>
          <div className={`container ${styles.innerGrid}`}>
            <section className={styles.hero}>
              <p className={styles.eyebrow}>
                <span className={styles.dot} />
                Made for Karachi
              </p>
              <h1 className={styles.title}>
                Smarter plantation
                <br />
                for a <span className={styles.highlight}>greener</span>
                <span className={`${styles.highlight} ${styles.karachiLine}`}>
                  <span className={styles.karachiUr} lang="ur" dir="rtl">
                    کراچی
                  </span>
                  .
                </span>
              </h1>
              <p className={styles.lead}>
                Pick any area on the Karachi map. Our AI analyzes satellite imagery, soil, and climate data to recommend
                native trees that will thrive.
              </p>

              <div className={styles.actions}>
                <Button
                  to={ROUTES.location}
                  size="lg"
                  iconRight="arrowRight"
                  onClick={handleGetStarted}
                  onMouseEnter={mascot.startPointing}
                  onMouseLeave={mascot.stopPointing}
                  onFocus={mascot.startPointing}
                  onBlur={mascot.stopPointing}
                >
                  Get started
                </Button>
              </div>
            </section>

            <aside className={styles.side}>
              <div className={styles.stage}>
                <Mascot
                  pose={mascot.pose}
                  toward="left"
                  size={320}
                  entrance
                  interactive
                  onClick={mascot.triggerWave}
                  label="Plantify soil sprout mascot — click to wave"
                  className={styles.mascot}
                />
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
