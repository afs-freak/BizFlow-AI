import {z} from 'zod';

const text=(max=500)=>z.string().trim().min(1).max(max);
const optionalText=(max=500)=>z.string().max(max).default('');
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>{
  const parsed=new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
},{message:'Invalid calendar date'});
const ids=z.array(text(100)).max(100).default([]);
const optionalId=z.string().max(100).nullable().optional();
const email=z.string().trim().email().max(254).transform(value=>value.toLowerCase());
const object=shape=>z.object(shape).strict();

export const schemas={
  customers:object({
    name:text(120),
    contact:optionalText(120),
    email:z.union([email,z.literal('')]).default(''),
    status:z.enum(['Active','Prospect','Archived']).default('Active')
  }),
  employees:object({
    name:text(120),
    email,
    title:text(120)
  }),
  projects:object({
    name:text(120),
    description:z.string().max(2000).default(''),
    customerId:optionalId,
    status:z.enum(['Planning','Active','Completed']).default('Planning'),
    progress:z.number().int().min(0).max(100).default(0),
    deadline:date.nullable().optional(),
    memberIds:ids
  }),
  tasks:object({
    name:text(160),
    projectId:text(100),
    status:z.enum(['To do','In progress','Done']).default('To do'),
    priority:z.enum(['Low','Medium','High']).default('Medium'),
    deadline:date.nullable().optional(),
    assigneeIds:ids
  }),
  invoices:object({
    number:text(80),
    customerId:text(100),
    projectId:optionalId,
    amount:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    status:z.enum(['Unpaid','Partial','Paid']).default('Unpaid'),
    issuedDate:date,
    dueDate:date.nullable().optional()
  }),
  interactions:object({
    customerId:text(100),
    note:text(2000),
    date
  }),
  business:object({
    name:text(120),
    currency:z.enum(['USD','EUR','GBP','INR']),
    logo:z.string().url().max(2048).nullable().optional(),
    remindersEnabled:z.boolean().optional(),
    taskNotificationsEnabled:z.boolean().optional(),
    paymentNotificationsEnabled:z.boolean().optional()
  })
};

export function parseEntity(key,input){
  const schema=schemas[key];
  if(!schema)throw new Error('Unknown entity');
  return schema.parse(input);
}

export function parsePayment(input){
  return object({
    amount:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    date,
    reference:z.string().max(120).optional()
  }).parse(input);
}

export function parseDocumentMetadata(input) {
  return object({
    projectId: z.string().trim().min(1).max(100).optional(),
    customerId: z.string().trim().min(1).max(100).optional()
  }).parse(input);
}
