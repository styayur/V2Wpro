import {local as t} from './locale.js';
export const $=id=>document.getElementById(id);
export const el=(tag,text='',attrs={})=>Object.assign(document.createElement(tag),{textContent:text},attrs);
export const box=(className='content',...nodes)=>{
  const b=el('div','',{className});b.append(...nodes);return b;
};
export function alertUser(msg,wait=4500){
  $('notice').textContent=msg;
  clearTimeout(alertUser.timer);
  alertUser.timer=setTimeout(()=>$('notice').textContent='',wait);
}
export function error(err){
  alertUser(t('Could not complete the action. ','操作未完成。')+(err.message||err),8500);
}
export function safe(fn){
  return async e=>{try{await fn(e)}catch(err){error(err)}};
}
export function button(name,fn,id='',className=''){
  return el('button',name,{id,className,type:'button',onclick:safe(fn)});
}
export function field(label,control){
  const row=el('label',label);row.append(control);return row;
}
export function save(name,value,type='application/json'){
  const a=el('a','',{download:name,href:URL.createObjectURL(new Blob([value],{type}))});
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
export function popover(canvas,interrupt){
  const menu=$('menu'),stack=[];
  let opener,anchor=[0,0];
  function place(){
    if(menu.hidden)return;
    const [x,y]=anchor,rect=menu.getBoundingClientRect();
    const centered=menu.matches('.library,.manual');
    const left=Math.max(8,centered?(innerWidth-rect.width)/2:Math.min(innerWidth-rect.width-8,x));
    const quick=$('quick').getBoundingClientRect();
    const top=!centered&&left+rect.width>quick.left?quick.bottom+8:8;
    menu.style.left=left+'px';
    menu.style.top=Math.max(top,centered?(innerHeight-rect.height)/2:Math.min(innerHeight-rect.height-10,y))+'px';
  }
  function render(){
    const layer=stack.at(-1);
    const archive=menu.querySelector('#archive');
    if(archive&&layer?.kind!=='archive'){
      archive.hidden=true;document.querySelector('main').append(archive);
      archive.querySelector('video')?.pause();
    }
    if(layer?.kind==='archive'){
      const target=$('archive');
      if(target){target.hidden=false;layer.body.append(target)}
    }
    menu.hidden=!layer;
    $('shade').hidden=!['library','manual'].includes(layer?.kind);
    if(!layer){
      menu.replaceChildren();(opener?.isConnected?opener:canvas).focus({preventScroll:true});return;
    }
    menu.className=layer.kind;
    menu.setAttribute('aria-label',layer.title||t('Actions','操作'));
    menu.replaceChildren(layer.body);place();menu.scrollTop=layer.scroll??0;
    (layer.focus?.isConnected?layer.focus:menu.querySelector('button[aria-current],button,input'))?.focus({preventScroll:true});
  }
  function close(){api.onLeave?.();stack.length=0;render()}
  function back(){if(stack.at(-1)?.kind==='panel')api.onLeave?.();stack.pop();render()}
  function show(title,body,kind='panel',replace=false){
    interrupt();$('hint').hidden=true;
    if(!stack.length)opener=document.activeElement;
    if(replace)stack.pop();
    else if(stack.length)Object.assign(stack.at(-1),{focus:document.activeElement,scroll:menu.scrollTop});
    if(title){
      const b=button(stack.length?t('Back','返回'):t('Close','关闭'),back,'back');
      body=box('pane',box('heading',el('h2',title),b),body);
    }
    stack.push({kind,body,title});render();
  }
  function start(x=innerWidth-358,y=65){
    if(stack.length)close();
    anchor=[x,y];
  }
  $('shade').onclick=close;
  window.addEventListener('resize',place);
  const observer=new ResizeObserver(place);observer.observe(menu);
  menu.addEventListener('keydown',e=>{
    if(e.key!=='Tab')return;
    const nodes=[...menu.querySelectorAll('button,input,textarea,select,summary,a[href]')].filter(n=>!n.disabled&&n.getClientRects().length);
    if(e.target===(e.shiftKey?nodes[0]:nodes.at(-1))){
      e.preventDefault();nodes[e.shiftKey?nodes.length-1:0]?.focus();
    }
  });
  const api={show,back,close,start,place,get open(){return stack.length>0},get kind(){return stack.at(-1)?.kind}};
  return api;
}
