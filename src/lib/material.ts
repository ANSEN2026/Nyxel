import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {save,png,panel} from './studio'
const types=[
 ['map','基础色',/base.?colou?r|diffuse|albedo|基础色|漫反射|颜色/i],
 ['normalMap','法线',/normal|法线|nrm/i],
 ['roughnessMap','粗糙度',/rough|粗糙/i],
 ['metalnessMap','金属度',/metal|金属/i],
 ['aoMap','环境遮蔽',/(?:^|[_ .-])ao(?=[_ .-]|$)|occlusion|遮蔽/i],
 ['displacementMap','高度',/height|displace|高度|置换/i]
] as const
export function material(source?:T.Object3D){
 const d=panel('PBR 材质预览',`<section><button id=folder>选择材质文件夹</button><button id=files>添加图片 / HDR</button>
 <select aria-label="几何体"><option>球体</option><option>立方体</option><option>平面</option></select>
 <button id=shot>保存高清 PNG</button></section><section id=slots></section><canvas></canvas>
 <section id=light></section><label><input type=checkbox> DirectX 法线</label> `)
 const c=d.querySelector('canvas')!,status=d.querySelector('output')!
 let renderer:T.WebGLRenderer
 try{renderer=new T.WebGLRenderer({canvas:c,antialias:true,alpha:true})}catch{status.textContent='WebGL 不可用，请检查显卡加速';return}
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,2,.01,100)
 camera.position.z=4
 const controls=new OrbitControls(camera,c);controls.minDistance=.12;controls.maxDistance=30
 const mat=new T.MeshStandardMaterial({roughness:.65,side:T.DoubleSide})
 const mesh=new T.Mesh(new T.SphereGeometry(1,128,96) as T.BufferGeometry,mat)
 scene.add(mesh)
 if(source){
   const custom=source.clone()
   custom.traverse(o=>{if(o instanceof T.Mesh)o.material=mat})
   const sphere=new T.Box3().setFromObject(custom).getBoundingSphere(new T.Sphere())
   custom.position.sub(sphere.center)
   const group=new T.Group()
   group.scale.setScalar(1/(sphere.radius||1));group.add(custom);scene.add(group)
   mesh.visible=false
   const select=d.querySelector('select')!
   select.add(new Option('当前模型'));select.selectedIndex=3
   select.addEventListener('change',()=>{group.visible=select.selectedIndex===3;mesh.visible=!group.visible;render()})
 }
 const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),env=pm.fromScene(room)
 room.dispose();pm.dispose();scene.environment=env.texture
 renderer.toneMapping=T.ACESFilmicToneMapping
 const render=()=>renderer.render(scene,camera)
 function size(width:number){
 renderer.setSize(width,width/2,false);render()
 }
 c.style.width='100%';c.style.height='auto';c.style.maxHeight='none';size(1536)
 controls.addEventListener('change',render)
 d.querySelector('select')!.onchange=e=>{
 if((e.target as HTMLSelectElement).selectedIndex===3)return
 mesh.geometry.dispose()
 mesh.geometry=[()=>new T.SphereGeometry(1,128,96),()=>new T.BoxGeometry(1.5,1.5,1.5,64,64,64),()=>new T.PlaneGeometry(2,2,180,180)][(e.target as HTMLSelectElement).selectedIndex]()
 render()
 }
 let repeat=1,strength=1,hdr:T.DataTexture|undefined
 const dx=d.querySelector('input')!
 function normal(){mat.normalScale.set(strength,dx.checked?-strength:strength);render()}
 dx.onchange=normal
 function slider(name:string,max:number,value:number,fn:(n:number)=>void){
 const label=document.createElement('label')
 label.textContent=name
 const el=document.createElement('input')
 el.type='range';el.min='0';el.max=String(max);el.step='.01';el.value=String(value)
 el.oninput=()=>{fn(+el.value);render()}
 label.append(el);d.querySelector('#light')!.append(label);return el
 }
 const rough=slider('粗糙',1,.65,v=>mat.roughness=v),metal=slider('金属',1,0,v=>mat.metalness=v)
 slider('法线',3,1,v=>{strength=v;normal()})
 slider('高度',.3,0,v=>mat.displacementScale=v);mat.displacementScale=0
 slider('环境',4,1,v=>scene.environmentIntensity=v)
 slider('旋转',6.28,0,v=>scene.environmentRotation.y=v)
 slider('平铺',12,1,v=>{repeat=Math.max(.1,v);for(const [key] of types)mat[key]?.repeat.setScalar(repeat)})
 const buttons:HTMLButtonElement[]=[]
 for(const [,name] of types){
 const b=document.createElement('button');b.textContent=name+' ＋'
 const i=buttons.length;b.onclick=()=>choose(false,i);buttons.push(b);d.querySelector('#slots')!.append(b)
 }
 async function load(files:File[],slot=-1){
 const seen=new Set<number>()
 const conflicts:string[]=[]
 for(const file of files){
 if(!d.open)return
 try{
 if(/\.hdr$/i.test(file.name)){
 const data=new HDRLoader().parse(await file.arrayBuffer())
 if(!d.open)return
 const t=new T.DataTexture(data.data,data.width,data.height,T.RGBAFormat,data.type)
 t.mapping=T.EquirectangularReflectionMapping;t.flipY=true;t.needsUpdate=true
 hdr?.dispose();scene.environment=hdr=t;render();continue
 }
 if(!/\.(png|jpe?g|webp|bmp)$/i.test(file.name))continue
 const i=slot>=0?slot:types.findIndex(([, ,r])=>r.test(file.name))
 if(i<0||seen.has(i)){conflicts.push(file.name);continue}
 const [key,name]=types[i]
 const bitmap=await createImageBitmap(file,{imageOrientation:'flipY',colorSpaceConversion:'none',premultiplyAlpha:'none'})
 if(!d.open){bitmap.close();return}
 const t=new T.Texture(bitmap);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(repeat)
 if(i===0)t.colorSpace=T.SRGBColorSpace
 if(i===1){dx.checked=/dx|directx/i.test(file.name);normal()}
 if(i===2){mat.roughness=1;rough.value='1'}
 if(i===3){mat.metalness=1;metal.value='1'}
 ;(mat[key]?.image as ImageBitmap|undefined)?.close();mat[key]?.dispose();mat[key]=t;t.needsUpdate=true;mat.needsUpdate=true
 buttons[i].title=file.name;buttons[i].textContent=name+' · '+file.name;seen.add(i);render()
 }catch{conflicts.push(file.name)}
 }
 status.textContent=conflicts.length?'未加载或重复，请点击通道手动指定 · '+conflicts.join('、'):'拖动旋转 · 滚轮缩放 · 点击通道替换'
 }
 function choose(folder:boolean,i=-1){
 const input=document.createElement('input');input.type='file';input.multiple=i<0;input.webkitdirectory=folder
 input.onchange=()=>void load(Array.from(input.files!),i);input.click()
 }
 d.querySelector<HTMLButtonElement>('#folder')!.onclick=()=>choose(true)
 d.querySelector<HTMLButtonElement>('#files')!.onclick=()=>choose(false)
 d.ondrop=async e=>{
   const transfer=e.dataTransfer!
   const entries=Array.from(transfer.items,item=>item.webkitGetAsEntry())
   if(!entries.some(entry=>entry?.isDirectory))return load(Array.from(transfer.files))
   const files:File[]=[]
   async function visit(entry:FileSystemEntry){
     if(!d.open)return
     if(entry.isFile){
       const file=await new Promise<File>((ok,fail)=>(entry as FileSystemFileEntry).file(ok,fail))
       files.push(file)
     }else{
       const reader=(entry as FileSystemDirectoryEntry).createReader()
       while(d.open){
         const batch=await new Promise<FileSystemEntry[]>((ok,fail)=>reader.readEntries(ok,fail))
         if(!batch.length)break
         for(const child of batch)await visit(child)
       }
     }
   }
   try{
     for(const entry of entries)if(entry)await visit(entry)
     await load(files)
   }catch{status.textContent='目录读取失败，请使用选择材质文件夹'}
 }
 d.querySelector<HTMLButtonElement>('#shot')!.onclick=async()=>{size(3072);const blob=png(c);size(1536);save(await blob,'Material.png')}
 d.addEventListener('dispose',()=>{
 controls.dispose();mesh.geometry.dispose()
 for(const [k] of types){(mat[k]?.image as ImageBitmap|undefined)?.close();mat[k]?.dispose()}
 hdr?.dispose();env.dispose();mat.dispose();renderer.dispose();renderer.forceContextLoss()
 })
 status.textContent='拖入同一套贴图，或选择文件夹 · 高度默认关闭'
}