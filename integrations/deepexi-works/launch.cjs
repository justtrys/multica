'use strict'
const fs = require('node:fs')
const { join } = require('node:path')
const { homedir, tmpdir } = require('node:os')
const { spawn } = require('node:child_process')

const resources = '/Applications/滴普Works.app/Contents/Resources'
const data = join(homedir(), 'Library/Application Support/com.deepexi.deepexiworks')
const desktop = join(data, 'local-workspace/dsh')
const modules = join(data, 'dsh/profiles/multica/node_modules')

function tokenHub(entries) {
  const provider = entries.find(entry => entry.id === 'llm-pi-ai')?.config?.providers?.tokenhub
  if (!provider || provider.api !== 'openai-completions' ||
      typeof provider.apiKeyEnv !== 'string' || !/^[A-Za-z_][A-Za-z_0-9]*$/.test(provider.apiKeyEnv) ||
      !Array.isArray(provider.models) || !provider.models.length) {
    throw Error('Sign in to DeepexiWorks and wait for TokenHub models.')
  }
  const url = new URL(provider.baseURL)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw Error('Expected a secure TokenHub endpoint.')
  }
  const models = provider.models.map(({id, name, input}) => {
    if (typeof id !== 'string' || !id || typeof name !== 'string' ||
        (input && (!Array.isArray(input) || input.some(v => typeof v !== 'string')))) {
      throw Error('Unsupported model metadata.')
    }
    return {id, name, input}
  })
  const selection = entries.find(entry => entry.id === 'agent-default-model')?.config
  const preferred = selection?.provider === 'tokenhub' && models.some(m => m.id === selection.model)
    ? selection.model : models[0].id
  return {
    provider: {api: provider.api, baseURL: provider.baseURL, apiKeyEnv: provider.apiKeyEnv, models},
    preferred
  }
}

function prepare(root, {provider, preferred}, credentials, dependencies) {
  const profile = join(root, 'profiles/multica')
  fs.mkdirSync(profile, {recursive: true})
  const bridge = 'node_modules/@multica-ai/dsh-runtime'
  fs.cpSync(join(dependencies, '@multica-ai/dsh-runtime'), join(profile, bridge), {recursive: true})
  const bundles = ['@deepseek-ai/dsh-base', '@multica-ai/dsh-runtime']
  fs.writeFileSync(join(profile, 'package.json'), JSON.stringify({
    name: 'dsh-profile-multica', private: true, dsh: {profile: {bundles}}
  }))
  fs.writeFileSync(join(profile, 'cordis.yml'), '[]\n')
  // JSON is valid YAML. Never evaluate desktop patch expressions or copy keys.
  fs.writeFileSync(join(profile, 'cordis.patch.yml'), JSON.stringify([
    {id: 'agent-default-model', config: {provider: 'tokenhub', model: preferred}},
    {id: 'credentials', config: {path: credentials, watch: false}},
    {id: 'llm-pi-ai', config: {providers: {tokenhub: provider}}}
  ]))
}

async function launch(args) {
  const cli = join(resources, 'runtime/cli/bin/dsh')
  if (args.length === 1 && args[0] === '--version') {
    console.log('dsh ' + require(join(resources, 'dsh/package.json')).version)
    return 0
  }
  if (args.length !== 3 || args[0] !== '--profile' || args[1] !== 'multica' ||
      !['--probe', '--list-models', '--stdio'].includes(args[2])) {
    throw Error('Expected --profile multica followed by --probe, --list-models or --stdio.')
  }
  const yaml = require(join(resources, 'dsh/node_modules/yaml'))
  const bridge = require(join(modules, '@multica-ai/dsh-runtime/package.json'))
  if (bridge.engines.dsh !== require(join(resources, 'dsh/package.json')).version) {
    throw Error('The installed DSH bridge does not match the desktop runtime.')
  }
  const credentials = join(desktop, '.credentials.yaml')
  fs.accessSync(credentials, fs.constants.R_OK)
  const settings = fs.readFileSync(join(desktop, 'profiles/desktop/cordis.patch.yml'), 'utf8')
  const settingsView = tokenHub(yaml.parse(settings, {logLevel: 'silent'}))
  const root = fs.mkdtempSync(join(tmpdir(), 'multica-works-'))
  try {
    prepare(root, settingsView, credentials, modules)
    const child = spawn(cli, args, {stdio: 'inherit', env: {...process.env, DSH_HOME: root}})
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
      process.once(signal, () => child.kill(signal))
    }
    return await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('exit', code => resolve(code ?? 1))
    })
  } finally {
    fs.rmSync(root, {recursive: true, force: true})
  }
}

module.exports = {tokenHub, prepare}
if (require.main === module) launch(process.argv.slice(2)).then(code => {
  process.exitCode = code
}).catch(error => {
  console.error('DeepexiWorks: ', error.code ?? (error.constructor === Error ? error.message : 'Invalid desktop settings'))
  process.exitCode = 1
})
