function hotspots(rgba){
 const n=112,N=n*n,mask=new Uint8Array(N),queue=new Int32Array(N),out=[]
 for(let i=0;i<N;i++){
  const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2]
  if(Math.min(r,g,b)>=245||(r>246&&g>208&&r-b>32))mask[i]=1
 }
 for(let i=0;i<N;i++){
  if(!mask[i])continue
  let size=1,x0=n,x1=0,y0=n,y1=0,warm=0
  queue[0]=i;mask[i]=0
  for(let j=0;j<size;j++){
   const a=queue[j],x=a%n,y=Math.floor(a/n)
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   if(rgba[4*a]-rgba[4*a+2]>32)warm++
   for(const b of [a-1,a+1,a-n,a+n]){
    if(mask[b]&&Math.abs(b%n-x)<=1){mask[b]=0;queue[size++]=b}
   }
  }
  if((size>=38||warm>=16)&&x1-x0>=2&&y1-y0>=2)out.push({x0,x1,y0,y1})
 }
 return out
}
