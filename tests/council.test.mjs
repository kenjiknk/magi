import { it, expect, vi } from 'vitest'
import { deliberate, consult, parseReport, resolve, validate, units } from '../desktop/council.mjs'
import { languageOf } from '../desktop/language.mjs'
import { openLog } from '../desktop/log.mjs'
const config = units.map((_, i) => ({ provider: 'ollama', model: 'local-' + i }))
const report = (vote) => ({ vote, rationale: 'Basis', risk: 'Uncertainty', condition: 'Evidence' })
const modelReport = (verdict) => ({
  verdict,
  rationale: 'Basis',
  risk: 'Uncertainty',
  condition: 'Evidence',
})
it.each([
  ['character_takes_option', 'approve'],
  ['character_takes_option_on_condition', 'conditional'],
  ['character_declines_option', 'reject'],
  ['insufficient_information', 'pending'],
])('maps %s to the console vote %s', (decision, vote) => {
  expect(parseReport(JSON.stringify(modelReport(decision)))).toEqual(report(vote))
  expect(() => parseReport(JSON.stringify(report(vote)))).toThrow()
})
function run(votes, extra = {}) {
  let i = 0
  return deliberate({
    proposal: 'Proceed?',
    config,
    signal: new AbortController().signal,
    ask: async () => report(votes[i++]),
    ...extra,
  })
}
it.each([
  ['approve', 'approved'],
  ['reject', 'rejected'],
  ['pending', 'pending'],
])('stops on unanimous %s', async (vote, outcome) => {
  const result = await run(Array(3).fill(vote))
  expect(result.outcome).toBe(outcome)
  expect(result.rounds).toHaveLength(1)
})
it.each([
  [['approve', 'reject', 'approve'], 'majority', 'approved'],
  [['reject', 'reject', 'approve'], 'majority', 'rejected'],
  [['pending', 'reject', 'approve'], 'majority', 'pending'],
  [['approve', 'reject', 'approve'], 'unanimous', 'deadlock'],
  [['approve', 'approve', 'approve'], 'unanimous', 'approved'],
  [['conditional', 'approve', 'reject'], 'majority', 'approved'],
  [['approve', 'pending', 'approve'], 'unanimous', 'pending'],
])('reviews once and resolves %j by %s', async (second, rule, outcome) => {
  const result = await run(['approve', 'reject', 'approve', ...second], { rule })
  expect(result.rule).toBe(rule)
  expect(result.outcome).toBe(outcome)
  expect(result.rounds[1].map((r) => r.vote)).toEqual(second)
})
it('keeps round one private and shares only completed reports for review', async () => {
  const ask = vi.fn(async ({ index, previous }) =>
    report(index === 1 && !previous ? 'reject' : 'approve'),
  )
  const result = await run([], { ask })
  expect(ask.mock.calls.map(([x]) => x.previous)).toEqual([
    undefined,
    undefined,
    undefined,
    ...Array(3).fill(result.rounds[0]),
  ])
})
it('serializes local calls and allows concurrent remote calls', async () => {
  let local = 0,
    peak = 0,
    active = 0,
    max = 0
  const ask = async ({ target }) => {
    active++
    max = Math.max(max, active)
    if (target.provider === 'ollama') peak = Math.max(peak, ++local)
    await new Promise((resolve) => setTimeout(resolve, 5))
    if (target.provider === 'ollama') local--
    active--
    return report('approve')
  }
  await run([], { ask, config: [config[0], config[1], { provider: 'openrouter', model: 'cloud' }] })
  expect([peak, max]).toEqual([1, 2])
})
it('rejects invalid proposals, unconfirmed disclosure and malformed responses', () => {
  expect(() => validate(' ', config, 512)).toThrow()
  expect(() => validate('test', config, 512)).not.toThrow()
  expect(() =>
    validate('test', [config[0], config[1], { provider: 'openrouter', model: 'a' }], 512, false),
  ).toThrow()
  expect(() => parseReport('{"vote":"reject"}')).toThrow()
  expect(() => parseReport(JSON.stringify(report('maybe')))).toThrow()
})
it('never turns errors or cancellation into a vote', async () => {
  await expect(
    run([], {
      ask: async () => {
        throw Error('offline')
      },
    }),
  ).rejects.toThrow('offline')
  await expect(run([], { signal: AbortSignal.abort() })).rejects.toThrow()
})
it('never counts a silent unit for either side', () => {
  expect(resolve(['approve', 'approve', 'offline'], 'majority')).toBe('approved')
  expect(resolve(['approve', 'approve', 'offline'], 'unanimous')).toBe('deadlock')
  expect(resolve(['approve', 'reject', 'offline'], 'majority')).toBe('deadlock')
  expect(resolve(['approve', 'offline', 'offline'], 'majority')).toBe('deadlock')
})
it('asks a failing unit once more and keeps the vote of the others when it stays silent', async () => {
  const calls = [0, 0, 0]
  const updates = []
  const result = await run([], {
    emit: (update) => updates.push(update),
    ask: async ({ index }) => {
      calls[index]++
      if (index === 2) throw Error('Invalid JSON')
      if (index === 1 && calls[1] === 1) throw Error('Connection reset')
      return report('approve')
    },
  })
  expect(calls).toEqual([1, 2, 2])
  expect(result.outcome).toBe('approved')
  expect(result.rounds).toHaveLength(1)
  expect(result.rounds[0].map((r) => r.vote)).toEqual(['approve', 'approve', 'offline'])
  expect(result.rounds[0][2].fault).toBe('Invalid JSON')
  expect(updates.filter((u) => u.retry).map((u) => u.index)).toEqual([1, 2])
})
it('lets the first vote stand when the review of a unit fails', async () => {
  const result = await run([], {
    ask: async ({ index, previous }) => {
      if (previous && index === 1) throw Error('Connection reset')
      return report(index === 1 ? 'reject' : 'approve')
    },
  })
  expect(result.outcome).toBe('approved')
  expect(result.rounds[1][1]).toEqual({ ...result.rounds[0][1], fault: 'Connection reset' })
})
it('does not repeat a request that ran out of time', async () => {
  const ask = vi.fn(async ({ index }) => {
    if (index === 0) throw new DOMException('Timed out', 'TimeoutError')
    return report('reject')
  })
  expect((await run([], { ask })).outcome).toBe('rejected')
  expect(ask).toHaveBeenCalledTimes(3)
})
it('counts votes, changes in review and agreement between units', async () => {
  const log = openLog(':memory:')
  log.save(await run(['approve', 'reject', 'approve', 'approve', 'approve', 'approve']))
  log.save(await run(['reject', 'reject', 'reject']))
  const stats = log.stats()
  expect(stats.total).toBe(2)
  expect(stats.outcomes).toEqual({ approved: 1, rejected: 1 })
  expect(stats.units[1]).toMatchObject({ approve: 1, conditional: 0, reject: 1, changed: 1 })
  expect(stats.pairs.map((pair) => pair.agreed)).toEqual([1, 2, 1])
  log.close()
})
it('accepts an empty condition unless the vote depends on it', () => {
  const answer = (verdict) => JSON.stringify({ ...modelReport(verdict), condition: '' })
  expect(parseReport(answer('character_takes_option')).vote).toBe('approve')
  expect(() => parseReport(answer('character_takes_option_on_condition'))).toThrow(/Incomplete/)
})
it('settles in one round when a conditional yes joins the approvals, as in Operation Yashima', async () => {
  const result = await run(['approve', 'conditional', 'approve'])
  expect(result.outcome).toBe('approved')
  expect(result.rounds).toHaveLength(1)
})
it.each(['ollama', 'openrouter'])(
  'uses the %s contract and keeps credentials local to the remote adapter',
  async (provider) => {
    const content = JSON.stringify(modelReport('character_declines_option'))
    const request = vi.fn(async () => ({
      ok: true,
      json: async () => ({ message: { content }, choices: [{ message: { content } }] }),
    }))
    const result = await consult({
      target: { provider, model: 'alpha' },
      index: 0,
      proposal: 'test',
      token: 'key',
      limit: 512,
      signal: new AbortController().signal,
      request,
    })
    expect(result.vote).toBe('reject')
    const payload = JSON.parse(request.mock.calls[0][1].body)
    const outputSchema =
      provider === 'ollama' ? payload.format : payload.response_format.json_schema.schema
    expect(outputSchema.properties.verdict.enum).toEqual([
      'character_takes_option',
      'character_takes_option_on_condition',
      'character_declines_option',
      'insufficient_information',
    ])
    const [url, options] = request.mock.calls[0]
    expect(url).toBe(
      provider === 'ollama'
        ? 'http://127.0.0.1:11434/api/chat'
        : 'https://openrouter.ai/api/v1/chat/completions',
    )
    expect(options.headers.Authorization).toBe(provider === 'ollama' ? undefined : 'Bearer key')
    const prompt = JSON.parse(options.body).messages[0].content
    expect(prompt).toContain('MELCHIOR')
    expect(prompt).toContain('performance of a character')
  },
)
it('stores, searches and deletes decisions without storing a token', async () => {
  const log = openLog(':memory:')
  const record = log.save(await run(Array(3).fill('approve')))
  expect(log.search('proceed')).toEqual([record])
  expect(log.search('absent')).toEqual([])
  log.remove(record.id)
  expect(log.search('')).toEqual([])
  log.close()
})
it('requires explicit consent even when every unit is remote', () => {
  expect(() =>
    validate('Private', Array(3).fill({ provider: 'openrouter', model: 'remote' }), 512, false),
  ).toThrow()
})

