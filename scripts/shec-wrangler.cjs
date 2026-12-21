// Keep SHEC authentication separate from the user's default Wrangler profile.
const {spawnSync}=require('node:child_process')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const config=JSON.parse(require('node:fs').readFileSync(path.join(root,'wrangler.jsonc'),'utf8'))
if(!config.account_id || config.name!=='shec-strangers')throw Error('Missing SHEC configuration')
const base=path.join(process.env.LOCALAPPDATA||require('node:os').homedir(),'SHEC-Strangers','cloudflare')
const env={...process.env,USERPROFILE:base,HOME:base,XDG_CONFIG_HOME:base,APPDATA:base,LOCALAPPDATA:base,
  WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'}
for(const key of Object.keys(env))if(/^(CF_|CLOUDFLARE_|WRANGLER_AUTH)/i.test(key))delete env[key]
env.CLOUDFLARE_ACCOUNT_ID=config.account_id
const cli=path.join(root,'node_modules/wrangler/bin/wrangler.js')
process.exitCode=spawnSync(process.execPath,[cli,...process.argv.slice(2)],{cwd:root,env,stdio:'inherit'}).status??1
