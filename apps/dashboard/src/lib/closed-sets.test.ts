import { describe, expect, it } from 'vitest';

import { wordsOf } from '#/lib/closed-sets';
import { GEAR_SLOTS } from '#/lib/models/gear';
import { RECIPE_BIOMES } from '#/lib/models/recipes';

describe('wordsOf', () => {
  it('lists the words in the order they are written', () => {
    // GIVEN a set written out of alphabetical order, with a word that has a space
    // WHEN the words are listed
    const words = wordsOf<'b' | 'a' | 'c d'>({ b: true, a: true, 'c d': true });

    // THEN they come back as written
    expect(words).toEqual(['b', 'a', 'c d']);
  });

  it('keeps the order players reach the biomes and the order the character sheet draws its slots', () => {
    // GIVEN the lists built with it
    // WHEN / THEN the order the screens rely on is unchanged
    expect(RECIPE_BIOMES).toEqual(['Meadows', 'Black Forest', 'Swamp', 'Mountain', 'Plains', 'Mistlands', 'Ashlands', 'Deep North']);
    expect(GEAR_SLOTS).toEqual(['head', 'weapon', 'chest', 'shield', 'cape', 'legs', 'utility']);
  });
});
