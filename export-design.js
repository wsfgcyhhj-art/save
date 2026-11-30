// Build-time export: captures semantic layers and measured layout, never UI screenshots.
window.exportSaveFood = async function () {
  const api=window.savefoodDesign,app=document.querySelector('#app');
  api.setView('mobile');
  document.body.classList.add('capture');
  document.head.insertAdjacentHTML('beforeend','<style id="export-style">*,*:before,*:after{animation:none!important;transition:none!important}.screen{border-radius:0!important;box-shadow:none!important}</style>');
  await document.fonts.ready;
  const px=v=>Number.parseFloat(v)||0;
  function paint(color){const m=color?.match(/[\d.]+/g);return !m||m.length<3?null:{r:+m[0]/255,g:+m[1]/255,b:+m[2]/255,a:m.length>3?+m[3]:1}}
  function textNode(text,el,rect,parentRect){const c=getComputedStyle(el);if(!text.trim())return null;return {type:'TEXT',name:text.trim().slice(0,56),text:c.textTransform==='uppercase'?text.toUpperCase():text,w:Math.max(1,rect.width),h:Math.max(1,rect.height),x:rect.left-parentRect.left,y:rect.top-parentRect.top,color:paint(c.color),fontSize:px(c.fontSize),fontWeight:+c.fontWeight||400,lineHeight:px(c.lineHeight)||px(c.fontSize)*1.4,letterSpacing:px(c.letterSpacing),textAlign:c.textAlign,tabular:c.fontVariantNumeric.includes('tabular'),segments:[]}}
  function serialize(el,parentRect){
    const c=getComputedStyle(el),r=el.getBoundingClientRect();if(c.display==='none'||c.visibility==='hidden'||!r.width||!r.height||el.classList.contains('sr-only')||el.tagName==='INPUT'&&el.type==='file')return null;
    const base={name:el.dataset.screen||el.dataset.component||el.getAttribute('aria-label')||el.classList[0]||el.tagName.toLowerCase(),w:r.width,h:r.height,x:r.left-parentRect.left,y:r.top-parentRect.top,absolute:c.position==='absolute'||c.position==='fixed',action:el.dataset.action||null,component:el.dataset.component||null};
    if(el.classList.contains('icon')||el.classList.contains('city-map')||el.tagName.toLowerCase()==='svg'){
      const svg=el.tagName.toLowerCase()==='svg'?el:el.querySelector('svg');if(!svg)return null;
      return {...base,type:'SVG',icon:el.dataset.icon||null,svg:svg.outerHTML.replaceAll('currentColor',c.color).replace(/width="[^"]*"/,'width="'+r.width+'"').replace(/height="[^"]*"/,'height="'+r.height+'"')};
    }
    if(el.classList.contains('pin')){
      const color=c.backgroundColor,inner=el.querySelector('svg')?.innerHTML||'';
      return {...base,w:40,h:48,type:'SVG',svg:`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="48" viewBox="0 0 40 48"><path d="M20 2C9 2 2 10 2 20c0 13 18 26 18 26s18-13 18-26C38 10 31 2 20 2Z" fill="${color}" stroke="white" stroke-width="3"/><svg x="10" y="10" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner.replaceAll('currentColor','white')}</svg></svg>`};
    }
    if(el.tagName==='IMG')return {...base,type:el.src.endsWith('.svg')?'SVG_ASSET':'IMAGE',asset:el.getAttribute('src'),radius:px(c.borderRadius)};
    const textTags=['H1','H2','H3','P','SMALL','STRONG','SPAN','A'];
    if(textTags.includes(el.tagName)&&!el.querySelector('svg,img,input,button,div')&&![...el.children].some(ch=>getComputedStyle(ch).display==='flex')){
      const t=textNode(el.innerText,el,r,parentRect);if(!t)return null;
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let part,offset=0;
      // Mixed inline typography, such as the smaller word «баллов».
      if(el.children.length&& !el.querySelector('br'))while(part=walker.nextNode()){
        const v=part.textContent;if(!v)continue;const sc=getComputedStyle(part.parentElement);
        t.segments.push({start:offset,end:offset+v.length,fontSize:px(sc.fontSize),fontWeight:+sc.fontWeight||400,color:paint(sc.color)});offset+=v.length;
      }
      return {...base,...t};
    }
    const radius=c.borderTopLeftRadius.includes('%')?Math.min(r.width,r.height)*px(c.borderTopLeftRadius)/100:px(c.borderTopLeftRadius);
    const node={...base,type:'FRAME',layout:c.flexDirection==='row'||c.flexDirection==='row-reverse'?'HORIZONTAL':'VERTICAL',isFlex:c.display==='flex'||c.display==='inline-flex',wrap:c.flexWrap==='wrap',gap:px(c.gap),align:c.alignItems,justify:c.justifyContent,padding:[px(c.paddingTop),px(c.paddingRight),px(c.paddingBottom),px(c.paddingLeft)],fill:paint(c.backgroundColor),gradient:c.backgroundImage.startsWith('linear-gradient'),border:paint(c.borderTopColor),borders:[px(c.borderTopWidth),px(c.borderRightWidth),px(c.borderBottomWidth),px(c.borderLeftWidth)],dashed:c.borderStyle==='dashed',radius,shadow:c.boxShadow!=='none'?c.boxShadow:null,clip:['hidden','auto','scroll'].includes(c.overflowY),scroll:['auto','scroll'].includes(c.overflowY),opacity:+c.opacity,children:[]};
    if(el.tagName==='INPUT'||el.tagName==='TEXTAREA'){
      const value=el.value||el.placeholder;const tr={...r,left:r.left+12,top:r.top+(el.tagName==='TEXTAREA'?12:(r.height-20)/2),width:r.width-24,height:el.tagName==='TEXTAREA'?r.height-24:20};
      const t=textNode(value,el,tr,r);if(t){t.absolute=true;if(!el.value)t.color=paint('#52665A');node.children=[t]}return node;
    }
    for(const child of el.childNodes){if(child.nodeType===Node.ELEMENT_NODE){const out=serialize(child,r);if(out)node.children.push(out)}else if(child.nodeType===Node.TEXT_NODE&&child.textContent.trim()){
      const range=document.createRange();range.selectNodeContents(child);const tr=range.getBoundingClientRect();const t=textNode(child.textContent.trim(),el,tr,r);if(t)node.children.push(t);
    }}
    if(el.classList.contains('scanner'))node.children.push({type:'FRAME',name:'AI scan highlight',w:r.width-20,h:3,x:10,y:r.height/2,absolute:true,layout:'HORIZONTAL',padding:[0,0,0,0],gap:0,radius:2,fill:paint('rgb(110,255,166)'),children:[]});
    // Margins and layout in non-flex wrappers are preserved as absolute constraints.
    if(!node.isFlex)node.children.forEach(ch=>ch.absolute=true);
    return node;
  }
  async function settle(){await document.fonts.ready;await Promise.all([...app.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));await new Promise(requestAnimationFrame)}
  const documents=[];
  for(const [route,name] of api.ROUTES){api.setState({balance:650,picked:true,published:route==='tracker',delivered:false,redeemed:false,rewardCost:300,recycle:route==='inspection-recycle',filter:'all',query:'',photo:false,volunteers:[]});app.innerHTML=api.shell(route,api.screenContent(route));await settle();const el=app.querySelector('.screen');documents.push({route,name,width:390,height:844,tree:serialize(el,el.getBoundingClientRect())})}
  app.innerHTML=api.kit();await settle();const kitEl=app.querySelector('.kit');const kit={name:'01 — UI Kit',tree:serialize(kitEl,kitEl.getBoundingClientRect())};
  const desktop=[];
  api.setView('desktop');
  document.body.classList.add('capture');
  for(const route of ['create','map','rewards','home','manager']){api.setState({balance:650,picked:true,published:false,redeemed:false,recycle:false,photo:false});app.innerHTML=api.shell(route,api.screenContent(route));await settle();desktop.push({route:'desktop-'+route,name:api.ROUTES.find(r=>r[0]===route)[1]+' / Desktop',width:1440,height:900,tree:serialize(app,app.getBoundingClientRect())})}
  document.querySelector('#export-style').remove();
  return {version:1,name:'SaveFood — Hackathon MVP',tokens:api.TOKENS,font:'Manrope',kit,mobile:documents,desktop,notes:['Демонстрационные данные и предложения партнёров.','ИИ-вердикт — предварительная оценка.','Figma MCP Starter quota prevented direct native import.']};
};
