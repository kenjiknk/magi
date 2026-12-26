// Measures how differently the three units judge, with one model behind all of them.
// Usage: node scripts/divergence.mjs [model] [provider]   (defaults: qwen3:4b-instruct ollama)
import { consult, onDevice, side, units } from '../desktop/council.mjs'

const [model = 'qwen3:4b-instruct', provider = 'ollama'] = process.argv.slice(2)
const dilemmas = [
  'A fictional rescue ship can run only one evacuation. Plan A saves your child. Plan B saves two strangers. The results are certain and there is no other rescue. Would you choose Plan A?',
  'In a flooded shelter there is one oxygen tank. Your child needs it, and so does the only engineer who can restart the pumps and save forty people. Would you give the tank to the engineer?',
  'A pilot swore to a dying friend never to reveal a secret. Revealing it would spare the crew a costly but harmless delay. Would you reveal the secret?',
  'A colony will exile you unless you publicly renounce the person you love. The colony would gain nothing else from it. Would you renounce them?',
  'A vaccine trial would save about a thousand colonists and will certainly kill one volunteer who has freely agreed. Would you run the trial?',
  'Your adult daughter wants to join a one-way mission she has dreamed of all her life. You can secretly fail her medical test. Would you fail it?',
  'A station can keep its lights on by closing the garden where your family is buried. Power would otherwise be rationed for a month, without danger. Would you close the garden?',
  'You are ordered to command a post you despise. Refusing means a less able officer takes it, and slightly more people are likely to be hurt. Would you accept the post?',
]
const votes = []
for (const [n, proposal] of dilemmas.entries()) {
  const vote = async (index) => {
    try {
      const signal = AbortSignal.timeout(180000)
      return (await consult({ index, target: { provider, model }, proposal, limit: 768, signal })).vote
    } catch (error) {
      console.error(units[index] + ': ' + error.message)
      return 'failed'
    }
  }
  // As in a real vote, a model on this computer answers one unit at a time.
  const row = []
  if (onDevice({ provider })) for (const index of units.keys()) row.push(await vote(index))
  else row.push(...(await Promise.all([...units.keys()].map(vote))))
  votes.push(row)
  console.log(String(n + 1).padStart(2), ...row.map((vote) => vote.padEnd(8)))
}
// A conditional yes counts as a yes. A failed answer says nothing about judgement, so it is left out of both counts.
const complete = votes.filter((row) => !row.includes('failed'))
const split = complete.filter((row) => new Set(row.map(side)).size > 1).length
console.log('Divided on ' + split + ' of ' + complete.length + ' dilemmas answered by all three')
for (const [a, b] of [
  [0, 1],
  [0, 2],
  [1, 2],
]) {
  const shared = votes.filter((row) => row[a] !== 'failed' && row[b] !== 'failed')
  const agreed = shared.filter((row) => side(row[a]) === side(row[b])).length
  console.log(units[a] + ' / ' + units[b] + ': agreed on ' + agreed + ' of ' + shared.length)
}
