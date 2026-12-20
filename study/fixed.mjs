import {sample} from './analysis.mjs'
export async function fixed(file,hotspots){
 if(file.size<48||file.size>48+200*37632)return {sampled:{status:'invalid_frame'},base:{}}
 const buf=await file.arrayBuffer(),v=new DataView(buf),n=v.getUint16(4)
 const base={nativeFrames:v.getUint16(6),width:v.getUint16(8),height:v.getUint16(10),durationMs:v.getUint32(12)}
 const invalid={sampled:{status:'invalid_frame'},base:{}}
 if(v.getUint32(0)!==0x50453031||n<50||n>200||buf.byteLength!==48+n*37632||
   Math.min(base.width,base.height)<64||Math.max(base.width,base.height)>4096||
   base.nativeFrames<10||base.nativeFrames>512||base.durationMs<n*20||base.durationMs>n*20+20)return invalid
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buf.slice(0,-32)))
 const trailer=new Uint8Array(buf,buf.byteLength-32)
 if(!hash.every((x,i)=>x===trailer[i]))return invalid
 const frames=[],t=[],rgba=new Uint8ClampedArray(12544*4)
 for(let i=0;i<n;i++){
   const rgb=new Uint8Array(buf,16+i*37632,37632),gray=new Uint8Array(12544)
   for(let j=0;j<gray.length;j++){
     const k=j*3
     gray[j]=(rgb[k]+rgb[k+1]+rgb[k+2])/3
     rgba[4*j]=rgb[k];rgba[4*j+1]=rgb[k+1];rgba[4*j+2]=rgb[k+2];rgba[4*j+3]=255
   }
   frames.push({gray,hot:hotspots(rgba).length>0});t.push(i/50)
 }
 new Uint8Array(buf).fill(0)
 return {sampled:sample(frames,t,n/50),base}
}
