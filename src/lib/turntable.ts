import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {VertexNormalsHelper} from 'three/examples/jsm/helpers/VertexNormalsHelper.js'
import {panel,save,png} from './studio'

export function turntable(source:T.Object3D){
 const d=panel('模型检查与转台',`<p></p><canvas></canvas><section>
 <label><input type=checkbox id=wire>线框</label><label><input type=checkbox id=norm>顶点法线</label>
 <label>背景<input type=color value="#20232c"></label>
 <select><option>720</option><option>1080</option></select>
 <label>时长 <input type=number value=6 min=2 max=60> 秒</label>
 <button id=spin>预览一周</button><button id=record>录制 WebM</button>
 <button id=stop>停止</button><button id=still>透明 PNG</button></section>`)
 const q=(s:string)=>d.querySelector<HTMLInputElement>(s)!
 const canvas=d.querySelector('canvas')!,status=d.querySelector('output')!
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(40,16/9,.01,100)
 let renderer:T.WebGLRenderer
 try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})}
 catch{status.textContent='无法创建 WebGL 预览，请检查显卡加速';return}
 const root=source.clone(),group=new T.Group(),materials=new Map<T.Material,T.Material>()
 let vertices=0,faces=0
 function copy(m:T.Material){
 if(!materials.has(m))materials.set(m,m.clone())
 return materials.get(m)!
 }
 const meshes:T.Mesh[]=[]
 root.traverse(o=>{
 if(o instanceof T.Mesh){
 const g=o.geometry;vertices+=g.attributes.position.count;faces+=(g.index?.count??g.attributes.position.count)/3
 o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material)
 if(g.attributes.normal)meshes.push(o)
 }
 })
 d.querySelector('p')!.textContent=vertices.toLocaleString()+' 顶点    ·    '+Math.floor(faces).toLocaleString()+' 三角面    ·    '+materials.size+' 材质'
 const bounds=new T.Box3().setFromObject(root).getBoundingSphere(new T.Sphere())
 root.position.sub(bounds.center);group.add(root);group.scale.setScalar(1/(bounds.radius||1))
 const light=new T.DirectionalLight(0xffffff,2);light.position.set(3,5,4)
 scene.add(group,light,new T.HemisphereLight(0xffffff,0x9999bb,1.8))
 cam.position.set(0,.4,3.5)
 const ctrl=new OrbitControls(cam,canvas)
 const normals:VertexNormalsHelper[]=[]
 function draw(){scene.updateMatrixWorld();normals.forEach(h=>{if(h.visible)h.update()});renderer.render(scene,cam)}
 function size(){const h=Number(q('select').value);renderer.setSize(h*16/9,h,false);draw()}
 size();q('select').onchange=size
 ctrl.addEventListener('change',draw)
 const bg=()=>{scene.background=new T.Color(q('[type=color]').value);draw()}
 bg();q('[type=color]').oninput=bg
 q('#wire').onchange=()=>{materials.forEach(m=>{if('wireframe' in m)m.wireframe=q('#wire').checked});draw()}
 q('#norm').onchange=()=>{
 if(!normals.length&&vertices>500000){q('#norm').checked=false;status.textContent='超过 50 万顶点，已限制法线显示';return}
 if(!normals.length)for(const m of meshes){const h=new VertexNormalsHelper(m,.025);scene.add(h);normals.push(h)}
 normals.forEach(h=>h.visible=q('#norm').checked);draw()
 }
 q('#still').onclick=async()=>{scene.background=null;draw();const image=png(canvas);bg();save(await image,'Model.png')}
 let frame=0,rec:MediaRecorder|undefined
 function stop(){
 cancelAnimationFrame(frame);frame=0
 if(rec?.state==='recording')rec.stop()
 rec?.stream.getTracks().forEach(t=>t.stop());rec=undefined
 group.rotation.y=0;draw()
 }
 function start(record:boolean){
 if(frame)return
 if(record){
 const chunks:Blob[]=[]
 try{
 rec=new MediaRecorder(canvas.captureStream(30),{mimeType:'video/webm',videoBitsPerSecond:10000000})
 rec.ondataavailable=e=>chunks.push(e.data)
 rec.onstop=()=>{if(d.open&&chunks.length)save(new Blob(chunks,{type:'video/webm'}),'Turntable.webm')}
 rec.start()
 }catch{status.textContent='本机无法录制 WebM';return}
 }
 const at=performance.now(),duration=1000*Math.min(60,Math.max(2,+q('[type=number]').value))
 function loop(){
 const t=Math.min(1,(performance.now()-at)/duration)
 group.rotation.y=t*Math.PI*2;draw();status.textContent=(record?'录制 ':'预览 ')+Math.round(t*100)+'%'
 if(t===1)stop();else frame=requestAnimationFrame(loop)
 }
 loop()
 }
 document.addEventListener('visibilitychange',pause)
 function pause(){if(document.hidden&&frame){stop();status.textContent='窗口已隐藏，已结束本次转台'}}
 d.addEventListener('dispose',()=>document.removeEventListener('visibilitychange',pause))
 q('#spin').onclick=()=>start(false);q('#record').onclick=()=>start(true);q('#stop').onclick=stop
 d.addEventListener('dispose',()=>{stop();normals.forEach(h=>h.dispose());materials.forEach(m=>m.dispose());ctrl.dispose();renderer.dispose();renderer.forceContextLoss()})
}