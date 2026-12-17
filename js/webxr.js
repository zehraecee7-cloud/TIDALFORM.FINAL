
import {GestureEngine,normalizedDistance} from './gestures.js';
const $=id=>document.getElementById(id);
const status=$('webxr-status'),note=$('webxr-note'),video=$('wx-video'),overlay=$('wx-overlay'),vctx=overlay.getContext('2d');
const engine=new GestureEngine();
const state={session:null,source:null,stream:null,landmarker:null,desktop:false,gesture:'STOP',fps:0,last:0,origin:null,initialWorld:null,aligned:false,preview:false,previewSaved:null,previewKeys:{},previewYaw:0,previewPitch:0,previewFrame:0,previewLast:0};
const mx=()=>window.MX;
function say(t){note.textContent=t;note.style.display='block';clearTimeout(say.timer);say.timer=setTimeout(()=>note.style.display='none',3500);}
function report(extra=''){
 status.textContent=`XR: ${state.session?'immersive-vr': 'idle'}\nHands: ${state.session?'native WebXR':state.desktop?'MediaPipe desktop':'not tracking'}\nGesture: ${state.gesture}\nScale: 1:1 real-world\n${extra}`;
}
function world(){return mx()?.world}
function resetWorld(){
 const w=world();if(!w)return;
 if(state.initialWorld){w.position.copy(state.initialWorld.position);w.rotation.copy(state.initialWorld.rotation);if(state.initialWorld.scale)w.scale.copy(state.initialWorld.scale);}
 else {w.position.set(0,0,0);w.rotation.set(0,0,0);}
}
function moveWorld(gesture,dt,headDir){
 const w=world();if(!w)return;
 const speed=gesture==='WALK'?1.15:0,turn=gesture==='RIGHT'?-0.75:gesture==='LEFT'?0.75:0;
 if(speed){
  const d=new THREE.Vector3(headDir.x,0,headDir.z);if(d.lengthSq()>1e-6)d.normalize();
  // Move the environment opposite to the user's forward direction.
  w.position.x-=d.x*speed*dt/(mx().REAL||1);
  w.position.z-=d.z*speed*dt/(mx().REAL||1);
 }
 if(turn){
  const cam=mx().camera, p=new THREE.Vector3();cam.getWorldPosition(p);
  const pivot=new THREE.Vector3(p.x,0,p.z);
  w.position.sub(pivot).applyAxisAngle(new THREE.Vector3(0,1,0),turn*dt).add(pivot);
  w.rotation.y+=turn*dt;
 }
}
function jointDistance(frame,hand,from,to,palmA,palmB){
 const a=frame.getJointPose(hand.get(from),state.session.renderState?state.session.renderState.baseLayer?.framebufferSpace:undefined);
 return a;
}
function handDistances(frame,hand,ref){
 const get=n=>{const j=hand.get(n);if(!j)return null;const p=frame.getJointPose(j,ref);return p?.transform?.position||null;};
 const wrist=get('wrist'),index=get('index-finger-metacarpal')||get('index-finger-knuckle'),thumb=get('thumb-tip'),idx=get('index-finger-tip'),pink=get('pinky-finger-tip'),ring=get('ring-finger-tip');
 if(!wrist||!index||!thumb||!idx||!pink||!ring)return null;
 const palm=Math.hypot(index.x-wrist.x,index.y-wrist.y,index.z-wrist.z);
 return {walk:normalizedDistance(thumb,idx,palm),right:normalizedDistance(thumb,pink,palm),left:normalizedDistance(thumb,ring,palm)};
}
function alignWorldToViewer(frame){
 const M=mx(),pose=frame.getViewerPose(state.refSpace);if(!M||!pose||state.aligned)return;
 const t=pose.transform.position,q=pose.transform.orientation;
 const forward=new THREE.Vector3(0,0,-1).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w));forward.y=0;
 if(forward.lengthSq()<1e-6)forward.set(0,0,-1);forward.normalize();
 // Rotate the real Lower Manhattan model to the direction the visitor is facing,
 // then place the East River living-shoreline focus a few metres ahead of them.
 const yaw=Math.atan2(-forward.x,-forward.z),anchor=new THREE.Vector3(613,0,880);
 const scale=M.REAL||.759;anchor.multiplyScalar(scale).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
 const destination=new THREE.Vector3(t.x+forward.x*4,2.1,t.z+forward.z*4);
 M.world.rotation.set(0,yaw,0);M.world.position.copy(destination.sub(anchor));
 state.aligned=true;
}
function xrControllerMove(dt,headDir){
 const M=mx();if(!M||!state.session)return false;
 let moved=false;
 for(const src of state.session.inputSources||[]){const gp=src.gamepad;if(!gp||!gp.axes||gp.axes.length<2)continue;
  const ax=gp.axes.length>=4?gp.axes[2]:gp.axes[0],ay=gp.axes.length>=4?gp.axes[3]:gp.axes[1];
  if(Math.abs(ay)>.16){const d=new THREE.Vector3(headDir.x,0,headDir.z);if(d.lengthSq()>1e-6)d.normalize();M.world.position.addScaledVector(d,ay*2.0*dt/(M.REAL||1));moved=true;}
  if(Math.abs(ax)>.22){const cam=M.camera,p=new THREE.Vector3();cam.getWorldPosition(p);const pivot=new THREE.Vector3(p.x,0,p.z);M.world.position.sub(pivot).applyAxisAngle(new THREE.Vector3(0,1,0),-ax*1.25*dt).add(pivot);M.world.rotation.y-=ax*1.25*dt;moved=true;}
 }
 return moved;
}
function xrFrame(time,frame){
 if(!state.session||!frame)return;
 const ref=state.refSpace;alignWorldToViewer(frame);let best={walk:Infinity,right:Infinity,left:Infinity},found=0;
 const inputs=state.session.inputSources||[];
 for(const src of inputs){if(!src.hand)continue;const d=handDistances(frame,src.hand,ref);if(!d)continue;found++;
  for(const k of Object.keys(best))best[k]=Math.min(best[k],d[k]);
 }
 state.gesture=found?engine.update(best):engine.stop();
 const pose=frame.getViewerPose(ref);
 const view=pose?.views?.[0];const q=view?.transform?.orientation;
 const dir=q?new THREE.Vector3(0,0,-1).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w)):{x:0,y:0,z:-1};
 const dt=state.last?Math.min(.05,(time-state.last)/1000):0;state.last=time;
 const controllerMoved=xrControllerMove(dt,dir);if(!controllerMoved)moveWorld(state.gesture,dt,dir);
 report(`Scene aligned: ${state.aligned?'yes':'waiting'}\nTracked hands: ${found} · Controllers: ${controllerMoved?'moving':'ready'}`);
}
function startCameraPreview(){
 const M=mx();if(!M||state.session){say('Exit VR before starting the desktop camera preview.');return;}
 if(state.preview){stopCameraPreview();return;}
 const w=M.world,c=M.camera;
 state.previewSaved={worldPosition:w.position.clone(),worldRotation:w.rotation.clone(),worldScale:w.scale.clone(),cameraPosition:c.position.clone(),cameraQuaternion:c.quaternion.clone(),near:c.near,far:c.far,controlsEnabled:M.controls.enabled,target:M.controls.target.clone()};
 // Desktop preview emulates the headset's first-person camera: 1.70 m eye height,
 // real-world model scale, with the East River habitat placed in front of the viewer.
 const anchor=new THREE.Vector3(613,0,880),scale=M.REAL||.759;
 w.scale.set(scale,1,scale);w.rotation.set(0,0,0);
 w.position.set(-anchor.x*scale,2.1,-anchor.z*scale-4);
 c.position.set(0,1.7,0);state.previewYaw=0;state.previewPitch=0;
 c.rotation.order='YXZ';c.rotation.set(0,0,0);c.near=.05;c.far=30000;c.updateProjectionMatrix();
 M.controls.enabled=false;state.preview=true;state.previewLast=performance.now();
 $('wx-preview').textContent='EXIT VR CAMERA';$('wx-preview-hud').style.display='block';
 say('VR camera preview: click the 3D view, then use WASD + mouse.');
 state.previewFrame=requestAnimationFrame(previewLoop);
}
function stopCameraPreview(){
 const M=mx();if(!M||!state.preview)return;
 cancelAnimationFrame(state.previewFrame);if(document.pointerLockElement)document.exitPointerLock();
 const s=state.previewSaved,w=M.world,c=M.camera;
 if(s){w.position.copy(s.worldPosition);w.rotation.copy(s.worldRotation);w.scale.copy(s.worldScale);c.position.copy(s.cameraPosition);c.quaternion.copy(s.cameraQuaternion);c.near=s.near;c.far=s.far;M.controls.target.copy(s.target);M.controls.enabled=s.controlsEnabled;M.controls.update();}
 c.rotation.order='XYZ';c.updateProjectionMatrix();state.preview=false;state.previewSaved=null;state.previewKeys={};
 $('wx-preview').textContent='VR CAMERA PREVIEW';$('wx-preview-hud').style.display='none';
}
function previewLoop(now){
 if(!state.preview)return;const M=mx(),dt=Math.min(.05,(now-state.previewLast)/1000);state.previewLast=now;
 const k=state.previewKeys,speed=2.2*dt,forward=(k.KeyW?1:0)-(k.KeyS?1:0),side=(k.KeyD?1:0)-(k.KeyA?1:0);
 if(forward||side){const n=Math.hypot(forward,side),f=forward/n,r=side/n,y=state.previewYaw,scale=M.REAL||.759;
  M.world.position.x+=(-Math.sin(y)*f+Math.cos(y)*r)*speed/scale;
  M.world.position.z+=(-Math.cos(y)*f-Math.sin(y)*r)*speed/scale;
 }
 if(k.ArrowLeft)state.previewYaw+=1.3*dt;if(k.ArrowRight)state.previewYaw-=1.3*dt;
 M.camera.rotation.set(state.previewPitch,state.previewYaw,0);
 state.previewFrame=requestAnimationFrame(previewLoop);
}
function previewPointer(e){if(!state.preview||document.pointerLockElement!==document.getElementById('c'))return;state.previewYaw-=e.movementX*.002;state.previewPitch=Math.max(-1.25,Math.min(1.25,state.previewPitch-e.movementY*.002));}
window.addEventListener('keydown',e=>{if(state.preview){state.previewKeys[e.code]=true;if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();}});
window.addEventListener('keyup',e=>{delete state.previewKeys[e.code];});
window.addEventListener('mousemove',previewPointer);
$('wx-preview').addEventListener('click',()=>state.preview?stopCameraPreview():startCameraPreview());
$('c').addEventListener('click',()=>{if(state.preview&&document.pointerLockElement!==$('c'))$('c').requestPointerLock?.();});
async function enterVR(){
 if(state.preview)stopCameraPreview();
 const M=mx();if(!M){say('3D scene is not ready yet.');return;}
 if(!navigator.xr){say('WebXR is not available. Open this page in Quest Browser over HTTPS.');return;}
 try{
  const supported=await navigator.xr.isSessionSupported('immersive-vr');
  if(!supported){say('This browser does not support immersive-vr.');return;}
  const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['hand-tracking','local-floor']});
  state.session=session;state.last=0;state.aligned=false;state.initialWorld={position:M.world.position.clone(),rotation:M.world.rotation.clone(),scale:M.world.scale.clone()};
  M.renderer.xr.enabled=true;
  try{state.refSpace=await session.requestReferenceSpace('local-floor');}
  catch{state.refSpace=await session.requestReferenceSpace('local');say('local-floor unavailable; using local reference space.');}
  await M.renderer.xr.setSession(session);
  M.setXRMode(true);document.body.classList.add('xr');
  session.addEventListener('end',()=>{state.session=null;state.gesture=engine.stop();document.body.classList.remove('xr');M.setXRMode(false);report();});
  say('VR ready. Face the scene; use thumbsticks to walk/turn or pinch thumb + index to walk.');
  report();
 }catch(e){state.session=null;document.body.classList.remove('xr');say(`Could not start VR: ${e.message||e}`);report();}
}
async function startDesktop(){
 if(state.session||state.preview){say('Stop VR / camera preview before starting desktop camera.');return;}
 try{
  state.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:640,height:480},audio:false});
  video.srcObject=state.stream;await video.play();overlay.width=640;overlay.height=480;
  $('webxr-video').style.display='block';
  const vision=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm');
  const fileset=await vision.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
  state.landmarker=await vision.HandLandmarker.createFromOptions(fileset,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'GPU'},runningMode:'VIDEO',numHands:2});
  state.desktop=true;state.last=0;desktopLoop();report();
 }catch(e){stopDesktop();say(`Camera/hand tracking unavailable: ${e.message||e}`);}
}
function stopDesktop(){
 state.desktop=false;if(state.stream)state.stream.getTracks().forEach(t=>t.stop());state.stream=null;video.srcObject=null;
 if(state.landmarker){state.landmarker.close();state.landmarker=null;}
 $('webxr-video').style.display='none';vctx.clearRect(0,0,overlay.width,overlay.height);state.gesture=engine.stop();report();
}
function desktopLoop(){
 if(!state.desktop)return;
 if(video.readyState>=2&&state.landmarker){
  const now=performance.now(),res=state.landmarker.detectForVideo(video,now);
  vctx.clearRect(0,0,overlay.width,overlay.height);
  let best={walk:Infinity,right:Infinity,left:Infinity},found=0;
  for(const hand of (res.landmarks||[])){
   found++;const p=i=>hand[i];const wrist=p(0),index=p(5),thumb=p(4),idx=p(8),ring=p(16),pink=p(20);
   const palm=Math.hypot(index.x-wrist.x,index.y-wrist.y);
   const d={walk:Math.hypot(thumb.x-idx.x,thumb.y-idx.y)/palm,right:Math.hypot(thumb.x-pink.x,thumb.y-pink.y)/palm,left:Math.hypot(thumb.x-ring.x,thumb.y-ring.y)/palm};
   for(const k of Object.keys(best))best[k]=Math.min(best[k],d[k]);
   for(const pt of hand){vctx.beginPath();vctx.arc(pt.x*overlay.width,pt.y*overlay.height,3,0,Math.PI*2);vctx.fillStyle='#43e3c0';vctx.fill();}
  }
  state.gesture=found?engine.update(best):engine.stop();
  const M=mx(),cam=M?.camera,controls=M?.controls;
  if(cam&&controls){
   const dt=state.last?Math.min(.05,(now-state.last)/1000):0;
   if(state.gesture==='WALK'){const d=new THREE.Vector3();cam.getWorldDirection(d);d.y=0;d.normalize();cam.position.addScaledVector(d,1.15*dt);controls.target.addScaledVector(d,1.15*dt);}
   else if(state.gesture==='RIGHT'||state.gesture==='LEFT'){const a=(state.gesture==='RIGHT'?-1:1)*.75*dt;const off=cam.position.clone().sub(controls.target);off.applyAxisAngle(new THREE.Vector3(0,1,0),a);cam.position.copy(controls.target).add(off);controls.update();}
  }
  state.last=now;report(`Tracked hands: ${found}`);
 }
 requestAnimationFrame(desktopLoop);
}
$('wx-enter').addEventListener('click',enterVR);
$('wx-camera').addEventListener('click',startDesktop);
$('wx-stop').addEventListener('click',stopDesktop);
$('wx-reset').addEventListener('click',()=>{if(state.preview)stopCameraPreview();resetWorld();if(mx()?.camera&&mx()?.controls)mx().controls.reset();say('Position reset.');});
// The original scene owns the renderer loop; its XR branch calls this hook.
window.__tidalformXRFrame=(time,frame)=>{if(state.session)xrFrame(time,frame);};
report('Headset is the live VR camera. Desktop preview: 1.70 m eye height, WASD + mouse.');
