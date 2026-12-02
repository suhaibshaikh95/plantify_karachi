// Page frame: sticky frosted header + the current page + footer.
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { useSavedPlan } from '../../hooks/useSavedPlan';
import Icon from '../ui/Icon';
import BrandEmblem from './BrandEmblem';
import styles from './AppLayout.module.css';

export default function AppLayout() {
  const { pathname } = useLocation();
  const { saved } = useSavedPlan();
  const isHome = pathname === ROUTES.home;
  const isChat = pathname === ROUTES.chat; // full-height chat: no footer
  const isLocation = pathname === ROUTES.location;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <Link to={ROUTES.home} className={styles.brand} aria-label="Plantify Karachi — AI powered plantation mapping system">
            <BrandEmblem className={styles.brandEmblem} />
            <span className={styles.brandText} aria-hidden="true">
              <span className={styles.wordmark}>
                <span className={styles.brandMain}>
                  Plant
                  <span className={styles.leafI}>
                    {'\u0131'}
                    <svg className={styles.leafDot} viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                      <path
                        d="M19.5 3.5C12.2 3.8 6.4 8.6 5.2 15.8c-.3 1.8.2 3.2.8 4.2 1.1.4 2.5.6 4.1.4C17.2 19.3 20.6 12.6 19.5 3.5Z"
                        fill="var(--color-primary)"
                      />
                      <path
                        d="M19.5 3.5C14.8 7.5 11.4 11.6 7.8 18.6"
                        stroke="#E7EFE4"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                  </span>
                  fy
                </span>{' '}
                <span className={styles.brandCity}>Karachi</span>
              </span>
              <span className={styles.tagline}>
                <span className={styles.tagPinLeft} />
                <span className={styles.tagText}>AI powered plantation mapping system</span>
                <span className={styles.tagPinRight} />
              </span>
            </span>
          </Link>
          <nav className={styles.nav} aria-label="Main">
            {saved && (
              <Link to={`${ROUTES.results}?saved=1`} className={styles.navLink}>
                <Icon name="bookmark" size={16} />
                <span>Saved plan</span>
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className={`${styles.main} ${isChat ? styles.mainChat : ''} ${isHome ? styles.mainHome : ''} ${isLocation ? styles.mainLocation : ''}`}>
        <Outlet />
      </main>
    </div>
  );
}
