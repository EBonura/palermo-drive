const fs=require('fs'),path=require('path')
const modules=path.resolve(process.argv[2]||'tools/build/node_modules')
const css=fs.readFileSync(__dirname+'/creator.css','utf8').replace(/url\(([\w-]+\.woff2)\)/g,(_,font)=>
 'url(data:font/woff2;base64,'+fs.readFileSync(__dirname+'/../../assets/ui/fonts/'+font).toString('base64')+')')
for(const name of process.env.LAB_PREVIEW?['creator']:['verify','creator']){
 const verify=name==='verify'
 const js=require(modules+'/esbuild').buildSync({entryPoints:[__dirname+'/'+name+(verify?'.mjs':'.js')],loader:{'.png':'dataurl'},platform:verify?'node':'browser',bundle:true,nodePaths:[modules],minify:true,write:false}).outputFiles[0].text
 if(verify){Function('require',js)(require);continue}
 const page=fs.readFileSync(__dirname+'/creator-template.html','utf8')
 fs.writeFileSync(__dirname+'/'+name+'.html',page.replace('/*STYLE*/',()=>css).replace('/*BUNDLE*/',()=>js.replaceAll('</script','<\\/script')))
}
