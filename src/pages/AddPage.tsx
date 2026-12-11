import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ComboList, QuickAddForm } from '../components/LogShortcuts'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { IconBarcode } from '../components/icons'
import { useStore } from '../context/store'
import { isAbortError } from '../lib/abort'
import { comboEntries } from '../lib/combos'
import { deleteEntries, deleteMealCombo, getMealCombos, putEntries, putEntry, putMealCombo, rememberPortions } from '../lib/db'
import { formatFullDate, isISODate } from '../lib/dates'
import { defaultLogAmount, favoriteFoods, foodOpenPlan, foodSubtitle, recentFoods, searchSavedFoods } from '../lib/foods'
import { LookupError } from '../lib/errors'
import { isMeal, MEALS, mealLabel } from '../lib/meals'
import { searchOpenFoodFacts } from '../lib/openFoodFacts'
import { buildQuickEntry } from '../lib/quickAdd'
import { addPath, dayPath, foodPath, scanPath } from '../lib/routes'
import { usdaKey } from '../lib/settings'
import { searchUsda } from '../lib/usda'
import { cn } from '../lib/utils'
import type { Food, Meal, MealCombo } from '../lib/types'

export function AddPage() {
  const params = useParams()
  const navigate = useNavigate()
  const { foods, settings, activeDate, logFood, stageFood, showToast, removeEntry, removeFood, restoreFood, offline, refresh, revision } = useStore()
  const [combos, setCombos] = useState<MealCombo[]>([])
  const date = isISODate(params.date) ? params.date : activeDate
  const meal: Meal = isMeal(params.meal) ? params.meal : 'breakfast'
  const [query, setQuery] = useState('')
  const [remote, setRemote] = useState<{ off: Food[]; usda: Food[]; offError: string | null; usdaError: string | null; loading: boolean }>({
    off: [],
    usda: [],
    offError: null,
    usdaError: null,
    loading: false,
  })

  useEffect(() => {
    document.title = `Log ${mealLabel(meal)} · Plate`
  }, [meal])

  useEffect(() => {
    let cancelled = false
    getMealCombos()
      .then((next) => {
        if (!cancelled) setCombos(next)
      })
      .catch(() => {
        if (!cancelled) setCombos([])
      })
    return () => {
      cancelled = true
    }
  }, [revision])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setRemote({ off: [], usda: [], offError: null, usdaError: null, loading: false })
      return
    }
    const controller = new AbortController()
    const handle = window.setTimeout(() => {
      setRemote((current) => ({ ...current, loading: true, offError: null, usdaError: null }))
      const settle = async (kind: 'off' | 'usda') => {
        try {
          const foods = kind === 'off' ? await searchOpenFoodFacts(trimmed, fetch, controller.signal) : await searchUsda(trimmed, usdaKey(settings), fetch, controller.signal)
          return { foods, error: null as string | null }
        } catch (error) {
          if (controller.signal.aborted || isAbortError(error)) return null
          const fallback = kind === 'off' ? 'Open Food Facts failed.' : 'USDA failed.'
          return { foods: [] as Food[], error: error instanceof Error ? error.message : fallback }
        }
      }
      void Promise.all([settle('off'), settle('usda')]).then(([offResult, usdaResult]) => {
        if (controller.signal.aborted || !offResult || !usdaResult) return
        setRemote({
          off: offResult.foods,
          usda: usdaResult.foods,
          offError: offResult.error,
          usdaError: usdaResult.error,
          loading: false,
        })
      })
    }, 350)
    return () => {
      controller.abort()
      window.clearTimeout(handle)
    }
  }, [query, settings])

  const saved = query.trim() ? searchSavedFoods(foods, query) : []
  const favorites = favoriteFoods(foods)
  const recent = recentFoods(foods).filter((food) => !favorites.some((favorite) => favorite.id === food.id))

  function openFood(draft: Food) {
    const plan = foodOpenPlan(foods, draft)
    if (!plan.saved) stageFood(plan.food)
    navigate(foodPath(plan.food.id, date, meal))
  }

  async function quickAdd(food: Food) {
    const plan = foodOpenPlan(foods, food)
    const amount = defaultLogAmount(plan.food)
    if (!amount) {
      openFood(plan.food)
      return
    }
    try {
      const { entry, previous } = await logFood(plan.food, { date, meal, ...amount })
      showToast({
        message: `Added ${plan.food.name} to ${mealLabel(meal)}`,
        undo: () => {
          void removeEntry(entry.id).then(() => (plan.saved ? restoreFood(previous) : removeFood(plan.food.id)))
        },
      })
    } catch (error) {
      showToast({ message: error instanceof LookupError || error instanceof Error ? error.message : 'Could not log that food.' })
    }
  }

  async function logQuick(input: { label: string; calories: number; protein: number; saturatedFat: number; carbs: number; fiber: number }) {
    const entry = buildQuickEntry({ ...input, date, meal })
    await putEntry(entry)
    refresh()
    showToast({
      message: `Added ${entry.name} to ${mealLabel(meal)}`,
      undo: () => {
        void removeEntry(entry.id)
      },
    })
  }

  async function logCombo(combo: MealCombo) {
    const result = comboEntries(combo, foods, { date, meal })
    if (result.entries.length === 0) {
      showToast({ message: result.missing.length ? `Missing ${result.missing.join(', ')}` : 'That combo has nothing to log.' })
      return
    }
    const previousFoods = result.foods.map((food) => ({ ...food }))
    await putEntries(result.entries)
    await rememberPortions(result.entries)
    refresh()
    const missing = result.missing.length ? ` Missing ${result.missing.join(', ')}.` : ''
    showToast({
      message: `Logged ${combo.name}.${missing}`,
      undo: () => {
        void deleteEntries(result.entries.map((entry) => entry.id)).then(async () => {
          await Promise.all(previousFoods.map((food) => restoreFood(food)))
          refresh()
        })
      },
    })
  }

  return (
    <div className="px-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">Log</p>
          <h1 className="font-display text-4xl leading-none tracking-tight">Add food</h1>
        </div>
        <Link to={dayPath(date)} className="mb-1 text-sm font-semibold text-muted">
          {formatFullDate(date)}
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-1 rounded-2xl bg-line/70 p-1">
        {MEALS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === meal}
            onClick={() => navigate(addPath(date, item.id))}
            className={cn(
              'h-10 rounded-xl px-1 text-[13px] font-semibold',
              item.id === meal ? 'bg-ink text-bg' : 'text-muted',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <label className="mt-4 block">
        <span className="sr-only">Search foods</span>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search saved foods, brands, or names"
          autoCapitalize="off"
          autoCorrect="off"
          enterKeyHint="search"
        />
      </label>
      <Button asChild variant="secondary" className="mt-3 w-full">
        <Link to={scanPath(date, meal)}>
          <IconBarcode className="size-5" />
          Scan or type a barcode
        </Link>
      </Button>

      {query.trim() === '' ? (
        <div className="mt-6">
          <section className="rounded-3xl border border-line bg-elev px-4 py-4">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">Quick add</h2>
            <div className="mt-3">
              <QuickAddForm onLog={(input) => void logQuick(input)} />
            </div>
          </section>
          <div className="mt-5">
            <ComboList
              combos={combos}
              foods={foods}
              resolveMeal={() => meal}
              onLog={(combo) => void logCombo(combo)}
              onSave={(combo) => {
                void putMealCombo(combo).then(() => refresh())
              }}
              onDelete={(id) => {
                void deleteMealCombo(id).then(() => refresh())
              }}
            />
          </div>
          {favorites.length === 0 && recent.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              Search for a food, or scan a barcode. A food is saved on this phone when you log it or favorite it.
            </p>
          ) : null}
          <FoodGroup title="Favorites" foods={favorites} onOpen={(food) => navigate(foodPath(food.id, date, meal))} onQuick={(food) => void quickAdd(food)} />
          <FoodGroup title="Recent" foods={recent} onOpen={(food) => navigate(foodPath(food.id, date, meal))} onQuick={(food) => void quickAdd(food)} />
        </div>
      ) : (
        <div className="mt-6">
          <FoodGroup title="On this phone" foods={saved} onOpen={(food) => navigate(foodPath(food.id, date, meal))} onQuick={(food) => void quickAdd(food)} />
          {offline ? <p className="mt-4 text-sm text-muted">You are offline, so only saved foods are available.</p> : null}
          {!offline && remote.loading ? <p className="mt-4 text-sm text-muted">Searching Open Food Facts and USDA…</p> : null}
          {!offline ? (
            <>
              <FoodGroup title="Open Food Facts" foods={remote.off} onOpen={(food) => void openFood(food)} onQuick={(food) => void quickAdd(food)} />
              {remote.offError ? <p className="mt-2 text-sm text-over">{remote.offError}</p> : null}
              <FoodGroup title="USDA" foods={remote.usda} onOpen={(food) => void openFood(food)} onQuick={(food) => void quickAdd(food)} />
              {remote.usdaError ? <p className="mt-2 text-sm text-over">{remote.usdaError}</p> : null}
              {!remote.loading && saved.length === 0 && remote.off.length === 0 && remote.usda.length === 0 && !remote.offError && !remote.usdaError && query.trim().length >= 2 ? (
                <p className="mt-4 text-sm text-muted">No matches. Try another name, or create the food from the label.</p>
              ) : null}
            </>
          ) : null}
        </div>
      )}
    </div>
  )
}

function FoodGroup({
  title,
  foods,
  onOpen,
  onQuick,
}: {
  title: string
  foods: Food[]
  onOpen: (food: Food) => void
  onQuick: (food: Food) => void
}) {
  if (foods.length === 0) return null
  return (
    <section className="mt-5">
      <h2 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">{title}</h2>
      <ul className="mt-1">
        {foods.map((food) => (
          <li key={food.id} className="flex items-stretch border-b border-line">
            <button type="button" onClick={() => onOpen(food)} className="min-w-0 flex-1 py-3 text-left">
              <span className="block truncate font-medium">{food.name}</span>
              <span className="block truncate text-sm text-muted">
                {food.brand ? `${food.brand} · ` : ''}
                {foodSubtitle(food)}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Add ${food.name}`}
              onClick={() => onQuick(food)}
              className="grid w-12 place-items-center text-2xl text-ink"
            >
              +
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
