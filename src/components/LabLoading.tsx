import {useLocation} from 'react-router-dom'
import {LABS} from '../data/labs'
import LabPageHeader from './LabPageHeader'
import '../styles/lab-loading.css'

/** All asynchronous entry steps keep the same laboratory shell. */
export default function LabLoading() {
 const {pathname}=useLocation()
 const lab=LABS.find(item=>item.route===pathname)
 return <main className="lab-page-shell lab-loading" aria-busy="true"><div className="lab-loading-container">
  {lab&&<LabPageHeader number={lab.number} title={lab.title}/>}
  <div className="lab-loading-grid" aria-hidden="true"><div className="lab-loading-panel"><div className="lab-loading-line"/><div className="lab-loading-board"/><div className="lab-loading-parts"><i/><i/><i/></div></div><div className="lab-loading-panel"><div className="lab-loading-line"/><div className="lab-loading-board"/></div></div>
  <p className="lab-loading-status" role="status">Загружаем лабораторную…</p>
 </div></main>
}