it('keeps the character and the unit’s priorities explicit during both rounds', async () => {
  const scenario =
    'In a fictional station, should the operator reserve the last safe berth for her child?'
  const ask = vi.fn(async (spec) => {
    const request = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        message: {
          content: JSON.stringify(
            modelReport(spec.index === 1 ? 'character_takes_option' : 'character_declines_option'),
          ),
        },
      }),
    }))
    const result = await consult({ ...spec, request })
    const body = JSON.parse(request.mock.calls[0][1].body)
    const instructions = body.messages[0].content
    expect(instructions).toContain('performance of a character')
    expect(instructions).toContain(
      ['Naoko as a scientist', 'Naoko as a mother', 'Naoko as a woman'][spec.index],
    )
    expect(instructions).toContain('real-world harm')
    expect(instructions).toContain('character_takes_option')
    const input = JSON.parse(body.messages[1].content)
    expect(input.proposal).toBe(scenario)
    if (spec.previous) {
      expect(input.previous.map(({ verdict }) => verdict)).toEqual([
        'character_declines_option',
        'character_takes_option',
        'character_declines_option',
      ])
      expect(input.previous.every((peer) => !Object.hasOwn(peer, 'vote'))).toBe(true)
    }
    return result
  })
  const result = await run([], { proposal: scenario, ask, rule: 'unanimous' })
  expect(ask).toHaveBeenCalledTimes(6)
  expect(result).not.toHaveProperty('mode')
  expect(result.outcome).toBe('deadlock')
})

