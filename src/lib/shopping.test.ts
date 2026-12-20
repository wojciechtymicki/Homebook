import { beforeEach, describe, expect, it } from 'vitest'
import { clampServings, loadTicks, saveTicks, scaleFactor, shoppingListText } from './shopping'

describe('scaleFactor', () => {
  it('scales from the recipe servings', () => {
    expect(scaleFactor(4, 2)).toBe(0.5)
    expect(scaleFactor(2, 6)).toBe(3)
  })
  it('does not scale when the recipe has no usable servings', () => {
    expect(scaleFactor(0, 3)).toBe(1)
    expect(scaleFactor(null, 3)).toBe(1)
    expect(scaleFactor(undefined, 3)).toBe(1)
  })
})

describe('clampServings', () => {
  it('keeps servings a whole number from 1 to 99', () => {
    expect(clampServings(0)).toBe(1)
    expect(clampServings(-5)).toBe(1)
    expect(clampServings(2.6)).toBe(3)
    expect(clampServings(150)).toBe(99)
    expect(clampServings(Number.NaN)).toBe(1)
  })
})

describe('shoppingListText', () => {
  it('lists scaled ingredients and leaves amount-less lines as written', () => {
    const text = shoppingListText(
      {
        title: 'Pierogi',
        servings: 4,
        ingredients: [
          { qty: 500, unit: 'g', name: 'mąki' },
          { qty: null, unit: null, name: 'sól do smaku' },
        ],
      },
      2,
    )
    expect(text).toBe('Pierogi (2 servings)\n\n250 g mąki\nsól do smaku')
  })

  it('says "serving" for one', () => {
    expect(shoppingListText({ title: 'Jajko', servings: 1, ingredients: [{ qty: 1, unit: null, name: 'jajko' }] }, 1)).toBe(
      'Jajko (1 serving)\n\n1 jajko',
    )
  })
})

describe('ticks', () => {
  const data = new Map<string, string>()
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
  beforeEach(() => data.clear())
  it('remembers ticked lines per recipe', () => {
    saveTicks('r1', new Set([0, 2]), store)
    expect(data.has('shopping:r1')).toBe(true)
    expect([...loadTicks('r1', store)].sort()).toEqual([0, 2])
    expect(loadTicks('r2', store).size).toBe(0)
  })
  it('survives broken stored data', () => {
    data.set('shopping:r1', 'not json')
    expect(loadTicks('r1', store).size).toBe(0)
  })
})
