// One chat bubble. Assistant answers show the mascot avatar and can show where they came from.
import Mascot from '../../components/mascot/Mascot';
import styles from './ChatMessage.module.css';

export default function ChatMessage({ role, text, source, pending = false, error = false }) {
  const cls = [styles.bubble, role === 'user' ? styles.user : styles.assistant, pending ? styles.pending : '', error ? styles.error : ''].join(' ');
  const bubble = (
    <div className={cls}>
      {pending ? (
        <span className={styles.dots} aria-label="Thinking">
          <span />
          <span />
          <span />
        </span>
      ) : (
        <p className={styles.text}>{text}</p>
      )}
      {source && <span className={styles.source}>From: {source}</span>}
    </div>
  );
  if (role === 'user') return bubble;
  return (
    <div className={styles.row}>
      <Mascot pose={pending ? 'think' : 'idle'} crop="face" size={34} animation={pending ? 'bounce' : 'none'} className={styles.avatar} />
      {bubble}
    </div>
  );
}
