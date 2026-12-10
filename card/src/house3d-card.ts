// The card's entry, built into house3d/house3d-card.js: the element. The engine is not in it; it
// is loaded from house3d.js beside it when a card first mounts.
import { House3dCard } from './card.js';

if (typeof customElements !== 'undefined' && !customElements.get('house3d-card')) {
  customElements.define('house3d-card', House3dCard);
  const w = window as unknown as { customCards?: unknown[] };
  w.customCards = w.customCards || [];
  w.customCards.push({ type: 'house3d-card', name: 'House 3D', description: 'The house as a 3D model with live device markers.' });
}
