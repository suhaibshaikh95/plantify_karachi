// Step 3: recommendations from the backend, with site facts, filters and excluded plants.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import PageHeader from '../components/layout/PageHeader';
import StepProgress from '../components/ui/StepProgress';
import Button from '../components/ui/Button';
import Icon from '../components/ui/Icon';
import Notice from '../components/ui/Notice';
import Mascot from '../components/mascot/Mascot';
import SiteSummary from '../features/results/SiteSummary';
import FilterBar from '../features/results/FilterBar';
import FeaturedPlantCard from '../features/results/FeaturedPlantCard';
import CompactPlantCard from '../features/results/CompactPlantCard';
import PlantDetails from '../features/results/PlantDetails';
import ExcludedList from '../features/results/ExcludedList';
import ResultsSkeleton from '../features/results/ResultsSkeleton';
import { usePlan, useRecommendRequest } from '../context/PlanContext';
import { useSavedPlan } from '../hooks/useSavedPlan';
import { getRecommendations } from '../services/plantifyApi';
import { toResultsView } from '../services/recommendationMapper';
import { RESULT_FILTERS } from '../constants/questions';
import { ROUTES } from '../constants/routes';
import { plural, siteName } from '../utils/format';
import styles from './ResultsPage.module.css';

const FEATURED_N = 3;

