// Design preview at /mascot: all 6 soil-cube poses, animations, interactive 6-state flow, and avatar crop.
import { useState } from 'react';
import Mascot from '../components/mascot/Mascot';
import PlantMascot from '../components/mascot/PlantMascot';
import ToggleChip from '../components/ui/ToggleChip';
import { MASCOT_ANIMATIONS, MASCOT_POSES, MASCOT_STATES } from '../components/mascot/poses';
import styles from './MascotPage.module.css';

const STATE_NOTES = {
  wave: 'Entrance & Greeting — gentle vertical bounce + sway',
  idle: 'Idle Breathing Loop — slow squash & stretch (0.97–1.02) + float',
  listen: 'User Input Focus — tilts slightly toward input',
  think: 'Processing / Fetching — side-to-side tilt + pulsing black dashes',
  point: 'Action Guidance — horizontal nudge toward CTA button',
  celebrate: 'Ready / Action Confirmed — quick joyful hop',
};

export default function MascotPage() {
  const [anim, setAnim] = useState(null);
  const [livePose, setLivePose] = useState('wave');
  const [toward, setToward] = useState('left');
  const [gsapMood, setGsapMood] = useState('idle');

  return (
    <div className={`container page-enter ${styles.page}`}>
      <h1>Plantify Mascot</h1>
      <p className={styles.lead}>GSAP layered rig moods + 6 interactive poses ready to drop onto any page or section.</p>

      <section className={styles.stageCard}>
        <PlantMascot variant="home" mood={gsapMood} size={260} />
        <div className={styles.stageControls}>
          <h2>GSAP Rigged Mascot (&lt;PlantMascot /&gt;)</h2>
          <p className={styles.note}>
            5s seamless idle loop (leaf airflow, casual gesture, planted-foot weight shift, 2 blinks), excited bounce,
            and answering nod.
          </p>
          <div className={styles.chips}>
            {['idle', 'excited', 'answering'].map((m) => (
              <ToggleChip key={m} pressed={gsapMood === m} onClick={() => setGsapMood(m)}>
                {m}
              </ToggleChip>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.stageCard}>
        <Mascot pose={livePose} toward={toward} size={230} entrance />
        <div className={styles.stageControls}>
          <h2>6-State Interactive Preview</h2>
          <p className={styles.note}>{STATE_NOTES[livePose]}</p>
          <div className={styles.chips}>
            {MASCOT_STATES.map((s) => (
              <ToggleChip key={s} pressed={livePose === s} onClick={() => setLivePose(s)}>
                {s}
              </ToggleChip>
            ))}
          </div>
          <div className={styles.chips}>
            <ToggleChip pressed={toward === 'left'} onClick={() => setToward('left')}>
              Toward left
            </ToggleChip>
            <ToggleChip pressed={toward === 'right'} onClick={() => setToward('right')}>
              Toward right
            </ToggleChip>
          </div>
        </div>
      </section>

      <h2 className={styles.h2}>All poses × animation override</h2>
      <div className={styles.chips}>
        <ToggleChip pressed={anim === null} onClick={() => setAnim(null)}>
          Pose default
        </ToggleChip>
        {MASCOT_ANIMATIONS.map((a) => (
          <ToggleChip key={a} pressed={anim === a} onClick={() => setAnim(a)}>
            {a}
          </ToggleChip>
        ))}
      </div>

      <div className={styles.grid}>
        {MASCOT_STATES.map((pose) => {
          const cfg = MASCOT_POSES[pose];
          return (
            <figure key={`${pose}-${anim}`} className={styles.cell}>
              <Mascot pose={pose} animation={anim || undefined} toward={toward} size={160} entrance />
              <figcaption>
                <code>{pose}</code>
                <span>{anim || cfg.animation}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>

      <h2 className={styles.h2}>Avatar crop (chat & compact badges)</h2>
      <div className={styles.avatars}>
        {[24, 34, 48, 72].map((s) => (
          <Mascot key={s} pose="idle" crop="face" size={s} animation="none" />
        ))}
        <Mascot pose="think" crop="face" size={48} />
      </div>

      <h2 className={styles.h2}>Hover to play</h2>
      <div className={styles.hoverCard}>
        <Mascot pose="wave" size={110} playOn="hover" />
        <p>Hover this card: the mascot only animates while hovered or focused.</p>
      </div>
    </div>
  );
}
