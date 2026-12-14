import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
export function local(){
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'))
  const DB={
    sql,
    prepare(query){
      const stmt=sql.prepare(query)
      return {bind:(...args)=>({run:()=>stmt.run(...args),all:()=>stmt.all(...args)})}
    },
    batch:queries=>queries.map(q=>({results:q.all()}))
  }
  return {DB,LOCAL:true,HASH_KEY:crypto.randomUUID()}
}
