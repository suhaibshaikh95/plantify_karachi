// Reusable light-green glassmorphic speech bubble paired with <PlantMascot /> on any page.
import GlassButton from '../ui/GlassButton';
import styles from './MascotPromptBubble.module.css';

export default function MascotPromptBubble({
  message = 'Ask me a question about plantation!',
  buttonLabel = 'Ask',
  onAction,
  onHoverStart,
  onHoverEnd,
  tailPosition = 'bottom-right', // 'bottom-right' | 'bottom' | 'right' | 'left'
  compact = false,
  className = '',
}) {
  const tailCls = styles[`tail-${tailPosition}`] || styles['tail-bottom-right'];

  return (
    <div
      className={`${styles.wrap} ${tailCls} ${compact ? styles.compact : ''} ${className}`.trim()}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
    >
      <div className={`${styles.bubble} ${!onAction ? styles.bubbleOnly : ''}`.trim()}>
        <p className={styles.message}>{message}</p>
        {onAction && (
          <GlassButton
            size="sm"
            variant="primary"
            iconRight="send"
            onClick={onAction}
            onFocus={onHoverStart}
            onBlur={onHoverEnd}
            className={styles.askBtn}
          >
            {buttonLabel}
          </GlassButton>
        )}
      </div>

      {tailPosition === 'bottom-right' || tailPosition === 'bottom' ? (
        <svg className={styles.tailSvg} viewBox="0 0 28 18" aria-hidden="true" focusable="false">
          <path
            d="M4 0 L24 0 L7 16 C5.5 17.5 4 16.5 4 14.2 Z"
            className={styles.tailPath}
          />
          <path
            d="M4 0 L4 14.2 C4 16.5 5.5 17.5 7 16 L24 0"
            fill="none"
            className={styles.tailStroke}
          />
        </svg>
      ) : (
        <span className={styles.tail} aria-hidden="true" />
      )}
    </div>
  );
}
