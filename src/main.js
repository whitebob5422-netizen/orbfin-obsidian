// Orbfin for Obsidian. In Live Preview the code blocks become figures that the
// mouse can edit. Reading view and PDF export show the same figures.
import * as state from '@codemirror/state';
import * as view from '@codemirror/view';
import * as commands from '@codemirror/commands';
import {Plugin,PluginSettingTab,Setting,Notice,MarkdownRenderChild,editorInfoField,editorLivePreviewField,getLanguage,normalizePath} from 'obsidian';
import {codeMirror,createEditor,figureFromImage,figuresIn,imageAsset,insertChange,insertItems,openInsertMenu} from 'orbfin/editor';
import {videoAt,videoItems,videoLinks} from 'orbfin/video';

const words={
  ja:{insert:'図を挿入',annotate:'この画像に注釈を付ける',saved:'{0} に保存しました。',video:'動画の表示',mermaid:'Mermaid の図も Orbfin で表示する',mermaidMore:'オンにすると、Mermaid の図もマウスで編集でき、注釈や画像を付けられます。オフにすると、Obsidian 標準の表示に戻ります。'},
  en:{insert:'Insert figure',annotate:'Annotate this picture',saved:'Saved as {0}.',video:'Look of the video',mermaid:'Show Mermaid diagrams with Orbfin',mermaidMore:'When on, Mermaid diagrams can be edited with the mouse and take annotations and pictures. When off, Obsidian draws them.'}
};
const isPicture=f=>/^(png|jpe?g|webp)$/i.test(f?.extension??'');
const isDark=(doc=activeDocument)=>doc.body.classList.contains('theme-dark');

export default class OrbfinPlugin extends Plugin {
  async onload() {
    this.locale=getLanguage().startsWith('ja')?'ja':'en';this.words=words[this.locale];
    this.settings={mermaid:true,...await this.loadData()};
    this.shown=new Set();this.pictures=new Map();this.extension=[];
    this.mermaid=lazyMermaid();
    this.configure();
    this.registerEditorExtension(this.extension);
    this.registerMarkdownCodeBlockProcessor('orbfin',(source,el,ctx)=>this.show('orbfin',source,el,ctx));
    // Before Obsidian's own processor, which would draw the block itself.
    this.registerMarkdownPostProcessor((el,ctx)=>{
      if(!this.settings.mermaid)return;
      return Promise.all([...el.querySelectorAll('pre>code.language-mermaid')].map(code=>{
        const box=createDiv('block-language-mermaid');code.parentElement.replaceWith(box);
        return this.show('mermaid',code.textContent.replace(/\n$/,''),box,ctx);
      }));
    },-100);
    this.registerEvent(this.app.workspace.on('editor-menu',(menu,editor)=>this.fillMenu(menu,editor)));
    // A right click on a shown picture opens Obsidian's menu for files instead.
    const watch=doc=>this.registerDomEvent(doc,'contextmenu',e=>{this.clicked=e.target},true);
    watch(activeDocument);this.registerEvent(this.app.workspace.on('window-open',w=>watch(w.doc)));
    this.registerEvent(this.app.workspace.on('file-menu',(menu,file,source)=>{
      const cm=source==='link-context-menu'&&isPicture(file)&&this.app.workspace.activeEditor?.editor?.cm;
      if(!cm||!cm.state.field(editorLivePreviewField,false)||!cm.contentDOM.contains(this.clicked))return;
      const found=this.pictureAt(cm,cm.posAtDOM(this.clicked));
      if(found?.file===file)this.offerAnnotation(menu,cm,found);
    }));
    let dark=isDark();
    this.registerEvent(this.app.workspace.on('css-change',()=>{if(dark!==isDark()){dark=isDark();this.redraw()}}));
    this.addCommand({id:'insert-figure',name:this.words.insert,icon:'shapes',editorCallback:editor=>{
      const cm=editor.cm,at=cm.coordsAtPos(cm.state.selection.main.head)??cm.dom.getBoundingClientRect();
      openInsertMenu({...this.insertOptions(cm),document:cm.dom.ownerDocument,x:at.left,y:at.bottom??at.top,onClose:()=>cm.focus()});
    }});
    this.addCommand({id:'annotate-picture',name:this.words.annotate,icon:'image',editorCheckCallback:(checking,editor)=>{
      const found=this.pictureAt(editor.cm);
      if(found&&!checking)this.annotate(editor.cm,found);
      return !!found;
    }});
    this.addSettingTab(new OrbfinSettings(this.app,this));
  }
  onunload(){for(const e of this.shown)e.destroy()}

