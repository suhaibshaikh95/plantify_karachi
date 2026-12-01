// Reusable Plantify soil-cube mascot, usable on any page or section with any pose & animation.
//
//   <Mascot pose="wave" />                              default motion for that pose
//   <Mascot pose="idle" animation="idle" />             slow squash-and-stretch breathing loop
//   <Mascot pose="listen" toward="left" />              leans slightly toward the left input
//   <Mascot pose="think" />                             side-to-side head tilt + pulsing top dashes
//   <Mascot pose="point" toward="left" />               mirrors & nudges horizontally toward the CTA
//   <Mascot pose="celebrate" />                         joyful hop
//   <Mascot pose="idle" crop="face" size={36} />        compact square avatar (chat bubbles)
//   <Mascot pose="wave" playOn="hover" />               animates only on hover/focus
import { useEffect } from 'react';
import { MASCOT_AVATAR, MASCOT_POSES, preloadMascotImages } from './poses';
import styles from './Mascot.module.css';

function MascotDashes({ placement, pose }) {
  if (!placement) return null;
  const isThink = pose === 'think';
  const posCls = styles[`dashes-${placement}`] || styles['dashes-top'];
  return (
    <svg
      className={`${styles.dashes} ${posCls} ${isThink ? styles.dashesPulse : styles.dashesPop}`}
      viewBox="0 0 80 56"
      aria-hidden="true"
      focusable="false"
    >
      <line x1="20" y1="42" x2="10" y2="18" />
      <line x1="40" y1="36" x2="40" y2="8" />
      <line x1="60" y1="42" x2="70" y2="18" />
    </svg>
  );
}

export default function Mascot({
  pose = 'idle',
  animation,
  size = 180,
  crop = 'full',
  toward = 'left',
  entrance = false,
  playOn = 'always',
  interactive = false,
  onClick,
  label,
  className = '',
  style,
}) {
  useEffect(() => {
    preloadMascotImages();
  }, []);

  const config = MASCOT_POSES[pose] || MASCOT_POSES.idle;
  const motion = animation || config.animation;
  const flipPoint = (pose === 'point' || motion === 'point') && toward === 'left';
  const a11yProps = label
    ? { role: 'img', 'aria-label': label === true ? config.label : label }
    : { 'aria-hidden': true };

  if (crop === 'face') {
    const cls = [
      styles.avatarRoot,
      styles[`anim-${motion}`],
      playOn === 'hover' ? styles.hoverOnly : '',
      className,
    ].join(' ');
    return (
      <span
        className={cls}
        style={{ width: size, height: size, ...style }}
        data-pose={pose}
        {...a11yProps}
      >
        <img src={MASCOT_AVATAR} alt="" className={styles.avatarImg} draggable="false" />
      </span>
    );
  }

  const height = Math.round((size * 700) / 640);
  const rootCls = [
    styles.root,
    styles[`anim-${motion}`],
    toward === 'right' ? styles.towardRight : styles.towardLeft,
    entrance ? styles.entrance : '',
    playOn === 'hover' ? styles.hoverOnly : '',
    interactive ? styles.interactive : '',
    className,
  ].join(' ');

  const Tag = onClick ? 'button' : 'div';
  const tagProps = onClick
    ? {
        type: 'button',
        onClick,
        'aria-label': label && label !== true ? label : config.label,
      }
    : a11yProps;

  return (
    <Tag
      className={rootCls}
      style={{ width: size, height, ...style }}
      data-pose={pose}
      data-toward={toward}
      {...tagProps}
    >
      <span className={styles.shadow} aria-hidden="true" />
      <span className={styles.figure}>
        <MascotDashes placement={config.dashes} pose={pose} />
        <img
          src={config.src}
          alt=""
          className={`${styles.art} ${flipPoint ? styles.flipX : ''}`}
          draggable="false"
        />
      </span>
    </Tag>
  );
}
