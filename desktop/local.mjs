// Programs that serve downloaded models through the OpenAI interface, at their usual addresses.
// Only this computer is ever asked.
const ports = {
  1234: 'LM Studio',
  1337: 'Jan',
  8080: 'llama.cpp',
  8000: 'vLLM',
  5001: 'KoboldCpp',
}

async function servers(request) {
  const found = await Promise.all(
    Object.keys(ports).map(async (port) => {
      const address = 'http://127.0.0.1:' + port + '/v1'
      try {
        const response = await request(address + '/models', {
          redirect: 'error',
          signal: AbortSignal.timeout(1500),
        })
        const { data } = await response.json()
        return { address, models: data.map((model) => model.id).filter((id) => typeof id === 'string') }
      } catch {
        // Nothing is listening there, or it is some other program.
        return { address, models: [] }
      }
    }),
  )
  return found.filter((server) => server.models.length)
}

export async function localModels(request = fetch) {
  const found = await servers(request)
  if (!found.length)
    throw Error('No local server is running. Start one in ' + Object.values(ports).join(', ') + '.')
  // Embedding models cannot answer.
  return [...new Set(found.flatMap((server) => server.models))].filter((id) => !/embed/i.test(id))
}

export async function localServer(model, request = fetch) {
  const server = (await servers(request)).find((server) => server.models.includes(model))
  if (!server) throw Error('No local server offers ' + model + '. Start it and load the model.')
  return server.address
}
