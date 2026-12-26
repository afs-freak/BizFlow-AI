import {beforeEach,afterEach,test,expect} from '@jest/globals';
import request from 'supertest';
import {randomUUID} from 'node:crypto';
import {unlink} from 'node:fs/promises';
import {createStore} from '../src/store.js';
import {createApp} from '../src/app.js';

let app;
let store;
let path;
let previousSecret;
let previousExpiry;

beforeEach(async()=>{
  previousSecret=process.env.JWT_SECRET;
  previousExpiry=process.env.JWT_EXPIRES_IN;

  process.env.JWT_SECRET='test-only-secret-that-is-long-enough-for-jwt-tests-123456';
  process.env.JWT_EXPIRES_IN='1h';

  path='work/test-auth-'+randomUUID()+'.json';
  process.env.DEMO_DATA_FILE=path;

  store=await createStore('demo');
  app=createApp(store);
});

afterEach(async()=>{
  try{
    await unlink(path);
  }catch(error){
    if(error.code!=='ENOENT')throw error;
  }

  delete process.env.DEMO_DATA_FILE;

  if(previousSecret===undefined)delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET=previousSecret;

  if(previousExpiry===undefined)delete process.env.JWT_EXPIRES_IN;
  else process.env.JWT_EXPIRES_IN=previousExpiry;
});

test('registration hashes the password and returns a JWT',async()=>{
  const response=await request(app).post('/api/auth/register').send({
    name:'Test User',
    email:'test@example.com',
    password:'TestPassword123!'
  });

  expect(response.status).toBe(201);
  expect(response.body.token).toBeTruthy();
  expect(response.body.user.email).toBe('test@example.com');
  expect(response.body.passwordHash).toBeUndefined();

  const saved=await store.findUserByEmail('test@example.com');
  expect(saved.passwordHash).not.toBe('TestPassword123!');
  expect(saved.passwordHash).toMatch(/^\$2[aby]\$/);
});

test('duplicate email registration is rejected',async()=>{
  const user={
    name:'Test User',
    email:'test@example.com',
    password:'TestPassword123!'
  };

  await request(app).post('/api/auth/register').send(user);

  const response=await request(app).post('/api/auth/register').send({
    ...user,
    email:'TEST@example.com'
  });

  expect(response.status).toBe(409);
});

test('login accepts the correct password',async()=>{
  await request(app).post('/api/auth/register').send({
    name:'Test User',
    email:'test@example.com',
    password:'TestPassword123!'
  });

  const response=await request(app).post('/api/auth/login').send({
    email:'TEST@example.com',
    password:'TestPassword123!'
  });

  expect(response.status).toBe(200);
  expect(response.body.token).toBeTruthy();
  expect(response.body.user.email).toBe('test@example.com');
});

test('login rejects an incorrect password',async()=>{
  await request(app).post('/api/auth/register').send({
    name:'Test User',
    email:'test@example.com',
    password:'TestPassword123!'
  });

  const response=await request(app).post('/api/auth/login').send({
    email:'test@example.com',
    password:'WrongPassword123!'
  });

  expect(response.status).toBe(401);
});

test('protected route accepts a valid JWT',async()=>{
  const registration=await request(app).post('/api/auth/register').send({
    name:'Test User',
    email:'test@example.com',
    password:'TestPassword123!'
  });

  const response=await request(app)
    .get('/api/auth/me')
    .set('Authorization','Bearer '+registration.body.token);

  expect(response.status).toBe(200);
  expect(response.body.user.id).toBe(registration.body.user.id);
});

test('protected route rejects a missing JWT',async()=>{
  const response=await request(app).get('/api/auth/me');

  expect(response.status).toBe(401);
});

test('protected route rejects an invalid JWT',async()=>{
  const response=await request(app)
    .get('/api/auth/me')
    .set('Authorization','Bearer invalid.token.value');

  expect(response.status).toBe(401);
});
