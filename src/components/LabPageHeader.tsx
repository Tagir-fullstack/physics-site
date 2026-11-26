import type {ReactNode} from 'react'
import '../styles/lab-page-header.css'
export default function LabPageHeader({number,title,children}:{number:number;title:string;children?:ReactNode}){
 return <header className="lab-page-heading"><div className="lab-page-eyebrow">ИНТЕРАКТИВНАЯ ЛАБОРАТОРИЯ №{number}</div><h1>{title}</h1>{children}</header>
}
