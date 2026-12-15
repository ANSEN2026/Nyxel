import './studio.css'
import { zipSync, zlibSync } from 'fflate'

export function panel(title:string, markup:string){
 const d=document.createElement('dialog')
 d.className='studio'
 d.innerHTML='<header><strong></strong><button aria-label="关闭">×</button></header>'+markup+'<output role="status"></output>'
 d.querySelector('strong')!.textContent=title
 document.body.append(d)
 d.querySelector('button')!.onclick=()=>d.close()
 const observer=new MutationObserver(()=>{
   if(!d.open){observer.disconnect();d.remove();d.dispatchEvent(new Event('dispose'))}
 })
 observer.observe(d,{attributes:true,attributeFilter:['open']})
 d.onkeydown=e=>e.stopPropagation()
 for(const k of ['dragover','drop'])d.addEventListener(k,e=>{e.stopPropagation();e.preventDefault()})
 d.showModal()
 return d
}
export function save(blob:Blob,name:string){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(blob);a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function png(c:HTMLCanvasElement,type='image/png'){
 return new Promise<Blob>((ok,fail)=>c.toBlob(b=>b?ok(b):fail(Error('编码失败')),type,.95))
}
export function palette(){
 const d=panel('工作台 · 快速打开','<input type="search" placeholder="搜索工具或页面…" aria-label="搜索工具"><section></section>')
 d.classList.add('finder')
 const input=d.querySelector('input')!,list=d.querySelector('section')!
 const actions=new Map<string,()=>void>([
 ['PBR 材质预览 · 文件夹 / HDR',()=>void import('./material').then(m=>m.material())],
 ['贴图实验室 · 通道拆分 / ORM / 平铺 / 对比 / 批量',lab],
 ...Array.from(document.querySelectorAll<HTMLElement>('.nav-button[data-view]'),b=>[b.querySelector('.nav-label')?.textContent||b.dataset.view!,()=>b.click()] as [string,()=>void]),
 ['恢复 PNG 覆盖备份',()=>void window.nyxel.file.recoverPng().catch(()=>alert('恢复失败，请选择新的文件名'))],
 ['设置',()=>document.getElementById('btn-settings')?.click()]])
 function render(){
 list.replaceChildren()
 for(const [name,run] of actions)if(name.toLowerCase().includes(input.value.toLowerCase().trim())){
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>{d.close();run()};list.append(b)
 }
 if(!list.children.length)list.textContent='没有匹配的工具'
 }
 input.oninput=render;input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)list.querySelector('button')?.click()}
 render();input.focus()
}
// Canvas stores premultiplied pixels. Write packed channels directly to preserve
// metallic data even when Unity smoothness (alpha) is zero.
function packedPng(image:ImageData){
 const {width,height,data}=image
 const rows=new Uint8Array((width*4+1)*height)
 for(let y=0;y<height;y++)rows.set(data.subarray(y*width*4,(y+1)*width*4),y*(width*4+1)+1)
 const table=Uint32Array.from({length:256},(_,v)=>{
   for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)
   return v
 })
 function chunk(name:string,payload:Uint8Array){
   const bytes=new Uint8Array(payload.length+12),view=new DataView(bytes.buffer)
   view.setUint32(0,payload.length);bytes.set(new TextEncoder().encode(name),4);bytes.set(payload,8)
   let crc=0xffffffff
   for(let i=4;i<bytes.length-4;i++)crc=(crc>>>8)^table[(crc^bytes[i])&255]
   view.setUint32(bytes.length-4,crc^0xffffffff)
   return bytes
 }
 const head=new Uint8Array(13),view=new DataView(head.buffer)
 view.setUint32(0,width);view.setUint32(4,height);head.set([8,6],8)
 return new Blob([new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',zlibSync(rows,{level:1})),chunk('IEND',new Uint8Array())],{type:'image/png'})
}
export function lab(){
 const d=panel('贴图实验室',`<section>
 <label>按顺序添加图片 <input type=file multiple accept="image/*"></label>
 <select id="task"><option>通道打包</option><option>RGBA 拆分</option><option>平铺检查</option><option>滑动对比</option><option>批量转换</option></select>
 <div id="opts"></div><p></p></section><canvas></canvas>
 <footer><button id="run">另存结果</button><button id="cancel">取消处理</button></footer>`)
 const q=(s:string)=>d.querySelector<HTMLElement>(s)!
 const task=d.querySelector('select')!,c=d.querySelector('canvas')!,ctx=c.getContext('2d')!
 let files:File[]=[],seq=0,busy=false
 const opt=q('#opts'),status=q('output')
 d.addEventListener('dispose',()=>{seq++;files=[];c.width=c.height=1})
 const val=(id:string)=>(q('#'+id) as HTMLInputElement).value
 function configure(){
 opt.innerHTML=[
 '<select id=preset><option>ORM · AO / 粗糙度 / 金属度</option><option>RMA · 粗糙度 / 金属度 / AO</option><option>Unity Standard · 金属度 / 空 / 空 / 光滑度</option></select> 输入顺序固定为 AO、粗糙度、金属度（取红通道）',
 '预览 <select id=channel><option>R</option><option>G</option><option>B</option><option>A</option></select> 导出全部四个通道',
 '重复 <select id=tiles><option>2</option><option>3</option><option>5</option></select> <label><input type=checkbox id=shift>偏移 50%</label> <label><input type=checkbox id=grid>接缝线</label>',
 '前两张图片 <input type=range id=split value=50>',
 '最长边 <input type=number min=0 max=8192 id=size value=0> 0 保持原尺寸 <select id=rot><option>0</option><option>90</option><option>180</option><option>270</option></select>° <select id=fmt><option>png</option><option>jpeg</option><option>webp</option></select> 前缀 <input id=prefix value=Texture>'
 ][task.selectedIndex]
 void process(false)
 }
 async function process(exporting:boolean){
 if(busy)return
 const id=++seq,t=task.selectedIndex,need=[3,1,1,2,1][t]
 if(files.length<need){status.textContent='请添加至少 '+need+' 张图片，可直接拖入';c.width=1;return}
 busy=exporting
 const controls=d.querySelectorAll<HTMLInputElement>('section input,section select,#run')
 if(exporting)controls.forEach(el=>el.disabled=true)
 const imgs:ImageBitmap[]=[],out:Record<string,Uint8Array>={}
 const check=()=>{if(id!==seq||!d.open)throw Error('已取消')}
 const add=async(name:string,type='image/png')=>{
 const b=await png(c,type);check();out[name]=new Uint8Array(await b.arrayBuffer());check()
 }
 try{
 status.textContent='处理中…'
 for(const file of files.slice(0,need)){
 let bitmap=await createImageBitmap(file)
 if(!exporting&&Math.max(bitmap.width,bitmap.height)>1400){
   const k=1400/Math.max(bitmap.width,bitmap.height)
   const full=bitmap
   try{bitmap=await createImageBitmap(full,{resizeWidth:Math.max(1,Math.round(full.width*k)),resizeHeight:Math.max(1,Math.round(full.height*k))})}
   finally{full.close()}
 }
 imgs.push(bitmap);check()
 }
 const [a,b,m]=imgs
 const draw=(img:ImageBitmap)=>ctx.drawImage(img,0,0,c.width,c.height)
 const data=(img:ImageBitmap)=>{ctx.clearRect(0,0,c.width,c.height);draw(img);return ctx.getImageData(0,0,c.width,c.height)}
 const scale=exporting?1:Math.min(1,1400/Math.max(a.width,a.height))
 c.width=Math.max(1,Math.round(a.width*scale));c.height=Math.max(1,Math.round(a.height*scale))
 if(c.width*c.height>(t<2?16777216:33554432))throw Error('输出尺寸过大，请使用较小图片')
 if(t===0){
 const mode=(q('#preset') as HTMLSelectElement).selectedIndex
 const res=data(a),p=res.data,r=data(b).data,j=data(m).data
 for(let i=0;i<p.length;i+=4){
 const ao=p[i];p[i]=mode===0?ao:mode===1?r[i]:j[i];p[i+1]=mode===0?r[i]:mode===1?j[i]:0;p[i+2]=mode===0?j[i]:mode===1?ao:0;p[i+3]=mode===2?255-r[i]:255
 }
 ctx.putImageData(res,0,0)
 if(exporting){save(packedPng(res),['ORM.png','RMA.png','MetallicSmoothness.png'][mode]);status.textContent='已请求另存';return}
 }else if(t===1){
 const src=data(a),res=ctx.createImageData(c.width,c.height)
 for(const ch of exporting?'RGBA':val('channel')){
 for(let i=0;i<src.data.length;i+=4){
 res.data[i]=res.data[i+1]=res.data[i+2]=src.data[i+'RGBA'.indexOf(ch)];res.data[i+3]=255
 }
 ctx.putImageData(res,0,0);if(exporting)await add(ch+'.png')
 }
 }else if(t===2){
 const n=+val('tiles'),w=c.width/n,h=c.height/n,s=(q('#shift') as HTMLInputElement).checked?.5:0
 const pat=ctx.createPattern(a,'repeat')!
 pat.setTransform(new DOMMatrix().translate(w*s,h*s).scale(w/a.width,h/a.height))
 ctx.fillStyle=pat;ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#000'
 if((q('#grid') as HTMLInputElement).checked){ctx.strokeStyle='#ec4899';for(let i=0;i<n;i++)for(let j=0;j<n;j++)ctx.strokeRect((i+s)*w,(j+s)*h,w,h)}
 }else if(t===3){
 draw(a);ctx.save();ctx.beginPath();ctx.rect(0,0,c.width*Number(val('split'))/100,c.height);ctx.clip();ctx.clearRect(0,0,c.width,c.height);draw(b);ctx.restore()
 }else{
 for(const [i,file] of files.entries()){
 const img=i?await createImageBitmap(file):a
 try{
 check();const k=Math.min(scale,(+val('size')||Infinity)/Math.max(img.width,img.height))
 const w=Math.max(1,Math.round(img.width*k)),h=Math.max(1,Math.round(img.height*k)),deg=+val('rot')
 if(w*h>33554432)throw Error('图片过大')
 c.width=deg%180?h:w;c.height=deg%180?w:h;ctx.translate(c.width/2,c.height/2);ctx.rotate(deg*Math.PI/180);ctx.drawImage(img,-w/2,-h/2,w,h)
 if(!exporting)break
 status.textContent=(i+1)+' / '+files.length
 const fmt=val('fmt');await add(val('prefix').replace(/[^\w\u4e00-\u9fff-]/g,'_')+'_'+String(i+1).padStart(3,'0')+'.'+fmt,'image/'+fmt)
 if(Object.values(out).reduce((sum,v)=>sum+v.length,0)>268435456)throw Error('超过 256 MB，请分批导出')
 }finally{if(i)img.close()}
 }
 }
 check()
 if(exporting){
 if(t===1||t===4)save(new Blob([new Uint8Array(zipSync(out,{level:0}))]),t===1?'Channels.zip':'Textures.zip')
 else {const blob=await png(c);check();save(blob,'Preview.png')}
 }
 status.textContent=exporting?'已请求另存':t===4?'预览首张 · 按每张原图比例转换':'预览 · 输出以首图尺寸为准'
 }catch(e){if(id===seq)status.textContent=String(e)}
 finally{imgs.forEach(i=>i.close());if(exporting){busy=false;controls.forEach(el=>el.disabled=false)}}
 }
 function load(list:FileList){if(busy)return;files=Array.from(list);q('p').textContent=files.map(f=>f.name).join(' · ');void process(false)}
 const input=d.querySelector('input')!
 input.onchange=()=>{load(input.files!);input.value=""};d.ondrop=e=>load(e.dataTransfer!.files)
 task.onchange=configure;opt.oninput=()=>void process(false)
 q('#run').onclick=()=>void process(true);q('#cancel').onclick=()=>{seq++;status.textContent='已取消'}
 configure()
}