import { useMemo } from 'react'
import { seed, useStore } from './store'
import {
  effectiveLogs, effectiveRaces, effectiveShoes, effectiveTargets, effectiveTrainings, effectiveWeeks, effectiveZones,
} from './model'

export function useDerived() {
  const { state, sync } = useStore()
  const d = useMemo(() => {
    const trainings = effectiveTrainings(seed, state)
    const logs = effectiveLogs(seed, state)
    const weeks = effectiveWeeks(seed, trainings, state.weekEdits)
    return {
      trainings,
      logs,
      weeks,
      shoes: effectiveShoes(seed, state),
      zones: effectiveZones(seed, state),
      targets: effectiveTargets(seed, state),
      races: effectiveRaces(seed, state),
    }
  }, [state])
  return { state, sync, ...d }
}
