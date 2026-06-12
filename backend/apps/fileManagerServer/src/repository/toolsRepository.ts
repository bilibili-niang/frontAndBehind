import { DatabaseService } from '../services/databaseService'

export class ToolsRepository {
  constructor(private readonly db: DatabaseService) {
  }

  getCalculatorHistory(limit: number) {
    return this.db.getCalculatorHistory(limit)
  }

  addCalculatorHistory(expression: string, result: string) {
    return this.db.addCalculatorHistory(expression, result)
  }

  clearCalculatorHistory() {
    return this.db.clearCalculatorHistory()
  }

  deleteCalculatorHistory(id: number) {
    return this.db.deleteCalculatorHistory(id)
  }

  getQrcodeConfig() {
    return this.db.getQrcodeConfig()
  }

  saveQrcodeConfig(config: any) {
    return this.db.saveQrcodeConfig(config)
  }

  getQrcodeHistory(limit: number) {
    return this.db.getQrcodeHistory(limit)
  }

  addQrcodeHistory(payload: any) {
    return this.db.addQrcodeHistory(payload)
  }

  deleteQrcodeHistory(id: number) {
    return this.db.deleteQrcodeHistory(id)
  }

  clearQrcodeHistory() {
    return this.db.clearQrcodeHistory()
  }

  getCountdowns() {
    return this.db.getCountdowns()
  }

  addCountdown(payload: any) {
    return this.db.addCountdown(payload)
  }

  updateCountdown(id: number, payload: any) {
    return this.db.updateCountdown(id, payload)
  }

  deleteCountdown(id: number) {
    return this.db.deleteCountdown(id)
  }
}
