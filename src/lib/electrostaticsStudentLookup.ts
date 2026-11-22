import type { StudentProfile } from './studentProfile'
import { parseElectroVariantNumber } from './electrostaticsSelection'
import { compareMonitorText } from './labMonitor'

/** Only the existing server-authorized monitor list may resolve another student's assignment. */
export async function findElectroStudentsByNumber(number: number, transport: (path:string,init:RequestInit)=>Promise<Response>, signal:AbortSignal): Promise<StudentProfile[]> {
  if(parseElectroVariantNumber(String(number))!==number) throw Error('Введите целый номер от 1 до 1 000 000.')
  const matches=new Map<string,StudentProfile>()
  for(let page=0;page<=10000;page++) {
    if(signal.aborted) throw new DOMException('Aborted','AbortError')
    const response=await transport(`/api/student-profile?lab=electrostatics&view=list&q=${number}&page=${page}&sort=variant&direction=asc`,{credentials:'include',signal})
    const result=await response.json() as {students:StudentProfile[];hasMore:boolean;error?:string}
    if(signal.aborted) throw new DOMException('Aborted','AbortError')
    if(!response.ok) throw Error(result.error || 'Не удалось найти студента.')
    for(const student of result.students) if(student.variantNumber===number) matches.set(student.id,student)
    if(!result.hasMore) return [...matches.values()].sort((a,b)=>compareMonitorText(`${a.lastName} ${a.firstName} ${a.group}`,`${b.lastName} ${b.firstName} ${b.group}`)||compareMonitorText(a.id,b.id))
  }
  throw Error('Список слишком большой. Выберите студента в мониторинге.')
}
