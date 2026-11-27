// Read-only integration check; never changes profiles or account access.
import assert from 'node:assert/strict'
import { databaseSql as sql } from '../api/_lib/db'
import { teacherStudentsStore } from '../api/_lib/teacherStudents'
const teachers=await sql`select user_id from education_profiles where role='teacher' and merged_into_user_id is null order by user_id limit 3`
for(const teacher of teachers){
 const id=String(teacher.user_id)
 const page=await teacherStudentsStore.list(id,'','',0)
 const counts=await sql`select count(*) as total from education_profiles where teacher_user_id=${id} and role='student' and merged_into_user_id is null`
 assert.equal(page.total,Number(counts[0].total))
 assert.ok(page.students.length<=50)
 for(const student of page.students)assert.equal(await teacherStudentsStore.owns(id,student.userId),true)
 assert.equal(await teacherStudentsStore.owns(id,'user_nonexistentRosterCheck'),false)
 const empty=await teacherStudentsStore.list(id,'nonexistent-roster-check-7d8f9e','',0)
 assert.equal(empty.students.length,0)
}
console.log(`PASS: read-only database roster queries for ${teachers.length} teacher profiles; counts, own bindings, missing accounts and search.`)
