import seq from '../../backend/apps/crossPlatformBackend/src/config/db'

async function main() {
  const [rows] = (await (seq as any).query(
    "SELECT id, tradeDate, direction, slot, action, conviction, amountSuggestion, LEFT(reasons, 50) AS reasons, watchedFocus FROM market_outlook WHERE direction='tech' ORDER BY id DESC LIMIT 2"
  )) as any[]
  console.log('OUTLOOK:', JSON.stringify(rows, null, 1).slice(0, 900))
  const [q] = (await (seq as any).query(
    "SELECT source, COUNT(*) AS n FROM market_quote_daily WHERE direction='tech' AND tradeDate=(SELECT MAX(tradeDate) FROM market_quote_daily WHERE direction='tech') GROUP BY source"
  )) as any[]
  console.log('QUOTES_BY_SOURCE:', JSON.stringify(q))
  const [n] = (await (seq as any).query(
    "SELECT source, COUNT(*) AS n FROM market_news WHERE direction='tech' ORDER BY source LIMIT 6"
  )) as any[]
  console.log('NEWS:', JSON.stringify(n))
  await seq.close()
}
void main()
