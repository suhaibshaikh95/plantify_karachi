// Step 2: site questions + GPS coastal indicator + photo-based space pre-fill & confirm check.
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import PageHeader from '../components/layout/PageHeader';
import StepProgress from '../components/ui/StepProgress';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Notice from '../components/ui/Notice';
import WaitingSideMascot from '../components/mascot/WaitingSideMascot';
import SaltSignsCard from '../features/questions/SaltSignsCard';
import ChoiceQuestion from '../features/questions/ChoiceQuestion';
import QuestionsSkeleton from '../features/questions/QuestionsSkeleton';
import { usePlan } from '../context/PlanContext';
import { answerValue, CHOICE_QUESTIONS } from '../constants/questions';
import { ROUTES } from '../constants/routes';
import { checkPhoto } from '../services/plantifyApi';
import styles from './QuestionsPage.module.css';

const SPACE_LABELS = {
  pot_balcony: 'Pot / balcony',
  small_yard: 'Small yard',
  large_land: 'Large open land',
};

function computeLocalMismatches(analysis, answers) {
  if (!analysis || analysis.skipped || !analysis.checks) return [];
  const { checks, suggested_answers } = analysis;
  const mismatches = [];

  if (!checks.is_outdoor_plantable || checks.is_paved_or_indoor) {
    mismatches.push({
      field: 'plot',
      message: 'The photo looks paved or indoor without open soil. Please confirm this is where you want to plant.',
    });
  }

  if (
    checks.has_surrounding_plants &&
    checks.burnt_leaf_edges_visible &&
    checks.confidence >= 0.8 &&
    answers?.salt_signs?.burnt === false
  ) {
    mismatches.push({
      field: 'salt_signs.burnt',
      message: 'Nearby leaves in the photo appear to have burnt or scorched edges. Please confirm.',
    });
  }

  const photoSpaceId = suggested_answers?.space_id;
  const userSpaceId = answers?.space;
  if (photoSpaceId && userSpaceId && photoSpaceId !== userSpaceId) {
    mismatches.push({
      field: 'space',
      message: `The photo looks more like "${SPACE_LABELS[photoSpaceId] || photoSpaceId}" than "${SPACE_LABELS[userSpaceId] || userSpaceId}". Please confirm your space.`,
    });
  }

  return mismatches;
}

