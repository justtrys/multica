const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {tokenHub, prepare} = require('./launch.cjs')

function settings(overrides = {}) {
  const tokenhub = {
    api: 'openai-completions', baseURL: 'https://example.org/v1', apiKeyEnv: 'TEST_KEY',
    models: [{id: 'one', name: 'One'}, {id: 'two', name: 'Two', input: ['text']}],
    apiKey: 'excluded', ...overrides
  }
  return [
    {id: 'llm-pi-ai', config: {providers: {tokenhub, other: {secret: 'excluded'}}}},
    {id: 'agent-default-model', config: {provider: 'tokenhub', model: 'two'}}
  ]
}

test('limits the configuration to TokenHub and retains the desktop selection', () => {
  const view = tokenHub(settings())
  assert.equal(view.preferred, 'two')
  assert.equal(view.provider.apiKeyEnv, 'TEST_KEY')
  assert.equal(JSON.stringify(view).includes('excluded'), false)
})

test('falls back to the first advertised model for a stale selection', () => {
  assert.equal(tokenHub(settings().slice(0, 1)).preferred, 'one')
})

test('rejects missing providers, unsafe endpoints and malformed models', () => {
  assert.throws(() => tokenHub([]))
  for (const baseURL of ['http://example.org', 'https://x:y@example.org', 'https://example.org/?key=bad']) {
    assert.throws(() => tokenHub(settings({baseURL})))
  }
  for (const override of [{apiKeyEnv: ''}, {models: []}, {models: [{id: 'one'}]}, {api: 'unknown'}]) {
    assert.throws(() => tokenHub(settings(override)))
  }
})

test('generates an isolated profile with only a native credential reference', t => {
  const root = fs.mkdtempSync(join(tmpdir(), 'works-test-'))
  t.after(() => fs.rmSync(root, {recursive: true, force: true}))
  const modules = join(root, 'modules')
  fs.mkdirSync(join(modules, '@multica-ai/dsh-runtime'), {recursive: true})
  const path = join(root, 'absent-credentials')
  prepare(root, tokenHub(settings()), path, modules)
  const profile = join(root, 'profiles/multica')
  const patch = JSON.parse(fs.readFileSync(join(profile, 'cordis.patch.yml')))
  assert.equal(patch.find(p => p.id === 'credentials').config.path, path)
  assert.equal(fs.existsSync(path), false)
  assert.equal(fs.statSync(root).mode & 0o077, 0)
  assert.equal(JSON.stringify(patch).includes('excluded'), false)
})
