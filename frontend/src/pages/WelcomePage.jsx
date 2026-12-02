// Landing page: frosted glass stage over full-width Karachi skyline, hero + triggers on the left, GSAP PlantMascot on the right.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/ui/Button';
import PlantMascot from '../components/mascot/PlantMascot';
import MascotPromptBubble from '../components/MascotPromptBubble';
import { useSavedPlan } from '../hooks/useSavedPlan';
import { ROUTES } from '../constants/routes';
import styles from './WelcomePage.module.css';

export default function WelcomePage() {
  const navigate = useNavigate();
  const { saved } = useSavedPlan();
  const [mood, setMood] = useState('idle');

  function enterExcited() {
    setMood('excited');
  }

  function leaveMood() {
    setMood('idle');
  }

  function handleAskBubble(e) {
    e?.preventDefault?.();
    navigate(ROUTES.chat);
  }

  function handleChatbot(e) {
    e?.preventDefault?.();
    navigate(ROUTES.chat);
  }

  return (
    <div className={`page-enter ${styles.page}`}>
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
                  onMouseEnter={enterExcited}
                  onMouseLeave={leaveMood}
                  onFocus={enterExcited}
                  onBlur={leaveMood}
                >
                  Get started
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  icon="chat"
                  onMouseEnter={enterExcited}
                  onMouseLeave={leaveMood}
                  onFocus={enterExcited}
                  onBlur={leaveMood}
                  onClick={handleChatbot}
                >
                  Ask Chatbot
                </Button>
                {saved && (
                  <Button
                    to={`${ROUTES.results}?saved=1`}
                    variant="ghost"
                    size="lg"
                    icon="bookmark"
                    onMouseEnter={enterExcited}
                    onMouseLeave={leaveMood}
                    onFocus={enterExcited}
                    onBlur={leaveMood}
                  >
                    Recommendation
                  </Button>
                )}
              </div>
            </section>

            <aside className={styles.side}>
              <div className={styles.stage}>
                <MascotPromptBubble
                  message="Ask me a question about plantation!"
                  buttonLabel="Ask"
                  tailPosition="bottom-right"
                  onHoverStart={enterExcited}
                  onHoverEnd={leaveMood}
                  onAction={handleAskBubble}
                  className={styles.promptBubble}
                />
                <PlantMascot
                  variant="home"
                  mood={mood}
                  size={410}
                  interactive
                  onClick={handleAskBubble}
                  label="Plantify soil sprout mascot — click to open plant chatbot"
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