  // ---- Options shared by every figure ----
  get common(){return {mermaid:this.settings.mermaid?this.mermaid:undefined,locale:this.locale,onMessage:t=>new Notice(t)}}
  configure() {
    const path=v=>v.state.field(editorInfoField,false)?.file?.path??'';
    this.extension.length=0;
    this.extension.push(state.Prec.highest(codeMirror({state,view,commands},{...this.common,
      menu:false,pastePictures:false,sourceInNote:false,
      showSource:s=>!s.field(editorLivePreviewField,false),
      resolve:(name,v)=>this.picture(name,path(v)),
      saveImage:(file,asset,v)=>this.savePicture(file,asset,path(v)),
      saveFigure:(file,v)=>this.saveFigure(file,path(v))
    })),state.Prec.highest(videoLinks({locale:this.locale,active:s=>!!s.field(editorLivePreviewField,false)})));
  }
  async setMermaid(on) {
    this.settings.mermaid=on;await this.saveData(this.settings);
    this.configure();this.app.workspace.updateOptions();
    this.app.workspace.iterateAllLeaves(l=>l.view.previewMode?.rerender?.(true));
  }
  redraw() {
    for(const e of this.shown)e.refresh();
    this.app.workspace.iterateAllLeaves(l=>{
      const cm=l.view.editor?.cm;
      if(cm)for(const f of figuresIn(cm))f.editor?.refresh();
    });
  }

  // ---- Reading view and PDF export ----
  async show(language,source,el,ctx) {
    // Figures are measured, so they need a place on the page before they enter the note.
    el.addClass('orbfin-shown');
    // PDF export is a separate page, light even when Obsidian is dark.
    const page=ctx.containerEl?.ownerDocument??activeDocument,place=page.body.createDiv('orbfin-measure'),child=new MarkdownRenderChild(el);
    const editor=createEditor(place,{...this.common,...(this.settings.mermaid&&{mermaid:this.mermaid.on(page)}),language,source,readOnly:true,document:page,resolve:name=>this.picture(name,ctx.sourcePath)});
    this.shown.add(editor);
    child.register(()=>{this.shown.delete(editor);editor.destroy();place.remove()});
    ctx.addChild(child);
    try{await editor.ready}finally{el.append(...place.childNodes);place.remove()}
    child.registerDomEvent(el,'click',e=>{
      const link=e.target.closest('.internal-link');
      if(link)this.app.workspace.openLinkText(link.textContent.trim(),ctx.sourcePath,e.ctrlKey||e.metaKey);
    });
  }

