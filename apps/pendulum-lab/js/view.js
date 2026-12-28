// Pendulum Lab · view.js
// Canvas setup, theme colours, camera (lab and ball frames) and coordinate transforms.
import { LY, Mp, P, S } from './state.js';
import { $, clamp, ease, lerp, wrap } from './util.js';
import { stageRoom } from '../../kit/stage.js';

// ---------- canvas setup ----------
export const cv=$('#cv'),wrapEl=$('#wrap'),eb=$('#ebars'),ectx=eb.getContext('2d'),gcv=$('#gcv'),gctx=gcv.getContext('2d');
export let ctx=cv.getContext('2d'),dpr=1,W=300,H=300;
// draw() on another canvas (pictures.js); returns what puts this one back
export function drawOn(x,w,h,d){const old=[ctx,W,H,dpr];[ctx,W,H,dpr]=[x,w,h,d];return old;}
export const C={};
export function readColors(){const cs=getComputedStyle(document.documentElement);
  for(const k of['surface','ink','muted','accent','onaccent','gridline','wt','ten','drag','vel','acc','app','liquid','liquid2','glass','ball','ball2','spr','bg'])C[k]=cs.getPropertyValue('--'+k).trim();}
// a canvas is cleared whenever its size is set, even to the same value: set it only when it changes, and redraw at once
// (the resize runs after this frame's drawing, so waiting for the next frame would show a blank canvas)
let onResized=null;
export function setOnResized(f){onResized=f;}
function fit(c,w,h){const a=Math.round(w*dpr),b=Math.round(h*dpr);if(c.width===a&&c.height===b)return false;c.width=a;c.height=b;return true;}
export function resize(){dpr=Math.min(window.devicePixelRatio||1, 3);W=Math.max(60,cv.clientWidth);H=Math.max(60,cv.clientHeight);
  const ch=[fit(cv,W,H),fit(eb,eb.clientWidth,eb.clientHeight),fit(gcv,gcv.clientWidth,gcv.clientHeight)].some(Boolean);
  if(ch&&onResized)onResized();}

export const cam={cx:0,cy:0,s:100,rot:0,labS:null,labX:null,vw:0,vh:0};
// px at the bottom of the view that the kit's console covers: the pendulum hangs in the rest. A picture has none (pictures.js)
export const pic={on:false};
// and while the guide compares T and W, what W and its label take under the ball
export const under={px:0};
export const room=()=>pic.on||!stageRoom()?0:stageRoom()+30+(under.px&&Math.min(under.px,H*.07));
export function rbLab(i){return clamp(9+7*Math.cbrt(Mp(i)),11,26);}
export function rbBall(){return Math.min(W,H)*.16;}
export function updateCam(A){
  const e=ease(S.vt),o=A[0];
  let Lv=LY.two?Math.max(P.L,P.LB):P.L;
  if(P.model==='elastic')Lv=Math.max(Lv*1.25,...A.map(q=>q.r*1.05));
  const dh=LY.drive&&P.dDir==='h'?P.dA:0,dv=LY.drive&&P.dDir==='v'?P.dA:0;
  // a new stage size (a panel opening or closing) moves the pendulum with it, without the eased zoom
  if(cam.vw!==W||cam.vh!==H){cam.labS=null;cam.vw=W;cam.vh=H;}
  const halfW=(LY.two?P.d/2:0)+Lv+dh,sT=Math.min(.44*W/halfW,.40*H/(Lv+dv)),xT=LY.two?P.d/2:0;
  cam.labS=cam.labS==null?sT:cam.labS+(sT-cam.labS)*.08;cam.labX=cam.labX==null?xT:cam.labX+(xT-cam.labX)*.08;
  const sL=cam.labS,cyL=-.08*H/sL,sB=Math.max(sL*2.2,Math.min(W,H)*1.0/P.L);
  cam.cx=lerp(cam.labX,o.x,e);cam.cy=lerp(cyL,o.y,e);cam.s=Math.exp(lerp(Math.log(sL),Math.log(sB),e));
  const r=room();cam.s*=1-(1-S.vt)*Math.min(.5,r/H);cam.cy-=r/2/cam.s;
  cam.rot=-S.rotK*wrap(o.th);
}
export const oy=()=>H/2+ease(S.vt)*H*.1;
export function w2s(wx,wy){const dx=(wx-cam.cx)*cam.s,dy=(wy-cam.cy)*cam.s,c=Math.cos(cam.rot),s=Math.sin(cam.rot);return[W/2+dx*c-dy*s,oy()-(dx*s+dy*c)];}
export function v2s(vx,vy){const c=Math.cos(cam.rot),s=Math.sin(cam.rot);return[vx*c-vy*s,-(vx*s+vy*c)];}
export function s2w(sx,sy){const rx=sx-W/2,ry=-(sy-oy()),c=Math.cos(cam.rot),s=Math.sin(cam.rot);return[cam.cx+(rx*c+ry*s)/cam.s,cam.cy+(-rx*s+ry*c)/cam.s];}

export function initView(){
for(const el of[wrapEl,gcv,eb])new ResizeObserver(resize).observe(el);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',readColors);
new MutationObserver(readColors).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
// camera
}
