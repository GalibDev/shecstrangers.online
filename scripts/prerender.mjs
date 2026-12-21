import {createServer} from 'vite'
import {createElement} from 'react'
import {renderToString} from 'react-dom/server'
import {mkdir,readFile,writeFile} from 'node:fs/promises'

// React hoists public metadata ahead of the root element during SSR.
const vite=await createServer({configFile:false,appType:'custom',server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
try {
  const {Homepage}=await vite.ssrLoadModule('/main.tsx')
  const template=await readFile('dist/index.html','utf8')
  const {guide}=await vite.ssrLoadModule('/Seo.tsx')
  for(const alternative of [false,true]) for(const en of [false,true]) {
    const markup=renderToString(createElement(Homepage,{initialEnglish:en,alternative}))
    const split=markup.indexOf('<div>')
    if(split<1||!markup.includes('<h1>'))throw Error('Page prerender failed')
    const head=markup.slice(0,split).replaceAll('hrefLang=','hreflang=').replaceAll('/>','>')
    const html=template.replace('lang="bn"',en?'lang="en"':'lang="bn"')
      .replace('</head>',()=>head+'\n</head>')
      .replace('<div id="root"></div>',()=>'<div id="root">'+markup.slice(split)+'</div>')
    const dir='dist/'+(en?'en/':'')+(alternative?guide:'')
    await mkdir(dir,{recursive:true})
    await writeFile(dir+'index.html',html)
  }
} finally {await vite.close()}