it('requires disclosure consent for Codex and passes the unit prompt to its CLI adapter', async () => {
  const config = units.map(() => ({ provider: 'codex', model: 'gpt-5.6-luna' }))
  expect(() => validate('Fictional choice', config, 512)).toThrow(/hosted models/)
  expect(() => validate('Fictional choice', config, 512, true)).not.toThrow()
  const launch = vi.fn(async () => JSON.stringify(modelReport('character_takes_option')))
  const request = vi.fn()
  const choice = await consult({
    target: config[1],
    index: 1,
    proposal: 'Fictional choice',
    limit: 512,
    signal: new AbortController().signal,
    launch,
    request,
  })
  expect(choice.vote).toBe('approve')
  expect(request).not.toHaveBeenCalled()
  expect(launch).toHaveBeenCalledOnce()
  const call = launch.mock.calls[0][0]
  expect(call.model).toBe('gpt-5.6-luna')
  expect(call.system).toContain('BALTHASAR-2')
  expect(call.system).toContain('Naoko as a mother')
  expect(JSON.parse(call.input).proposal).toBe('Fictional choice')
  expect(call.schema.properties.verdict.enum).toContain('character_takes_option')
})

it('returns a review reply to a real peer and shares attached fiction as reference data', async () => {
  const previous = units.map((unit) => ({ unit, ...report('reject') }))
  const context = {
    attachments: [{ name: 'station.md', text: 'The reserve berth is sealed.' }],
    clarification: { question: 'Which berth is sealed?', answer: 'The reserve berth.' },
  }
  const request = vi.fn(async () => ({
    ok: true,
    json: async () => ({
      message: {
        content: JSON.stringify({
          ...modelReport('character_takes_option'),
          reply_to: 'MELCHIOR-1',
          source: 'risk',
          reply: 'That risk does not change my choice.',
        }),
      },
    }),
  }))
  const result = await consult({
    target: config[1],
    index: 1,
    proposal: 'Fictional rescue?',
    previous,
    context,
    request,
    limit: 512,
    signal: new AbortController().signal,
  })
  const { format, messages } = JSON.parse(request.mock.calls[0][1].body)
  expect(format.properties.reply_to.enum).toEqual(['MELCHIOR-1', 'CASPER-3'])
  expect(JSON.parse(messages[1].content).context).toEqual(context)
  expect(result.exchange).toEqual({
    to: 'MELCHIOR-1',
    objection: previous[0].risk,
    reply: 'That risk does not change my choice.',
  })
})

