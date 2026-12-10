import type { Lens } from './types';
let opening:Promise<IDBDatabase>|undefined;
function open(){
  if(!opening) opening=new Promise<IDBDatabase>((res,rej)=>{
    const req=indexedDB.open('biblemap-lens-library',1);
    req.onupgradeneeded=()=>{req.result.createObjectStore('lenses',{keyPath:'name'})};
    req.onsuccess=()=>res(req.result); req.onerror=()=>rej(req.error); req.onblocked=()=>rej(new Error('Close other copies of BibleMap to access your lens library.'));
  }).catch(e=>{opening=undefined;throw e});
  return opening;
}
export async function savedLenses():Promise<Lens[]>{
  const db=await open();
  return new Promise((res,rej)=>{let req=db.transaction('lenses').objectStore('lenses').getAll();req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error)});
}
export async function saveLens(lens:Lens){
  const db=await open();
  await new Promise<void>((res,rej)=>{const tx=db.transaction('lenses','readwrite');tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);tx.objectStore('lenses').put(lens)});
}
