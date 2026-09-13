import { loopA } from './loopA'
export function loopB(n: number): number {
  return loopA(n) - 1
}
