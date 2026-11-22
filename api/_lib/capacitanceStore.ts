import { databaseSql as sql } from './db.js'
import type { CapNotebook, CapVariant, capGrade } from '../../src/lib/capacitance.js'
export type CapScope = { teacherId: string | null; reviewerId: string }
export const capacitanceStore = {
  async list(scope: CapScope, page: number) {
    const rows = await sql`select s.id,s.last_name as "lastName",s.first_name as "firstName",s.student_group as "group",s.variant_number as "variantNumber",r.status,r.created_at as "createdAt"
      from student_profiles s left join lateral (select status,created_at from capacitance_submissions where student_id in (select id from student_profiles where id=s.id or merged_into=s.id) order by created_at desc,id desc limit 1) r on true
      where s.merged_into is null and (${scope.teacherId === null} or exists(select 1 from education_profiles ep join student_profiles linked on linked.clerk_id=ep.user_id where coalesce(linked.merged_into,linked.id)=s.id and ep.role='student' and ep.teacher_user_id=${scope.teacherId}))
      order by lower(s.last_name),lower(s.first_name),s.id limit 101 offset ${page * 100}`
    return { students: rows.slice(0,100), hasMore: rows.length > 100 }
  },
  async mine(studentId: string) {
    const rows = await sql`select id,variant,notebook,grade,status,comment,review_version as "reviewVersion",created_at as "createdAt" from capacitance_submissions where student_id in(select id from student_profiles where id=${studentId}::uuid or merged_into=${studentId}::uuid) order by created_at desc,id desc limit 20`
    return rows
  },
  async save(id: string, studentId: string, variant: CapVariant, notebook: CapNotebook, grade: ReturnType<typeof capGrade>) {
    await sql`insert into capacitance_submissions(id,student_id,variant,notebook,grade) values(${id}::uuid,${studentId}::uuid,${JSON.stringify(variant)}::jsonb,${JSON.stringify(notebook)}::jsonb,${JSON.stringify(grade)}::jsonb) on conflict(id) do nothing`
    const [row] = await sql`select id,created_at as "createdAt",status,comment,review_version as "reviewVersion",grade,notebook,variant from capacitance_submissions where id=${id}::uuid and student_id=${studentId}::uuid and notebook=${JSON.stringify(notebook)}::jsonb and variant=${JSON.stringify(variant)}::jsonb`
    return row || null
  },
  async review(scope: CapScope, id: string, version: number, status: string, comment: string) {
    const [r] = await sql`update capacitance_submissions r set status=${status},comment=${comment},reviewed_by=${scope.reviewerId},review_version=review_version+1 where r.id=${id}::uuid and review_version=${version}
      and (${scope.teacherId === null} or exists(select 1 from student_profiles source join student_profiles linked on coalesce(linked.merged_into,linked.id)=coalesce(source.merged_into,source.id) join education_profiles ep on ep.user_id=linked.clerk_id where source.id=r.student_id and ep.role='student' and ep.teacher_user_id=${scope.teacherId})) returning r.id`
    return r || null
  },
}
