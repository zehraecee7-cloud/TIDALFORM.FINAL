
export function normalizedDistance(a,b,palm){
  if(!a||!b||!palm||palm<1e-5)return Infinity;
  return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/palm;
}
export class GestureEngine{
  constructor({press=.34,release=.46}={}){this.press=press;this.release=release;this.active='STOP';}
  update(d){
    const was=this.active;
    const limit=(name)=>was===name?this.release:this.press;
    // Deterministic priority: forward, right, left.
    if(d.walk<limit('WALK'))this.active='WALK';
    else if(d.right<limit('RIGHT'))this.active='RIGHT';
    else if(d.left<limit('LEFT'))this.active='LEFT';
    else this.active='STOP';
    return this.active;
  }
  stop(){this.active='STOP';return this.active;}
}