export default function ResultsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { plan, setResult, load, reset } = usePlan();
  const buildRequest = useRecommendRequest();
  const { saved, save, remove } = useSavedPlan();
  const [status, setStatus] = useState(plan.result ? 'success' : 'idle');
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState([]);
  const [showMore, setShowMore] = useState(false);
  const [openPlant, setOpenPlant] = useState(null); // plant shown in the details panel
  useEffect(() => setShowMore(false), [plan.result]);
  const [toast, setToast] = useState(null);
  const requestedRef = useRef(false); // send /api/recommend once per visit, even in React StrictMode

  // Open a saved plan (header link: /results?saved=1)
  useEffect(() => {
    if (params.get('saved') && saved?.plan?.result) {
      load(saved.plan);
      setStatus('success');
      setParams({}, { replace: true });
    }
  }, [params, saved, load, setParams]);

  const fetchResults = useCallback(async () => {
    setStatus('loading');
    setError(null);
    setFilters([]);
    try {
      setResult(await getRecommendations(buildRequest()));
      setStatus('success');
    } catch (err) {
      setError(err);
      setStatus('error');
    }
  }, [buildRequest, setResult]);

  const canRequest = plan.location && plan.answers.water_days !== undefined;
  useEffect(() => {
    if (!plan.result && canRequest && status === 'idle' && !params.get('saved') && !requestedRef.current) {
      requestedRef.current = true;
      fetchResults();
    }
  }, [plan.result, canRequest, status, fetchResults, params]);

  const result = useMemo(() => toResultsView(plan.result), [plan.result]);

  if (!plan.result && !canRequest && !params.get('saved')) return <Navigate to={plan.location ? ROUTES.questions : ROUTES.location} replace />;

  const recommendations = result?.recommendations || [];
  const moreOptions = result?.more_options || [];
  const listed = showMore ? [...recommendations, ...moreOptions] : recommendations;
  const showFilters = recommendations.some((p) => p.traits);
  const shown = filters.length ? listed.filter((p) => filters.every((f) => p.traits?.[f])) : listed;
  // Plants that serve the purpose first; plants for other purposes (added when fewer than 3 match) under their own heading.
  const shownMatching = shown.filter((p) => p.purpose_match !== false);
  const shownOther = shown.filter((p) => p.purpose_match === false);
  // The best 3 get large cards; the rest (and the "more plants" list) a grid of small cards.
  const featured = shownMatching.slice(0, FEATURED_N);
  const alsoGood = shownMatching.slice(FEATURED_N);
  const filterWords = RESULT_FILTERS.filter((f) => filters.includes(f.key)).map((f) => f.label.toLowerCase()).join(' + ');
  const isSaved = !!(saved && plan.result && JSON.stringify(saved.plan?.result) === JSON.stringify(plan.result));

  function toggleFilter(key) {
    setFilters((f) => (f.includes(key) ? f.filter((k) => k !== key) : [...f, key]));
  }

  function toggleSave() {
    if (isSaved) {
      remove();
      flash('Removed from this device');
    } else {
      flash(save(plan) ? 'Saved on this device' : 'Could not save: storage is blocked in this browser');
    }
  }

  function flash(text) {
    setToast(text);
    window.clearTimeout(flash.t);
    flash.t = window.setTimeout(() => setToast(null), 2600);
  }

  function startOver() {
    reset();
    navigate(ROUTES.home);
  }

  const saveButton = result && (
    <button type="button" className={styles.saveBtn} onClick={toggleSave} aria-pressed={isSaved}>
      <Icon name="bookmark" size={18} />
      <span>{isSaved ? 'Saved' : 'Save'}</span>
    </button>
  );

  const actions = (
    <div className={styles.actions}>
      {recommendations.length > 0 && (
        <Button to={ROUTES.chat} icon="chat" block>
          Ask about a plant
        </Button>
      )}
      <Button variant="secondary" block onClick={startOver}>
        Start over
      </Button>
    </div>
  );

  return (
    <div className={`container page-enter`}>
      <StepProgress current={3} />
      <PageHeader backTo={ROUTES.questions} backLabel="Edit answers" action={saveButton} />

      {status === 'loading' && <ResultsSkeleton />}

      {status === 'error' && (
        <Notice tone="error" title="We couldn’t get your plants" actionLabel="Try again" onAction={fetchResults}>
          {error?.message}
        </Notice>
      )}

      {status === 'success' && result && (
        <div className={styles.layout}>
          <aside className={styles.side}>
            <h1 className={styles.title}>
              {recommendations.length ? `${plural(recommendations.length, 'plant')} for your plot` : 'No safe plants found'}
            </h1>
            <p className={styles.where}>
              <Icon name="pin" size={16} />
              <span>
                {siteName(result.site) || siteName(plan.location?.site)}
                {result.site?.distance_km ? ` · nearest reference site ${result.site.distance_km} km` : ''}
              </span>
            </p>
            {!plan.photo && (
              <Notice tone="info">
                Picture not uploaded — showing results based on GPS coordinates and your answers.
              </Notice>
            )}
            {result.warnings?.map((w) => (
              <Notice key={w} tone="warning">
                {w}
              </Notice>
            ))}
            <SiteSummary site={result.site} />
            <div className={styles.desktopOnly}>{actions}</div>
            <p className={`${styles.source} ${styles.desktopOnly}`}>
              Based on mapped soil and salt data, not a soil test.{result.ranked_by ? ` Ranked by ${result.ranked_by}.` : ''}
            </p>
          </aside>

          <section className={styles.main} aria-label="Recommended plants">
            {recommendations.length > 0 ? (
              <>
                <div className={styles.listHead}>
                  <div className={styles.listTitleRow}>
                    <Mascot pose="celebrate" size={56} entrance />
                    <div>
                      <p className={styles.eyebrow}>
                        <span className={styles.dot} aria-hidden="true" />
                        {filters.length ? 'Filtered' : 'Your recommendations'}
                      </p>
                      <h2 className={styles.listTitle}>Best for your plot</h2>
                    </div>
                  </div>
                  {showFilters && <FilterBar active={filters} onToggle={toggleFilter} />}
                </div>
                {result.budget_relaxed ? (
                  <p className={styles.filterNote}>Nothing fits this budget here; the cheapest suitable options are:</p>
                ) : (
                  result.few_budget_matches && (
                    <p className={styles.filterNote}>Few plants fit this budget here. Try a higher budget to see more options.</p>
                  )
                )}
                {result.below_suitable && (
                  <p className={styles.filterNote}>No plant scores 70 or more here; these are the closest options.</p>
                )}
                {result.few_purpose_matches && result.purpose_match_count !== 0 && (
                  <p className={styles.filterNote}>
                    {result.purpose_match_count === null
                      ? 'Few plants suit this purpose at your site.'
                      : `Only ${plural(result.purpose_match_count, 'plant')} ${result.purpose_match_count === 1 ? 'suits' : 'suit'} this purpose at your site.`}
                  </p>
                )}
                {filters.length > 0 && (
                  <p className={styles.filterNote} aria-live="polite">
                    {shown.length
                      ? `${shown.length} of your ${plural(listed.length, 'plant')} ${shown.length === 1 ? 'is' : 'are'} ${filterWords}.`
                      : `None of your plants are ${filterWords}. Remove a filter to see them all.`}
                  </p>
                )}
                {featured.length > 0 && (
                  <div className={styles.featured}>
                    {featured.map((p, i) => (
                      <FeaturedPlantCard key={p.scientific_name} plant={p} rank={i} onOpen={setOpenPlant} />
                    ))}
                  </div>
                )}
                {alsoGood.length > 0 && (
                  <>
                    <h3 className={styles.groupTitle}>Also great for your plot</h3>
                    <ul className={styles.compactGrid}>
                      {alsoGood.map((p, i) => (
                        <CompactPlantCard key={p.scientific_name} plant={p} rank={i} onOpen={setOpenPlant} />
                      ))}
                    </ul>
                  </>
                )}
                {shownOther.length > 0 && (
                  <>
                    <h3 className={styles.groupTitle}>No exact match for your purpose here: these will still grow well</h3>
                    <ul className={styles.compactGrid}>
                      {shownOther.map((p, i) => (
                        <CompactPlantCard key={p.scientific_name} plant={p} rank={i} onOpen={setOpenPlant} />
                      ))}
                    </ul>
                  </>
                )}
                {moreOptions.length > 0 && (
                  <div className={styles.moreRow}>
                    <Button variant="secondary" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
                      {showMore ? 'Show fewer plants' : `+ ${moreOptions.length} more ${moreOptions.length === 1 ? 'plant' : 'plants'} that can grow here`}
                    </Button>
                  </div>
                )}
              </>
            ) : result.few_purpose_matches && result.purpose_match_count === 0 ? (
              <Notice tone="warning" title="No plants suit this purpose at your site">
                Plants for other purposes can still grow here. Choose another purpose, or edit your other answers.
              </Notice>
            ) : (
              <Notice tone="warning" title="None of the plants passed every safety and survival check">
                More watering days or a larger space usually helps. Edit your answers and try again.
              </Notice>
            )}

            <div className={styles.excluded}>
              <ExcludedList items={result.excluded} />
            </div>

            <div className={styles.mobileOnly}>
              {actions}
              <p className={styles.source}>
                Based on mapped soil and salt data, not a soil test.{result.ranked_by ? ` Ranked by ${result.ranked_by}.` : ''}
              </p>
            </div>
          </section>
        </div>
      )}

      <PlantDetails plant={openPlant} onClose={() => setOpenPlant(null)} />

      {toast && (
        <div className={styles.toast} role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
