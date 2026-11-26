import {databaseSql as sql} from './db.js'
import {defaultLabParameters,type EditableLab,type LabParameters} from '../../src/lib/labVariantEditing.js'
export async function labOverride(lab:EditableLab,studentId:string){
  const [row]=await sql`select o.parameters,o.revision,o.student_id,o.updated_at from lab_variant_overrides o join student_profiles s on s.id=o.student_id where o.lab=${lab} and (s.id=${studentId}::uuid or s.merged_into=${studentId}::uuid) order by (s.id=${studentId}::uuid) desc,o.updated_at desc limit 1`
  return row?{parameters:row.parameters as LabParameters,revision:row.student_id===studentId?Number(row.revision):0}:null
}
export async function assignedLabVariant<T>(lab:EditableLab,studentId:string,fallback:T):Promise<T>{const override=await labOverride(lab,studentId);return override?override.parameters as T:fallback}
export async function labVariantBaseline(lab:EditableLab,student:{id:string;variantNumber:number}){
  if(lab==='oberbeck'){
    const [row]=await sql`select v.parameters from oberbeck_variants v join student_profiles s on s.id=v.student_id where s.id=${student.id}::uuid or s.merged_into=${student.id}::uuid order by (s.id=${student.id}::uuid) desc,v.created_at desc limit 1`
    if(row)return row.parameters as LabParameters
  }
  return defaultLabParameters(lab,student.variantNumber,student.id)
}
export async function replaceLabVariant(lab:EditableLab,studentId:string,number:number,revision:number,previous:LabParameters,parameters:LabParameters,reason:string,actor:string){
  const rows=await sql`with target as (select id from student_profiles where id=${studentId}::uuid and merged_into is null and variant_number=${number} for update), saved as (
    insert into lab_variant_overrides(student_id,lab,revision,parameters,updated_by)
    select id,${lab},${revision+1},${JSON.stringify(parameters)}::jsonb,${actor} from target
    where ${revision===0} or exists(select 1 from lab_variant_overrides where student_id=target.id and lab=${lab} and revision=${revision})
    on conflict(student_id,lab) do update set revision=excluded.revision,parameters=excluded.parameters,updated_by=excluded.updated_by,updated_at=now()
    where lab_variant_overrides.revision=${revision}
    returning *
  ) insert into lab_variant_changes(student_id,lab,revision,previous_parameters,parameters,reason,changed_by)
    select student_id,lab,revision,${JSON.stringify(previous)}::jsonb,parameters,${reason},${actor} from saved returning revision`
  return rows.length?{revision:Number(rows[0].revision),parameters}:null
}