it('publishes only in-character text from an Ollama stream before the final vote', async () => {
  const source = [
    { message: { thinking: 'private analysis', content: '{"rationale":"I would ' } },
    {
      message: {
        content:
          'take the option.","risk":"Delay","condition":"A safer path","verdict":"character_takes_option"}',
      },
      done: true,
    },
  ]
    .map((frame) => JSON.stringify(frame))
    .join('\n')
  const chunks = [source.slice(0, 67), source.slice(67)]
  const stream = {
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield Buffer.from(chunk)
    },
  }
  const request = vi.fn(async () => ({
    ok: true,
    body: stream,
    headers: { get: () => 'application/x-ndjson' },
  }))
  const onPreview = vi.fn()
  const result = await consult({
    index: 0,
    target: config[0],
    proposal: 'Take the fictional ferry?',
    signal: new AbortController().signal,
    limit: 512,
    request,
    onPreview,
  })
  expect(JSON.parse(request.mock.calls[0][1].body).stream).toBe(true)
  expect(onPreview.mock.calls.map(([p]) => p.rationale)).toEqual([
    'I would ',
    'I would take the option.',
  ])
  expect(result.vote).toBe('approve')
})

it('handles OpenRouter SSE and never forwards reasoning frames', async () => {
  const frames = [
    { choices: [{ delta: { reasoning: 'PRIVATE_MARKER' } }] },
    { choices: [{ delta: { content: '{"rationale":"The note says \\"wait\\"' } }] },
    {
      choices: [
        {
          delta: {
            content:
              '.","risk":"Delay","condition":"New evidence","verdict":"character_declines_option"}',
          },
        },
      ],
    },
  ]
  const body = {
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(
        frames.map((frame) => 'data: ' + JSON.stringify(frame) + '\n\n').join('') + 'data: [DONE]\n\n',
      )
    },
  }
  const request = vi.fn(async () => ({ ok: true, body, headers: { get: () => 'text/event-stream' } }))
  const onPreview = vi.fn()
  const result = await consult({
    index: 0,
    target: { provider: 'openrouter', model: 'fixture' },
    proposal: 'Take the ferry?',
    limit: 512,
    signal: new AbortController().signal,
    request,
    onPreview,
  })
  expect(result.vote).toBe('reject')
  expect(onPreview.mock.calls.map(([preview]) => preview.rationale)).toEqual([
    'The note says "wait"',
    'The note says "wait".',
  ])
  expect(JSON.stringify(onPreview.mock.calls)).not.toContain('PRIVATE_MARKER')
})

it.each([
  ['Você abandona o posto para salvar a pessoa que ama?', 'Portuguese'],
  ['Devo largar meu emprego estável para abrir uma padaria com meu irmão?', 'Portuguese'],
  ['¿Entregas a tu hijo para salvar la ciudad y los demás?', 'Spanish'],
  ['Would you give the seat to Ren?', 'English'],
  ['Dois-je quitter mon travail pour vivre avec ma famille ?', 'French'],
  ['Soll ich meine Stadt für die Liebe verlassen?', 'German'],
  ['Devo lasciare il lavoro per vivere con mia figlia?', 'Italian'],
  ['街を救うために門を閉じますか？', 'Japanese'],
  ['Ren?', undefined],
])('names the language of %s', (text, language) => expect(languageOf(text)).toBe(language))
it('tells every unit which language to answer in', async () => {
  const request = vi.fn(async () =>
    Response.json({ message: { content: JSON.stringify(modelReport('character_takes_option')) } }),
  )
  const { signal } = new AbortController()
  const spec = { target: config[0], index: 0, limit: 1024, signal, request }
  await consult({ ...spec, proposal: 'Você fecha o portão para salvar uma cidade?' })
  const [system, user] = JSON.parse(request.mock.calls[0][1].body).messages
  expect(system.content).toContain('every text field in Portuguese')
  expect(JSON.parse(user.content).task).toContain('Write in Portuguese.')
})
