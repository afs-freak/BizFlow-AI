import {test,expect} from '@jest/globals';
import request from 'supertest';
import {createApp} from '../src/app.js';

const store={
  create:async()=>{throw new Error('Unexpected document creation');}
};

const app=createApp(store);

test('document upload rejects non-PDF file types',async()=>{
  await request(app)
    .post('/api/documents')
    .attach('file',Buffer.from('not a PDF'),'notes.txt')
    .expect(400);
});

test('document upload rejects a PDF extension with the wrong MIME type',async()=>{
  await request(app)
    .post('/api/documents')
    .attach('file',Buffer.from('not a PDF'),{
      filename:'notes.pdf',
      contentType:'text/plain'
    })
    .expect(400);
});

test('document upload rejects files without a PDF signature',async()=>{
  await request(app)
    .post('/api/documents')
    .attach('file',Buffer.from('This is not a PDF'),{
      filename:'fake.pdf',
      contentType:'application/pdf'
    })
    .expect(400)
    .then(response=>{
      expect(response.body.error).toBe('Invalid PDF file signature');
    });
});

test('document upload rejects files larger than 10 MB',async()=>{
  const oversized=Buffer.alloc(10*1024*1024+1,65);

  await request(app)
    .post('/api/documents')
    .attach('file',oversized,{
      filename:'large.pdf',
      contentType:'application/pdf'
    })
    .expect(400);
});
