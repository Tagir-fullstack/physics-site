import {readFile} from 'node:fs/promises'
import {neon} from '@neondatabase/serverless'
const url=process.env.DATABASE_URL||process.env.DATABASE_URL_UNPOOLED||process.env.POSTGRES_URL||process.env.POSTGRES_URL_NON_POOLING||process.env.NEON_DATABASE_URL
if(!url)throw Error('Database is not configured')
const sql=neon(url)
const migration=await readFile(new URL('./sql/capacitance-lite.sql',import.meta.url),'utf8')
await sql.transaction(migration.split(';').map(s=>s.trim()).filter(Boolean).map(s=>sql.query(s,[])))
console.log('Capacitance Lite comments ready (additive migration).')