  // ---- Pictures in the vault ----
  find(name,from) {
    const {metadataCache,vault}=this.app,folder=from.split('/').slice(0,-1);
    const found=metadataCache.getFirstLinkpathDest(name,from);
    if(found)return found;
    for(const part of name.split('/'))if(part==='..')folder.pop();else if(part!=='.')folder.push(part);
    return vault.getFileByPath(normalizePath(folder.join('/')));
  }
  async picture(name,from) {
    const file=this.find(name,from);
    if(!isPicture(file))return null;
    const old=this.pictures.get(file.path);
    if(old?.time===file.stat.mtime)return old.asset;
    const asset=await imageAsset(new Blob([await this.app.vault.readBinary(file)]));
    this.pictures.set(file.path,{time:file.stat.mtime,asset});
    return asset;
  }
  async savePicture(file,asset,from) {
    const type=asset.url.match(/^data:image\/(\w+)/)[1],name=(file.name??'').replace(/\.\w+$/,'').replace(/[\\/:*?"<>|#^[\]]/g,' ').trim()||'figure';
    const path=await this.app.fileManager.getAvailablePathForAttachment(name+'.'+(type==='jpeg'?'jpg':type),from);
    const saved=await this.app.vault.createBinary(path,await file.arrayBuffer());
    return {name:this.app.metadataCache.fileToLinktext(saved,from),asset};
  }
  /** Keep a figure as a picture file beside the other attachments. */
  async saveFigure({name,url},from) {
    const [,stem,type]=name.match(/^(.*)\.(\w+)$/),note=from.split('/').pop().replace(/\.md$/,'');
    const path=await this.app.fileManager.getAvailablePathForAttachment((note?note+'-':'')+stem+'.'+type,from),bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
    await this.app.vault.createBinary(path,bytes.buffer);
    new Notice(this.words.saved.replace('{0}',path));
  }
  /** The embedded picture at the cursor, or the only one on its line. */
  pictureAt(cm,head=cm.state.selection.main.head) {
    const line=cm.state.doc.lineAt(head),from=cm.state.field(editorInfoField,false)?.file?.path??'';
    const all=[...line.text.matchAll(/!\[\[([^\]|#]+)[^\]]*\]\]|!\[[^\]]*\]\((?:<([^>]+)>|([^)\s]+))[^)]*\)/g)].map(m=>{
      let name=m[1]??m[2]??m[3];
      if(!m[1])try{name=decodeURIComponent(name)}catch{/* The name holds a plain % sign. */}
      return {start:line.from+m.index,end:line.from+m.index+m[0].length,file:this.find(name.trim(),from)};
    }).filter(p=>isPicture(p.file));
    const found=all.find(p=>head>=p.start&&head<=p.end)??(all.length===1?all[0]:null);
    return found&&{...found,from};
  }
  async annotate(cm,{start,end,file,from}) {
    const before=cm.state.doc,figure=await figureFromImage(new Blob([await this.app.vault.readBinary(file)]),{...this.common,saveImage:()=>this.app.metadataCache.fileToLinktext(file,from)});
    if(!figure||cm.state.doc!==before)return;
    // The figure takes the place of the picture. Other text on the line stays.
    const line=before.lineAt(start),alone=!before.sliceString(line.from,start).trim()&&!before.sliceString(end,line.to).trim();
    this.insert(cm,figure,alone?line.from:line.to,alone?{from:line.from,to:line.to}:null);
  }
  offerAnnotation(menu,cm,found) {
    menu.addItem(i=>i.setTitle(this.words.annotate).setIcon('image').setSection('insert').onClick(()=>this.annotate(cm,found)));
  }

  // ---- Inserting ----
  insert(cm,figure,at=cm.state.selection.main.head,old=null) {
    const text=cm.state.doc.toString(),{start,...change}=insertChange(old?text.slice(0,old.from)+text.slice(old.to):text,at,figure),window=cm.dom.ownerDocument.defaultView;
    cm.dispatch(...(old?[{changes:old}]:[]),{changes:change,sequential:true,annotations:commands.isolateHistory.of('full'),userEvent:'input.figure'});
    cm.dispatch({effects:view.EditorView.scrollIntoView(start,{y:'nearest',yMargin:60})});
    let left=20;
    const select=()=>{
      const editor=figuresIn(cm).find(f=>f.start===start)?.editor;
      if(editor)editor.ready.then(()=>editor.focus());else if(left--)window.setTimeout(select,50);
    };
    select();
  }
  insertOptions(cm) {
    const from=cm.state.field(editorInfoField,false)?.file?.path??'';
    return {...this.common,saveImage:(file,asset)=>this.savePicture(file,asset,from),onInsert:f=>this.insert(cm,f)};
  }
  fillMenu(menu,editor) {
    const cm=editor.cm;
    if(!cm)return;
    const found=this.pictureAt(cm);
    if(found)this.offerAnnotation(menu,cm,found);
    const video=videoAt(cm.state,cm.state.selection.main.head);
    const fill=(menu,items)=>{
      for(const it of items)if(it.divider)menu.addSeparator();else menu.addItem(i=>{
        i.setTitle(it.label);if(it.on)i.setChecked(true);
        if(it.items)fill(i.setSubmenu(),it.items);else i.onClick(it.run);
      });
    };
    // Submenus are not in the published interface of Obsidian.
    if(video)menu.addItem(i=>{
      i.setTitle(this.words.video).setIcon('video').setSection('insert');
      if(i.setSubmenu)fill(i.setSubmenu(),videoItems(cm,video));
    });
    menu.addItem(i=>{
      i.setTitle(this.words.insert).setIcon('shapes').setSection('insert');
      if(i.setSubmenu)fill(i.setSubmenu(),insertItems({...this.insertOptions(cm),previews:false}));
      else i.onClick(()=>this.app.commands.executeCommandById(this.manifest.id+':insert-figure'));
    });
  }
}

class OrbfinSettings extends PluginSettingTab {
  constructor(app,plugin){super(app,plugin);this.plugin=plugin}
  // Obsidian 1.13 and later draw the settings from this list, and find them in
  // their search. Older ones call display().
  getSettingDefinitions() {
    const {mermaid:name,mermaidMore:desc}=this.plugin.words;
    return [{name,desc,control:{type:'toggle',key:'mermaid',defaultValue:true}}];
  }
  setControlValue(key,value){return key==='mermaid'?this.plugin.setMermaid(value):undefined}
  display() {
    this.containerEl.empty();
    new Setting(this.containerEl).setName(this.plugin.words.mermaid).setDesc(this.plugin.words.mermaidMore)
      .addToggle(t=>t.setValue(this.plugin.settings.mermaid).onChange(on=>this.plugin.setMermaid(on)));
  }
}

// Mermaid is large, so it starts with the first diagram. Obsidian's own
// window.mermaid is a different renderer and stays as it is.
function lazyMermaid() {
  let loaded=null,was=null;
  const on=page=>({on,async render(id,source) {
    const mermaid=(await (loaded??=import('mermaid'))).default,dark=isDark(page);
    if(dark!==was){was=dark;mermaid.initialize({startOnLoad:false,suppressErrorRendering:true,theme:dark?'dark':'default'})}
    return mermaid.render(id,source);
  }});
  return on(activeDocument);
}
