import { loopB } from './loopB'
export function loopA(n: number): number {
  return loopB(n) + 1
}
