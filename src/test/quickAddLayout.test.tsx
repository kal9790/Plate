/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../App'
import { closeDb, putFood } from '../lib/db'
import { todayISO } from '../lib/dates'
import type { Food, Nutrients } from '../lib/types'

const nutrients: Nutrients = {
  calories: 120,
  protein: 8,
  carbs: 14,
  fat: 3,
  saturatedFat: 1,
  fiber: 2,
  sugar: 1,
  addedSugar: null,
  sodium: 40,
}

function food(partial: Partial<Food> = {}): Food {
  return {
    id: 'oats',
    name: 'Oats',
    brand: '',
    barcode: null,
    source: 'custom',
    externalId: null,
    sourceKey: 'custom:oats',
    per100g: nutrients,
    perServing: null,
    servingGrams: null,
    servingLabel: 'serving',
    favorite: false,
    lastUsedAt: null,
    lastQuantity: null,
    lastUnit: null,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

function heading(name: string): HTMLElement {
  return screen.getByRole('heading', { name })
}

function expectBefore(first: HTMLElement, second: HTMLElement) {
  expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
}

async function renderApp(hash = '#/') {
  window.location.hash = hash
  render(<App />)
  await waitFor(() => {
    expect(screen.queryByText('Plate', { selector: 'p.font-display' })).toBeNull()
  })
}

afterEach(async () => {
  cleanup()
  await closeDb()
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('plate')
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('Could not reset Plate storage.'))
    request.onblocked = () => resolve()
  })
})

describe('Quick Add layout', () => {
  it('places Quick Add after Snacks on Today, with Meal Combos still in the same card', async () => {
    await renderApp()
    await screen.findByRole('heading', { name: 'Today' })
    await screen.findByRole('heading', { name: 'Quick add' })

    const snacks = heading('Snacks')
    const quickAdd = heading('Quick add')
    const mealCombos = heading('Meal combos')
    const workouts = heading('Workouts')
    const creatine = screen.getByText('Creatine')

    expectBefore(workouts, snacks)
    expectBefore(creatine, snacks)
    expectBefore(snacks, quickAdd)
    expectBefore(quickAdd, mealCombos)
    expect(quickAdd.closest('section')?.contains(mealCombos)).toBe(true)
  })

  it('places Quick Add after Favorites and Recent on Log', async () => {
    await putFood(food({ id: 'yogurt', name: 'Yogurt', sourceKey: 'custom:yogurt', favorite: true }))
    await putFood(food({ id: 'banana', name: 'Banana', sourceKey: 'custom:banana', lastUsedAt: 20 }))

    await renderApp(`#/add/${todayISO()}/breakfast`)
    await screen.findByRole('heading', { name: 'Add food' })
    await screen.findByRole('heading', { name: 'Favorites' })
    await screen.findByRole('heading', { name: 'Recent' })
    await screen.findByRole('heading', { name: 'Quick add' })

    const search = screen.getByPlaceholderText('Search saved foods, brands, or names')
    const barcode = screen.getByRole('link', { name: 'Scan or type a barcode' })
    const mealCombos = heading('Meal combos')
    const favorites = heading('Favorites')
    const recent = heading('Recent')
    const quickAdd = heading('Quick add')

    expectBefore(search, barcode)
    expectBefore(barcode, mealCombos)
    expectBefore(mealCombos, favorites)
    expectBefore(favorites, recent)
    expectBefore(recent, quickAdd)
  })

  it('hides Quick Add on Log while a search query is active', async () => {
    await renderApp(`#/add/${todayISO()}/lunch`)
    await screen.findByRole('heading', { name: 'Quick add' })

    fireEvent.change(screen.getByPlaceholderText('Search saved foods, brands, or names'), {
      target: { value: 'oats' },
    })

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Quick add' })).toBeNull()
    })
  })
})
