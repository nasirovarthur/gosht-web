import type { CSSProperties } from 'react';
import styles from './LightSnow.module.css';

export default function LightSnow() {
  return (
    <div className={styles.snow} aria-hidden="true" data-seasonal-snow="">
      {Array.from({ length: 24 }, (_, index) => (
        <i key={index} style={{
          '--left': `${(index * 41 + 7) % 100}%`,
          '--size': `${2 + index % 3}px`,
          '--duration': `${16 + index % 13}s`,
          '--delay': `${-index * 2.7}s`,
        } as CSSProperties} />
      ))}
    </div>
  );
}
