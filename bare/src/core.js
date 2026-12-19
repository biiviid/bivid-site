const STORE='bare.timer.v1';
export function makeScramble(){const faces=['R','L','U','D','F','B'],suffix=['',"'",'2'],out=[];let prev='';while(out.length<20){const f=faces[Math.random()*6|0];if(f===prev)continue;out.push(f+suffix[Math.random()*3|0]);prev=f}return out.join(' ')}
export function readStore(){try{const d=JSON.parse(localStorage.getItem(STORE)||'{}');return{solves:Array.isArray(d.solves)?d.solves:[],session:d.session||'Session 1'}}catch{return{solves:[],session:'Session 1'}}}
export function saveStore(d){localStorage.setItem(STORE,JSON.stringify(d))}
export function formatTime(ms){const cs=Math.floor(ms/10)%100,s=Math.floor(ms/1000)%60,m=Math.floor(ms/60000);return m?`${m}:${String(s).padStart(2,'0')}.${String(cs).padStart(2,'0')}`:`${s}.${String(cs).padStart(2,'0')}`}
export function bestOf(s,n){const a=s.filter(x=>!x.dnf).map(x=>x.time+(x.plus2?2000:0)).sort((x,y)=>x-y);return a.length<n?null:a[0]}
export function averageOf(s,n){if(s.length<n)return null;const a=s.slice(0,n);if(a.some(x=>x.dnf))return null;const v=a.map(x=>x.time+(x.plus2?2000:0)).sort((x,y)=>x-y),t=n>=5?v.slice(1,-1):v;return t.reduce((x,y)=>x+y,0)/t.length}
