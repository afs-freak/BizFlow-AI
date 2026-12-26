import {test,expect} from '@jest/globals';
import {hashPassword,verifyPassword} from '../src/passwords.js';

test('password is stored as a bcrypt hash',async()=>{
  const password='TestPassword123!';
  const hash=await hashPassword(password);

  expect(hash).not.toBe(password);
  expect(hash).toMatch(/^\$2[aby]\$/);
});

test('correct password passes verification',async()=>{
  const hash=await hashPassword('TestPassword123!');
  await expect(verifyPassword('TestPassword123!',hash)).resolves.toBe(true);
});

test('incorrect password fails verification',async()=>{
  const hash=await hashPassword('TestPassword123!');
  await expect(verifyPassword('WrongPassword123!',hash)).resolves.toBe(false);
});

test('short passwords are rejected',async()=>{
  await expect(hashPassword('short')).rejects.toThrow('Password must contain at least 8 characters');
});
