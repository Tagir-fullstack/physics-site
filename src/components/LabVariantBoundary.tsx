import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import {useApiClient} from '../lib/apiClient'
import {useAuth} from '../context/AuthContext'
import type {EditableLab,LabParameters} from '../lib/labVariantEditing'
const Context=createContext<{parameters:LabParameters;revision:number}|null>(null)
// eslint-disable-next-line react-refresh/only-export-components
export const useLabVariantOverride=()=>useContext(Context)
export default function LabVariantBoundary({lab,children}:{lab:EditableLab;children:ReactNode}){
  const {authFetch}=useApiClient(),{user,isLoading}=useAuth()
  const [retry,setRetry]=useState(0)
  const key=JSON.stringify([lab,user?.id??null,retry])
  const [result,setResult]=useState<{key:string;assignment:{parameters:LabParameters;revision:number}|null;error?:string}|null>(null)
  useEffect(()=>{if(isLoading)return;const controller=new AbortController();authFetch(`/api/student-profile?lab=variant-administration&kind=${lab}&view=own`,{signal:controller.signal}).then(async r=>{const p=await r.json();if(!r.ok)throw Error(p.error||'Не удалось загрузить назначение.');if(!controller.signal.aborted)setResult({key,assignment:p.assignment})}).catch(e=>{if(!controller.signal.aborted)setResult({key,assignment:null,error:e.message})});return()=>controller.abort()},[authFetch,isLoading,key,lab])
  if(result?.key!==key)return <main className="monitor-page"><p role="status">Загружаем установку…</p></main>
  if(result.error)return <main className="monitor-page"><p role="alert">{result.error}</p><button className="monitor-export" onClick={()=>setRetry(n=>n+1)}>Повторить</button></main>
  return <Context.Provider value={result.assignment}><div key={`${key}:${result.assignment?.revision??0}`}>{children}</div></Context.Provider>
}
