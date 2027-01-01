// Bundle the plugin in plugin/, the folder that goes into .obsidian/plugins/orbfin.
//   npm install && node build.cjs [folder]
'use strict';
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild');
const from=(...p)=>path.join(__dirname,...p),out=path.resolve(process.argv[2]??from('plugin'));
// The same file builds the plugin in its own repository, where Orbfin comes from
// npm. See standalone.cjs.
const alone=!fs.existsSync(from('../../dist/orbfin-editor.mjs')),orbfin=(...p)=>alone?path.join(path.dirname(require.resolve('orbfin/package.json')),...p):from('../..',...p);
const version=(alone?require('./manifest.json'):require('../../package.json')).version;
for(const f of ['./manifest.json','./package.json'])if(require(f).version!==version)throw Error('Set the version in '+f+' to '+version+'.');
fs.mkdirSync(out,{recursive:true});
const {metafile}=esbuild.buildSync({
  metafile:true,absWorkingDir:__dirname,
  entryPoints:[from('src/main.js')],outfile:path.join(out,'main.js'),bundle:true,minify:true,format:'cjs',target:'es2022',
  // Obsidian provides these. A second CodeMirror would not work with its editor.
  external:['obsidian','@codemirror/state','@codemirror/view','@codemirror/commands','@codemirror/language'],
  // Tests keep the packages in a folder of their own and name it in NODE_PATH.
  nodePaths:[from('node_modules'),...(process.env.NODE_PATH??'').split(path.delimiter).filter(Boolean)],
  logLevel:'warning'
});
// The licenses of everything inside, since only three files are installed.
const inside=[...new Set(Object.keys(metafile.inputs).map(f=>f.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean))].sort();
const terms=inside.map(dir=>{
  const p=require(from(dir,'package.json')),file=fs.readdirSync(from(dir)).find(f=>/^licen[sc]e/i.test(f));
  return p.name+' '+p.version+' ('+(p.license??'see its site')+')\n'+(file?fs.readFileSync(from(dir,file),'utf8').trim():'');
});
fs.appendFileSync(path.join(out,'main.js'),'\n/*\nOrbfin: https://github.com/whitebob5422-netizen/orbfin-lang\n'+[fs.readFileSync(orbfin('LICENSE'),'utf8').trim(),...terms].join('\n\n----\n').replaceAll('*/','* /')+'\n*/\n');
const videos=fs.readFileSync(orbfin('note/note.css'),'utf8').match(/\/\* Videos\.[^]*\/\* End of videos\. \*\/\n/)[0];
fs.writeFileSync(path.join(out,'styles.css'),fs.readFileSync(orbfin('dist/orbfin-editor.css'),'utf8')+videos+fs.readFileSync(from('src/styles.css'),'utf8'));
fs.copyFileSync(from('manifest.json'),path.join(out,'manifest.json'));
console.log('Built '+out);
