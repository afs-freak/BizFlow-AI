import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Source contracts complement the backend sandbox workflow tests.
test('invoice UI retains the local sandbox checkout controls',async()=>{
 const source=await readFile(new URL('../src/ModulePage.jsx',import.meta.url),'utf8');
 for(const route of ["'/invoices/'+row.id+'/checkout'","'/payments/sandbox/'+modal.session.sessionId+'/confirm'",
  "'/payments/sandbox/'+modal.session.sessionId+'/cancel'","'/payments/sandbox/'+modal.session.sessionId+'/fail'"]){
  assert.ok(source.includes(route),route);
 }
 assert.match(source,/Confirm sandbox payment/);
 assert.match(source,/No real payment will be collected/);
});
