// Ask questions about the recommended plants or Karachi planting. Answers come from POST /api/chat.
// Before the first question, the mascot stands in the center with the home-style frosted green speech bubble.
import { useEffect, useRef, useState } from 'react';
import PageHeader from '../components/layout/PageHeader';
import ChatMessage from '../features/chat/ChatMessage';
import ChatComposer from '../features/chat/ChatComposer';
import MascotPromptBubble from '../components/mascot/MascotPromptBubble';
import PlantMascot from '../components/mascot/PlantMascot';
import { usePlan } from '../context/PlanContext';
import { askPlantQuestion, chatRecommendation } from '../services/plantifyApi';
import { CHAT_SUGGESTIONS } from '../constants/questions';
import { ROUTES } from '../constants/routes';
import styles from './ChatPage.module.css';

export default function ChatPage() {
  const { plan, addChat } = usePlan();
  const [pending, setPending] = useState(false);
  const [composerActive, setComposerActive] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [plan.chat.length, pending]);

  const plants = plan.result?.recommendations || [];
  const hasResults = plants.length > 0;
  const isFreshWelcome = plan.chat.length === 0 && !pending;
  const names = hasResults ? plants.map((p) => p.common_name).join(', ') : 'Karachi native plants, soil salinity, and watering';
  const suggestions = hasResults
    ? [`How often to water ${plants[0].common_name}?`, ...CHAT_SUGGESTIONS]
    : ['Which native trees survive Karachi coastal salt?', 'Best shade trees for small yards in Karachi?', ...CHAT_SUGGESTIONS];

  const welcomeText = hasResults
    ? `Hi! I can answer questions about the ${plants.length} plants suggested for your plot.`
    : 'Hi! Ask me anything about planting native trees, soil salinity, or watering in Karachi.';

  async function send(question) {
    const history = plan.chat.filter((m) => !m.error).map(({ role, text }) => ({ role, text }));
    addChat({ role: 'user', text: question });
    setPending(true);
    try {
      const res = await askPlantQuestion({
        question,
        siteId: plan.result?.site?.site_id ?? plan.location?.site?.site_id ?? null,
        plants: plants.map((p) => p.scientific_name),
        history,
        ...(plan.result ? { recommendation: chatRecommendation(plan.result) } : {}),
      });
      addChat({ role: 'assistant', text: res.answer, source: res.source || null });
    } catch (err) {
      const text =
        err.status === 501
          ? 'The plant chat is not available yet. It is coming in the next version of Plantify.'
          : `Sorry, I couldn’t answer that. ${err.message}`;
      addChat({ role: 'assistant', text, error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={`container page-enter ${styles.page}`}>
      <PageHeader
        compact
        backTo={hasResults ? ROUTES.results : ROUTES.home}
        backLabel={hasResults ? 'Back to results' : 'Back home'}
        title={hasResults ? 'Ask about your plants' : 'Ask Maali'}
        subtitle={names}
      />

      {isFreshWelcome ? (
        <div className={styles.welcomeCenter} aria-live="polite">
          <MascotPromptBubble
            message={welcomeText}
            tailPosition="bottom-right"
            className={styles.welcomeBubble}
          />
          <PlantMascot
            variant="home"
            mood={composerActive ? 'answering' : 'idle'}
            size={240}
            className={styles.welcomeMascot}
          />
        </div>
      ) : (
        <div className={styles.log} aria-live="polite">
          <ChatMessage role="assistant" text={welcomeText} />
          {plan.chat.map((m, i) => (
            <ChatMessage key={i} {...m} />
          ))}
          {pending && <ChatMessage role="assistant" pending />}
          <div ref={endRef} />
        </div>
      )}

      <div
        className={styles.composer}
        onFocus={() => setComposerActive(true)}
        onBlur={() => setComposerActive(false)}
      >
        <ChatComposer suggestions={suggestions} onSend={send} disabled={pending} />
      </div>
    </div>
  );
}
