// Multi-image mode shares the pinned window but keeps the single image intact.
;(()=>{
 const desk=document.createElement('div'),tools=document.createElement('div')
 desk.id='board';tools.id='boardTools'
 document.body.append(desk,tools)
 let items=[],selected=new Set(),x=0,y=0,z=1,drag=null,active=false
 const api=window.referenceWindow
 function button(label,fn,title=label){
 const b=document.createElement('button');b.textContent=label;b.onclick=fn;b.title=title;tools.append(b);return b
 }
 const toggle=button('板',()=>mode(true),'多图参考板')
 document.querySelector('#bar').prepend(toggle)
 function mode(on){
 active=on;desk.hidden=tools.hidden=!on
 document.getElementById('bar').hidden=on
 document.getElementById('stage').hidden=on
 document.body.classList.toggle('multi',on)
 }
 mode(false)
 api.onBoard(()=>mode(true))
 function paint(){
 for(const o of items){
 if(!o.el){
 const el=document.createElement('img');el.draggable=false;el.src=o.src;desk.append(el);o.el=el
 }
 o.el.style.transform='translate('+(x+z*o.x)+'px,'+(y+z*o.y)+'px) scale('+z*o.scale+') rotate('+o.angle+'deg)'
 o.el.style.width=o.w+'px'
 o.el.classList.toggle('chosen',selected.has(o));o.el.classList.toggle('locked',!!o.lock)
 }
 desk.style.backgroundPosition=x+'px '+y+'px'
 }
 const editable=()=>items.filter(o=>selected.has(o)&&!o.lock)
 function act(fn){editable().forEach(fn);paint()}
 function copy(){const next=editable().map(o=>({...o,x:o.x+25,y:o.y+25,el:null}));items.push(...next);selected=new Set(next);paint()}
 function remove(){for(const o of editable()){o.el.remove();selected.delete(o);items.splice(items.indexOf(o),1)}paint()}
 async function add(files){
 mode(true);selected.clear()
 for(const f of files){
 if(!/^image\/(png|jpeg|bmp|webp|gif)$/.test(f.type))continue
 const src=await new Promise(r=>{const reader=new FileReader();reader.onload=()=>r(reader.result);reader.onerror=()=>r('');reader.readAsDataURL(f)})
 const img=new Image();img.src=src
 try{await img.decode()}catch{continue}
 const i=items.length,w=Math.min(240,img.width,innerWidth*.38),h=w*img.height/img.width
 const o={src,w,h,x:(24+(i%2)*innerWidth*.45-x)/z,y:(60+(Math.floor(i/2)%4)*130-y)/z,angle:0,scale:1/z}
 items.push(o);selected.add(o);paint()
 }
 }
 function pick(board){
 const input=document.createElement('input');input.type='file';input.accept=board?'.json':'image/*';input.multiple=!board
 input.onchange=async()=>{
 if(!board)return add(input.files)
 try{
 const data=JSON.parse(await input.files[0].text())
 if(!Array.isArray(data.items)||![data.x,data.y,data.z].every(Number.isFinite)||data.z<=0||!data.items.every(o=>/^data:image\/(png|jpeg|webp|bmp|gif);base64,/.test(o.src)&&[o.x,o.y,o.w,o.h,o.scale,o.angle].every(Number.isFinite)&&o.scale>0))throw Error()
 if(items.length&&!confirm('载入将替换当前画板，继续吗？'))return
 desk.replaceChildren();selected.clear();items=data.items.map(o=>({...o,el:null}));x=data.x;y=data.y;z=data.z;paint()
 }catch{alert('无法读取此参考板')}
 }
 input.click()
 }
 button('单图',()=>mode(false));button('添加',()=>pick(false));button('复制',copy)
 button('↻',()=>act(o=>o.angle+=15),'选中图片旋转 15°')
 button('锁定/解锁',()=>{selected.forEach(o=>o.lock=!o.lock);paint()})
 button('排齐',()=>{let left=(20-x)/z;act(o=>{o.x=left;o.y=(90-y)/z;left+=Math.max(o.w,o.h)*o.scale+12/z})})
 button('移除',remove);button('保存',()=>{
 const a=document.createElement('a');a.download='Reference.json'
 a.href=URL.createObjectURL(new Blob([JSON.stringify({x,y,z,items},(k,v)=>k==='el'?undefined:v)]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 })
 button('载入',()=>pick(true))
 button('穿透',async()=>{if(confirm('按 Ctrl+Alt+I 恢复鼠标操作。现在开启穿透？')&&!await api.pass())alert('快捷键冲突，未开启穿透')})
 button('×',()=>api.close())
 const hint=document.createElement('small');hint.textContent='中键平移 · 框选 · 指向图片滚轮缩放 · Ctrl+Alt+H 隐藏/恢复';tools.append(hint)
 desk.onpointerdown=e=>{
 const o=items.find(i=>i.el===e.target)
 if(e.button===0){
 if(!e.shiftKey&&!selected.has(o))selected.clear()
 if(o){if(e.shiftKey&&selected.has(o))selected.delete(o);else selected.add(o)}
 }
 drag={x:e.clientX,y:e.clientY,pan:e.button!==0,box:null}
 if(!o&&!drag.pan){drag.box=document.createElement('aside');desk.append(drag.box)}
 desk.setPointerCapture(e.pointerId);paint()
 }
 desk.onpointermove=e=>{
 if(!drag)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(drag.box){
 Object.assign(drag.box.style,{left:Math.min(drag.x,e.clientX)+'px',top:Math.min(drag.y,e.clientY)+'px',width:Math.abs(dx)+'px',height:Math.abs(dy)+'px'});return
 }
 if(drag.pan){x+=dx;y+=dy}else act(o=>{o.x+=dx/z;o.y+=dy/z})
 drag.x=e.clientX;drag.y=e.clientY;paint()
 }
 desk.onpointerup=desk.onpointercancel=()=>{
 if(drag?.box){
 const b=drag.box.getBoundingClientRect()
 for(const o of items){const r=o.el.getBoundingClientRect();if(r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top)selected.add(o)}
 drag.box.remove();paint()
 }
 drag=null
 }
 desk.onwheel=e=>{
 e.preventDefault();const o=items.find(i=>i.el===e.target),f=Math.exp(-e.deltaY*.0015)
 if(o&&!o.lock&&!e.ctrlKey){o.scale=Math.max(.02,Math.min(50,o.scale*f))}
 else{const n=Math.max(.03,Math.min(20,z*f));x=e.clientX-(e.clientX-x)*n/z;y=e.clientY-(e.clientY-y)*n/z;z=n}
 paint()
 }
 window.addEventListener('drop',e=>{
 if(!active&&e.dataTransfer.files.length<2)return
 e.preventDefault();e.stopImmediatePropagation();document.body.classList.remove('dropping');dropDepth=0;void add(e.dataTransfer.files)
 },true)
 api.onImage(()=>mode(false))
 window.addEventListener('paste',e=>{if(e.clipboardData.files.length)void add(e.clipboardData.files)})
 window.addEventListener('keydown',e=>{
 if(!active)return
 e.stopImmediatePropagation()
 if(e.key==='Delete')remove()
 if(e.ctrlKey&&e.code==='KeyD')copy()
 if(e.key==='Escape')mode(false)
 },true)
})()