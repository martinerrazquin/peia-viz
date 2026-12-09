/** Catálogo de tests de una población por familia (sólo combinaciones válidas). */
import type { NormalSummary } from '../intervals/normalProcedures'
import type { ProportionSummary } from '../intervals/proportionProcedures'
import { normalTests } from './normalTests'
import { proportionTests } from './proportionTest'
import type { TestProcedure } from './types'

export interface TestCatalog {
  normal: readonly TestProcedure<'normal', NormalSummary>[]
  bernoulli: readonly TestProcedure<'bernoulli', ProportionSummary>[]
}

export type TestFamily = keyof TestCatalog

export const testCatalog: TestCatalog = { normal: normalTests, bernoulli: proportionTests }

export const testFamilies: readonly TestFamily[] = ['normal', 'bernoulli']

export type AnyTestProcedure = TestProcedure<TestFamily, unknown>

export function testsFor<F extends TestFamily>(family: F): TestCatalog[F] {
  return testCatalog[family]
}

export function findTest<F extends TestFamily>(family: F, id: string): TestCatalog[F][number] {
  const found = testsFor(family).find((t) => t.id === id)
  if (!found) throw new RangeError(`No hay test «${id}» para la familia ${family}`)
  return found
}
