/**
 * Nombre de una distribución sobre el parámetro con sus valores, en texto
 * plano (lectores de pantalla, leyendas) y en TeX (fórmulas):
 * Beta(9, 5), N(0,857; 0,535²), Gamma(7, 6).
 *
 * Los parámetros se separan con coma si todos son enteros y con punto y coma
 * si alguno tiene decimales, para no confundir la coma decimal con el separador.
 */
import { formatNumber, texNumber } from '../format/number'
import type { ParameterDistribution } from './distribution'

function parts(d: ParameterDistribution): { name: string; tex: string; values: number[]; squaredLast: boolean } {
  switch (d.kind) {
    case 'beta':
      return { name: 'Beta', tex: '\\operatorname{Beta}', values: [d.a, d.b], squaredLast: false }
    case 'normal':
      return { name: 'N', tex: '\\mathcal{N}', values: [d.mean, d.sd], squaredLast: true }
    case 'gamma':
      return { name: 'Gamma', tex: '\\operatorname{Gamma}', values: [d.shape, d.rate], squaredLast: false }
  }
}

const OPTIONS = { significant: 4 }

function needsSemicolon(values: readonly number[]): boolean {
  return values.some((v) => formatNumber(v, OPTIONS).includes(','))
}

export function distributionText(d: ParameterDistribution): string {
  const { name, values, squaredLast } = parts(d)
  const separator = needsSemicolon(values) ? '; ' : ', '
  const shown = values.map((v, i) => formatNumber(v, OPTIONS) + (squaredLast && i === values.length - 1 ? '²' : ''))
  return `${name}(${shown.join(separator)})`
}

export function distributionTex(d: ParameterDistribution): string {
  const { tex, values, squaredLast } = parts(d)
  const separator = needsSemicolon(values) ? ';\\, ' : ',\\, '
  const shown = values.map((v, i) => texNumber(v, OPTIONS) + (squaredLast && i === values.length - 1 ? '^2' : ''))
  return `${tex}(${shown.join(separator)})`
}
