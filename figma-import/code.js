/* Local development plugin. Uses only the bundled scene and media; no network access. */
figma.showUI(__html__, { width: 420, height: 300, themeColors: true });
let running=false;
figma.ui.onmessage=async msg=>{
  if(msg.type!=='import'||running)return;running=true;
  const createdPages=[];
  const progress=text=>figma.ui.postMessage({type:'progress',text});
  try{
    const data=msg.data;
    if(!data||data.version!==1||!Array.isArray(data.mobile)||data.mobile.length!==20)throw Error('Повреждён пакет дизайна.');
    if(figma.root.children.some(p=>p.name==='01 — UI Kit'||p.name==='02 — Screens (Mobile-First 390×844)'))throw Error('Страницы SaveFood уже существуют. Используйте пустой файл, чтобы избежать дублей.');
    progress('Подготавливаем шрифты и дизайн-токены…');
    const available=(await figma.listAvailableFontsAsync()).map(f=>f.fontName);
    const family=available.some(f=>f.family==='Manrope')?'Manrope':'Inter';
    const weightNames={400:'Regular',500:'Medium',600:'SemiBold',700:'Bold',800:'ExtraBold'};
    const fonts={};
    for(const [weight,style] of Object.entries(weightNames)){
      fonts[weight]=available.find(f=>f.family===family&&f.style.replace(/\s/g,'').toLowerCase()===style.toLowerCase())||available.find(f=>f.family===family&&f.style==='Regular');
      if(!fonts[weight])throw Error('В Figma недоступны Manrope и Inter.');
    }
    await Promise.all(Object.values(fonts).map(f=>figma.loadFontAsync(f)));
    const kitPage=figma.createPage();kitPage.name='01 — UI Kit';createdPages.push(kitPage);
    const screensPage=figma.createPage();screensPage.name='02 — Screens (Mobile-First 390×844)';createdPages.push(screensPage);
    await figma.setCurrentPageAsync(kitPage);
    const rgb=hex=>({r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255});
    const key=c=>[c.r,c.g,c.b].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('').toUpperCase();
    const primitives=figma.variables.createVariableCollection('SaveFood / Primitives');primitives.renameMode(primitives.modes[0].modeId,'Default');
    const semantic=figma.variables.createVariableCollection('SaveFood / Semantic');semantic.renameMode(semantic.modes[0].modeId,'Light');
    const numeric=figma.variables.createVariableCollection('SaveFood / Geometry');numeric.renameMode(numeric.modes[0].modeId,'Default');
    const tokenVars={},colorVars={},numberVars={},rawColors={};
    for(const [name,hex] of Object.entries({...data.tokens,'status/recycle-text':'#B45309'})){
      if(!rawColors[hex]){const p=figma.variables.createVariable(hex.replace('#','color/'),primitives,'COLOR');p.scopes=[];p.setValueForMode(primitives.modes[0].modeId,rgb(hex));p.setVariableCodeSyntax('WEB',`var(--primitive-${hex.slice(1).toLowerCase()})`);rawColors[hex]=p}
      const v=figma.variables.createVariable(name,semantic,'COLOR');v.scopes=['FRAME_FILL','SHAPE_FILL','TEXT_FILL','STROKE_COLOR'];v.setValueForMode(semantic.modes[0].modeId,{type:'VARIABLE_ALIAS',id:rawColors[hex].id});v.setVariableCodeSyntax('WEB',`var(--${name.replaceAll('/','-')})`);tokenVars[name]=v;colorVars[hex.slice(1)]=v;
      const ps=figma.createPaintStyle();ps.name=name;ps.paints=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:rgb(hex)},'color',v)];
    }
    for(const [type,values] of [['space',[4,8,12,16,20,24,32,40]],['radius',[8,12,14,16,20,24,999]]])for(const val of values){const v=figma.variables.createVariable(`${type}/${val}`,numeric,'FLOAT');v.scopes=type==='space'?['GAP']:['CORNER_RADIUS'];v.setValueForMode(numeric.modes[0].modeId,val);v.setVariableCodeSyntax('WEB',`var(--${type}-${val})`);numberVars[type+'/'+val]=v}
    const textStyles=new Map();
    function textStyle(size,lineHeight,weight,letterSpacing=0){const k=[size,lineHeight,weight,letterSpacing].join('/');if(textStyles.has(k))return textStyles.get(k);const ts=figma.createTextStyle();const names={'28/34/700/-0.56':'H1 / Hero','22/28/700/0':'H2 / Screen Title','16/22/600/0':'H3 / Card Title','14/20/400/0':'Body / Regular','14/20/500/0':'Body / Medium','12/16/600/0':'Caption / Badge'};ts.name=names[k]||`UI / ${size}px / ${weight}`;ts.fontName=fonts[weight]||fonts[400];ts.fontSize=size;ts.lineHeight={unit:'PIXELS',value:lineHeight};ts.letterSpacing={unit:'PIXELS',value:letterSpacing};textStyles.set(k,ts);return ts}
    [[28,34,700,-.56],[22,28,700,0],[16,22,600,0],[14,20,400,0],[14,20,500,0],[12,16,600,0]].forEach(a=>textStyle(...a));
    const shadow=figma.createEffectStyle();shadow.name='Elevation / Card';shadow.effects=[{type:'DROP_SHADOW',color:{...rgb('#0F1F17'),a:.04},offset:{x:0,y:4},radius:20,spread:0,visible:true,blendMode:'NORMAL'}];
    const components=new Map(),icons=new Map(),componentFamilies=new Map(),componentNames=new Map(),images={},styleJobs=new Map(),effectJobs=new Map();let componentY=0,iconY=0;
    const actions=[],routeNodes={};let nodesCreated=0;
    const paint=c=>{if(!c||!c.a)return [];let p={type:'SOLID',color:{r:c.r,g:c.g,b:c.b},opacity:c.a??1};const v=colorVars[key(c)];if(v)p=figma.variables.setBoundVariableForPaint(p,'color',v);return [p]};
    const radius=(node,value)=>{if(!('cornerRadius' in node))return;node.cornerRadius=value||0;const v=numberVars['radius/'+value];if(v)for(const f of ['topLeftRadius','topRightRadius','bottomLeftRadius','bottomRightRadius'])node.setBoundVariable(f,v)};
    function signature(s){return s.type+(s.children?'('+s.children.map(signature).join(',')+')':'')}
    function iconComponent(s){const k=s.svg;if(icons.has(k))return icons.get(k);const svg=figma.createNodeFromSvg(s.svg);const comp=figma.createComponent();comp.name='Icon/'+(s.icon||s.name);comp.resize(Math.max(1,s.w),Math.max(1,s.h));comp.layoutMode='HORIZONTAL';comp.primaryAxisSizingMode='FIXED';comp.counterAxisSizingMode='FIXED';comp.fills=[];comp.appendChild(svg);svg.resize(Math.max(1,s.w),Math.max(1,s.h));comp.x=2700;comp.y=iconY;iconY+=s.h+12;kitPage.appendChild(comp);icons.set(k,comp);nodesCreated+=2;return comp}
    function configure(node,s){
      node.name=s.name||s.type;
      if(s.type==='TEXT')node.fontName=fonts[s.fontWeight]||fonts[400];
      node.resize(Math.max(1,s.w),Math.max(1,s.h));
      if('opacity' in node)node.opacity=s.opacity??1;
      if(s.type==='TEXT'){
        node.fontName=fonts[s.fontWeight]||fonts[400];node.characters=s.text;node.fontSize=s.fontSize;node.lineHeight={unit:'PIXELS',value:s.lineHeight};node.letterSpacing={unit:'PIXELS',value:s.letterSpacing||0};node.textAlignHorizontal=s.textAlign==='center'?'CENTER':s.textAlign==='right'?'RIGHT':'LEFT';node.textAutoResize='NONE';node.fills=paint(s.color);
        styleJobs.set(node.id,{node,s,style:textStyle(s.fontSize,s.lineHeight,s.fontWeight,s.letterSpacing||0)});
        for(const seg of s.segments||[]){if(seg.end>node.characters.length)continue;node.setRangeFontSize(seg.start,seg.end,seg.fontSize);node.setRangeFontName(seg.start,seg.end,fonts[seg.fontWeight]||fonts[400]);node.setRangeFills(seg.start,seg.end,paint(seg.color))}
        return;
      }
      if(s.type==='IMAGE'){if(!images[s.asset]){const asset=data.assets[s.asset];if(!asset)throw Error('Отсутствует фото '+s.asset);images[s.asset]=figma.createImage(figma.base64Decode(asset)).hash}node.fills=[{type:'IMAGE',imageHash:images[s.asset],scaleMode:'FILL'}];radius(node,s.radius);return}
      if(s.type!=='FRAME')return;
      node.layoutMode=s.layout||'VERTICAL';node.primaryAxisSizingMode='FIXED';node.counterAxisSizingMode='FIXED';
      node.itemSpacing=s.gap||0;node.counterAxisAlignItems=s.align==='center'?'CENTER':s.align==='flex-end'?'MAX':'MIN';node.primaryAxisAlignItems=s.justify==='center'?'CENTER':s.justify==='space-between'?'SPACE_BETWEEN':s.justify==='flex-end'?'MAX':'MIN';
      if(s.wrap){node.layoutWrap='WRAP';node.counterAxisSpacing=s.gap||0}
      const pad=s.padding||[0,0,0,0];[node.paddingTop,node.paddingRight,node.paddingBottom,node.paddingLeft]=pad;
      for(const [prop,val] of [['itemSpacing',s.gap||0],['paddingTop',pad[0]],['paddingRight',pad[1]],['paddingBottom',pad[2]],['paddingLeft',pad[3]]])if(numberVars['space/'+val])node.setBoundVariable(prop,numberVars['space/'+val]);
      node.fills=paint(s.fill);radius(node,s.radius);
      if(s.gradient)node.fills=[{type:'GRADIENT_LINEAR',gradientTransform:[[.866,.5,0],[-.5,.866,.5]],gradientStops:[{position:0,color:{...rgb('#16A34A'),a:1}},{position:1,color:{...rgb('#15803D'),a:1}}]}];
      if(s.borders&&s.borders.some(v=>v)){node.strokes=paint(s.border);node.strokeTopWeight=s.borders[0];node.strokeRightWeight=s.borders[1];node.strokeBottomWeight=s.borders[2];node.strokeLeftWeight=s.borders[3];node.strokeAlign='INSIDE';if(s.dashed)node.dashPattern=[6,4]}else node.strokes=[];
      node.clipsContent=!!s.clip;if(s.scroll)node.overflowDirection='VERTICAL';
      if(s.shadow&&s.shadow.includes('20px'))effectJobs.set(node.id,node);
    }
    function position(node,s,parent){if(s.absolute){node.layoutPositioning='ABSOLUTE';node.x=s.x;node.y=s.y;return}if(parent.layoutMode==='VERTICAL'&&Math.abs(s.w-(parent.width-parent.paddingLeft-parent.paddingRight))<2)node.layoutSizingHorizontal='FILL';}
    function hydrate(node,s){
      if(s.type==='SVG'&&s.icon){node.swapComponent(iconComponent(s));node.resize(s.w,s.h);return}
      configure(node,s);if(s.children)for(let i=0;i<s.children.length;i++){const ch=node.children[i];if(!ch)throw Error('Нарушена структура компонента '+s.name);hydrate(ch,s.children[i]);position(ch,s.children[i],node)}
    }
    function build(s,parent,makeMain=false){
      let node;
      if(s.component&&!makeMain){
        const k=s.component+'|'+signature(s);let comp=components.get(k);
        if(!comp){comp=build(s,kitPage,true);comp.name=s.component;componentNames.set(comp.id,s.component.split('/').slice(1).join('-')||'Default');comp.description='SaveFood: '+s.component+'. Auto Layout; semantic variables; editable Russian text.';comp.x=1200;comp.y=componentY;componentY+=comp.height+32;components.set(k,comp);const family=s.component.split('/')[0];if(!componentFamilies.has(family))componentFamilies.set(family,[]);componentFamilies.get(family).push(comp)}
        node=comp.createInstance();parent.appendChild(node);hydrate(node,s);
      }else if(s.type==='SVG'&&s.icon){node=iconComponent(s).createInstance();parent.appendChild(node)}
      else if(s.type==='SVG'||s.type==='SVG_ASSET'){
        const svg=s.type==='SVG'?s.svg:data.svgAssets[s.asset];if(!svg)throw Error('Отсутствует SVG '+s.asset);node=figma.createNodeFromSvg(svg);parent.appendChild(node);node.name=s.name;node.resize(Math.max(1,s.w),Math.max(1,s.h));
      }else{
        node=s.type==='TEXT'?figma.createText():s.type==='IMAGE'?figma.createRectangle():makeMain?figma.createComponent():figma.createFrame();parent.appendChild(node);configure(node,s);
        for(const ch of s.children||[])build(ch,node);
      }
      nodesCreated++;
      if(parent.type!=='PAGE')position(node,s,parent);
      return node;
    }
    function collect(s,node,route){if(s.action)actions.push({node,action:s.action,route});if(s.children)for(let i=0;i<s.children.length;i++)collect(s.children[i],node.children[i],route)}
    progress('Собираем UI Kit и компоненты…');
    const kit=build(data.kit.tree,kitPage);kit.name='SaveFood / UI Kit — Specimen';kit.x=0;kit.y=0;
    progress('Собираем 20 мобильных состояний…');
    const rows=[['create','uploaded','analyzing','verdict'],['map','list','inspection','inspection-recycle'],['delivery','delivered','rewards','qr'],['home','auth','tracker','completed'],['manager','invite','profile','admin']];
    for(const s of data.mobile){const node=build(s.tree,screensPage);node.name=s.name;const row=rows.findIndex(r=>r.includes(s.route));node.x=rows[row].indexOf(s.route)*454;node.y=row*964;routeNodes[s.route]=node;collect(s.tree,node,s.route)}
    progress('Собираем desktop-адаптации 1440 × 900…');
    for(const [i,s] of data.desktop.entries()){const node=build(s.tree,screensPage);node.name=s.name;node.x=1950;node.y=i*964;routeNodes[s.route]=node;collect(s.tree,node,s.route)}
    progress('Настраиваем варианты и переходы…');
    await Promise.all([...styleJobs.values()].map(async({node,s,style})=>{await node.setTextStyleIdAsync(style.id);for(const seg of s.segments||[]){if(seg.end>node.characters.length)continue;node.setRangeFontSize(seg.start,seg.end,seg.fontSize);node.setRangeFontName(seg.start,seg.end,fonts[seg.fontWeight]||fonts[400]);node.setRangeFills(seg.start,seg.end,paint(seg.color))}}));
    await Promise.all([...effectJobs.values()].map(node=>node.setEffectStyleIdAsync(shadow.id)));
    let setsY=0;
    for(const [family,list] of componentFamilies){if(list.length<2)continue;list.forEach((comp,i)=>{comp.name=`Variant=${componentNames.get(comp.id)},Structure=${i+1}`});const set=figma.combineAsVariants(list,kitPage);set.name=family;set.description='SaveFood / '+family+'; reusable variants with semantic tokens.';const cols=2,cellW=Math.max(...list.map(c=>c.width)),cellH=Math.max(...list.map(c=>c.height));list.forEach((c,i)=>{c.x=24+(i%cols)*(cellW+24);c.y=24+Math.floor(i/cols)*(cellH+24)});set.resize(cols*cellW+72,Math.ceil(list.length/cols)*(cellH+24)+24);set.x=1200;set.y=setsY;setsY+=set.height+48}
    for(const list of componentFamilies.values())if(list.length===1){list[0].x=1200;list[0].y=setsY;setsY+=list[0].height+32}
    const mappings={'analyze':'analyzing','publish':'tracker','accept':'inspection','accept-recycle':'inspection-recycle','pickup':'delivery','finish-delivery':'delivered','use-demo-photo':'uploaded','choose-photo':'uploaded','toggle-recycle':'inspection-recycle','send-code':'create','verify-code':'create','create-volunteer':'manager','clear-search':'list'};
    let links=0,unlinked=0;
    for(const {node,action,route} of actions){
      let target=mappings[action]||action,navigation='NAVIGATE',special;
      if(action==='toggle-recycle'&&route==='inspection-recycle')target='inspection';
      if(action.startsWith('redeem:')){target='qr';navigation='OVERLAY'}
      if(action==='invite')navigation='OVERLAY';
      if(action==='close-qr'||route==='invite'&&action==='manager')special={type:'CLOSE'};
      if(action.startsWith('filter:')||action.startsWith('pin:'))target='list';
      if(action.startsWith('revoke:'))continue;
      const desktop=route.startsWith('desktop-');const dest=routeNodes[desktop&&routeNodes['desktop-'+target]?'desktop-'+target:target];
      if(!dest&&!special){unlinked++;continue}
      await node.setReactionsAsync([{trigger:{type:'ON_CLICK'},actions:[special||{type:'NODE',destinationId:dest.id,navigation,transition:{type:'DISSOLVE',easing:{type:'EASE_OUT'},duration:.18},resetScrollPosition:true}]}]);links++;
    }
    await routeNodes.analyzing.setReactionsAsync([{trigger:{type:'AFTER_TIMEOUT',timeout:1200},actions:[{type:'NODE',destinationId:routeNodes.verdict.id,navigation:'NAVIGATE',transition:{type:'DISSOLVE',easing:{type:'EASE_OUT'},duration:.2}}]}]);
    screensPage.flowStartingPoints=[{nodeId:routeNodes.home.id,name:'SaveFood / Сквозной сценарий'},{nodeId:routeNodes.create.id,name:'Отдать еду → ИИ → Публикация'},{nodeId:routeNodes.map.id,name:'Волонтёр → Забор → Доставка'},{nodeId:routeNodes.rewards.id,name:'Бонусы → QR'}];
    await figma.setCurrentPageAsync(screensPage);figma.currentPage.selection=[routeNodes.home];figma.viewport.scrollAndZoomIntoView([routeNodes.home]);
    const result={font:family,mobile:data.mobile.length,desktop:data.desktop.length,components:components.size,icons:icons.size,nodesCreated,links,unlinked,pages:createdPages.map(p=>({id:p.id,name:p.name})),routes:Object.fromEntries(Object.entries(routeNodes).map(([k,n])=>[k,n.id]))};
    figma.ui.postMessage({type:'complete',result});
  }catch(error){figma.ui.postMessage({type:'error',text:String(error.message||error),createdPages:createdPages.map(p=>({id:p.id,name:p.name}))});running=false}
};
