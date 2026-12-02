const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('docs/assets/production.js','utf8');
const helper=source.slice(source.indexOf('  async function readAll('),source.indexOf('  function renderLogin('));
function setup(rows,failAt=-1){
 const calls=[];
 const db={from(table){return {select(columns){return {order(key){return {async range(start,end){calls.push({table,columns,key,start,end});if(start===failAt)return {data:null,error:new Error('Page failed')};return {data:rows.slice(start,end+1),error:null};}};}};}};}};
 const c=vm.createContext({db});vm.runInContext(helper+';globalThis.read=readAll;',c);return {read:c.read,calls};
}
test('ticket loader reads past 1000 under the existing session and preserves older rulings',async()=>{
 const rows=Array.from({length:1603},(_,i)=>({id:String(i).padStart(5,'0'),data:{applies:i>=1000?'No Aplica':''}}));
 const {read,calls}=setup(rows);const result=await read('pqr_tickets','id,deleted_at,updated_at,created_at,data');
 assert.equal(result.length,1603);assert.equal(result.filter(r=>r.data.applies==='No Aplica').length,603);
 assert.deepEqual(calls.map(c=>[c.start,c.end]),[[0,499],[500,999],[1000,1499],[1500,1999]]);
 assert.ok(calls.every(c=>c.table==='pqr_tickets'&&c.key==='id'));
 assert.match(source,/readAll\('pqr_tickets','id,deleted_at,updated_at,created_at,data'\)/);
 assert.doesNotMatch(source,/db\.from\('pqr_tickets'\)\.select/);
});
test('a failed page rejects the load instead of displaying a partial total',async()=>{
 const {read}=setup(Array.from({length:1200},(_,id)=>({id})),500);
 await assert.rejects(()=>read('pqr_tickets','id'),/Page failed/);
});
test('exact page boundaries finish without duplicated records',async()=>{
 const {read,calls}=setup(Array.from({length:1000},(_,id)=>({id})));
 const rows=await read('pqr_tickets','id');assert.equal(new Set(rows.map(r=>r.id)).size,1000);assert.equal(calls.length,3);
});