export default function QuestionsPage() {
  const navigate = useNavigate();
  const { plan, photoFile, photoAnalysis, photoChecking, spacePrefilled, burntPrefilled, setSpacePrefilled, setBurntPrefilled, setSaltSign, setAnswer } = usePlan();
  const [missing, setMissing] = useState([]);
  const [checking, setChecking] = useState(false);
  const [confirmData, setConfirmData] = useState(null);

  if (!plan.location) return <Navigate to={ROUTES.location} replace />;

  const { answers, location } = plan;

  function handleSaltSign(key, value) {
    if (key === 'burnt') setBurntPrefilled(false);
    setSaltSign(key, value);
  }

  function handleAnswer(key, value) {
    if (key === 'space') setSpacePrefilled(false);
    setAnswer(key, value);
    setMissing((m) => m.filter((k) => k !== key));
  }

  async function submit() {
    const notAnswered = CHOICE_QUESTIONS.filter((q) => q.required && answers[q.key] === undefined).map((q) => q.key);
    setMissing(notAnswered);
    if (notAnswered.length) {
      document.getElementById(`q-${notAnswered[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!photoFile && !photoAnalysis) {
      navigate(ROUTES.results);
      return;
    }

    // Use cached background analysis if already available; otherwise call /api/photo-check now.
    if (photoAnalysis) {
      const mismatches = computeLocalMismatches(photoAnalysis, answers);
      if (mismatches.length > 0) {
        setConfirmData({ checks: photoAnalysis.checks, mismatches });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      navigate(ROUTES.results);
      return;
    }

    setChecking(true);
    try {
      const res = await checkPhoto(photoFile, {
        salt_signs: answers.salt_signs,
        space: answerValue('space', answers.space),
        space_id: answers.space,
      });
      if (res && !res.skipped && Array.isArray(res.mismatches) && res.mismatches.length > 0) {
        setConfirmData(res);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    } catch (_err) {
      // Fail-open: never block recommendations if photo-check fails
    } finally {
      setChecking(false);
    }

    navigate(ROUTES.results);
  }

  function handleChangeAnswer() {
    const firstField = confirmData?.mismatches?.[0]?.field;
    setConfirmData(null);
    if (firstField === 'space') {
      setTimeout(() => {
        document.getElementById('q-space')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
    }
  }

  if (confirmData) {
    return (
      <>
        <WaitingSideMascot label="Plantify mascot waiting for your site confirmation" />
        <div className={`container page-enter ${styles.page}`}>
        <StepProgress current={2} />
        <PageHeader
          title="Quick photo check"
          subtitle="Your photo and answers seem to disagree. This never removes plants — please confirm."
        />

        <Card className={styles.confirmCard}>
          <div className={styles.mismatches}>
            {confirmData.mismatches.map((m, idx) => (
              <Notice key={`${m.field}-${idx}`} tone="warning">
                {m.message}
              </Notice>
            ))}
          </div>
          {confirmData.checks?.notes && (
            <p className={styles.photoNote}>Photo note: {confirmData.checks.notes}</p>
          )}
        </Card>

        <div className={styles.confirmActions}>
          <Button variant="secondary" size="lg" onClick={handleChangeAnswer}>
            Change answer
          </Button>
          <Button size="lg" iconRight="arrowRight" onClick={() => navigate(ROUTES.results)}>
            Keep my answer
          </Button>
        </div>
        </div>
      </>
    );
  }

  if (photoChecking || checking) {
    return (
      <>
        <WaitingSideMascot label="Plantify mascot waiting while checking your photo" />
        <div className={`container page-enter ${styles.page}`}>
          <StepProgress current={2} />
          <PageHeader title="About your site" subtitle="Quick site questions. Sea distance is checked automatically from GPS." />
          <QuestionsSkeleton />
        </div>
      </>
    );
  }

  return (
    <>
      <WaitingSideMascot label="Plantify mascot waiting for your site answers" />
      <div className={`container page-enter ${styles.page}`}>
      <StepProgress current={2} />
      <PageHeader
        title="About your site"
        subtitle="Quick site questions. Sea distance is checked automatically from GPS."
      />

      <SaltSignsCard values={answers.salt_signs} onChange={handleSaltSign} />

      {burntPrefilled && (
        <p className={styles.prefillHint}>
          Burnt leaf edges pre-selected from your photo — tap to change if needed.
        </p>
      )}

      {location.within_2km_sea !== undefined && (
        <p className={styles.gpsHint}>
          Coastal check (from GPS):{' '}
          <strong>{location.within_2km_sea ? 'Within 2 km of the sea' : 'More than 2 km from the sea'}</strong>
          {typeof location.distance_to_sea_km === 'number' ? ` (${location.distance_to_sea_km} km)` : ''}
        </p>
      )}

      <div className={styles.grid}>
        {CHOICE_QUESTIONS.map((q) => (
          <div key={q.key}>
            <ChoiceQuestion question={q} value={answers[q.key]} onChange={handleAnswer} missing={missing.includes(q.key)} />
            {q.key === 'space' && spacePrefilled && (
              <p className={styles.prefillHint}>Pre-selected from your photo — tap to change if needed.</p>
            )}
          </div>
        ))}
      </div>

      {missing.length > 0 && (
        <Notice tone="error" className={styles.notice}>
          Please answer the questions marked in red.
        </Notice>
      )}

      <div className={styles.footer}>
        <Button size="lg" iconRight="arrowRight" onClick={submit} disabled={checking}>
          {checking ? 'Checking photo…' : 'Get my plants'}
        </Button>
      </div>
      </div>
    </>
  );
}
