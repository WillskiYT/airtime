// Every line, by set. A builder is called with (form, phase) and returns how to frame and light it.
import dawn from './beasts-dawn.js';
import rings from './beasts-rings.js';
import abyss from './beasts-abyss.js';
import fall from './beasts-fall.js';
export const CREATURES = {...dawn, ...rings, ...abyss, ...fall};
