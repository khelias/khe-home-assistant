// The build's version, a digest of the card's sources and the engine (card/build.mjs): the engine
// file's ?v=, and the Lovelace resource's, since HA's /local and the phone app cache aggressively.
declare const __HOUSE3D_VERSION__: string;
export const HOUSE3D_VERSION: string = typeof __HOUSE3D_VERSION__ === 'string' ? __HOUSE3D_VERSION__ : 'dev';
