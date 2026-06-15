import { ToolsRepository } from '../../repository/toolsRepository'

export class ToolsDomainService {
  constructor(private readonly repo: ToolsRepository) {
  }

  getCalculatorHistory(limit: number) {
    return this.repo.getCalculatorHistory(limit)
  }

  addCalculatorHistory(expression: string, result: string) {
    return this.repo.addCalculatorHistory(expression, result)
  }

  clearCalculatorHistory() {
    return this.repo.clearCalculatorHistory()
  }

  deleteCalculatorHistory(id: number) {
    return this.repo.deleteCalculatorHistory(id)
  }

  getQrcodeConfig() {
    return this.repo.getQrcodeConfig()
  }

  saveQrcodeConfig(config: any) {
    return this.repo.saveQrcodeConfig(config)
  }

  getQrcodeHistory(limit: number) {
    return this.repo.getQrcodeHistory(limit)
  }

  addQrcodeHistory(payload: any) {
    return this.repo.addQrcodeHistory(payload)
  }

  deleteQrcodeHistory(id: number) {
    return this.repo.deleteQrcodeHistory(id)
  }

  clearQrcodeHistory() {
    return this.repo.clearQrcodeHistory()
  }

  getCountdowns() {
    return this.repo.getCountdowns()
  }

  addCountdown(payload: any) {
    return this.repo.addCountdown(payload)
  }

  updateCountdown(id: number, payload: any) {
    return this.repo.updateCountdown(id, payload)
  }

  deleteCountdown(id: number) {
    return this.repo.deleteCountdown(id)
  }
}
