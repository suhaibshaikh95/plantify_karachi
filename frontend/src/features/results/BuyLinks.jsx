// "Where to buy in Karachi": the usual sapling price, up to 2 nursery links from the backend,
// or a Google Maps search.
import Icon from '../../components/ui/Icon';
import styles from './BuyLinks.module.css';

export default function BuyLinks({ buy, price }) {
  const hasLinks = buy && (buy.links.length > 0 || buy.fallback_url);
  if (!hasLinks && !price) return null;
  return (
    <section className={styles.buy} aria-label="Where to buy in Karachi">
      <h4 className={styles.title}>
        <Icon name="store" size={15} />
        Where to buy in Karachi
      </h4>
      {price && (
        <p className={styles.price}>
          {price}
          <span className={styles.priceNote}>Indicative Karachi/online nursery price, Nov 2026</span>
        </p>
      )}
      {hasLinks && (
        <ul className={styles.links}>
          {buy.links.length > 0 ? (
            buy.links.map((l) => (
              <li key={l.url}>
                <a className={styles.link} href={l.url} target="_blank" rel="noopener noreferrer">
                  <span className={styles.nursery}>{l.nursery.replace(/\s*\(Karachi\)\s*$/i, '')}</span>
                  {l.karachi && <span className={styles.badge}>Karachi</span>}
                  {l.callToOrder && <span className={styles.call}>Call to order</span>}
                  <Icon name="external" size={13} className={styles.ext} />
                </a>
              </li>
            ))
          ) : (
            <li>
              <a className={styles.link} href={buy.fallback_url} target="_blank" rel="noopener noreferrer">
                <span className={styles.nursery}>Find a nursery near you</span>
                <Icon name="external" size={13} className={styles.ext} />
              </a>
            </li>
          )}
        </ul>
      )}
      <p className={styles.note}>
        Availability and prices may change.{buy?.checked ? ` Checked ${buy.checked}.` : ''}
      </p>
    </section>
  );
}
